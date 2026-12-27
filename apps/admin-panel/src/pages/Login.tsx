import { useState } from 'react';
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
      </div>
    </div>
  );
}
