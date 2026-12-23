import { MigrationInterface, QueryRunner } from 'typeorm';

export class InsightsWarehouse1740000000005 implements MigrationInterface {
  name = 'InsightsWarehouse1740000000005';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS warehouse_daily_snapshots (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        business_date date NOT NULL,
        sellable_rooms int NOT NULL DEFAULT 0,
        occupied_rooms int NOT NULL DEFAULT 0,
        arrivals int NOT NULL DEFAULT 0,
        departures int NOT NULL DEFAULT 0,
        room_revenue_paise bigint NOT NULL DEFAULT 0,
        fnb_revenue_paise bigint NOT NULL DEFAULT 0,
        spa_revenue_paise bigint NOT NULL DEFAULT 0,
        activity_revenue_paise bigint NOT NULL DEFAULT 0,
        package_revenue_paise bigint NOT NULL DEFAULT 0,
        other_revenue_paise bigint NOT NULL DEFAULT 0,
        payments_paise bigint NOT NULL DEFAULT 0,
        refreshed_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (property_id, business_date)
      );

      CREATE TABLE IF NOT EXISTS warehouse_ops_snapshots (
        property_id uuid PRIMARY KEY,
        business_date date NOT NULL,
        sellable_rooms int NOT NULL DEFAULT 0,
        occupied_rooms int NOT NULL DEFAULT 0,
        arrivals_today int NOT NULL DEFAULT 0,
        departures_today int NOT NULL DEFAULT 0,
        open_checks int NOT NULL DEFAULT 0,
        queued_tickets int NOT NULL DEFAULT 0,
        oldest_ticket_minutes int NOT NULL DEFAULT 0,
        spa_appointments_today int NOT NULL DEFAULT 0,
        room_discrepancies int NOT NULL DEFAULT 0,
        refreshed_at timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS warehouse_projection_cursors (
        property_id uuid PRIMARY KEY,
        last_folio_created_at timestamptz,
        projected_through date,
        updated_at timestamptz NOT NULL DEFAULT now()
      );

      CREATE INDEX IF NOT EXISTS warehouse_daily_property_date_idx
        ON warehouse_daily_snapshots (property_id, business_date DESC);
      CREATE INDEX IF NOT EXISTS folio_lines_property_business_idx
        ON folio_lines (property_id, business_date);
      CREATE INDEX IF NOT EXISTS folio_lines_property_created_idx
        ON folio_lines (property_id, created_at);
      CREATE INDEX IF NOT EXISTS bookings_property_dates_idx
        ON bookings (property_id, check_in_date, check_out_date);
      CREATE INDEX IF NOT EXISTS bookings_property_status_idx
        ON bookings (property_id, status);
      CREATE INDEX IF NOT EXISTS rooms_property_active_idx
        ON rooms (property_id, is_active);
      CREATE INDEX IF NOT EXISTS outlet_orders_property_status_idx
        ON outlet_orders (property_id, status);
      CREATE INDEX IF NOT EXISTS kitchen_tickets_property_status_idx
        ON kitchen_tickets (property_id, status);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS kitchen_tickets_property_status_idx;
      DROP INDEX IF EXISTS outlet_orders_property_status_idx;
      DROP INDEX IF EXISTS rooms_property_active_idx;
      DROP INDEX IF EXISTS bookings_property_status_idx;
      DROP INDEX IF EXISTS bookings_property_dates_idx;
      DROP INDEX IF EXISTS folio_lines_property_created_idx;
      DROP INDEX IF EXISTS folio_lines_property_business_idx;
      DROP INDEX IF EXISTS warehouse_daily_property_date_idx;
      DROP TABLE IF EXISTS warehouse_projection_cursors;
      DROP TABLE IF EXISTS warehouse_ops_snapshots;
      DROP TABLE IF EXISTS warehouse_daily_snapshots;
    `);
  }
}
