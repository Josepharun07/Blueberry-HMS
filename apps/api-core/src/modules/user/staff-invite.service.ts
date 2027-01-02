import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Optional,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { User } from './entities/user.entity';
import { StaffInvite } from './entities/staff-invite.entity';
import { CreateStaffInviteDto } from './dto/create-staff-invite.dto';
import { UserRole } from '../../common/enums/user-role.enum';
import { UserStatus } from '../../common/enums/user-status.enum';
import { SupabaseAuthService } from '../../common/supabase/supabase-auth.service';
import { CustomLoggerService } from '../../common/logging/logger.service';

@Injectable()
export class StaffInviteService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(StaffInvite) private readonly invites: Repository<StaffInvite>,
    private readonly config: ConfigService,
    private readonly logger: CustomLoggerService,
    @Optional() private readonly supabase?: SupabaseAuthService,
  ) {}

  desk() {
    const missing = this.missingSender();
    return { senderReady: missing.length === 0, missing };
  }

  async list(propertyId: string) {
    const invites = await this.invites.find({
      where: { propertyId, status: 'PENDING' },
      order: { createdAt: 'DESC' },
    });
    return {
      ...this.desk(),
      invites: invites.map((invite) => this.publicInvite(invite)),
    };
  }

  async create(
    dto: CreateStaffInviteDto,
    actor: { id?: string; role: UserRole; propertyId: string },
  ) {
    this.assertStaffRole(dto.role);
    this.assertRoleGrant(dto.role, actor);
    const missing = this.missingSender();
    if (missing.length > 0) {
      throw new UnprocessableEntityException({
        message: `Invite sending is not configured. Missing ${missing.join(' and ')}.`,
        errors: missing,
      });
    }

    const email = dto.email.trim().toLowerCase();
    const redirectTo = this.assertRedirect(dto.redirectTo);
    const existingUser = await this.users.findOne({ where: { email }, withDeleted: true });
    if (existingUser && !existingUser.deletedAt && existingUser.status !== UserStatus.PENDING_VERIFICATION) {
      throw new ConflictException('Email already registered');
    }

    const pending = await this.invites
      .createQueryBuilder('invite')
      .where('LOWER(invite.email) = :email', { email })
      .andWhere('invite.status = :status', { status: 'PENDING' })
      .andWhere('invite.deleted_at IS NULL')
      .getOne();

    const invite = pending ?? this.invites.create({
      propertyId: actor.propertyId,
      email,
      invitedBy: actor.id ?? null,
    });
    invite.propertyId = actor.propertyId;
    invite.email = email;
    invite.firstName = dto.firstName.trim();
    invite.lastName = dto.lastName.trim();
    invite.role = dto.role;
    invite.status = 'PENDING';
    invite.invitedBy = actor.id ?? invite.invitedBy;
    const saved = await this.invites.save(invite);

    const sent = await this.supabase?.inviteUser(email, redirectTo);
    if (!sent || 'error' in sent) {
      throw new UnprocessableEntityException({
        message: sent && 'error' in sent ? sent.error : 'The invite mail could not be sent.',
        errors: [],
      });
    }

    saved.supabaseUserId = sent.id;
    await this.invites.save(saved);

    const user = existingUser ?? this.users.create({ email });
    user.email = email;
    user.firstName = saved.firstName;
    user.lastName = saved.lastName;
    user.role = saved.role;
    user.status = UserStatus.PENDING_VERIFICATION;
    user.propertyId = actor.propertyId;
    user.password = null;
    user.supabaseUserId = sent.id;
    user.supabasePasswordSynced = false;
    user.deletedAt = null;
    const staff = await this.users.save(user);
    saved.userId = staff.id;
    await this.invites.save(saved);

    this.logger.audit('STAFF_INVITE_SENT', actor.id ?? 'system', {
      inviteId: saved.id,
      userId: staff.id,
      role: saved.role,
    });
    return { ...this.desk(), invite: this.publicInvite(saved) };
  }

  async pendingForEmail(email: string) {
    const invite = await this.findPending(email);
    if (!invite) return { pending: false as const };
    return {
      pending: true as const,
      email: invite.email,
      firstName: invite.firstName,
      lastName: invite.lastName,
      role: invite.role,
    };
  }

  async accept(email: string, supabaseUserId: string, password: string) {
    const invite = await this.findPending(email);
    if (!invite) {
      throw new ForbiddenException('This account does not have staff access');
    }
    const user = invite.userId
      ? await this.users.findOne({ where: { id: invite.userId } })
      : await this.users.findOne({ where: { email: invite.email } });
    if (!user || user.deletedAt || user.role === UserRole.GUEST) {
      throw new ForbiddenException('This account does not have staff access');
    }
    if (user.status !== UserStatus.PENDING_VERIFICATION && user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException('This account does not have staff access');
    }

    const taken = await this.users.findOne({ where: { supabaseUserId }, withDeleted: true });
    if (taken && taken.id !== user.id) {
      throw new ConflictException('This staff account is already linked');
    }

    user.password = await bcrypt.hash(password, 12);
    user.status = UserStatus.ACTIVE;
    user.role = invite.role;
    user.firstName = invite.firstName;
    user.lastName = invite.lastName;
    user.supabaseUserId = supabaseUserId;
    user.supabasePasswordSynced = (await this.supabase?.setPassword(supabaseUserId, password)) ?? false;
    const saved = await this.users.save(user);

    invite.status = 'ACCEPTED';
    invite.acceptedAt = new Date();
    invite.userId = saved.id;
    invite.supabaseUserId = supabaseUserId;
    await this.invites.save(invite);

    this.logger.audit('STAFF_INVITE_ACCEPTED', saved.id, {
      inviteId: invite.id,
      userId: saved.id,
      role: saved.role,
    });
    return saved;
  }

  private async findPending(email: string) {
    return this.invites
      .createQueryBuilder('invite')
      .where('LOWER(invite.email) = :email', { email: email.toLowerCase() })
      .andWhere('invite.status = :status', { status: 'PENDING' })
      .andWhere('invite.deleted_at IS NULL')
      .getOne();
  }

  private missingSender(): string[] {
    const missing: string[] = [];
    if (!this.config.get<string | null>('SUPABASE_URL')) missing.push('SUPABASE_URL');
    if (!this.config.get<string | null>('SUPABASE_PUBLISHABLE_KEY')) missing.push('SUPABASE_PUBLISHABLE_KEY');
    if (!this.config.get<string | null>('SUPABASE_SECRET_KEY')) missing.push('SUPABASE_SECRET_KEY');
    return missing;
  }

  private assertRedirect(redirectTo: string): string {
    let url: URL;
    try {
      url = new URL(redirectTo);
    } catch {
      throw new BadRequestException('Invite redirect is not allowed');
    }
    const origins = this.config.get<string[]>('CORS_ORIGINS') ?? [];
    if (!origins.includes(url.origin) || url.pathname !== '/auth/callback') {
      throw new BadRequestException('Invite redirect is not allowed');
    }
    return `${url.origin}/auth/callback`;
  }

  private publicInvite(invite: StaffInvite) {
    return {
      id: invite.id,
      email: invite.email,
      firstName: invite.firstName,
      lastName: invite.lastName,
      role: invite.role,
      status: invite.status,
      createdAt: invite.createdAt,
    };
  }

  private assertStaffRole(role: UserRole) {
    if (role === UserRole.GUEST) {
      throw new BadRequestException('Guest accounts are not staff accounts');
    }
  }

  private assertRoleGrant(role: UserRole, actor?: { role: UserRole }) {
    if (role === UserRole.SUPER_ADMIN && actor?.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('Only a super admin can grant that role');
    }
  }
}
