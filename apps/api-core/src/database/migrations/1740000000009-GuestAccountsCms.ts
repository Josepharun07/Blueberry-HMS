import { MigrationInterface, QueryRunner } from 'typeorm';

const NEW_TABLES = ['guest_accounts', 'guest_account_events', 'site_content_revisions', 'api_rate_limits'];

/**
 * Guest accounts backed by Supabase Auth, staff links to Supabase users,
 * website revision history, and shared rate-limit counters.
 * Apply before deploying the API that reads these columns.
 */
export class GuestAccountsCms1740000000009 implements MigrationInterface {
  name = 'GuestAccountsCms1740000000009';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE users
        ADD COLUMN IF NOT EXISTS supabase_user_id uuid,
        ADD COLUMN IF NOT EXISTS supabase_password_synced boolean NOT NULL DEFAULT false;
      CREATE UNIQUE INDEX IF NOT EXISTS users_supabase_user_id_idx ON users (supabase_user_id);

      CREATE TABLE IF NOT EXISTS guest_accounts (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        supabase_user_id uuid NOT NULL UNIQUE,
        email varchar(254) NOT NULL,
        first_name varchar(80) NOT NULL DEFAULT '',
        last_name varchar(80) NOT NULL DEFAULT '',
        phone varchar(30) NOT NULL DEFAULT '',
        auth_provider varchar(80) NOT NULL DEFAULT 'email',
        status varchar(20) NOT NULL DEFAULT 'ACTIVE',
        last_seen_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT guest_accounts_status_check CHECK (status IN ('ACTIVE', 'SUSPENDED'))
      );

      CREATE TABLE IF NOT EXISTS guest_account_events (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        guest_account_id uuid NOT NULL REFERENCES guest_accounts(id) ON DELETE CASCADE,
        booking_id uuid,
        event_type varchar(40) NOT NULL,
        details jsonb NOT NULL DEFAULT '{}'::jsonb,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS guest_account_events_account_idx
        ON guest_account_events (guest_account_id, created_at);

      ALTER TABLE bookings ADD COLUMN IF NOT EXISTS guest_account_id uuid
        REFERENCES guest_accounts(id) ON DELETE SET NULL;
      CREATE INDEX IF NOT EXISTS bookings_guest_account_idx ON bookings (guest_account_id);

      ALTER TABLE site_contents
        ADD COLUMN IF NOT EXISTS draft_version integer NOT NULL DEFAULT 1,
        ADD COLUMN IF NOT EXISTS published_version integer NOT NULL DEFAULT 0;

      CREATE TABLE IF NOT EXISTS site_content_revisions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        version integer NOT NULL,
        content jsonb NOT NULL,
        published_by uuid,
        note varchar(200) NOT NULL DEFAULT '',
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS site_content_revisions_property_idx
        ON site_content_revisions (property_id, version);

      INSERT INTO site_content_revisions (property_id, version, content, published_by, note, created_at)
      SELECT property_id, 1, published, updated_by, 'Published before revision history', COALESCE(published_at, now())
      FROM site_contents
      WHERE published IS NOT NULL AND published_version = 0
      ON CONFLICT (property_id, version) DO NOTHING;
      UPDATE site_contents SET published_version = 1
      WHERE published IS NOT NULL AND published_version = 0;

      CREATE TABLE IF NOT EXISTS api_rate_limits (
        bucket varchar(120) PRIMARY KEY,
        hits integer NOT NULL DEFAULT 0,
        reset_at timestamptz NOT NULL
      );
      CREATE INDEX IF NOT EXISTS api_rate_limits_reset_idx ON api_rate_limits (reset_at);
    `);

    for (const table of NEW_TABLES) {
      await queryRunner.query(`
        ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY;
        REVOKE ALL ON TABLE ${table} FROM PUBLIC;
        DO $$
        BEGIN
          IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
            REVOKE ALL ON TABLE ${table} FROM anon;
          END IF;
          IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
            REVOKE ALL ON TABLE ${table} FROM authenticated;
          END IF;
          IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'blueberry_api') THEN
            GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE ${table} TO blueberry_api;
          END IF;
          IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
            GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE ${table} TO service_role;
          END IF;
        END
        $$;
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS api_rate_limits;
      DROP TABLE IF EXISTS site_content_revisions;
      ALTER TABLE site_contents
        DROP COLUMN IF EXISTS draft_version,
        DROP COLUMN IF EXISTS published_version;
      DROP INDEX IF EXISTS bookings_guest_account_idx;
      ALTER TABLE bookings DROP COLUMN IF EXISTS guest_account_id;
      DROP TABLE IF EXISTS guest_account_events;
      DROP TABLE IF EXISTS guest_accounts;
      DROP INDEX IF EXISTS users_supabase_user_id_idx;
      ALTER TABLE users
        DROP COLUMN IF EXISTS supabase_user_id,
        DROP COLUMN IF EXISTS supabase_password_synced;
    `);
  }
}
