import { Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createPublicKey, verify as verifySignature, type JsonWebKey, type KeyObject } from 'node:crypto';

export interface SupabaseIdentity {
  id: string;
  email: string;
  provider: string;
  /** Display-only profile hints. Never used for authorization. */
  firstName: string;
  lastName: string;
  token: string;
}

export type SocialProvider = 'google' | 'azure';

export interface PublicAuthConfig {
  enabled: boolean;
  supabaseUrl: string | null;
  publishableKey: string | null;
  emailPassword: boolean;
  signupEnabled: boolean;
  providers: SocialProvider[];
  /** Always off. Kept for public site builds that still read this field. */
  sso: { enabled: false; domain: null };
}

interface SupabaseUser {
  id?: string;
  email?: string;
  email_confirmed_at?: string | null;
  is_anonymous?: boolean;
  banned_until?: string | null;
  app_metadata?: Record<string, unknown>;
  user_metadata?: Record<string, unknown>;
}

interface Claims {
  iss?: string;
  sub?: string;
  aud?: string | string[];
  exp?: number;
  nbf?: number;
  role?: string;
  email?: string;
  is_anonymous?: boolean;
  app_metadata?: Record<string, unknown>;
  user_metadata?: Record<string, unknown>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SOCIAL: SocialProvider[] = ['google', 'azure'];
const JWKS_TTL_MS = 10 * 60_000;
const SETTINGS_TTL_MS = 60_000;

export function bearerToken(header: unknown): string | null {
  if (typeof header !== 'string') return null;
  const match = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/i.exec(header.trim());
  if (!match || match[1].length > 8192) return null;
  return match[1];
}

@Injectable()
export class SupabaseAuthService {
  private keys = new Map<string, { key: KeyObject; alg: string }>();
  private keysFetchedAt = 0;
  private keysLoading: Promise<void> | null = null;
  private settings: { at: number; value: PublicAuthConfig } | null = null;

  constructor(private readonly config: ConfigService) {}

  get enabled(): boolean {
    return !!this.url && !!this.publishableKey;
  }

  get canAdmin(): boolean {
    return this.enabled && !!this.secretKey;
  }

  private get url(): string | null {
    return this.config.get<string | null>('SUPABASE_URL') ?? null;
  }

  private get publishableKey(): string | null {
    return this.config.get<string | null>('SUPABASE_PUBLISHABLE_KEY') ?? null;
  }

  private get secretKey(): string | null {
    return this.config.get<string | null>('SUPABASE_SECRET_KEY') ?? null;
  }

  async verifyAccessToken(token: string | null): Promise<SupabaseIdentity> {
    if (!token) throw new UnauthorizedException('Sign in to continue');
    if (!this.enabled) throw new ServiceUnavailableException('Account sign-in is not configured');

    const [headerPart, payloadPart, signaturePart] = token.split('.');
    const header = decodeJson<{ alg?: string; kid?: string }>(headerPart);
    const claims = decodeJson<Claims>(payloadPart);
    if (!header || !claims || !signaturePart) throw invalid();

    if (header.alg === 'ES256' || header.alg === 'RS256') {
      const key = await this.signingKey(header.kid);
      if (key?.alg !== header.alg) throw invalid();
      const data = Buffer.from(`${headerPart}.${payloadPart}`);
      const signature = Buffer.from(signaturePart, 'base64url');
      const ok = header.alg === 'ES256'
        ? verifySignature('sha256', data, { key: key.key, dsaEncoding: 'ieee-p1363' }, signature)
        : verifySignature('sha256', data, key.key, signature);
      if (!ok) throw invalid();
      this.assertClaims(claims);
      return identityFrom(claims.sub!, claims.email, claims.app_metadata, claims.user_metadata, token);
    }

    if (header.alg === 'HS256') {
      this.assertClaims(claims);
      const user = await this.fetchUser(token);
      if (user.id !== claims.sub) throw invalid();
      return identityFrom(user.id!, user.email, user.app_metadata, user.user_metadata, token);
    }

    throw invalid();
  }

  /** Asks Supabase Auth for the live user record and reports whether its email is confirmed. */
  async confirmedEmail(identity: SupabaseIdentity): Promise<string | null> {
    const user = await this.fetchUser(identity.token);
    if (user.id !== identity.id || !user.email_confirmed_at || !user.email) return null;
    return user.email.toLowerCase();
  }

