import { randomUUID } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import type { DataSource } from 'typeorm';
import { UserRole } from '../../common/enums/user-role.enum';
import { UserStatus } from '../../common/enums/user-status.enum';
import { Property } from '../../modules/property/entities/property.entity';
import { User } from '../../modules/user/entities/user.entity';
import {
  STAFF_SEED_ACCOUNTS,
  readAdminSeedAccount,
  readStaffSeedAccounts,
  seedProductionStaff,
  seedStaffOnVercel,
  staffSeedAccount,
} from './staff-seed';

function seedEnv(): Record<string, string> {
  const env: Record<string, string> = { VERCEL_ENV: 'production' };
  for (const account of STAFF_SEED_ACCOUNTS) {
    env[`${account.prefix}_EMAIL`] = account.email;
    env[`${account.prefix}_PASSWORD`] = `Test-${randomUUID()}`;
  }
  return env;
}

function fakeDatabase(existing: string[] = [], property: { id: string } | null = { id: 'property-1' }) {
  const inserted: Array<Record<string, unknown>> = [];
  const select = {
    withDeleted: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    getMany: jest.fn(async () => existing.map((email) => ({ email }))),
    insert: jest.fn(() => {
      let row: Record<string, unknown> = {};
      const insert = {
        into: () => insert,
        values: (value: Record<string, unknown>) => {
          row = value;
          return insert;
        },
        orIgnore: () => insert,
        returning: () => insert,
        execute: async () => {
          inserted.push(row);
          return { raw: [{ id: randomUUID() }] };
        },
      };
      return insert;
    }),
  };
  const repositories = new Map<unknown, unknown>([
    [User, { createQueryBuilder: () => select }],
    [Property, { findOne: async () => property }],
  ]);
  const dataSource = { getRepository: jest.fn((entity: unknown) => repositories.get(entity)) };
  return { dataSource: dataSource as unknown as DataSource, inserted, select, getRepository: dataSource.getRepository };
}

const logger = () => ({ log: jest.fn(), warn: jest.fn() });

