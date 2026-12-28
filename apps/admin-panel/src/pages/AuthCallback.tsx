import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getApiUrl } from '../lib/api/config';
import { useAuthStore } from '../lib/store/authStore';
import { clearStaffAuth, loadStaffAuth } from '../lib/supabaseClient';

export function AuthCallback() {
  const navigate = useNavigate();
  const setSession = useAuthStore((s) => s.setSession);
  const [error, setError] = useState('');
  const [needsLink, setNeedsLink] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(true);
  const token = useRef('');
  const started = useRef(false);

  const exchange = useCallback(async (staffPassword?: string) => {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(getApiUrl('/api/v1/auth/supabase'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token.current}` },
        body: JSON.stringify(staffPassword ? { staffPassword } : {}),
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        await clearStaffAuth();
        setSession(data.user, data.csrfToken);
        navigate('/', { replace: true });
        return;
      }
      if (response.status === 409 && !staffPassword) {
        setNeedsLink(true);
        return;
      }
      if (staffPassword && response.status === 401) {
        setError('That staff password was not accepted.');
        return;
      }
      await clearStaffAuth();
      setNeedsLink(false);
      setError(typeof data.message === 'string' ? data.message : 'Sign-in could not be completed.');
    } catch {
      setError('Sign-in could not be completed.');
    } finally {
      setBusy(false);
    }
  }, [navigate, setSession]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      const params = new URLSearchParams(window.location.search);
      const auth = await loadStaffAuth();
      const session = auth ? (await auth.supabase.auth.getSession()).data.session : null;
      window.history.replaceState(window.history.state, '', '/auth/callback');
      if (!session) {
        setBusy(false);
        setError(params.get('error_description') || 'Sign-in was cancelled or has expired.');
        return;
      }
      token.current = session.access_token;
      await exchange();
    })();
  }, [exchange]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[color:var(--surface)] px-4">
      <div className="card w-full max-w-md space-y-4">
        <div className="page-kicker">Blueberry Hills</div>
        <h1 className="page-title">{needsLink ? 'Link your staff account' : 'Signing you in'}</h1>
        {error && <div className="banner-error" role="alert">{error}</div>}
        {busy && !needsLink && <output className="block text-sm text-[color:var(--ink-soft)]">Checking staff access…</output>}
        {needsLink && (
          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void exchange(password); }}>
            <p className="text-sm text-[color:var(--ink-soft)]">Enter your staff password once. Next time this sign-in opens the desk directly.</p>
            <div>
              <label className="label" htmlFor="link-password">Staff password</label>
              <input id="link-password" type="password" required minLength={6} autoComplete="current-password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary w-full" disabled={busy}>{busy ? 'Linking…' : 'Link and sign in'}</button>
          </form>
        )}
        {(error || needsLink) && (
          <Link to="/login" className="block text-sm underline" onClick={() => void clearStaffAuth()}>Back to staff sign in</Link>
        )}
      </div>
    </div>
  );
}
