import { afterEach, describe, expect, it, vi } from 'vitest';
import { inject } from '@vercel/analytics';
import { redactAnalyticsEvent, sanitizeAnalyticsUrl, startWebAnalytics } from './webAnalytics';

vi.mock('@vercel/analytics', () => ({ inject: vi.fn() }));

const origin = 'https://desk.example.com';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.mocked(inject).mockClear();
  Reflect.deleteProperty(document, 'referrer');
});

describe('sanitizeAnalyticsUrl', () => {
  it.each([
    ['/', '/'],
    ['/check-in', '/check-in'],
    ['/auth/callback?code=abc&state=xyz', '/auth/callback'],
    ['/login#access_token=abc&refresh_token=def', '/login'],
    ['/search?q=guest@example.com#top', '/search'],
    ['/reservations/3f2b8c1e-9a4d-4e7b-8c2a-1d5e6f7a8b9c', '/reservations/[id]'],
    ['/reservations/abc', '/reservations/[id]'],
    ['/auth/eyJhbGciOiJIUzI1NiJ9.payload.signature', '/auth/[redacted]'],
    ['/auth/token=abc', '/auth/[redacted]'],
    ['/auth/a1b2c3d4e5f6', '/auth/[redacted]'],
    ['/guests/guest%40example.com', '/guests/[redacted]'],
  ])('scrubs %s', (path, expected) => {
    expect(sanitizeAnalyticsUrl(`${origin}${path}`)).toBe(`${origin}${expected}`);
  });

  it('drops credentials embedded in the URL', () => {
    expect(sanitizeAnalyticsUrl('https://user:secret@desk.example.com/rooms')).toBe(`${origin}/rooms`);
  });

  it('rejects values that are not web URLs', () => {
    expect(sanitizeAnalyticsUrl('not a url')).toBeNull();
    expect(sanitizeAnalyticsUrl('javascript:alert(1)')).toBeNull();
  });
});

describe('redactAnalyticsEvent', () => {
  it('replaces the URL and keeps the rest of the event', () => {
    const event = { type: 'event' as const, url: `${origin}/rooms?token=abc`, payload: { name: 'saved' } };
    expect(redactAnalyticsEvent(event)).toEqual({ ...event, url: `${origin}/rooms` });
  });

  it('drops events whose URL cannot be scrubbed', () => {
    expect(redactAnalyticsEvent({ type: 'pageview', url: '' })).toBeNull();
  });
});

describe('startWebAnalytics', () => {
  it('does nothing outside production builds', () => {
    startWebAnalytics();
    expect(inject).not.toHaveBeenCalled();
  });

  it('loads analytics with redaction in production builds', () => {
    vi.stubEnv('PROD', true);
    Object.defineProperty(document, 'referrer', {
      configurable: true,
      value: 'https://accounts.example.org/signin?token=abc#frag',
    });

    startWebAnalytics();

    expect(document.referrer).toBe('https://accounts.example.org/');
    expect(inject).toHaveBeenCalledWith({
      framework: 'react',
      mode: 'production',
      beforeSend: redactAnalyticsEvent,
    });
  });
});
