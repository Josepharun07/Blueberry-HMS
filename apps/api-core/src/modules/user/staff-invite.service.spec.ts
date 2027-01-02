import { BadRequestException, ConflictException, ForbiddenException, UnprocessableEntityException } from '@nestjs/common';
import { UserRole } from '../../common/enums/user-role.enum';
import { UserStatus } from '../../common/enums/user-status.enum';
import { StaffInviteService } from './staff-invite.service';

describe('StaffInviteService', () => {
  const propertyId = 'property-1';
  let users: { findOne: jest.Mock; create: jest.Mock; save: jest.Mock };
  let invites: { find: jest.Mock; create: jest.Mock; save: jest.Mock; createQueryBuilder: jest.Mock };
  let config: { get: jest.Mock };
  let supabase: { inviteUser: jest.Mock; setPassword: jest.Mock };
  let service: StaffInviteService;

  const query = {
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    getOne: jest.fn(),
  };

  beforeEach(() => {
    users = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => ({ id: 'user-1', ...value })),
    };
    invites = {
      find: jest.fn().mockResolvedValue([]),
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => ({ id: 'invite-1', createdAt: new Date(), ...value })),
      createQueryBuilder: jest.fn(() => query),
    };
    query.getOne.mockResolvedValue(null);
    config = {
      get: jest.fn((key: string) => {
        if (key === 'CORS_ORIGINS') return ['http://localhost:5173'];
        if (key === 'SUPABASE_URL') return 'https://example.supabase.co';
        if (key === 'SUPABASE_PUBLISHABLE_KEY') return 'sb_publishable_test';
        if (key === 'SUPABASE_SECRET_KEY') return 'sb_secret_test';
        return null;
      }),
    };
    supabase = {
      inviteUser: jest.fn().mockResolvedValue({ id: '11111111-1111-4111-8111-111111111111' }),
      setPassword: jest.fn().mockResolvedValue(true),
    };
    service = new StaffInviteService(
      users as never,
      invites as never,
      config as never,
      { audit: jest.fn() } as never,
      supabase as never,
    );
  });

  it('stops sending when the Auth secret is missing', async () => {
    config.get.mockImplementation((key: string) => (key === 'CORS_ORIGINS' ? ['http://localhost:5173'] : null));
    await expect(service.create({
      email: 'new.staff@example.com',
      firstName: 'Meera',
      lastName: 'Nair',
      role: UserRole.FRONT_DESK,
      redirectTo: 'http://localhost:5173/auth/callback',
    }, { id: 'owner-1', role: UserRole.OWNER, propertyId })).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(supabase.inviteUser).not.toHaveBeenCalled();
  });

  it('assigns the chosen role before the invite is accepted', async () => {
    const result = await service.create({
      email: 'New.Staff@example.com',
      firstName: 'Meera',
      lastName: 'Nair',
      role: UserRole.HOUSEKEEPING,
      redirectTo: 'http://localhost:5173/auth/callback',
    }, { id: 'owner-1', role: UserRole.OWNER, propertyId });

    expect(supabase.inviteUser).toHaveBeenCalledWith('new.staff@example.com', 'http://localhost:5173/auth/callback');
    expect(users.save).toHaveBeenCalledWith(expect.objectContaining({
      email: 'new.staff@example.com',
      role: UserRole.HOUSEKEEPING,
      status: UserStatus.PENDING_VERIFICATION,
    }));
    expect(result.invite.role).toBe(UserRole.HOUSEKEEPING);
    expect(Object.keys(result.invite).sort()).toEqual([
      'createdAt', 'email', 'firstName', 'id', 'lastName', 'role', 'status',
    ]);
  });

  it('refuses a guest role and a super admin grant from an owner', async () => {
    const input = {
      email: 'new.staff@example.com',
      firstName: 'Meera',
      lastName: 'Nair',
      redirectTo: 'http://localhost:5173/auth/callback',
    };
    await expect(service.create({ ...input, role: UserRole.GUEST }, {
      id: 'owner-1', role: UserRole.OWNER, propertyId,
    })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.create({ ...input, role: UserRole.SUPER_ADMIN }, {
      id: 'owner-1', role: UserRole.OWNER, propertyId,
    })).rejects.toBeInstanceOf(ForbiddenException);
    expect(supabase.inviteUser).not.toHaveBeenCalled();
  });

  it('refuses a redirect that is not the staff callback', async () => {
    const input = {
      email: 'new.staff@example.com',
      firstName: 'Meera',
      lastName: 'Nair',
      role: UserRole.FRONT_DESK,
    };
    await expect(service.create({ ...input, redirectTo: 'https://evil.example/auth/callback' }, {
      id: 'owner-1', role: UserRole.OWNER, propertyId,
    })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.create({ ...input, redirectTo: 'http://localhost:5173/staff/invite' }, {
      id: 'owner-1', role: UserRole.OWNER, propertyId,
    })).rejects.toBeInstanceOf(BadRequestException);
    expect(supabase.inviteUser).not.toHaveBeenCalled();
  });

  it('does not invite an email that already has an active staff account', async () => {
    users.findOne.mockResolvedValue({ id: 'existing', deletedAt: null, status: UserStatus.ACTIVE });
    await expect(service.create({
      email: 'admin@blueberryhillsmunnar.in',
      firstName: 'Arun',
      lastName: 'Joseph',
      role: UserRole.MANAGER,
      redirectTo: 'http://localhost:5173/auth/callback',
    }, { id: 'owner-1', role: UserRole.OWNER, propertyId })).rejects.toBeInstanceOf(ConflictException);
    expect(supabase.inviteUser).not.toHaveBeenCalled();
  });

  it('keeps the invited role when the person accepts', async () => {
    query.getOne.mockResolvedValue({
      id: 'invite-1',
      email: 'new.staff@example.com',
      firstName: 'Meera',
      lastName: 'Nair',
      role: UserRole.HOUSEKEEPING,
      userId: 'user-1',
      status: 'PENDING',
    });
    users.findOne.mockImplementation(async (queryArgs: { where: { id?: string; supabaseUserId?: string } }) => {
      if (queryArgs.where.id === 'user-1') {
        return {
          id: 'user-1',
          email: 'new.staff@example.com',
          role: UserRole.MANAGER,
          status: UserStatus.PENDING_VERIFICATION,
          deletedAt: null,
        };
      }
      return null;
    });
    const saved = await service.accept('New.Staff@example.com', '22222222-2222-4222-8222-222222222222', 'Desk-pass-12');
    expect(saved.role).toBe(UserRole.HOUSEKEEPING);
    expect(saved.status).toBe(UserStatus.ACTIVE);
    expect(saved.password).toEqual(expect.any(String));
    expect(saved.password).not.toBe('Desk-pass-12');
  });

  it('refuses an accept when there is no pending invite', async () => {
    await expect(service.accept('missing@example.com', '22222222-2222-4222-8222-222222222222', 'Desk-pass-12'))
      .rejects.toBeInstanceOf(ForbiddenException);
  });
});
