import { createHmac, timingSafeEqual } from 'node:crypto';

const MAX_SKEW_MS = 5 * 60 * 1000;

export function channelSignature(secret: string, timestamp: string, rawBody: string): string {
  return createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
}

export function verifyChannelSignature(input: {
  secret: string;
  timestamp: string | undefined;
  signature: string | undefined;
  rawBody: string;
  now?: number;
}): boolean {
  if (!input.timestamp || !input.signature || !/^\d{10,13}$/.test(input.timestamp)) {
    return false;
  }
  const sentAt = input.timestamp.length === 10 ? Number(input.timestamp) * 1000 : Number(input.timestamp);
  const now = input.now ?? Date.now();
  if (!Number.isFinite(sentAt) || Math.abs(now - sentAt) > MAX_SKEW_MS) {
    return false;
  }
  const expected = channelSignature(input.secret, input.timestamp, input.rawBody);
  const left = Buffer.from(expected, 'utf8');
  const right = Buffer.from(input.signature, 'utf8');
  if (left.length !== right.length) {
    return false;
  }
  return timingSafeEqual(left, right);
}
