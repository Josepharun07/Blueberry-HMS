import { inject, type BeforeSendEvent } from '@vercel/analytics';

const PLAIN_SEGMENT = /^[a-z]+(?:-[a-z]+)*$/;
const MAX_SEGMENT_LENGTH = 24;

function sanitizeSegment(segment: string, previous: string | undefined): string {
  if (segment === '') return segment;
  if (previous === 'reservations') return '[id]';
  const normalized = segment.toLowerCase();
  if (normalized.length <= MAX_SEGMENT_LENGTH && PLAIN_SEGMENT.test(normalized)) return normalized;
  return '[redacted]';
}

/** Keeps the origin and a scrubbed path, dropping query strings, fragments and credentials. */
export function sanitizeAnalyticsUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;

  const segments: string[] = [];
  for (const segment of url.pathname.split('/')) {
    segments.push(sanitizeSegment(segment, segments[segments.length - 1]));
  }
  return `${url.origin}${segments.join('/')}`;
}

export function redactAnalyticsEvent(event: BeforeSendEvent): BeforeSendEvent | null {
  const url = sanitizeAnalyticsUrl(event.url);
  return url ? { ...event, url } : null;
}

/** Vercel records document.referrer outside beforeSend, so reduce it to its origin first. */
function sanitizeReferrer() {
  const referrer = document.referrer;
  if (!referrer) return;
  let origin = '';
  try {
    const url = new URL(referrer);
    if (url.protocol === 'https:' || url.protocol === 'http:') origin = `${url.origin}/`;
  } catch {
    origin = '';
  }
  Object.defineProperty(document, 'referrer', { configurable: true, value: origin });
}

export function startWebAnalytics() {
  if (!import.meta.env.PROD) return;
  sanitizeReferrer();
  inject({ framework: 'react', mode: 'production', beforeSend: redactAnalyticsEvent });
}
