import { MigrationInterface, QueryRunner } from 'typeorm';

const NEW_TABLES = ['dining_floor_settings'];

/** Restaurant floor layout, combined tables, status colours, and table-edit assignment. */
export class RestaurantFloor1740000000012 implements MigrationInterface {
  name = 'RestaurantFloor1740000000012';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE dining_tables ADD COLUMN IF NOT EXISTS zone varchar(40) NOT NULL DEFAULT 'Main room';
      ALTER TABLE dining_tables ADD COLUMN IF NOT EXISTS pos_x int NOT NULL DEFAULT 80;
      ALTER TABLE dining_tables ADD COLUMN IF NOT EXISTS pos_y int NOT NULL DEFAULT 80;
      ALTER TABLE dining_tables ADD COLUMN IF NOT EXISTS combined_group_id uuid;
      CREATE INDEX IF NOT EXISTS dining_tables_combined_group_idx ON dining_tables (property_id, combined_group_id);

      ALTER TABLE users ADD COLUMN IF NOT EXISTS can_edit_dining_tables boolean NOT NULL DEFAULT false;

      CREATE TABLE IF NOT EXISTS dining_floor_settings (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL UNIQUE,
        zones jsonb NOT NULL DEFAULT '["Main room","Patio","Terrace"]'::jsonb,
        status_colours jsonb NOT NULL DEFAULT '{"VACANT":"#3f9d4a","OCCUPIED":"#d4b106","FIRED":"#2b7fbf"}'::jsonb,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz
      );
    `);

    await queryRunner.query(`
      WITH ranked AS (
        SELECT id,
               ROW_NUMBER() OVER (PARTITION BY property_id ORDER BY label) AS n
        FROM dining_tables
        WHERE deleted_at IS NULL
      )
      UPDATE dining_tables AS tables
      SET pos_x = 72 + ((ranked.n - 1) % 4) * 180,
          pos_y = 72 + ((ranked.n - 1) / 4) * 150,
          zone = COALESCE(NULLIF(tables.zone, ''), 'Main room')
      FROM ranked
      WHERE tables.id = ranked.id
        AND tables.pos_x = 80
        AND tables.pos_y = 80;
    `);

    await queryRunner.query(`
      INSERT INTO dining_tables (property_id, label, seats, zone, pos_x, pos_y)
      SELECT DISTINCT tables.property_id, extra.label, extra.seats, extra.zone, extra.pos_x, extra.pos_y
      FROM dining_tables AS tables
      CROSS JOIN (
        VALUES
          ('T5', 8, 'Main room', 360, 270),
          ('T6', 2, 'Patio', 90, 90),
          ('T7', 4, 'Terrace', 110, 100)
      ) AS extra(label, seats, zone, pos_x, pos_y)
      WHERE tables.deleted_at IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM dining_tables AS existing
          WHERE existing.property_id = tables.property_id
            AND existing.label = extra.label
            AND existing.deleted_at IS NULL
        );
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
      DROP TABLE IF EXISTS dining_floor_settings;
      DROP INDEX IF EXISTS dining_tables_combined_group_idx;
      ALTER TABLE dining_tables DROP COLUMN IF EXISTS combined_group_id;
      ALTER TABLE dining_tables DROP COLUMN IF EXISTS pos_y;
      ALTER TABLE dining_tables DROP COLUMN IF EXISTS pos_x;
      ALTER TABLE dining_tables DROP COLUMN IF EXISTS zone;
      ALTER TABLE users DROP COLUMN IF EXISTS can_edit_dining_tables;
    `);
  }
}
