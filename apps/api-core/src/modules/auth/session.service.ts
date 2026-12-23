import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'node:crypto';
import { RedisService } from '../../common/redis/redis.service';

export interface StaffSession {
  sid: string;
  userId: string;
  role: string;
  propertyId: string;
  csrf: string;
  refreshHash: string;
}

@Injectable()
export class SessionService {
  constructor(
    private readonly redis: RedisService,
    private readonly config: ConfigService,
  ) {}

  async create(input: Omit<StaffSession, 'sid' | 'refreshHash'> & { refreshToken: string }): Promise<StaffSession> {
    const sid = randomBytes(24).toString('hex');
    const session: StaffSession = {
      sid,
      userId: input.userId,
      role: input.role,
      propertyId: input.propertyId,
      csrf: input.csrf,
      refreshHash: this.hash(input.refreshToken),
    };
    const ttl = this.refreshTtlSeconds();
    await this.redis.client.set(this.sidKey(sid), JSON.stringify(session), 'EX', ttl);
    await this.redis.client.set(this.refreshKey(session.refreshHash), sid, 'EX', ttl);
    await this.redis.client.sadd(this.userKey(input.userId), sid);
    await this.redis.client.expire(this.userKey(input.userId), ttl);
    return session;
  }

  async get(sid: string): Promise<StaffSession | null> {
    const raw = await this.redis.client.get(this.sidKey(sid));
    if (!raw) {
      return null;
    }
    return JSON.parse(raw) as StaffSession;
  }

  async require(sid: string): Promise<StaffSession> {
    const session = await this.get(sid);
    if (!session) {
      throw new UnauthorizedException('Session expired');
    }
    return session;
  }

  async setProperty(sid: string, propertyId: string): Promise<StaffSession> {
    const current = await this.require(sid);
    const ttl = await this.redis.client.ttl(this.sidKey(sid));
    if (ttl < 1) {
      throw new UnauthorizedException('Session expired');
    }
    const updated: StaffSession = { ...current, propertyId };
    await this.redis.client.set(this.sidKey(sid), JSON.stringify(updated), 'EX', ttl);
    return updated;
  }

  async rotate(
    refreshToken: string,
    next: { csrf: string; refreshToken: string },
  ): Promise<StaffSession> {
    const sid = await this.redis.client.get(this.refreshKey(this.hash(refreshToken)));
    if (!sid) {
      throw new UnauthorizedException('Session expired');
    }
    const current = await this.require(sid);
    await this.redis.client.del(this.refreshKey(current.refreshHash));
    const updated: StaffSession = {
      ...current,
      csrf: next.csrf,
      refreshHash: this.hash(next.refreshToken),
    };
    const ttl = this.refreshTtlSeconds();
    await this.redis.client.set(this.sidKey(sid), JSON.stringify(updated), 'EX', ttl);
    await this.redis.client.set(this.refreshKey(updated.refreshHash), sid, 'EX', ttl);
    return updated;
  }

  async revokeRefresh(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) {
      return;
    }
    const sid = await this.redis.client.get(this.refreshKey(this.hash(refreshToken)));
    await this.revokeSid(sid ?? undefined);
  }

  async revokeSid(sid: string | undefined): Promise<void> {
    if (!sid) {
      return;
    }
    const session = await this.get(sid);
    await this.redis.client.del(this.sidKey(sid));
    if (session) {
      await this.redis.client.del(this.refreshKey(session.refreshHash));
      await this.redis.client.srem(this.userKey(session.userId), sid);
    }
  }

  async revokeUser(userId: string): Promise<void> {
    const sids = await this.redis.client.smembers(this.userKey(userId));
    for (const sid of sids) {
      await this.revokeSid(sid);
    }
    await this.redis.client.del(this.userKey(userId));
  }

  private hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private sidKey(sid: string): string {
    return `staff:sid:${sid}`;
  }

  private refreshKey(hash: string): string {
    return `staff:refresh:${hash}`;
  }

  private userKey(userId: string): string {
    return `staff:user:${userId}`;
  }

  private refreshTtlSeconds(): number {
    return Math.floor(Number(this.config.getOrThrow('REFRESH_EXPIRES_MS')) / 1000);
  }
}
