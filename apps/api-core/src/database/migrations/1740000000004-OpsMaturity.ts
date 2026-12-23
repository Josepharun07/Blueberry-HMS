import { MigrationInterface, QueryRunner } from 'typeorm';

export class OpsMaturity1740000000004 implements MigrationInterface {
  name = 'OpsMaturity1740000000004';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE properties ADD COLUMN IF NOT EXISTS business_date date;
      ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS par_level int NOT NULL DEFAULT 0;
      ALTER TABLE folio_lines ADD COLUMN IF NOT EXISTS business_date date;

      CREATE TABLE IF NOT EXISTS night_audit_runs (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        business_date date NOT NULL,
        status varchar(32) NOT NULL,
        exceptions jsonb NOT NULL DEFAULT '[]'::jsonb,
        started_by uuid NOT NULL,
        closed_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz,
        UNIQUE (property_id, business_date)
      );

      CREATE TABLE IF NOT EXISTS suppliers (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        name varchar(120) NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz,
        UNIQUE (property_id, name)
      );

      CREATE TABLE IF NOT EXISTS purchase_orders (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        supplier_id uuid NOT NULL,
        status varchar(20) NOT NULL DEFAULT 'DRAFT',
        created_by uuid NOT NULL,
        received_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz
      );
      CREATE INDEX IF NOT EXISTS purchase_orders_property_status_idx
        ON purchase_orders (property_id, status);

      CREATE TABLE IF NOT EXISTS purchase_order_lines (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        purchase_order_id uuid NOT NULL,
        inventory_item_id uuid NOT NULL,
        quantity int NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz
      );

      CREATE TABLE IF NOT EXISTS lock_jobs (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        booking_id uuid NOT NULL,
        room_id uuid NOT NULL,
        action varchar(20) NOT NULL,
        status varchar(20) NOT NULL DEFAULT 'QUEUED',
        detail varchar(200),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz
      );
      CREATE INDEX IF NOT EXISTS lock_jobs_property_status_idx
        ON lock_jobs (property_id, status);

      CREATE TABLE IF NOT EXISTS channel_events (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        channel varchar(40) NOT NULL,
        external_id varchar(80) NOT NULL,
        booking_id uuid,
        payload_hash varchar(64) NOT NULL,
        status varchar(20) NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz,
        UNIQUE (property_id, channel, external_id)
      );

      CREATE TABLE IF NOT EXISTS pos_drafts (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        client_draft_id varchar(64) NOT NULL,
        table_id uuid NOT NULL,
        lines jsonb NOT NULL,
        status varchar(20) NOT NULL DEFAULT 'OPEN',
        created_by uuid NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz,
        UNIQUE (property_id, client_draft_id)
      );

      CREATE INDEX IF NOT EXISTS guests_search_idx ON guests USING gin (
        to_tsvector('simple', coalesce(first_name, '') || ' ' || coalesce(last_name, '') || ' ' || coalesce(email, '') || ' ' || coalesce(phone, ''))
      );
      CREATE INDEX IF NOT EXISTS bookings_confirmation_idx ON bookings (property_id, confirmation_number);
      CREATE INDEX IF NOT EXISTS menu_items_name_idx ON menu_items (property_id, name);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS menu_items_name_idx;
      DROP INDEX IF EXISTS bookings_confirmation_idx;
      DROP INDEX IF EXISTS guests_search_idx;
      DROP TABLE IF EXISTS pos_drafts;
      DROP TABLE IF EXISTS channel_events;
      DROP TABLE IF EXISTS lock_jobs;
      DROP TABLE IF EXISTS purchase_order_lines;
      DROP TABLE IF EXISTS purchase_orders;
      DROP TABLE IF EXISTS suppliers;
      DROP TABLE IF EXISTS night_audit_runs;
      ALTER TABLE folio_lines DROP COLUMN IF EXISTS business_date;
      ALTER TABLE inventory_items DROP COLUMN IF EXISTS par_level;
      ALTER TABLE properties DROP COLUMN IF EXISTS business_date;
    `);
  }
}
