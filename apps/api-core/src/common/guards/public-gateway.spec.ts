import type { NextFunction, Response } from 'express';
import { clientIpOf, publicGateway, type GatewayRequest } from './public-gateway';

function run(
  options: { key: string | null; required: boolean; trustVercel: boolean },
  input: { path: string; headers?: Record<string, string>; ip?: string },
) {
  const headers = { ...(input.headers ?? {}) };
  const req = {
    path: input.path,
    url: input.path,
    headers,
    ip: input.ip ?? '10.0.0.8',
    socket: { remoteAddress: '10.0.0.8' },
  } as unknown as GatewayRequest;
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) { this.statusCode = code; return this; },
    json(body: unknown) { this.body = body; return this; },
  };
  let continued = false;
  const next = (() => { continued = true; }) as NextFunction;
  publicGateway(options)(req, res as unknown as Response, next);
  return { req, res, continued };
}

describe('publicGateway', () => {
  const key = 'site-key-value';

  it('lets a matching site key through and trusts the forwarded visitor address', () => {
    const result = run(
      { key, required: true, trustVercel: false },
      { path: '/api/v1/public/site', headers: { 'x-site-key': key, 'x-site-client-ip': '203.0.113.9' } },
    );
    expect(result.continued).toBe(true);
    expect(result.req.viaGateway).toBe(true);
    expect(result.req.clientIp).toBe('203.0.113.9');
    expect(result.req.headers['x-site-key']).toBeUndefined();
    expect(result.req.headers['x-site-client-ip']).toBeUndefined();
  });

  it('ignores a forwarded address that is not an IP', () => {
    const result = run(
      { key, required: true, trustVercel: false },
      { path: '/api/v1/account/bookings', headers: { 'x-site-key': key, 'x-site-client-ip': 'not-an-ip' } },
    );
    expect(result.req.clientIp).toBe('10.0.0.8');
  });

  it('rejects a wrong key of a different length without throwing', () => {
    const result = run({ key, required: true, trustVercel: false }, { path: '/api/v1/public/site', headers: { 'x-site-key': 'short' } });
    expect(result.continued).toBe(false);
    expect(result.res.statusCode).toBe(403);
    expect(result.res.body).toEqual({ statusCode: 403, message: 'Use the Blueberry Hills website for this request' });
    expect(result.req.viaGateway).toBe(false);
  });

  it('rejects a missing key when the gateway is required', () => {
    const result = run({ key, required: true, trustVercel: false }, { path: '/api/v1/public/availability' });
    expect(result.res.statusCode).toBe(403);
  });

  it('does not require a key when the gateway is optional', () => {
    const result = run({ key, required: false, trustVercel: false }, { path: '/api/v1/public/site' });
    expect(result.continued).toBe(true);
    expect(result.req.viaGateway).toBe(false);
  });

  it('leaves auth-config ungated so the desk can read providers', () => {
    const result = run({ key, required: true, trustVercel: false }, { path: '/api/v1/public/auth-config' });
    expect(result.continued).toBe(true);
  });

  it('leaves staff routes ungated', () => {
    const result = run({ key, required: true, trustVercel: false }, { path: '/api/v1/auth/login' });
    expect(result.continued).toBe(true);
  });

  it('gates the public and account prefixes case-insensitively', () => {
    expect(run({ key, required: true, trustVercel: false }, { path: '/api/v1/PUBLIC/site' }).res.statusCode).toBe(403);
    expect(run({ key, required: true, trustVercel: false }, { path: '/api/v1/account' }).res.statusCode).toBe(403);
  });

  it('does not treat a path that only contains public later as gated', () => {
    const result = run({ key, required: true, trustVercel: false }, { path: '/api/v1/bookings/public' });
    expect(result.continued).toBe(true);
  });

  it('uses a valid Vercel visitor address only when trust is on', () => {
    const trusted = run({ key: null, required: false, trustVercel: true }, { path: '/api/v1/health', headers: { 'x-real-ip': '198.51.100.20' } });
    expect(trusted.req.clientIp).toBe('198.51.100.20');
    const untrusted = run({ key: null, required: false, trustVercel: false }, { path: '/api/v1/health', headers: { 'x-real-ip': '198.51.100.20' } });
    expect(untrusted.req.clientIp).toBe('10.0.0.8');
    const invalid = run({ key: null, required: false, trustVercel: true }, { path: '/api/v1/health', headers: { 'x-forwarded-for': 'spoofed, 1.1.1.1' } });
    expect(invalid.req.clientIp).toBe('10.0.0.8');
  });

  it('does not trust a forwarded visitor address without a matching key', () => {
    const result = run(
      { key, required: false, trustVercel: false },
      { path: '/api/v1/public/site', headers: { 'x-site-key': 'wrong-key-value', 'x-site-client-ip': '203.0.113.9' } },
    );
    expect(result.req.clientIp).toBe('10.0.0.8');
  });

  it('treats a missing key configuration as no gateway', () => {
    const result = run({ key: null, required: true, trustVercel: false }, { path: '/api/v1/public/site', headers: { 'x-site-key': 'anything' } });
    expect(result.req.viaGateway).toBe(false);
    expect(result.res.statusCode).toBe(403);
  });
});

describe('clientIpOf', () => {
  it('prefers the gateway address, then the request address', () => {
    expect(clientIpOf({ clientIp: '203.0.113.1', ip: '10.0.0.1' } as GatewayRequest)).toBe('203.0.113.1');
    expect(clientIpOf({ ip: '10.0.0.1' } as GatewayRequest)).toBe('10.0.0.1');
    expect(clientIpOf({} as GatewayRequest)).toBe('unknown');
  });
});
