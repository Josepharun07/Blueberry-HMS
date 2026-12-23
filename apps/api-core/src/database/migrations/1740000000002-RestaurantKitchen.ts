import { MigrationInterface, QueryRunner } from 'typeorm';

export class RestaurantKitchen1740000000002 implements MigrationInterface {
  name = 'RestaurantKitchen1740000000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS prep_stations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        code varchar(40) NOT NULL,
        name varchar(80) NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz,
        UNIQUE (property_id, code)
      );
      CREATE TABLE IF NOT EXISTS menu_items (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        station_id uuid NOT NULL,
        name varchar(120) NOT NULL,
        category varchar(40) NOT NULL,
        price_paise int NOT NULL,
        is_available boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz,
        UNIQUE (property_id, name)
      );
      CREATE TABLE IF NOT EXISTS inventory_items (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        name varchar(120) NOT NULL,
        unit varchar(20) NOT NULL,
        quantity_on_hand int NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz,
        UNIQUE (property_id, name)
      );
      CREATE TABLE IF NOT EXISTS recipe_lines (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        menu_item_id uuid NOT NULL,
        inventory_item_id uuid NOT NULL,
        quantity int NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz,
        UNIQUE (menu_item_id, inventory_item_id)
      );
      CREATE TABLE IF NOT EXISTS dining_tables (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        label varchar(20) NOT NULL,
        seats int NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz,
        UNIQUE (property_id, label)
      );
      CREATE TABLE IF NOT EXISTS outlet_orders (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        table_id uuid NOT NULL,
        opened_by uuid NOT NULL,
        status varchar(20) NOT NULL DEFAULT 'OPEN',
        fired_at timestamptz,
        closed_at timestamptz,
        settlement varchar(20),
        booking_id uuid,
        subtotal_paise int NOT NULL DEFAULT 0,
        tax_paise int NOT NULL DEFAULT 0,
        total_paise int NOT NULL DEFAULT 0,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz
      );
      CREATE TABLE IF NOT EXISTS outlet_order_lines (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        order_id uuid NOT NULL,
        menu_item_id uuid NOT NULL,
        name varchar(120) NOT NULL,
        quantity int NOT NULL,
        unit_price_paise int NOT NULL,
        station_id uuid NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz
      );
      CREATE TABLE IF NOT EXISTS kitchen_tickets (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        order_id uuid NOT NULL,
        station_id uuid NOT NULL,
        table_label varchar(20) NOT NULL,
        status varchar(20) NOT NULL DEFAULT 'QUEUED',
        fired_at timestamptz NOT NULL,
        items jsonb NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz
      );
      CREATE TABLE IF NOT EXISTS print_jobs (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        order_id uuid NOT NULL,
        station_code varchar(40) NOT NULL,
        status varchar(20) NOT NULL DEFAULT 'QUEUED',
        body text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS print_jobs;
      DROP TABLE IF EXISTS kitchen_tickets;
      DROP TABLE IF EXISTS outlet_order_lines;
      DROP TABLE IF EXISTS outlet_orders;
      DROP TABLE IF EXISTS dining_tables;
      DROP TABLE IF EXISTS recipe_lines;
      DROP TABLE IF EXISTS inventory_items;
      DROP TABLE IF EXISTS menu_items;
      DROP TABLE IF EXISTS prep_stations;
    `);
  }
}
