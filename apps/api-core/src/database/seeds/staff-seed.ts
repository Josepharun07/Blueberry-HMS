import * as bcrypt from 'bcryptjs';
import type { DataSource } from 'typeorm';
import { z } from 'zod';
import { User } from '../../modules/user/entities/user.entity';
import { Property } from '../../modules/property/entities/property.entity';
import { UserRole } from '../../common/enums/user-role.enum';
import { UserStatus } from '../../common/enums/user-status.enum';

type Env = Record<string, string | undefined>;

export interface StaffSeedAccount {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  role: UserRole;
}

interface StaffSeedLogger {
  log(message: string, context?: string): void;
  warn(message: string, context?: string): void;
}

/** Messages name variables only, never their values. */
export class StaffSeedConfigError extends Error {}

export const STAFF_SEED_ACCOUNTS = [
  { prefix: 'SEED_ADMIN', role: UserRole.SUPER_ADMIN, email: 'admin@blueberryhillsmunnar.in', firstName: 'Arun', lastName: 'Joseph' },
  { prefix: 'SEED_DESK', role: UserRole.FRONT_DESK, email: 'concierge@blueberryhillsmunnar.in', firstName: 'Meera', lastName: 'Nair' },
  { prefix: 'SEED_MANAGER', role: UserRole.MANAGER, email: 'manager@blueberryhillsmunnar.in', firstName: 'Sara', lastName: 'Thomas' },
  { prefix: 'SEED_HOUSEKEEPING', role: UserRole.HOUSEKEEPING, email: 'housekeeping@blueberryhillsmunnar.in', firstName: 'Anil', lastName: 'Kumar' },
] as const;

const emailSchema = z.string().email().max(100);

function read(env: Env, name: string): string {
  return env[name]?.trim() ?? '';
}

export function seedEmail(env: Env, name: string, fallback?: string): string {
  const value = (read(env, name) || fallback || '').toLowerCase();
  if (!value) throw new StaffSeedConfigError(`Missing required environment variable ${name}`);
  if (!emailSchema.safeParse(value).success) throw new StaffSeedConfigError(`${name} must be an email address`);
  return value;
}

export function seedPassword(env: Env, name: string): string {
  const value = read(env, name);
  if (!value) throw new StaffSeedConfigError(`Missing required environment variable ${name}`);
  if (value.length < 12) throw new StaffSeedConfigError(`${name} must be at least 12 characters`);
  if (Buffer.byteLength(value) > 72) throw new StaffSeedConfigError(`${name} must be at most 72 bytes`);
  return value;
}

export function staffSeedAccount(
  env: Env,
  account: (typeof STAFF_SEED_ACCOUNTS)[number],
  options: { defaultEmail?: boolean } = {},
): StaffSeedAccount {
  const isAdmin = account.role === UserRole.SUPER_ADMIN;
  return {
    email: seedEmail(env, `${account.prefix}_EMAIL`, options.defaultEmail ? account.email : undefined),
    password: seedPassword(env, `${account.prefix}_PASSWORD`),
    firstName: (isAdmin && read(env, 'SEED_ADMIN_FIRST_NAME')) || account.firstName,
    lastName: (isAdmin && read(env, 'SEED_ADMIN_LAST_NAME')) || account.lastName,
    role: account.role,
  };
}

/** Reads each configured email and password pair. A pair with neither value is skipped. */
export function readStaffSeedAccounts(env: Env): StaffSeedAccount[] {
  const accounts = STAFF_SEED_ACCOUNTS
    .filter((account) => read(env, `${account.prefix}_EMAIL`) || read(env, `${account.prefix}_PASSWORD`))
    .map((account) => staffSeedAccount(env, account));
  assertUniqueEmails(accounts);
  return accounts;
}

/**
 * Production seeding creates only the super admin. Email and password must come
 * from the environment. Other staff seed variables and coded emails are ignored.
 */
export function readAdminSeedAccount(env: Env): StaffSeedAccount {
  const admin = STAFF_SEED_ACCOUNTS[0];
  return {
    email: seedEmail(env, 'SEED_ADMIN_EMAIL'),
    password: seedPassword(env, 'SEED_ADMIN_PASSWORD'),
    firstName: read(env, 'SEED_ADMIN_FIRST_NAME') || admin.firstName,
    lastName: read(env, 'SEED_ADMIN_LAST_NAME') || admin.lastName,
    role: UserRole.SUPER_ADMIN,
  };
}

export function assertUniqueEmails(accounts: StaffSeedAccount[]): void {
  if (new Set(accounts.map((account) => account.email)).size !== accounts.length) {
    throw new StaffSeedConfigError('Each staff seed email must be different');
  }
}

/**
 * Creates staff accounts that do not exist yet. An existing account, including a
 * removed one, is left exactly as it is.
 */
export async function createMissingStaff(
  dataSource: DataSource,
  propertyId: string,
  accounts: StaffSeedAccount[],
): Promise<UserRole[]> {
  if (accounts.length === 0) return [];
  const users = dataSource.getRepository(User);
  const existing = await users
    .createQueryBuilder('user')
    .withDeleted()
    .select(['user.id', 'user.email'])
    .where('LOWER(user.email) IN (:...emails)', { emails: accounts.map((account) => account.email) })
    .getMany();
  const taken = new Set(existing.map((user) => user.email.toLowerCase()));

  const created: UserRole[] = [];
  for (const account of accounts) {
    if (taken.has(account.email)) continue;
    const result = await users
      .createQueryBuilder()
      .insert()
      .into(User)
      .values({
        email: account.email,
        password: await bcrypt.hash(account.password, 12),
        firstName: account.firstName,
        lastName: account.lastName,
        role: account.role,
        status: UserStatus.ACTIVE,
        propertyId,
      })
      .orIgnore()
      .returning(['id'])
      .execute();
    if (Array.isArray(result.raw) && result.raw.length > 0) created.push(account.role);
  }
  return created;
}

/** Admin-only seeding for production. It never creates a property or demo data. */
export async function seedProductionStaff(dataSource: DataSource, env: Env): Promise<UserRole[]> {
  const accounts = [readAdminSeedAccount(env)];
  const property = await dataSource.getRepository(Property).findOne({
    where: { isActive: true },
    order: { createdAt: 'ASC' },
  });
  if (!property) throw new StaffSeedConfigError('No active property exists for staff seeding');
  return createMissingStaff(dataSource, property.id, accounts);
}

/** Runs on Vercel production cold starts. Failures are logged and never stop the API. */
export async function seedStaffOnVercel(
  dataSource: DataSource,
  logger: StaffSeedLogger,
  env: Env = process.env,
): Promise<void> {
  if (env.VERCEL_ENV !== 'production') return;
  try {
    for (const role of await seedProductionStaff(dataSource, env)) {
      logger.log(`Staff account created for ${role}`, 'StaffSeed');
    }
  } catch (error) {
    const reason = error instanceof StaffSeedConfigError ? error.message : 'database error';
    logger.warn(`Staff seeding skipped: ${reason}`, 'StaffSeed');
  }
}
