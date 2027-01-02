import { ConflictException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { SupabaseAuthService, type SupabaseIdentity } from '../../common/supabase/supabase-auth.service';
import { RateLimitService } from '../../common/guards/rate-limit.service';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomBytes } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import { User } from '../user/entities/user.entity';
import { UserService } from '../user/user.service';
import { StaffInviteService } from '../user/staff-invite.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { UserRole } from '../../common/enums/user-role.enum';
import { UserStatus } from '../../common/enums/user-status.enum';
import { Property } from '../property/entities/property.entity';
import { SessionService } from './session.service';
import { canSwitchProperty } from '../../common/authz/property-access';

interface CookieResponse {
  cookie: (name: string, value: string, options: Record<string, unknown>) => void;
  clearCookie: (name: string, options: Record<string, unknown>) => void;
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Property)
    private readonly propertyRepository: Repository<Property>,
    private readonly userService: UserService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    private readonly sessions: SessionService,
    private readonly supabase: SupabaseAuthService,
    private readonly limits: RateLimitService,
    private readonly invites: StaffInviteService,
  ) {}

  async register(registerDto: RegisterDto) {
    if (this.config.get('ALLOW_PUBLIC_REGISTER') !== true) {
      throw new ForbiddenException('Registration is disabled');
    }

    const user = await this.userService.create({
      email: registerDto.email,
      password: registerDto.password,
      firstName: registerDto.firstName,
      lastName: registerDto.lastName,
      role: UserRole.GUEST,
    });

    return this.publicUser(user);
  }

  async login(loginDto: LoginDto, res: CookieResponse) {
    await this.limits.consume('staff-login', loginDto.email.toLowerCase(), 10, 300);
    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.password')
      .where('user.email = :email', { email: loginDto.email })
      .getOne();

    if (user?.status !== UserStatus.ACTIVE || user.role === UserRole.GUEST) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (user.supabaseUserId && user.supabasePasswordSynced && this.supabase.enabled) {
      const identity = await this.supabase.passwordGrant(user.email, loginDto.password);
      if (!identity || identity.id !== user.supabaseUserId) {
        throw new UnauthorizedException('Invalid credentials');
      }
    } else {
      const passwordOk = !!user.password && (await bcrypt.compare(loginDto.password, user.password));
      if (!passwordOk) {
        throw new UnauthorizedException('Invalid credentials');
      }
      await this.moveStaffToSupabase(user, loginDto.password);
    }

    return this.startSession(user, res);
  }

  /**
   * Exchanges a Supabase sign-in for a staff session. Only a staff account that
   * was already linked to this Supabase user is accepted. An unlinked staff
   * member proves ownership once with their existing staff password.
   */
  async loginWithSupabase(token: string | null, staffPassword: string | undefined, res: CookieResponse) {
    const identity = await this.supabase.verifyAccessToken(token);
    await this.limits.consume('staff-supabase', identity.id, 10, 300);

    const linked = await this.userRepository.findOne({ where: { supabaseUserId: identity.id } });
    if (linked) {
      if (linked.status !== UserStatus.ACTIVE || linked.role === UserRole.GUEST) {
        throw new ForbiddenException('This account does not have staff access');
      }
      return this.startSession(linked, res);
    }

    const email = await this.supabase.confirmedEmail(identity);
    const candidate = email
      ? await this.userRepository
        .createQueryBuilder('user')
        .addSelect('user.password')
        .where('LOWER(user.email) = :email', { email })
        .getOne()
      : null;
    if (candidate?.status !== UserStatus.ACTIVE || candidate.role === UserRole.GUEST || candidate.supabaseUserId) {
      throw new ForbiddenException('This account does not have staff access');
    }
    if (!staffPassword) {
      throw new ConflictException('Enter your staff password once to link this sign-in');
    }
    const passwordOk = !!candidate.password && (await bcrypt.compare(staffPassword, candidate.password));
    if (!passwordOk) {
      throw new UnauthorizedException('Invalid credentials');
    }
    await this.linkStaff(candidate, identity, staffPassword);
    return this.startSession(candidate, res);
  }

  async pendingInvite(token: string | null) {
    const identity = await this.supabase.verifyAccessToken(token);
    const email = await this.supabase.confirmedEmail(identity);
    if (!email) return { pending: false };
    return this.invites.pendingForEmail(email);
  }

  async acceptInvite(token: string | null, password: string, res: CookieResponse) {
    const identity = await this.supabase.verifyAccessToken(token);
    await this.limits.consume('staff-invite-accept', identity.id, 10, 300);
    const email = await this.supabase.confirmedEmail(identity);
    if (!email) {
      throw new ForbiddenException('This account does not have staff access');
    }
    const user = await this.invites.accept(email, identity.id, password);
    return this.startSession(user, res);
  }

  private async linkStaff(user: User, identity: SupabaseIdentity, password: string) {
    const synced = await this.supabase.setPassword(identity.id, password);
    const result = await this.userRepository
      .createQueryBuilder()
      .update(User)
      .set({ supabaseUserId: identity.id, supabasePasswordSynced: synced })
      .where('id = :id AND supabase_user_id IS NULL', { id: user.id })
      .execute();
    if (!result.affected) {
      throw new ConflictException('This staff account is already linked');
    }
    user.supabaseUserId = identity.id;
    user.supabasePasswordSynced = synced;
  }

  private async moveStaffToSupabase(user: User, password: string) {
    if (!this.supabase.canAdmin) return;
    try {
      if (user.supabaseUserId) {
        if (await this.supabase.setPassword(user.supabaseUserId, password)) {
          await this.userRepository.update(user.id, { supabasePasswordSynced: true });
          user.supabasePasswordSynced = true;
        }
        return;
      }
      let supabaseId = await this.supabase.createConfirmedUser(user.email, password);
      if (!supabaseId) {
        const existing = await this.supabase.passwordGrant(user.email, password);
        if (existing?.id && existing.email_confirmed_at) supabaseId = existing.id;
      }
      if (!supabaseId) return;
      const taken = await this.userRepository.findOne({ where: { supabaseUserId: supabaseId }, withDeleted: true });
      if (taken) return;
      await this.userRepository.update(user.id, { supabaseUserId: supabaseId, supabasePasswordSynced: true });
      user.supabaseUserId = supabaseId;
      user.supabasePasswordSynced = true;
    } catch {
      // The verified staff password still opens the desk. Linking is retried next time.
    }
  }

  private async startSession(user: User, res: CookieResponse) {
    const propertyId = await this.resolvePropertyId(user);
    const issued = await this.issueSession(user, propertyId, res);
    await this.userService.updateLastLogin(user.id, null);
    return issued;
  }

  async refresh(refreshToken: string | undefined, res: CookieResponse) {
    if (!refreshToken) {
      throw new UnauthorizedException('Session expired');
    }
    const csrf = randomBytes(32).toString('hex');
    const nextRefresh = randomBytes(32).toString('hex');
    const session = await this.sessions.rotate(refreshToken, { csrf, refreshToken: nextRefresh });
    const user = await this.userService.findOne(session.userId);
    if (user?.status !== UserStatus.ACTIVE || user.role === UserRole.GUEST) {
      await this.sessions.revokeSid(session.sid);
      throw new UnauthorizedException('Session expired');
    }
    const access = await this.signAccess(user, session.sid, csrf, session.propertyId);
    this.writeCookies(res, access, nextRefresh);
    return { user: this.publicUser(user), csrfToken: csrf };
  }

  async sessionProfile(user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: string;
    status: string;
    propertyId: string;
    canEditDiningTables?: boolean;
  }) {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      status: user.status,
      propertyId: user.propertyId,
      canSwitchProperty: canSwitchProperty(user.role),
      canEditDiningTables: user.role === 'SUPER_ADMIN' || user.role === 'OWNER' || user.canEditDiningTables === true,
    };
  }

  async listSwitchableProperties(role: string, propertyId: string) {
    if (canSwitchProperty(role)) {
      const properties = await this.propertyRepository.find({
        where: { isActive: true },
        order: { name: 'ASC' },
        take: 50,
      });
      return properties.map((property) => this.publicProperty(property));
    }
    const property = await this.propertyRepository.findOne({ where: { id: propertyId, isActive: true } });
    return property ? [this.publicProperty(property)] : [];
  }

  async switchProperty(input: {
    sid: string;
    role: string;
    propertyId: string;
  }) {
    if (!canSwitchProperty(input.role)) {
      throw new ForbiddenException('Property switching requires an owner');
    }
    const property = await this.propertyRepository.findOne({
      where: { id: input.propertyId, isActive: true },
    });
    if (!property) {
      throw new NotFoundException('Property not found');
    }
    const session = await this.sessions.setProperty(input.sid, property.id);
    return { propertyId: session.propertyId, property: this.publicProperty(property) };
  }

  async logout(
    res: CookieResponse,
    input: { accessToken?: string; refreshToken?: string },
  ) {
    if (input.accessToken) {
      try {
        const payload = await this.jwtService.verifyAsync<{ sid?: string }>(input.accessToken);
        await this.sessions.revokeSid(payload.sid);
      } catch {
        // Access token may already be expired. Refresh revocation still runs.
      }
    }
    await this.sessions.revokeRefresh(input.refreshToken);
    res.clearCookie('bh_access', this.accessCookie());
    res.clearCookie('bh_refresh', this.refreshCookie());
    return { ok: true };
  }

  private async issueSession(user: User, propertyId: string, res: CookieResponse) {
    const csrf = randomBytes(32).toString('hex');
    const refreshToken = randomBytes(32).toString('hex');
    const session = await this.sessions.create({
      userId: user.id,
      role: user.role,
      propertyId,
      csrf,
      refreshToken,
    });
    const access = await this.signAccess(user, session.sid, csrf, propertyId);
    this.writeCookies(res, access, refreshToken);
    return { user: this.publicUser(user), csrfToken: csrf };
  }

  private signAccess(user: User, sid: string, csrf: string, propertyId: string) {
    return this.jwtService.signAsync({
      sub: user.id,
      role: user.role,
      csrf,
      sid,
      propertyId,
    });
  }

  private async resolvePropertyId(user: User): Promise<string> {
    if (user.propertyId) {
      return user.propertyId;
    }
    const property = await this.propertyRepository.findOne({ where: { isActive: true } });
    if (!property) {
      throw new UnauthorizedException('Staff account is not assigned to a property');
    }
    user.propertyId = property.id;
    await this.userRepository.save(user);
    return property.id;
  }

  private writeCookies(res: CookieResponse, access: string, refresh: string) {
    res.cookie('bh_access', access, this.accessCookie());
    res.cookie('bh_refresh', refresh, this.refreshCookie());
  }

  private accessCookie() {
    return {
      httpOnly: true,
      secure: this.config.get('NODE_ENV') === 'production',
      sameSite: 'strict' as const,
      path: '/api/v1',
      maxAge: Number(this.config.getOrThrow('JWT_EXPIRES_MS')),
    };
  }

  private refreshCookie() {
    return {
      httpOnly: true,
      secure: this.config.get('NODE_ENV') === 'production',
      sameSite: 'strict' as const,
      path: '/api/v1/auth',
      maxAge: Number(this.config.getOrThrow('REFRESH_EXPIRES_MS')),
    };
  }

  private publicUser(user: User) {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      status: user.status,
      canEditDiningTables: user.role === 'SUPER_ADMIN' || user.role === 'OWNER' || user.canEditDiningTables === true,
    };
  }

  private publicProperty(property: Property) {
    return {
      id: property.id,
      name: property.name,
      city: property.city,
    };
  }
}
