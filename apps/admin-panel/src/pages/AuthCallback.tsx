import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getApiUrl } from '../lib/api/config';
import { useAuthStore } from '../lib/store/authStore';
import { clearStaffAuth, loadStaffAuth } from '../lib/supabaseClient';
import { AuthShell } from '../components/layout/AuthShell';

export function AuthCallback() {
  const navigate = useNavigate();
  const setSession = useAuthStore((s) => s.setSession);
  const [error, setError] = useState('');
  const [needsLink, setNeedsLink] = useState(false);
  const [needsInvite, setNeedsInvite] = useState(false);
  const [inviteRole, setInviteRole] = useState('');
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
      const pending = await fetch(getApiUrl('/api/v1/auth/invite/pending'), {
        method: 'POST',
        credentials: 'include',
        headers: { Authorization: `Bearer ${token.current}` },
      });
      if (pending.ok) {
        const invite = await pending.json().catch(() => ({})) as { pending?: boolean; role?: string };
        if (invite.pending) {
          setNeedsInvite(true);
          setInviteRole(typeof invite.role === 'string' ? invite.role : '');
          return;
        }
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

  const acceptInvite = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(getApiUrl('/api/v1/auth/invite/accept'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token.current}` },
        body: JSON.stringify({ password }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        await clearStaffAuth();
        setSession(data.user, data.csrfToken);
        navigate('/', { replace: true });
        return;
      }
      setError(typeof data.message === 'string' ? data.message : 'The invite could not be accepted.');
    } catch {
      setError('The invite could not be accepted.');
    } finally {
      setBusy(false);
    }
  }, [navigate, password, setSession]);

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

  let title = 'Signing you in';
  if (needsInvite) title = 'Join the stay desk';
  else if (needsLink) title = 'Link your staff account';

  return (
    <AuthShell>
      <div className="space-y-5">
        <div>
          <div className="page-kicker">Stay desk</div>
          <h1 className="page-title">{title}</h1>
        </div>
        {error && <div className="banner-error" role="alert">{error}</div>}
        {busy && !needsLink && !needsInvite && <output className="block text-sm text-[color:var(--ink-soft)]">Checking staff access…</output>}
        {needsInvite && (
          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void acceptInvite(); }}>
            <p className="text-sm text-[color:var(--ink-soft)]">
              Your role is already assigned{inviteRole ? ` as ${inviteRole.replaceAll('_', ' ')}` : ''}. Choose a password to finish joining.
            </p>
            <div>
              <label className="label" htmlFor="invite-password">Password</label>
              <input id="invite-password" type="password" required minLength={12} autoComplete="new-password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary w-full" disabled={busy}>{busy ? 'Joining…' : 'Join and sign in'}</button>
          </form>
        )}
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
        {(error || needsLink || needsInvite) && (
          <Link to="/login" className="text-link inline-block text-sm" onClick={() => void clearStaffAuth()}>Back to staff sign in</Link>
        )}
      </div>
    </AuthShell>
  );
}
