import { DataSource } from 'typeorm';
import { SessionStoreClient } from './session-store';

/**
 * Redis-shaped session store backed by Postgres.
 * Used when a hosted Redis is not available. Values expire by timestamp.
 */
export class PostgresSessionStore implements SessionStoreClient {
  private ready: Promise<void> | null = null;

  constructor(private readonly dataSource: DataSource) {}

  private ensure(): Promise<void> {
    if (!this.ready) {
      this.ready = this.dataSource.query(`
        CREATE TABLE IF NOT EXISTS staff_session_kv (
          store_key text PRIMARY KEY,
          store_value text NOT NULL,
          expires_at timestamptz NOT NULL
        );
        CREATE TABLE IF NOT EXISTS staff_session_sets (
          store_key text NOT NULL,
          member text NOT NULL,
          expires_at timestamptz NOT NULL,
          PRIMARY KEY (store_key, member)
        );
      `).then(() => undefined);
    }
    return this.ready;
  }

  async set(key: string, value: string, mode: 'EX', ttlSeconds: number): Promise<void> {
    if (mode !== 'EX') {
      throw new Error('Session store only supports EX expiry');
    }
    await this.ensure();
    await this.dataSource.query(
      `INSERT INTO staff_session_kv (store_key, store_value, expires_at)
       VALUES ($1, $2, NOW() + ($3 * INTERVAL '1 second'))
       ON CONFLICT (store_key)
       DO UPDATE SET store_value = EXCLUDED.store_value, expires_at = EXCLUDED.expires_at`,
      [key, value, ttlSeconds],
    );
  }

  async get(key: string): Promise<string | null> {
    await this.ensure();
    const rows = await this.dataSource.query(
      `SELECT store_value FROM staff_session_kv
       WHERE store_key = $1 AND expires_at > NOW()`,
      [key],
    );
    return rows[0]?.store_value ?? null;
  }

  async del(...keys: string[]): Promise<void> {
    if (keys.length === 0) return;
    await this.ensure();
    await this.dataSource.query(`DELETE FROM staff_session_kv WHERE store_key = ANY($1::text[])`, [keys]);
    await this.dataSource.query(`DELETE FROM staff_session_sets WHERE store_key = ANY($1::text[])`, [keys]);
  }

  async sadd(key: string, member: string): Promise<void> {
    await this.ensure();
    await this.dataSource.query(
      `INSERT INTO staff_session_sets (store_key, member, expires_at)
       VALUES ($1, $2, NOW() + INTERVAL '7 days')
       ON CONFLICT (store_key, member)
       DO UPDATE SET expires_at = EXCLUDED.expires_at`,
      [key, member],
    );
  }

  async expire(key: string, ttlSeconds: number): Promise<void> {
    await this.ensure();
    await this.dataSource.query(
      `UPDATE staff_session_sets
       SET expires_at = NOW() + ($2 * INTERVAL '1 second')
       WHERE store_key = $1`,
      [key, ttlSeconds],
    );
  }

  async srem(key: string, member: string): Promise<void> {
    await this.ensure();
    await this.dataSource.query(
      `DELETE FROM staff_session_sets WHERE store_key = $1 AND member = $2`,
      [key, member],
    );
  }

  async smembers(key: string): Promise<string[]> {
    await this.ensure();
    const rows = await this.dataSource.query(
      `SELECT member FROM staff_session_sets
       WHERE store_key = $1 AND expires_at > NOW()`,
      [key],
    );
    return rows.map((row: { member: string }) => row.member);
  }

  async ttl(key: string): Promise<number> {
    await this.ensure();
    const rows = await this.dataSource.query(
      `SELECT GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (expires_at - NOW()))))::int AS ttl
       FROM staff_session_kv
       WHERE store_key = $1 AND expires_at > NOW()`,
      [key],
    );
    return rows[0]?.ttl == null ? -2 : Number(rows[0].ttl);
  }

  async quit(): Promise<void> {
    return;
  }
}