describe('staff seed', () => {
  it('reads the four local staff email and password pairs', () => {
    const env = seedEnv();
    env.SEED_DESK_EMAIL = '  Desk@Example.com ';
    const accounts = readStaffSeedAccounts(env);
    expect(accounts.map((account) => account.role)).toEqual([
      UserRole.SUPER_ADMIN, UserRole.FRONT_DESK, UserRole.MANAGER, UserRole.HOUSEKEEPING,
    ]);
    expect(accounts[1]).toMatchObject({ email: 'desk@example.com', password: env.SEED_DESK_PASSWORD });
    expect(readStaffSeedAccounts({})).toEqual([]);
  });

  it('reads only the admin credentials for production', () => {
    const env = seedEnv();
    env.SEED_ADMIN_EMAIL = '  Admin@Example.com ';
    const account = readAdminSeedAccount(env);
    expect(account).toMatchObject({
      email: 'admin@example.com',
      password: env.SEED_ADMIN_PASSWORD,
      role: UserRole.SUPER_ADMIN,
    });
    expect(() => readAdminSeedAccount({ SEED_DESK_EMAIL: env.SEED_DESK_EMAIL, SEED_DESK_PASSWORD: env.SEED_DESK_PASSWORD })).toThrow('SEED_ADMIN_EMAIL');
    expect(() => readAdminSeedAccount({ SEED_ADMIN_EMAIL: 'admin@example.com' })).toThrow('SEED_ADMIN_PASSWORD');
    expect(() => readAdminSeedAccount({ SEED_ADMIN_PASSWORD: env.SEED_ADMIN_PASSWORD })).toThrow('SEED_ADMIN_EMAIL');
  });

  it('uses the default local email only when asked', () => {
    const desk = STAFF_SEED_ACCOUNTS[1];
    const env = { SEED_DESK_PASSWORD: `Test-${randomUUID()}` };
    expect(staffSeedAccount(env, desk, { defaultEmail: true }).email).toBe(desk.email);
    expect(() => readStaffSeedAccounts(env)).toThrow('SEED_DESK_EMAIL');
  });

  it('rejects invalid configuration without echoing values', () => {
    const short = { SEED_MANAGER_EMAIL: 'manager@example.com', SEED_MANAGER_PASSWORD: 'short' };
    expect(() => readStaffSeedAccounts(short)).toThrow('SEED_MANAGER_PASSWORD must be at least 12 characters');
    const long = { ...short, SEED_MANAGER_PASSWORD: 'x'.repeat(73) };
    expect(() => readStaffSeedAccounts(long)).toThrow('at most 72 bytes');
    expect(() => readStaffSeedAccounts({ SEED_MANAGER_EMAIL: 'manager@example.com' })).toThrow('SEED_MANAGER_PASSWORD');
    expect(() => readStaffSeedAccounts({ ...short, SEED_MANAGER_EMAIL: 'nope' })).toThrow('must be an email address');
    const env = seedEnv();
    env.SEED_DESK_EMAIL = env.SEED_ADMIN_EMAIL;
    expect(() => readStaffSeedAccounts(env)).toThrow('must be different');
    expect(() => readAdminSeedAccount({ SEED_ADMIN_EMAIL: 'admin@example.com', SEED_ADMIN_PASSWORD: 'short' })).toThrow('SEED_ADMIN_PASSWORD must be at least 12 characters');
    expect(() => readAdminSeedAccount({ ...env, SEED_ADMIN_EMAIL: 'nope' })).toThrow('must be an email address');
  });

  it('hashes a new admin password and ignores the other staff seed variables', async () => {
    const env = seedEnv();
    const db = fakeDatabase();
    await expect(seedProductionStaff(db.dataSource, env)).resolves.toEqual([UserRole.SUPER_ADMIN]);
    expect(db.select.withDeleted).toHaveBeenCalled();
    expect(db.inserted).toHaveLength(1);
    const [row] = db.inserted;
    expect(row).toMatchObject({
      email: 'admin@blueberryhillsmunnar.in',
      role: UserRole.SUPER_ADMIN,
      status: UserStatus.ACTIVE,
      propertyId: 'property-1',
    });
    expect(String(row.password)).toMatch(/^\$2b\$12\$/);
    await expect(bcrypt.compare(env.SEED_ADMIN_PASSWORD, String(row.password))).resolves.toBe(true);
    expect(new Set(db.getRepository.mock.calls.map(([entity]) => entity))).toEqual(new Set([User, Property]));
  });

  it('leaves an existing admin account alone', async () => {
    const env = seedEnv();
    const db = fakeDatabase(['ADMIN@blueberryhillsmunnar.in']);
    await expect(seedProductionStaff(db.dataSource, env)).resolves.toEqual([]);
    expect(db.inserted).toHaveLength(0);
  });

  it('runs only on Vercel production', async () => {
    const db = fakeDatabase(['admin@blueberryhillsmunnar.in']);
    await seedStaffOnVercel(db.dataSource, logger(), { ...seedEnv(), VERCEL_ENV: 'preview' });
    expect(db.getRepository).not.toHaveBeenCalled();
    await seedStaffOnVercel(db.dataSource, logger(), seedEnv());
    expect(db.getRepository).toHaveBeenCalled();
    expect(db.inserted).toHaveLength(0);
  });

  it('logs created roles and swallows failures', async () => {
    const env = seedEnv();
    const created = logger();
    const db = fakeDatabase();
    await seedStaffOnVercel(db.dataSource, created, env);
    expect(created.log).toHaveBeenCalledWith('Staff account created for SUPER_ADMIN', 'StaffSeed');

    const missing = logger();
    await seedStaffOnVercel(fakeDatabase([], null).dataSource, missing, env);
    expect(missing.warn).toHaveBeenCalledWith(expect.stringContaining('No active property'), 'StaffSeed');

    const broken = logger();
    const failing = { getRepository: () => { throw new Error(env.SEED_ADMIN_PASSWORD); } } as unknown as DataSource;
    await seedStaffOnVercel(failing, broken, env);
    expect(broken.warn).toHaveBeenCalledWith('Staff seeding skipped: database error', 'StaffSeed');
  });
});
