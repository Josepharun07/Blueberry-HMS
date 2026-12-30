import { randomUUID } from 'node:crypto';
import * as path from 'node:path';
import * as dotenv from 'dotenv';
import * as bcrypt from 'bcryptjs';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { AppModule } from '../../src/app.module';
import { seedProductionStaff } from '../../src/database/seeds/staff-seed';
import { UserRole } from '../../src/common/enums/user-role.enum';

dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });

const run = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

run('production staff seeding', () => {
  let app: INestApplication;
  let ds: DataSource;
  const tag = randomUUID().slice(0, 8);
  const env = {
    SEED_ADMIN_EMAIL: `seed-admin-${tag}@example.com`,
    SEED_ADMIN_PASSWORD: `Integration-${randomUUID()}`,
    SEED_DESK_EMAIL: `seed-desk-${tag}@example.com`,
    SEED_DESK_PASSWORD: `Integration-${randomUUID()}`,
  };
  const emails = [env.SEED_ADMIN_EMAIL, env.SEED_DESK_EMAIL];
  const rows = () => ds.query(
    'select email, password, role, status, property_id, deleted_at from users where email = any($1) order by email',
    [emails],
  ) as Promise<Array<Record<string, string | null>>>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useLogger(false);
    await app.init();
    ds = app.get(DataSource);
  });

  afterAll(async () => {
    await ds?.query('delete from users where email = any($1)', [emails]);
    await app?.close();
  });

  it('creates missing staff once and never rewrites them', async () => {
    const [roomsBefore] = await ds.query('select count(*)::int as n from rooms');
    const results = await Promise.all([seedProductionStaff(ds, env), seedProductionStaff(ds, env)]);
    const created = results.flat();
    expect(created).toHaveLength(2);
    expect(created).toEqual(expect.arrayContaining([UserRole.FRONT_DESK, UserRole.SUPER_ADMIN]));

    const first = await rows();
    expect(first).toHaveLength(2);
    expect(first[0]).toMatchObject({ role: UserRole.SUPER_ADMIN, status: 'ACTIVE' });
    expect(first[0].property_id).toBeTruthy();
    await expect(bcrypt.compare(env.SEED_ADMIN_PASSWORD, String(first[0].password))).resolves.toBe(true);

    await ds.query('update users set deleted_at = now() where email = $1', [env.SEED_DESK_EMAIL]);
    const changed = { ...env, SEED_ADMIN_PASSWORD: `Other-${randomUUID()}`, SEED_DESK_PASSWORD: `Other-${randomUUID()}` };
    await expect(seedProductionStaff(ds, changed)).resolves.toEqual([]);
    const second = await rows();
    expect(second.map((row) => row.password)).toEqual(first.map((row) => row.password));
    expect(second[1].deleted_at).toBeTruthy();

    const [roomsAfter] = await ds.query('select count(*)::int as n from rooms');
    expect(roomsAfter.n).toBe(roomsBefore.n);
  });
});
