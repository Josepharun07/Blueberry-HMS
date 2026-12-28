import { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { loadStaffAuth, PROVIDER_LABELS, type AuthConfig, type SocialProvider } from '../lib/supabaseClient';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../lib/api/http';
import { useAuthStore } from '../lib/store/authStore';
import { logger } from '../lib/logging/logger';

export function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const setSession = useAuthStore((s) => s.setSession);
  const [auth, setAuth] = useState<{ config: AuthConfig; supabase: SupabaseClient } | null>(null);
  const [ssoOpen, setSsoOpen] = useState(false);
  const [ssoDomain, setSsoDomain] = useState('');

  useEffect(() => {
    let active = true;
    void loadStaffAuth().then((value) => {
      if (!active) return;
      setAuth(value);
      setSsoDomain(value?.config.sso.domain ?? '');
    });
    return () => {
      active = false;
    };
  }, []);

  const redirectTo = `${window.location.origin}/auth/callback`;

  const social = async (provider: SocialProvider) => {
    if (!auth) return;
    setError('');
    const { error: failure } = await auth.supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo, scopes: provider === 'azure' ? 'email' : undefined },
    });
    if (failure) setError(`${PROVIDER_LABELS[provider]} sign-in could not start.`);
  };

  const sso = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!auth) return;
    setError('');
    const domain = ssoDomain.trim().toLowerCase().split('@').pop() ?? '';
    const { data, error: failure } = await auth.supabase.auth.signInWithSSO({ domain, options: { redirectTo } });
    if (failure || !data?.url) {
      setError('Single sign-on is not set up for that domain.');
      return;
    }
    window.location.assign(data.url);
  };

  const providers = auth?.config.providers ?? [];
  const ssoEnabled = auth?.config.sso.enabled === true;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    logger.info('Login attempt', 'Login');

    try {
      const response = await apiFetch('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });

      if (!response.ok) {
        throw new Error('Invalid credentials');
      }

      const data = await response.json();
      setSession(data.user, data.csrfToken);

      logger.info('Login successful', 'Login');
      navigate('/');
    } catch (err: unknown) {
      const errorMsg = err instanceof Error && err.message ? err.message : 'Login failed';
      setError(errorMsg);
      logger.error('Login failed', err, 'Login');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[color:var(--surface)] px-4">
      <div className="card w-full max-w-md">
        <div className="mb-8">
          <div className="page-kicker">Blueberry Hills</div>
          <h1 className="page-title mt-2">Staff sign in</h1>
          <p className="mt-2 text-sm text-[color:var(--ink-soft)]">Use your work email. The stay desk opens on today.</p>
        </div>

        {error && (
          <div className="banner-error mb-4" role="alert">
            {error === 'Invalid credentials' ? 'That email or password was not accepted.' : error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label" htmlFor="staff-email">Work email</label>
            <input
              id="staff-email"
              type="email"
              required
              autoComplete="username"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="staff-password">Password</label>
            <input
              id="staff-password"
              type="password"
              required
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </div>
          <button type="submit" disabled={loading} className="btn btn-primary w-full">
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        {(providers.length > 0 || ssoEnabled) && (
          <div className="mt-6 space-y-2">
            <div className="flex items-center gap-3 text-xs text-[color:var(--ink-soft)]">
              <span className="h-px flex-1 bg-black/10" />
              <span>or</span>
              <span className="h-px flex-1 bg-black/10" />
            </div>
            {providers.map((provider) => (
              <button key={provider} type="button" className="btn w-full" onClick={() => void social(provider)}>
                Continue with {PROVIDER_LABELS[provider]}
              </button>
            ))}
            {ssoEnabled && !ssoOpen && (
              <button type="button" className="btn w-full" onClick={() => setSsoOpen(true)}>
                Continue with single sign-on
              </button>
            )}
            {ssoEnabled && ssoOpen && (
              <form onSubmit={(event) => void sso(event)} className="space-y-2">
                <label className="label" htmlFor="sso-domain">Company domain</label>
                <input id="sso-domain" className="input" required placeholder="example.com" value={ssoDomain} onChange={(e) => setSsoDomain(e.target.value)} />
                <button type="submit" className="btn w-full">Continue</button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
