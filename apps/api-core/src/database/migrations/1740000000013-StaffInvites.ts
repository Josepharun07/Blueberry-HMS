import { MigrationInterface, QueryRunner } from 'typeorm';

const NEW_TABLES = ['staff_invites'];

/** Pending staff invites. The assigned role stays on this row until the person accepts. */
export class StaffInvites1740000000013 implements MigrationInterface {
  name = 'StaffInvites1740000000013';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS staff_invites (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        email varchar(100) NOT NULL,
        first_name varchar(100) NOT NULL,
        last_name varchar(100) NOT NULL,
        role users_role_enum NOT NULL,
        status varchar(20) NOT NULL DEFAULT 'PENDING',
        invited_by uuid,
        user_id uuid,
        supabase_user_id uuid,
        accepted_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz
      );
      CREATE UNIQUE INDEX IF NOT EXISTS staff_invites_pending_email_idx
        ON staff_invites (lower(email))
        WHERE deleted_at IS NULL AND status = 'PENDING';
      CREATE INDEX IF NOT EXISTS staff_invites_property_idx ON staff_invites (property_id, status);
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
      DROP TABLE IF EXISTS staff_invites;
    `);
  }
}
