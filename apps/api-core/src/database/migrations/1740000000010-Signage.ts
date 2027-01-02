import { MigrationInterface, QueryRunner } from 'typeorm';

const NEW_TABLES = ['signage_contents', 'signage_displays', 'signage_sessions'];

/** Digital signage contents, display accounts, and player sessions. */
export class Signage1740000000010 implements MigrationInterface {
  name = 'Signage1740000000010';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS signage_contents (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        name varchar(80) NOT NULL,
        kind varchar(20) NOT NULL,
        payload jsonb NOT NULL DEFAULT '{}'::jsonb,
        fit varchar(12) NOT NULL DEFAULT 'FIT',
        scale_percent integer NOT NULL DEFAULT 100,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT signage_contents_kind_check CHECK (kind IN ('VIDEO', 'IMAGE', 'SLIDESHOW', 'MUSIC', 'WEBSITE', 'TEXT')),
        CONSTRAINT signage_contents_fit_check CHECK (fit IN ('FIT', 'FILL', 'STRETCH'))
      );
      CREATE INDEX IF NOT EXISTS signage_contents_property_idx ON signage_contents (property_id, name);

      CREATE TABLE IF NOT EXISTS signage_displays (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        name varchar(80) NOT NULL,
        slug varchar(60) NOT NULL,
        username varchar(60) NOT NULL,
        password_hash varchar(255) NOT NULL,
        kind varchar(20) NOT NULL DEFAULT 'FRONT_DESK',
        content_id uuid REFERENCES signage_contents(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT signage_displays_kind_check CHECK (kind IN ('KITCHEN', 'FRONT_DESK'))
      );
      CREATE UNIQUE INDEX IF NOT EXISTS signage_displays_property_slug_idx ON signage_displays (property_id, slug);
      CREATE UNIQUE INDEX IF NOT EXISTS signage_displays_username_idx ON signage_displays (username);

      CREATE TABLE IF NOT EXISTS signage_sessions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        display_id uuid NOT NULL REFERENCES signage_displays(id) ON DELETE CASCADE,
        device_id varchar(80) NOT NULL,
        token_hash varchar(64) NOT NULL,
        user_agent varchar(240) NOT NULL DEFAULT '',
        last_seen_at timestamptz NOT NULL DEFAULT now(),
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS signage_sessions_display_idx ON signage_sessions (display_id, last_seen_at DESC);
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
      DROP TABLE IF EXISTS signage_sessions;
      DROP TABLE IF EXISTS signage_displays;
      DROP TABLE IF EXISTS signage_contents;
    `);
  }
}
