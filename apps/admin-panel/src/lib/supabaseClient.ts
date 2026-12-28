import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getApiUrl } from './api/config';

export type SocialProvider = 'google' | 'apple' | 'azure';

export interface AuthConfig {
  enabled: boolean;
  supabaseUrl: string | null;
  publishableKey: string | null;
  emailPassword: boolean;
  signupEnabled: boolean;
  providers: SocialProvider[];
  sso: { enabled: boolean; domain: string | null };
}

export const PROVIDER_LABELS: Record<SocialProvider, string> = {
  google: 'Google',
  apple: 'Apple',
  azure: 'Microsoft',
};

let client: SupabaseClient | null = null;
let loading: Promise<{ config: AuthConfig; supabase: SupabaseClient } | null> | null = null;

function authOrigin(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    const local = url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);
    return url.protocol === 'https:' || local ? url.origin : null;
  } catch {
    return null;
  }
}

/** Loads the sign-in providers that are switched on in Supabase Auth. */
export function loadStaffAuth() {
  loading ??= (async () => {
    try {
      const response = await fetch(getApiUrl('/api/v1/public/auth-config'));
      if (!response.ok) return null;
      const config = (await response.json()) as AuthConfig;
      const url = authOrigin(config.supabaseUrl);
      const key = config.publishableKey;
      if (!config.enabled || !url || !key) return null;
      client ??= createClient(url, key, {
        auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: false, storageKey: 'bbh-staff-auth' },
      });
      return { config, supabase: client };
    } catch {
      return null;
    }
  })();
  return loading;
}

export async function clearStaffAuth() {
  if (client) await client.auth.signOut({ scope: 'local' }).catch(() => undefined);
}
