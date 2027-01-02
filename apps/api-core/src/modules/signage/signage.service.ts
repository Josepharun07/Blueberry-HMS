import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes, randomUUID } from 'crypto';
import * as bcrypt from 'bcryptjs';
import { Repository } from 'typeorm';
import { SignageContent, type SignageContentKind, type SignageFit } from './entities/signage-content.entity';
import { SignageDisplay, type SignageDisplayKind } from './entities/signage-display.entity';
import { SignageSession } from './entities/signage-session.entity';

const STALE_MS = 45_000;
const KINDS: SignageContentKind[] = ['VIDEO', 'IMAGE', 'SLIDESHOW', 'MUSIC', 'WEBSITE', 'TEXT'];
const FITS: SignageFit[] = ['FIT', 'FILL', 'STRETCH'];
const DISPLAY_KINDS: SignageDisplayKind[] = ['KITCHEN', 'FRONT_DESK'];

export interface ContentInput {
  name: string;
  kind: SignageContentKind;
  payload: Record<string, unknown>;
  fit?: SignageFit;
  scalePercent?: number;
}

export interface DisplayInput {
  name: string;
  slug: string;
  username: string;
  password?: string;
  kind?: SignageDisplayKind;
  contentId?: string | null;
}

@Injectable()
export class SignageService {
  constructor(
    @InjectRepository(SignageContent) private readonly contents: Repository<SignageContent>,
    @InjectRepository(SignageDisplay) private readonly displays: Repository<SignageDisplay>,
    @InjectRepository(SignageSession) private readonly sessions: Repository<SignageSession>,
  ) {}

  async desk(propertyId: string) {
    const [contents, displays, sessions] = await Promise.all([
      this.contents.find({ where: { propertyId }, order: { name: 'ASC' } }),
      this.displays.find({ where: { propertyId }, order: { name: 'ASC' } }),
      this.sessions.find({ order: { lastSeenAt: 'DESC' } }),
    ]);
    const displayIds = new Set(displays.map((display) => display.id));
    const now = Date.now();
    return {
      contents,
      displays: displays.map((display) => ({
        id: display.id,
        name: display.name,
        slug: display.slug,
        username: display.username,
        kind: display.kind,
        contentId: display.contentId,
        url: `/display/${display.slug}`,
      })),
      devices: sessions
        .filter((session) => displayIds.has(session.displayId))
        .map((session) => ({
          sessionId: session.id,
          displayId: session.displayId,
          deviceId: session.deviceId,
          lastSeenAt: session.lastSeenAt,
          connected: now - session.lastSeenAt.getTime() < STALE_MS,
        })),
    };
  }

  async saveContent(propertyId: string, input: ContentInput, id?: string) {
    const content = this.cleanContent(input);
    if (id) {
      const existing = await this.contents.findOne({ where: { id, propertyId } });
      if (!existing) throw new NotFoundException('That signage content was not found');
      Object.assign(existing, content);
      return this.contents.save(existing);
    }
    return this.contents.save(this.contents.create({ ...content, propertyId }));
  }

