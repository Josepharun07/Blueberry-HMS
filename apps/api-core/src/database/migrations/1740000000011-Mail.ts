import { MigrationInterface, QueryRunner } from 'typeorm';

const NEW_TABLES = ['mail_settings', 'mail_templates'];

/** Outgoing mail settings and editable templates. Sending still needs Resend configuration. */
export class Mail1740000000011 implements MigrationInterface {
  name = 'Mail1740000000011';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS mail_settings (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL UNIQUE,
        reply_to varchar(254) NOT NULL DEFAULT '',
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS mail_templates (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        key varchar(40) NOT NULL,
        name varchar(80) NOT NULL,
        subject varchar(160) NOT NULL,
        body text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS mail_templates_property_key_idx ON mail_templates (property_id, key);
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
      DROP TABLE IF EXISTS mail_templates;
      DROP TABLE IF EXISTS mail_settings;
    `);
  }
}
