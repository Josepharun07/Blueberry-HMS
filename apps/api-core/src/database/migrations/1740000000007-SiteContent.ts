import { MigrationInterface, QueryRunner } from 'typeorm';

export class SiteContent1740000000007 implements MigrationInterface {
  name = 'SiteContent1740000000007';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS site_contents (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL UNIQUE,
        draft jsonb NOT NULL,
        published jsonb,
        published_at timestamptz,
        updated_by uuid,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      ALTER TABLE site_contents ENABLE ROW LEVEL SECURITY;
      REVOKE ALL ON TABLE site_contents FROM PUBLIC;
    `);
    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
          REVOKE ALL ON TABLE site_contents FROM anon;
        END IF;
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
          REVOKE ALL ON TABLE site_contents FROM authenticated;
        END IF;
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'blueberry_api') THEN
          GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE site_contents TO blueberry_api;
        END IF;
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
          GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE site_contents TO service_role;
        END IF;
      END
      $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS site_contents');
  }
}
