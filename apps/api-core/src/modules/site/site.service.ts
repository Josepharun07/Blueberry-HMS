import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { siteContentSchema } from '../../common/validation/schemas';
import { Property } from '../property/entities/property.entity';
import { SiteContent } from './entities/site-content.entity';
import { SiteContentRevision } from './entities/site-content-revision.entity';
import { cleanSiteText, DEFAULT_SITE_CONTENT, normalizeSiteContent, type SitePageContent } from './site-content';

@Injectable()
export class SiteService {
  constructor(
    @InjectRepository(SiteContent) private readonly pages: Repository<SiteContent>,
    @InjectRepository(Property) private readonly properties: Repository<Property>,
    @InjectRepository(SiteContentRevision) private readonly revisions: Repository<SiteContentRevision>,
  ) {}

  async readForStaff(propertyId: string) {
    const row = await this.ensure(propertyId);
    const draft = this.asContent(row.draft);
    const published = row.published ? this.asContent(row.published) : null;
    return {
      draft,
      published,
      publishedAt: row.publishedAt,
      updatedAt: row.updatedAt,
      draftVersion: row.draftVersion,
      publishedVersion: row.publishedVersion,
      hasUnpublishedChanges: !published || JSON.stringify(draft) !== JSON.stringify(published),
    };
  }

  async saveDraft(propertyId: string, actorId: string, input: unknown, expectedVersion?: number) {
    const content = this.parse(input);
    await this.change(propertyId, actorId, expectedVersion, async (row) => {
      row.draft = content as unknown as Record<string, unknown>;
      row.draftVersion += 1;
    });
    return this.readForStaff(propertyId);
  }

  async publish(propertyId: string, actorId: string, options: { note?: string; draftVersion?: number } = {}) {
    await this.change(propertyId, actorId, options.draftVersion, async (row, manager) => {
      const content = this.asContent(row.draft) as unknown as Record<string, unknown>;
      row.published = content;
      row.publishedAt = new Date();
      row.publishedVersion += 1;
      await manager.save(
        manager.create(SiteContentRevision, {
          propertyId,
          version: row.publishedVersion,
          content,
          publishedBy: actorId,
          note: cleanSiteText(options.note ?? ''),
        }),
      );
    });
    return this.readForStaff(propertyId);
  }

  async discardDraft(propertyId: string, actorId: string) {
    await this.change(propertyId, actorId, undefined, async (row) => {
      row.draft = (row.published ? this.asContent(row.published) : DEFAULT_SITE_CONTENT) as unknown as Record<string, unknown>;
      row.draftVersion += 1;
    });
    return this.readForStaff(propertyId);
  }

  async listRevisions(propertyId: string) {
    const rows = await this.revisions.find({
      where: { propertyId },
      order: { version: 'DESC' },
      take: 30,
    });
    return rows.map((row) => ({
      version: row.version,
      note: row.note,
      publishedAt: row.createdAt,
      heroTitle: this.asContent(row.content).heroTitle,
    }));
  }

  async restoreRevision(propertyId: string, actorId: string, version: number) {
    const revision = await this.revisions.findOne({ where: { propertyId, version } });
    if (!revision) throw new NotFoundException('That version was not found');
    await this.change(propertyId, actorId, undefined, async (row) => {
      row.draft = this.asContent(revision.content) as unknown as Record<string, unknown>;
      row.draftVersion += 1;
    });
    return this.readForStaff(propertyId);
  }

  async readPublished() {
    const property = await this.properties.findOne({
      where: { isActive: true },
      order: { createdAt: 'ASC' },
    });
    if (!property) {
      return { ...DEFAULT_SITE_CONTENT, propertyName: 'Blueberry Hills', city: 'Munnar' };
    }
    const row = await this.pages.findOne({ where: { propertyId: property.id } });
    const content = row?.published ? this.asContent(row.published) : DEFAULT_SITE_CONTENT;
    return {
      ...content,
      propertyName: property.name,
      city: property.city || 'Munnar',
      publishedAt: row?.publishedAt ?? null,
    };
  }

  private async change(
    propertyId: string,
    actorId: string,
    expectedVersion: number | undefined,
    apply: (row: SiteContent, manager: EntityManager) => Promise<void>,
  ) {
    await this.ensure(propertyId);
    await this.pages.manager.transaction(async (manager) => {
      const row = await manager.findOne(SiteContent, {
        where: { propertyId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!row) throw new NotFoundException('The website was not found');
      if (expectedVersion !== undefined && row.draftVersion !== expectedVersion) {
        throw new ConflictException('Someone else changed this draft. Reload to see their changes.');
      }
      await apply(row, manager);
      row.updatedBy = actorId;
      await manager.save(row);
    });
  }

  private async ensure(propertyId: string) {
    const existing = await this.pages.findOne({ where: { propertyId } });
    if (existing) return existing;
    await this.pages
      .createQueryBuilder()
      .insert()
      .values({
        propertyId,
        draft: DEFAULT_SITE_CONTENT as never,
        published: null,
        publishedAt: null,
        updatedBy: null,
      })
      .orIgnore()
      .execute();
    return this.pages.findOneOrFail({ where: { propertyId } });
  }

  private parse(input: unknown): SitePageContent {
    const parsed = siteContentSchema.safeParse(input);
    if (!parsed.success) {
      throw new BadRequestException('The guest page could not be saved');
    }
    return normalizeSiteContent(parsed.data);
  }

  private asContent(value: unknown): SitePageContent {
    const parsed = siteContentSchema.safeParse(value);
    return normalizeSiteContent(parsed.success ? parsed.data : DEFAULT_SITE_CONTENT);
  }
}