  async saveDisplay(propertyId: string, input: DisplayInput, id?: string) {
    const name = (input.name ?? '').trim();
    if (name.length < 2 || name.length > 80) throw new BadRequestException('Display name is required');
    const slug = this.slug(input.slug || name);
    const username = (input.username ?? '').trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,60}$/.test(username)) {
      throw new BadRequestException('Display username must be 3 to 60 letters, numbers, dots, underscores, or hyphens');
    }
    const kind = input.kind && DISPLAY_KINDS.includes(input.kind) ? input.kind : 'FRONT_DESK';
    if (input.contentId) {
      const content = await this.contents.findOne({ where: { id: input.contentId, propertyId } });
      if (!content) throw new BadRequestException('Choose content that belongs to this property');
    }
    const clash = await this.displays.findOne({ where: [{ slug }, { username }] });
    if (clash && clash.id !== id) {
      throw new ConflictException('That display name or username is already used');
    }
    if (id) {
      const existing = await this.withPassword(id, propertyId);
      existing.name = name;
      existing.slug = slug;
      existing.username = username;
      existing.kind = kind;
      existing.contentId = input.contentId ?? null;
      if (input.password) existing.passwordHash = await this.hashPassword(input.password);
      const saved = await this.displays.save(existing);
      return this.presentDisplay(saved);
    }
    if (!input.password) throw new BadRequestException('A display password is required');
    const saved = await this.displays.save(this.displays.create({
      propertyId,
      name,
      slug,
      username,
      passwordHash: await this.hashPassword(input.password),
      kind,
      contentId: input.contentId ?? null,
    }));
    return this.presentDisplay(saved);
  }

  async removeDisplay(propertyId: string, id: string) {
    const display = await this.displays.findOne({ where: { id, propertyId } });
    if (!display) throw new NotFoundException('That display was not found');
    await this.sessions.delete({ displayId: display.id });
    await this.displays.remove(display);
  }

  async login(slug: string, username: string, password: string, deviceId: string | undefined, userAgent: string) {
    const display = await this.displays
      .createQueryBuilder('display')
      .addSelect('display.passwordHash')
      .where('display.slug = :slug', { slug: this.slug(slug) })
      .getOne();
    if (!display || display.username !== username.trim().toLowerCase()) {
      throw new UnauthorizedException('Display sign-in was refused');
    }
    if (!(await bcrypt.compare(password, display.passwordHash))) {
      throw new UnauthorizedException('Display sign-in was refused');
    }
    const token = randomBytes(32).toString('hex');
    const session = await this.sessions.save(this.sessions.create({
      displayId: display.id,
      deviceId: this.deviceId(deviceId),
      tokenHash: this.tokenHash(token),
      userAgent: userAgent.slice(0, 240),
      lastSeenAt: new Date(),
    }));
    return {
      token,
      sessionId: session.id,
      deviceId: session.deviceId,
      display: this.presentDisplay(display),
      content: await this.contentFor(display),
    };
  }

  async playerState(token: string | undefined) {
    const session = await this.requireSession(token);
    session.lastSeenAt = new Date();
    await this.sessions.save(session);
    const display = await this.displays.findOne({ where: { id: session.displayId } });
    if (!display) throw new UnauthorizedException('Display session is no longer valid');
    return {
      sessionId: session.id,
      deviceId: session.deviceId,
      display: this.presentDisplay(display),
      content: await this.contentFor(display),
    };
  }

  private async requireSession(token: string | undefined) {
    if (!token) throw new UnauthorizedException('Display session is required');
    const session = await this.sessions.findOne({ where: { tokenHash: this.tokenHash(token) } });
    if (!session) throw new UnauthorizedException('Display session is no longer valid');
    return session;
  }

  private async contentFor(display: SignageDisplay) {
    if (!display.contentId) return null;
    return this.contents.findOne({ where: { id: display.contentId } });
  }

  private async withPassword(id: string, propertyId: string) {
    const display = await this.displays
      .createQueryBuilder('display')
      .addSelect('display.passwordHash')
      .where('display.id = :id', { id })
      .andWhere('display.property_id = :propertyId', { propertyId })
      .getOne();
    if (!display) throw new NotFoundException('That display was not found');
    return display;
  }

  private presentDisplay(display: SignageDisplay) {
    return {
      id: display.id,
      name: display.name,
      slug: display.slug,
      username: display.username,
      kind: display.kind,
      contentId: display.contentId,
      url: `/display/${display.slug}`,
    };
  }

  private cleanContent(input: ContentInput) {
    const name = (input.name ?? '').trim();
    if (name.length < 2 || name.length > 80) throw new BadRequestException('Content name is required');
    if (!KINDS.includes(input.kind)) throw new BadRequestException('Content type is not supported');
    const fit = input.fit && FITS.includes(input.fit) ? input.fit : 'FIT';
    const scalePercent = Math.min(200, Math.max(25, Math.round(input.scalePercent ?? 100)));
    return { name, kind: input.kind, payload: this.cleanPayload(input.kind, input.payload ?? {}), fit, scalePercent };
  }

  private cleanPayload(kind: SignageContentKind, payload: Record<string, unknown>) {
    if (kind === 'TEXT') {
      const text = typeof payload.text === 'string' ? payload.text.trim() : '';
      if (!text) throw new BadRequestException('Text content needs a message');
      return { text: text.slice(0, 2000), background: this.color(payload.background), color: this.color(payload.color, '#ffffff') };
    }
    if (kind === 'SLIDESHOW') {
      const images = Array.isArray(payload.images) ? payload.images : [];
      const cleaned = images
        .map((item) => (typeof item === 'string' ? this.https(item) : ''))
        .filter(Boolean)
        .slice(0, 20);
      if (cleaned.length === 0) throw new BadRequestException('A slideshow needs at least one https image');
      const intervalSeconds = Math.min(60, Math.max(3, Number(payload.intervalSeconds) || 8));
      return { images: cleaned, intervalSeconds };
    }
    const url = typeof payload.url === 'string' ? this.https(payload.url) : '';
    if (!url) throw new BadRequestException('This content needs an https address');
    return { url };
  }

  private https(value: string) {
    try {
      const url = new URL(value.trim());
      if (url.protocol !== 'https:') return '';
      return url.toString();
    } catch {
      return '';
    }
  }

  private color(value: unknown, fallback = '#0e3358') {
    return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback;
  }

  private slug(value: string) {
    const slug = value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
    if (slug.length < 2) throw new BadRequestException('Display path needs at least two letters or numbers');
    return slug;
  }

  private deviceId(value: string | undefined) {
    const deviceId = (value ?? '').trim();
    if (/^[a-zA-Z0-9-]{8,80}$/.test(deviceId)) return deviceId;
    return randomUUID();
  }

  private async hashPassword(password: string) {
    if (password.length < 12) throw new BadRequestException('Display password must be at least 12 characters');
    return bcrypt.hash(password, 12);
  }

  private tokenHash(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }
}
