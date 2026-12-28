import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { createHash } from 'node:crypto';
import { DataSource } from 'typeorm';

/** Fixed-window counters in Postgres, so limits hold across serverless instances. */
@Injectable()
export class RateLimitService {
  private calls = 0;

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async consume(scope: string, subject: string, limit: number, windowSeconds: number): Promise<void> {
    const bucket = `${scope}:${createHash('sha256').update(subject).digest('hex').slice(0, 40)}`;
    const rows = (await this.dataSource.query(
      `INSERT INTO api_rate_limits (bucket, hits, reset_at)
       VALUES ($1, 1, now() + ($2 * interval '1 second'))
       ON CONFLICT (bucket) DO UPDATE SET
         hits = CASE WHEN api_rate_limits.reset_at <= now() THEN 1 ELSE api_rate_limits.hits + 1 END,
         reset_at = CASE WHEN api_rate_limits.reset_at <= now() THEN EXCLUDED.reset_at ELSE api_rate_limits.reset_at END
       RETURNING hits`,
      [bucket, windowSeconds],
    )) as Array<{ hits: number }>;
    this.calls += 1;
    if (this.calls % 100 === 1) {
      await this.dataSource.query(`DELETE FROM api_rate_limits WHERE reset_at < now() - interval '1 hour'`);
    }
    if ((rows[0]?.hits ?? 0) > limit) {
      throw new HttpException('Too many requests. Try again shortly.', HttpStatus.TOO_MANY_REQUESTS);
    }
  }
}
