import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch, setCsrfToken } from '../src/lib/api/http';

describe('apiFetch', () => {
  beforeEach(() => {
    setCsrfToken(null);
  });

  it('sends cookies and a JSON content type for a body', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await apiFetch('/api/v1/bookings', { method: 'POST', body: '{}' });
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(init.credentials).toBe('include');
    expect(new Headers(init.headers).get('Content-Type')).toBe('application/json');
  });

  it('adds the CSRF token to writes and not to reads', async () => {
    setCsrfToken('csrf-1');
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await apiFetch('/api/v1/bookings');
    expect(new Headers((fetchMock.mock.calls[0]?.[1] as RequestInit).headers).has('x-csrf-token')).toBe(false);
    await apiFetch('/api/v1/bookings', { method: 'POST', body: '{}' });
    expect(new Headers((fetchMock.mock.calls[1]?.[1] as RequestInit).headers).get('x-csrf-token')).toBe('csrf-1');
  });

  it('retries once after a successful refresh', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('{}', { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf-2' }), { status: 200 }))
      .mockResolvedValueOnce(new Response('{"ok":true}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const response = await apiFetch('/api/v1/bookings', { method: 'POST', body: '{}' });
    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(new Headers((fetchMock.mock.calls[2]?.[1] as RequestInit).headers).get('x-csrf-token')).toBe('csrf-2');
  });

  it('does not refresh a failed login or session check', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 401 }));
    vi.stubGlobal('fetch', fetchMock);
    await apiFetch('/api/v1/auth/login', { method: 'POST', body: '{}' });
    await apiFetch('/api/v1/auth/me');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('sends the browser to login when refresh fails', async () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { assign });
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(new Response('{}', { status: 401 }))
      .mockResolvedValueOnce(new Response('{}', { status: 401 })));
    const response = await apiFetch('/api/v1/rooms');
    expect(assign).toHaveBeenCalledWith('/login');
    expect(response.status).toBe(401);
  });
});
