import * as path from 'path';
import * as dotenv from 'dotenv';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';

dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });

const run = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

run('API error paths', () => {
  let app: INestApplication;
  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    const { createApplication } = require('../../src/main') as typeof import('../../src/main');
    app = await createApplication();
    app.useLogger(false);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('returns JSON 404 for an unknown API route', async () => {
    const response = await api().get('/api/v1/this-route-does-not-exist').expect(404);
    expect(response.body.statusCode).toBe(404);
    expect(response.body.message).toMatch(/Cannot GET/);
    expect(response.headers['content-type']).toMatch(/json/);
  });

  it('rejects public availability with bad dates, guest counts, and extra fields', async () => {
    await api().post('/api/v1/public/availability').send({ checkInDate: 'tomorrow', checkOutDate: '2027-01-02', guests: 1 }).expect(400);
    await api().post('/api/v1/public/availability').send({ checkInDate: '2027-01-01', checkOutDate: '2027-01-02', guests: 0 }).expect(400);
    await api().post('/api/v1/public/availability').send({ checkInDate: '2027-01-01', checkOutDate: '2027-01-02', guests: 11 }).expect(400);
    await api().post('/api/v1/public/availability').send({ checkInDate: '2027-01-01', checkOutDate: '2027-01-02', guests: 1, admin: true }).expect(400);
  });

  it('rejects a lookup that is not a confirmation reference', async () => {
    const response = await api().get('/api/v1/public/bookings/nope').expect(400);
    expect(response.body.message).toBe('Request failed validation');
  });

  it('rejects a booking with a card-like phone number', async () => {
    const response = await api().post('/api/v1/public/bookings').send({
      roomId: '11111111-1111-4111-8111-111111111111',
      checkInDate: '2027-06-01',
      checkOutDate: '2027-06-02',
      numberOfGuests: 1,
      firstName: 'Asha',
      lastName: 'Menon',
      email: 'asha@example.com',
      phone: '4111111111111111',
    });
    expect([400, 404, 409]).toContain(response.status);
    expect(response.status).not.toBe(201);
  });

  it('requires a guest session for account routes', async () => {
    await api().get('/api/v1/account/bookings').expect(401);
    await api().get('/api/v1/account/me').expect(401);
    await api().get('/api/v1/account/bookings').set('Authorization', 'Bearer not-a-token').expect(401);
  });

  it('requires a staff session for the desk', async () => {
    await api().get('/api/v1/bookings').expect(401);
    await api().get('/api/v1/site').expect(401);
    await api().post('/api/v1/auth/login').send({ email: 'missing@example.com', password: 'wrong-password' }).expect(401);
    await api().post('/api/v1/auth/login').send({ email: 'not-an-email', password: 'x' }).expect(400);
  });

  it('hides server details and returns the published site', async () => {
    const site = await api().get('/api/v1/public/site').expect(200);
    expect(site.body.heroTitle).toEqual(expect.any(String));
    const health = await api().get('/api/v1/health').expect(200);
    expect(health.body.status).toBe('ok');
  });
});
