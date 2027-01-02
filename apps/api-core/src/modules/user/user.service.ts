import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, Optional, UnauthorizedException } from '@nestjs/common';
import { SupabaseAuthService } from '../../common/supabase/supabase-auth.service';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { User } from './entities/user.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateOwnUserDto } from './dto/update-own-user.dto';
import { UserRole } from '../../common/enums/user-role.enum';
import { UserStatus } from '../../common/enums/user-status.enum';
import { RedisService } from '../../common/redis/redis.service';
import { CustomLoggerService } from '../../common/logging/logger.service';
import { assertPropertyScope } from '../../common/authz/property-scope';

@Injectable()
export class UserService {
  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
    private readonly redis: RedisService,
    private readonly logger: CustomLoggerService,
    @Optional() private readonly supabase?: SupabaseAuthService,
  ) {}

  async create(
    createUserDto: CreateUserDto,
    actor?: { id?: string; role: UserRole; propertyId?: string },
  ): Promise<User> {
    this.assertStaffRole(createUserDto.role);
    this.assertRoleGrant(createUserDto.role, actor);

    const existingUser = await this.userRepository.findOne({
      where: { email: createUserDto.email },
      withDeleted: true,
    });

    if (existingUser && !existingUser.deletedAt) {
      throw new ConflictException('Email already registered');
    }

    const password = await bcrypt.hash(createUserDto.password, 12);
    const user = this.userRepository.create({
      ...createUserDto,
      password,
      propertyId: actor?.propertyId ?? null,
    });
    const saved = await this.userRepository.save(user);
    if (this.supabase?.canAdmin && saved.role !== UserRole.GUEST) {
      const supabaseId = await this.supabase
        .createConfirmedUser(saved.email, createUserDto.password)
        .catch(() => null);
      if (supabaseId) {
        await this.userRepository.update(saved.id, { supabaseUserId: supabaseId, supabasePasswordSynced: true });
      }
    }
    this.logger.audit('STAFF_ACCOUNT_CREATED', actor?.id ?? 'system', {
      userId: saved.id,
      role: saved.role,
    });
    return saved;
  }

  async findAll(propertyId: string): Promise<User[]> {
    return await this.userRepository.find({
      where: { propertyId },
      order: { createdAt: 'DESC' },
    });
  }

  async findByRole(role: UserRole, propertyId: string): Promise<User[]> {
    return await this.userRepository.find({
      where: { role, status: UserStatus.ACTIVE, propertyId },
      order: { firstName: 'ASC' },
    });
  }

  async findAuthUser(id: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: { id },
      select: ['id', 'email', 'firstName', 'lastName', 'role', 'status', 'canEditDiningTables'],
    });
  }

  async findOne(id: string): Promise<User> {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException(`User with ID "${id}" not found`);
    }
    return user;
  }

  async findOneInProperty(id: string, propertyId: string): Promise<User> {
    const user = await this.findOne(id);
    assertPropertyScope(user.propertyId, propertyId);
    return user;
  }

  async findSelf(id: string, propertyId: string): Promise<User> {
    return this.findOneInProperty(id, propertyId);
  }

  async updateSelf(
    id: string,
    dto: UpdateOwnUserDto,
    actor: { id?: string; role: UserRole; propertyId?: string },
  ): Promise<User> {
    if (!actor.id || actor.id !== id) {
      throw new ForbiddenException('Staff can edit only their own details');
    }
    const user = await this.findOneInProperty(id, actor.propertyId ?? '');
    if (dto.password) {
      if (!dto.currentPassword) {
        throw new BadRequestException('Current password is required to set a new password');
      }
      const stored = await this.userRepository.findOne({
        where: { id },
        select: ['id', 'password'],
      });
      if (!stored?.password || !(await bcrypt.compare(dto.currentPassword, stored.password))) {
        throw new UnauthorizedException('Current password is not correct');
      }
    }
    return this.update(id, {
      firstName: dto.firstName,
      lastName: dto.lastName,
      phoneNumber: dto.phoneNumber,
      password: dto.password,
    }, actor);
  }

  async findByEmail(email: string): Promise<User | null> {
    return await this.userRepository.findOne({ 
      where: { email },
      select: [
        'id', 
        'email', 
        'password', 
        'firstName', 
        'lastName', 
        'role', 
        'status',
        'keycloakId',
        'phoneNumber',
        'profilePicture',
        'preferences',
        'lastLoginAt',
        'lastLoginIp',
        'createdAt',
        'updatedAt',
        'deletedAt'
      ]
    });
  }

  async update(
    id: string,
    updateUserDto: UpdateUserDto,
    actor?: { id?: string; role: UserRole; propertyId?: string },
  ): Promise<User> {
    const user = actor?.propertyId
      ? await this.findOneInProperty(id, actor.propertyId)
      : await this.findOne(id);
    const previousRole = user.role;

    this.assertCanEditAccount(user, actor);
    if (updateUserDto.role) {
      this.assertStaffRole(updateUserDto.role);
      this.assertRoleGrant(updateUserDto.role, actor);
    }

    if (updateUserDto.email && updateUserDto.email !== user.email) {
      const existingUser = await this.findByEmail(updateUserDto.email);
      if (existingUser && existingUser.id !== user.id) {
        throw new ConflictException('Email already in use');
      }
    }

    const next = Object.fromEntries(
      Object.entries(updateUserDto).filter(([, value]) => value !== undefined),
    ) as UpdateUserDto;
    if (next.password) {
      next.password = await bcrypt.hash(next.password, 12);
    }

    const emailChanged = !!next.email && next.email !== user.email;
    Object.assign(user, next);
    await this.syncSupabaseLink(user, emailChanged, updateUserDto.password);
    const saved = await this.userRepository.save(user);
    if (updateUserDto.role || updateUserDto.password || updateUserDto.status) {
      await this.revokeSessions(saved.id);
    }
    if (updateUserDto.role && updateUserDto.role !== previousRole) {
      this.logger.audit('STAFF_ROLE_CHANGED', actor?.id ?? 'system', {
        userId: saved.id,
        fromRole: previousRole,
        toRole: saved.role,
      });
    }
    return saved;
  }

  async remove(id: string, actorId?: string, propertyId?: string, actorRole?: UserRole): Promise<void> {
    const user = propertyId ? await this.findOneInProperty(id, propertyId) : await this.findOne(id);
    if (actorId && actorId === id) {
      throw new ForbiddenException('You cannot remove your own account');
    }
    this.assertCanEditAccount(user, actorRole ? { role: actorRole } : undefined);
    if (user.role === UserRole.SUPER_ADMIN) {
      const remaining = await this.userRepository.count({
        where: { role: UserRole.SUPER_ADMIN, propertyId: user.propertyId ?? undefined },
      });
      if (remaining <= 1) {
        throw new ForbiddenException('The last super admin account cannot be removed');
      }
    }
    if (user.supabaseUserId) {
      await this.userRepository.update(user.id, { supabaseUserId: null, supabasePasswordSynced: false });
      user.supabaseUserId = null;
      user.supabasePasswordSynced = false;
    }
    await this.userRepository.softRemove(user);
    await this.revokeSessions(id);
    this.logger.audit('STAFF_ACCOUNT_REMOVED', actorId ?? 'system', { userId: id });
  }

  private async syncSupabaseLink(user: User, emailChanged: boolean, password?: string) {
    if (!user.supabaseUserId) return;
    if (emailChanged) {
      user.supabaseUserId = null;
      user.supabasePasswordSynced = false;
    } else if (password) {
      user.supabasePasswordSynced = (await this.supabase?.setPassword(user.supabaseUserId, password)) ?? false;
    }
  }

  private async revokeSessions(userId: string): Promise<void> {
    const sids = await this.redis.client.smembers(`staff:user:${userId}`);
    for (const sid of sids) {
      const raw = await this.redis.client.get(`staff:sid:${sid}`);
      await this.redis.client.del(`staff:sid:${sid}`);
      if (raw) {
        const session = JSON.parse(raw) as { refreshHash?: string };
        if (session.refreshHash) {
          await this.redis.client.del(`staff:refresh:${session.refreshHash}`);
        }
      }
    }
    await this.redis.client.del(`staff:user:${userId}`);
  }

  async updateLastLogin(userId: string, ipAddress: string | null): Promise<void> {
    await this.userRepository.update(userId, {
      lastLoginAt: new Date(),
      lastLoginIp: ipAddress,
    });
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

  private assertCanEditAccount(user: User, actor?: { role: UserRole }) {
    if (user.role === UserRole.SUPER_ADMIN && actor?.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('Only a super admin can change a super admin account');
    }
  }
}