  async passwordGrant(email: string, password: string): Promise<SupabaseUser | null> {
    const response = await this.request('/auth/v1/token?grant_type=password', {
      method: 'POST',
      body: { email, password },
    });
    if (response.status === 400 || response.status === 401 || response.status === 403 || response.status === 422) {
      return null;
    }
    if (!response.ok) throw new ServiceUnavailableException('Sign-in service is unavailable');
    const body = (await response.json()) as { access_token?: string; user?: SupabaseUser };
    if (body.access_token) {
      // The staff desk issues its own session, so drop the Supabase one.
      await this.request('/auth/v1/logout?scope=local', { method: 'POST', token: body.access_token }).catch(() => undefined);
    }
    return body.user?.id ? body.user : null;
  }

  async createConfirmedUser(email: string, password: string): Promise<string | null> {
    if (!this.canAdmin) return null;
    const response = await this.request('/auth/v1/admin/users', {
      method: 'POST',
      admin: true,
      body: { email, password, email_confirm: true },
    });
    if (!response.ok) return null;
    const body = (await response.json()) as SupabaseUser;
    return body.id && UUID.test(body.id) ? body.id : null;
  }

  async setPassword(userId: string, password: string): Promise<boolean> {
    if (!this.canAdmin) return false;
    const response = await this.request(`/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
      method: 'PUT',
      admin: true,
      body: { password },
    }).catch(() => null);
    return !!response?.ok;
  }

  /**
   * Sends a Supabase Auth invite. Auth mail uses the project's SMTP setup.
   * The response never includes the invite token.
   */
  async inviteUser(email: string, redirectTo: string): Promise<{ id: string } | { error: string }> {
    if (!this.canAdmin) return { error: 'Staff invites need SUPABASE_SECRET_KEY on the API.' };
    const response = await this.request('/auth/v1/invite', {
      method: 'POST',
      admin: true,
      body: { email, redirect_to: redirectTo },
    }).catch(() => null);
    if (!response) return { error: 'The invite mail could not be sent.' };
    const body = (await response.json().catch(() => ({}))) as SupabaseUser & {
      msg?: string;
      error_description?: string;
      message?: string;
    };
    if (!response.ok) {
      const detail = [body.msg, body.error_description, body.message]
        .find((value) => typeof value === 'string' && value.trim() !== '');
      return { error: inviteFailureMessage(detail) };
    }
    return body.id && UUID.test(body.id) ? { id: body.id } : { error: 'The invite mail could not be sent.' };
  }

  async publicConfig(): Promise<PublicAuthConfig> {
    const disabled: PublicAuthConfig = {
      enabled: false,
      supabaseUrl: null,
      publishableKey: null,
      emailPassword: false,
      signupEnabled: false,
      providers: [],
      sso: { enabled: false, domain: null },
    };
    if (!this.enabled) return disabled;
    if (this.settings && Date.now() - this.settings.at < SETTINGS_TTL_MS) return this.settings.value;

    try {
      const response = await this.request('/auth/v1/settings', { method: 'GET' });
      if (!response.ok) return this.settings?.value ?? disabled;
      const body = (await response.json()) as {
        external?: Record<string, boolean>;
        disable_signup?: boolean;
      };
      const external = body.external ?? {};
      const value: PublicAuthConfig = {
        enabled: true,
        supabaseUrl: this.url,
        publishableKey: this.publishableKey,
        emailPassword: external.email === true,
        signupEnabled: body.disable_signup !== true && external.email === true,
        providers: SOCIAL.filter((provider) => external[provider] === true),
        sso: { enabled: false, domain: null },
      };
      this.settings = { at: Date.now(), value };
      return value;
    } catch {
      return this.settings?.value ?? disabled;
    }
  }

  private assertClaims(claims: Claims) {
    const now = Math.floor(Date.now() / 1000);
    const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (
      claims.iss !== `${this.url}/auth/v1`
      || !audience.includes('authenticated')
      || claims.role !== 'authenticated'
      || typeof claims.exp !== 'number'
      || claims.exp <= now
      || (typeof claims.nbf === 'number' && claims.nbf > now + 30)
      || typeof claims.sub !== 'string'
      || !UUID.test(claims.sub)
      || claims.is_anonymous === true
    ) {
      throw invalid();
    }
  }

  private async fetchUser(token: string): Promise<SupabaseUser> {
    const response = await this.request('/auth/v1/user', { method: 'GET', token });
    if (response.status === 401 || response.status === 403 || response.status === 404) throw invalid();
    if (!response.ok) throw new ServiceUnavailableException('Sign-in service is unavailable');
    const user = (await response.json()) as SupabaseUser;
    if (!user.id || !UUID.test(user.id) || user.is_anonymous === true) throw invalid();
    if (user.banned_until && Date.parse(user.banned_until) > Date.now()) throw invalid();
    return user;
  }

  private async signingKey(kid: string | undefined) {
    if (!kid) return undefined;
    const age = Date.now() - this.keysFetchedAt;
    if (age > JWKS_TTL_MS || (!this.keys.has(kid) && age > 30_000)) {
      this.keysLoading ??= this.loadKeys().finally(() => {
        this.keysLoading = null;
      });
      await this.keysLoading;
    }
    return this.keys.get(kid);
  }

  private async loadKeys() {
    const jwksUrl = this.config.get<string | null>('SUPABASE_JWKS_URL') ?? `${this.url}/auth/v1/.well-known/jwks.json`;
    let body: { keys?: Array<JsonWebKey & { kid?: string; alg?: string }> };
    try {
      const response = await fetch(jwksUrl, { signal: AbortSignal.timeout(5000) });
      if (!response.ok) throw new Error('jwks');
      body = (await response.json()) as typeof body;
    } catch {
      if (this.keys.size > 0) return;
      throw new ServiceUnavailableException('Sign-in service is unavailable');
    }
    const next = new Map<string, { key: KeyObject; alg: string }>();
    for (const jwk of body.keys ?? []) {
      const entry = readKey(jwk);
      if (entry && jwk.kid) next.set(jwk.kid, entry);
    }
    this.keys = next;
    this.keysFetchedAt = Date.now();
  }

  private async request(
    path: string,
    options: { method: string; body?: unknown; token?: string; admin?: boolean },
  ): Promise<Response> {
    const key = options.admin ? this.secretKey : this.publishableKey;
    if (!this.url || !key) throw new ServiceUnavailableException('Account sign-in is not configured');
    const headers: Record<string, string> = { apikey: key };
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    if (options.token) headers.Authorization = `Bearer ${options.token}`;
    else if (options.admin && !key.startsWith('sb_secret_')) headers.Authorization = `Bearer ${key}`;
    try {
      return await fetch(`${this.url}${path}`, {
        method: options.method,
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      throw new ServiceUnavailableException('Sign-in service is unavailable');
    }
  }
}

const KEY_ALGORITHMS: Record<string, string> = { EC: 'ES256', RSA: 'RS256' };

function readKey(jwk: JsonWebKey & { alg?: string }) {
  const alg = jwk.alg ?? KEY_ALGORITHMS[jwk.kty ?? ''];
  if (alg !== 'ES256' && alg !== 'RS256') return null;
  try {
    return { key: createPublicKey({ key: jwk, format: 'jwk' }), alg };
  } catch {
    return null;
  }
}

function inviteFailureMessage(detail: string | undefined): string {
  const text = (detail ?? '').toLowerCase();
  if (text.includes('smtp') || text.includes('error sending') || text.includes('mail')) {
    return 'Invite mail could not be sent. Check the Supabase Auth mail settings.';
  }
  if (text.includes('already') || text.includes('registered') || text.includes('exists')) {
    return 'That email already has a sign-in account.';
  }
  return 'The invite mail could not be sent.';
}

function invalid() {
  return new UnauthorizedException('Your sign-in has expired. Sign in again.');
}

function decodeJson<T>(part: string | undefined): T | null {
  if (!part) return null;
  try {
    const value = JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as unknown;
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as T) : null;
  } catch {
    return null;
  }
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, 80) : '';
}

function identityFrom(
  id: string,
  email: string | undefined,
  app: Record<string, unknown> | undefined,
  meta: Record<string, unknown> | undefined,
  token: string,
): SupabaseIdentity {
  const full = text(meta?.full_name) || text(meta?.name);
  const [first = '', ...rest] = full.split(/\s+/);
  return {
    id,
    email: typeof email === 'string' ? email.toLowerCase().slice(0, 254) : '',
    provider: text(app?.provider) || 'email',
    firstName: text(meta?.first_name) || text(meta?.given_name) || first,
    lastName: text(meta?.last_name) || text(meta?.family_name) || rest.join(' '),
    token,
  };
}
