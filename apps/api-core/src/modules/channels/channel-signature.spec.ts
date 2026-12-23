import { channelSignature, verifyChannelSignature } from './channel-signature';

describe('channel webhook signature', () => {
  const secret = 'channel-secret-value';
  const body = '{"externalId":"OTA-1"}';
  const timestamp = '1798000000000';

  it('accepts a fresh matching signature', () => {
    const signature = channelSignature(secret, timestamp, body);
    expect(verifyChannelSignature({
      secret,
      timestamp,
      signature,
      rawBody: body,
      now: Number(timestamp),
    })).toBe(true);
  });

  it('rejects a replay outside the time window and a changed body', () => {
    const signature = channelSignature(secret, timestamp, body);
    expect(verifyChannelSignature({
      secret,
      timestamp,
      signature,
      rawBody: body,
      now: Number(timestamp) + 6 * 60 * 1000,
    })).toBe(false);
    expect(verifyChannelSignature({
      secret,
      timestamp,
      signature,
      rawBody: '{"externalId":"OTA-2"}',
      now: Number(timestamp),
    })).toBe(false);
  });
});
