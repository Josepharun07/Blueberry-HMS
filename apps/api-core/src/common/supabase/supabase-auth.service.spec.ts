import { ConfigService } from '@nestjs/config';
import { ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { generateKeyPairSync, sign } from 'node:crypto';
import { bearerToken, SupabaseAuthService } from './supabase-auth.service';

const URL = 'https://example.supabase.co';
const SUB = '11111111-1111-4111-8111-111111111111';

describe('SupabaseAuthService', () => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'ES256' };
  let service: SupabaseAuthService;
  let settings: Record<string, unknown>;

  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const token = (claims: Record<string, unknown> = {}, header: Record<string, unknown> = {}) => {
    const body = `${encode({ alg: 'ES256', kid: 'k1', ...header })}.${encode({
      iss: `${URL}/auth/v1`,
      sub: SUB,
      aud: 'authenticated',
      role: 'authenticated',
      exp: Math.floor(Date.now() / 1000) + 600,
      email: 'Guest@Example.com',
      app_metadata: { provider: 'google' },
      user_metadata: { full_name: 'Asha Menon', role: 'SUPER_ADMIN' },
      ...claims,
    })}`;
    const signature = sign('sha256', Buffer.from(body), { key: privateKey, dsaEncoding: 'ieee-p1363' });
    return `${body}.${signature.toString('base64url')}`;
  };

  beforeEach(() => {
    settings = { external: { email: true, google: true, apple: true, azure: true }, saml_enabled: true };
    jest.spyOn(global, 'fetch').mockImplementation(async (input) => {
      const target = String(input);
      if (target.endsWith('jwks.json')) return new Response(JSON.stringify({ keys: [jwk] }));
      if (target.endsWith('/settings')) return new Response(JSON.stringify(settings));
      return new Response('{}', { status: 401 });
    });
    const config: Record<string, string> = {
      SUPABASE_URL: URL,
      SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
      SUPABASE_JWKS_URL: `${URL}/auth/v1/.well-known/jwks.json`,
    };
    service = new SupabaseAuthService({ get: (key: string) => config[key] } as unknown as ConfigService);
  });

  afterEach(() => jest.restoreAllMocks());

  it('accepts a token signed by the project', async () => {
    const identity = await service.verifyAccessToken(token());
    expect(identity).toMatchObject({ id: SUB, email: 'guest@example.com', provider: 'google', firstName: 'Asha', lastName: 'Menon' });
    expect(identity).not.toHaveProperty('role');
  });

  it.each([
    ['expired', { exp: 1 }],
    ['wrong issuer', { iss: 'https://other.supabase.co/auth/v1' }],
    ['wrong audience', { aud: 'staff' }],
    ['service role', { role: 'service_role' }],
    ['anonymous', { is_anonymous: true }],
  ])('rejects a %s token', async (_, claims) => {
    await expect(service.verifyAccessToken(token(claims))).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects tampered and unsigned tokens', async () => {
    const [header, , signature] = token().split('.');
    const forged = `${header}.${encode({ sub: SUB })}.${signature}`;
    await expect(service.verifyAccessToken(forged)).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(service.verifyAccessToken(token({}, { alg: 'none' }))).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(service.verifyAccessToken(null)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects a missing token even when account sign-in is not configured', async () => {
    const unconfigured = new SupabaseAuthService({ get: () => null } as unknown as ConfigService);
    await expect(unconfigured.verifyAccessToken(null)).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(unconfigured.verifyAccessToken(token())).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('lists only configured providers', async () => {
    const config = await service.publicConfig();
    expect(config.providers).toEqual(['google', 'azure']);
    expect(config.sso).toEqual({ enabled: false, domain: null });
  });

  it('reads only well-formed bearer headers', () => {
    expect(bearerToken('Bearer a.b.c')).toBe('a.b.c');
    expect(bearerToken('Basic a.b.c')).toBeNull();
    expect(bearerToken(undefined)).toBeNull();
  });

  it('returns only the Auth user id from an invite and hides mail links', async () => {
    const admin = new SupabaseAuthService({
      get: (key: string) => ({
        SUPABASE_URL: URL,
        SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
        SUPABASE_SECRET_KEY: 'sb_secret_test',
      }[key] ?? null),
    } as unknown as ConfigService);
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      id: SUB,
      action_link: 'https://example.supabase.co/auth/v1/verify?token=invite-secret',
      email: 'new.staff@example.com',
    })));
    await expect(admin.inviteUser('new.staff@example.com', 'http://localhost:5173/auth/callback'))
      .resolves.toEqual({ id: SUB });
  });

  it('does not repeat an SMTP or token error from Auth', async () => {
    const admin = new SupabaseAuthService({
      get: (key: string) => ({
        SUPABASE_URL: URL,
        SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
        SUPABASE_SECRET_KEY: 'sb_secret_test',
      }[key] ?? null),
    } as unknown as ConfigService);
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      msg: 'Error sending invite mail: smtp password rejected token=secret',
    }), { status: 500 }));
    const result = await admin.inviteUser('new.staff@example.com', 'http://localhost:5173/auth/callback');
    expect(result).toEqual({ error: 'Invite mail could not be sent. Check the Supabase Auth mail settings.' });
    expect(JSON.stringify(result)).not.toContain('smtp password');
    expect(JSON.stringify(result)).not.toContain('token=');
  });
});
