import { createServer, type IncomingMessage, type Server } from 'node:http';
import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as bcrypt from 'bcryptjs';
import { DataSource } from 'typeorm';

const run = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

run('guest accounts, staff Supabase sign-in, and website CMS', () => {
  let app: INestApplication;
  let auth: Server;
  let issuer = '';
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const users = new Map<string, { id: string; email: string; password: string; email_confirmed_at: string }>();
  const tag = randomUUID().slice(0, 8);
  const staffEmail = `staff-${tag}@example.com`;
  const staffPassword = `Integration-${randomUUID()}`;
  let roomId = '';

  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const tokenFor = (user: { id: string; email: string }, meta: Record<string, unknown> = {}) => {
    const body = `${encode({ alg: 'ES256', kid: 'test' })}.${encode({
      iss: `${issuer}/auth/v1`, sub: user.id, aud: 'authenticated', role: 'authenticated',
      exp: Math.floor(Date.now() / 1000) + 600, email: user.email, app_metadata: { provider: 'google' }, user_metadata: meta,
    })}`;
    return `${body}.${sign('sha256', Buffer.from(body), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
  };
  const addUser = (email: string, password: string = randomUUID()) => {
    const user = { id: randomUUID(), email, password, email_confirmed_at: new Date().toISOString() };
    users.set(email, user);
    return user;
  };
  const api = () => request(app.getHttpServer());
  const as = (user: { id: string; email: string }) => ({ Authorization: `Bearer ${tokenFor(user)}` });
  const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

  beforeAll(async () => {
    const findById = (id: string) => [...users.values()].find((item) => item.id === id);
    const routes: Array<[string, (body: Record<string, string>, req: IncomingMessage) => [number, unknown?]]> = [
      ['jwks.json', () => [200, { keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'test', alg: 'ES256' }] }]],
      ['/settings', () => [200, { external: { email: true, google: true } }]],
      ['/token', (body) => {
        const user = users.get(body.email);
        return user?.password === body.password ? [200, { access_token: tokenFor(user), user }] : [400];
      }],
      ['/user', (_body, req) => {
        const claims = JSON.parse(Buffer.from(String(req.headers.authorization).split('.')[1], 'base64url').toString());
        const user = findById(claims.sub);
        return user ? [200, user] : [401];
      }],
      ['/admin/users', (body) => (users.has(body.email) ? [422] : [200, addUser(body.email, body.password)])],
    ];
    const updateUser = (id: string, body: Record<string, string>): [number, unknown?] => {
      const user = findById(id);
      if (!user) return [404];
      user.password = body.password;
      return [200, user];
    };
    auth = createServer(async (req, res) => {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      const body = raw ? JSON.parse(raw) : {};
      const path = (req.url ?? '').split('?')[0];
      const route = routes.find(([suffix]) => path.endsWith(suffix));
      let result: [number, unknown?] = [200];
      if (route) result = route[1](body, req);
      else if (path.includes('/admin/users/')) result = updateUser(path.split('/').pop() ?? '', body);
      res.writeHead(result[0], { 'content-type': 'application/json' });
      res.end(JSON.stringify(result[1] ?? {}));
    });
    await new Promise<void>((resolve) => auth.listen(0, '127.0.0.1', resolve));
    issuer = `http://127.0.0.1:${(auth.address() as AddressInfo).port}`;
    process.env.SUPABASE_URL = issuer;
    process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test';
    process.env.SUPABASE_SECRET_KEY = 'sb_secret_test';
    process.env.SUPABASE_JWKS_URL = `${issuer}/auth/v1/.well-known/jwks.json`;

    // Loaded late so env validation sees the test auth server.
    const { createApplication } = require('../../src/main') as typeof import('../../src/main');
    app = await createApplication();
    app.useLogger(false);
    const ds = app.get(DataSource);
    const [property] = await ds.query('select id from properties where is_active order by created_at limit 1');
    await ds.query(
      `insert into users (email, password, first_name, last_name, role, status, property_id) values ($1, $2, 'Test', 'Manager', 'MANAGER', 'ACTIVE', $3)`,
      [staffEmail, await bcrypt.hash(staffPassword, 4), property.id],
    );
    const availability = await api().post('/api/v1/public/availability').send({ checkInDate: day(200), checkOutDate: day(202), guests: 1 });
    roomId = availability.body.rooms[0].roomId;
  });

  afterAll(async () => {
    await app?.close();
    auth?.close();
  });

  it('keeps guest bookings private to their owner', async () => {
    const owner = addUser(`owner-${tag}@example.com`);
    const other = addUser(`other-${tag}@example.com`);
    await api().get('/api/v1/account/bookings').expect(401);

    const key = randomUUID();
    const input = { roomId, checkInDate: day(200), checkOutDate: day(202), numberOfGuests: 1, firstName: 'Asha', lastName: 'Menon', phone: '9876543210' };
    const created = await api().post('/api/v1/account/bookings').set(as(owner)).set('Idempotency-Key', key).send(input).expect(201);
    expect(created.body.status).toBe('PENDING');
    const ref = created.body.confirmationNumber;

    const replay = await api().post('/api/v1/account/bookings').set(as(owner)).set('Idempotency-Key', key).send(input).expect(201);
    expect(replay.body.confirmationNumber).toBe(ref);
    await api().post('/api/v1/account/bookings').set(as(other)).set('Idempotency-Key', key).send(input).expect(409);

    expect((await api().get('/api/v1/account/bookings').set(as(other)).expect(200)).body).toEqual([]);
    await api().get(`/api/v1/account/bookings/${ref}`).set(as(other)).expect(404);
    await api().patch(`/api/v1/account/bookings/${ref}`).set(as(other)).send({ specialRequests: 'x' }).expect(404);
    await api().post(`/api/v1/account/bookings/${ref}/cancel`).set(as(other)).send({}).expect(404);
    await api().patch(`/api/v1/account/bookings/${ref}`).set(as(owner)).send({ discountBasisPoints: 500 }).expect(400);

    const changed = await api().patch(`/api/v1/account/bookings/${ref}`).set(as(owner))
      .send({ checkOutDate: day(203), specialRequests: 'Late arrival' }).expect(200);
    expect(changed.body.numberOfNights).toBe(3);
    expect(changed.body.specialRequests).toBe('Late arrival');

    const cancelled = await api().post(`/api/v1/account/bookings/${ref}/cancel`).set(as(owner)).send({}).expect(201);
    expect(cancelled.body.status).toBe('CANCELLED');
    await api().patch(`/api/v1/account/bookings/${ref}`).set(as(owner)).send({ specialRequests: 'again' }).expect(409);
  });

  it('never turns a guest sign-in into staff access', async () => {
    const guest = addUser(`guest-${tag}@example.com`);
    const token = tokenFor(guest, { role: 'SUPER_ADMIN' });
    await api().post('/api/v1/auth/supabase').set('Authorization', `Bearer ${token}`).send({}).expect(403);
    await api().get('/api/v1/site').set('Authorization', `Bearer ${token}`).expect(401);
  });

  it('links a staff member only after the staff password is proven', async () => {
    const socialPassword = randomUUID();
    const social = addUser(staffEmail, socialPassword);
    await api().post('/api/v1/auth/supabase').set(as(social)).send({}).expect(409);
    await api().post('/api/v1/auth/supabase').set(as(social)).send({ staffPassword: randomUUID() }).expect(401);
    const linked = await api().post('/api/v1/auth/supabase').set(as(social)).send({ staffPassword }).expect(201);
    expect(linked.body.user.role).toBe('MANAGER');
    await api().post('/api/v1/auth/supabase').set(as(social)).send({}).expect(201);
    await api().post('/api/v1/auth/login').send({ email: staffEmail, password: staffPassword }).expect(201);
    await api().post('/api/v1/auth/login').send({ email: staffEmail, password: socialPassword }).expect(401);
  });

  it('publishes and restores website revisions', async () => {
    const agent = request.agent(app.getHttpServer());
    const login = await agent.post('/api/v1/auth/login').send({ email: staffEmail, password: staffPassword }).expect(201);
    const csrf = { 'x-csrf-token': login.body.csrfToken };
    const start = (await agent.get('/api/v1/site').expect(200)).body;
    const saved = (await agent.put('/api/v1/site').set(csrf).set('x-draft-version', String(start.draftVersion))
      .send({ ...start.draft, announcement: 'Monsoon offer', faqs: [{ title: 'Parking?', body: 'Yes.' }] }).expect(200)).body;
    await agent.put('/api/v1/site').set(csrf).set('x-draft-version', String(start.draftVersion)).send(start.draft).expect(409);
    const published = (await agent.post('/api/v1/site/publish').set(csrf).send({ note: 'First', draftVersion: saved.draftVersion }).expect(201)).body;
    expect((await api().get('/api/v1/public/site').expect(200)).body.announcement).toBe('Monsoon offer');
    await agent.put('/api/v1/site').set(csrf).send({ ...published.draft, announcement: '' }).expect(200);
    const restored = (await agent.post(`/api/v1/site/revisions/${published.publishedVersion}/restore`).set(csrf).expect(201)).body;
    expect(restored.draft.announcement).toBe('Monsoon offer');
  });
});
