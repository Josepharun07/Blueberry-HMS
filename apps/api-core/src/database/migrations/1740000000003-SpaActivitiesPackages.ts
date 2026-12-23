import { MigrationInterface, QueryRunner } from 'typeorm';

export class SpaActivitiesPackages1740000000003 implements MigrationInterface {
  name = 'SpaActivitiesPackages1740000000003';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS spa_resources (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        name varchar(80) NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz,
        UNIQUE (property_id, name)
      );
      CREATE TABLE IF NOT EXISTS spa_services (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        name varchar(120) NOT NULL,
        duration_minutes int NOT NULL,
        price_paise int NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz,
        UNIQUE (property_id, name)
      );
      CREATE TABLE IF NOT EXISTS spa_appointments (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        service_id uuid NOT NULL,
        resource_id uuid NOT NULL,
        guest_id uuid NOT NULL,
        booking_id uuid,
        guest_name varchar(160) NOT NULL,
        service_name varchar(120) NOT NULL,
        resource_name varchar(80) NOT NULL,
        starts_at timestamptz NOT NULL,
        ends_at timestamptz NOT NULL,
        status varchar(20) NOT NULL DEFAULT 'BOOKED',
        price_paise int NOT NULL,
        settlement varchar(20),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz
      );
      CREATE TABLE IF NOT EXISTS activity_sessions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        name varchar(120) NOT NULL,
        starts_at timestamptz NOT NULL,
        capacity int NOT NULL,
        price_paise int NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz
      );
      CREATE TABLE IF NOT EXISTS activity_bookings (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        session_id uuid NOT NULL,
        guest_id uuid NOT NULL,
        booking_id uuid,
        guest_name varchar(160) NOT NULL,
        seats int NOT NULL,
        status varchar(20) NOT NULL DEFAULT 'BOOKED',
        charged_paise int NOT NULL DEFAULT 0,
        settlement varchar(20),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz
      );
      CREATE TABLE IF NOT EXISTS stay_packages (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        code varchar(40) NOT NULL,
        name varchar(120) NOT NULL,
        price_paise int NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz,
        UNIQUE (property_id, code)
      );
      CREATE TABLE IF NOT EXISTS package_inclusions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        package_id uuid NOT NULL,
        kind varchar(20) NOT NULL,
        ref_id uuid NOT NULL,
        quantity int NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz,
        UNIQUE (package_id, kind, ref_id)
      );
      CREATE TABLE IF NOT EXISTS booking_packages (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        booking_id uuid NOT NULL,
        package_id uuid NOT NULL,
        price_paise int NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz,
        UNIQUE (booking_id, package_id)
      );
      CREATE TABLE IF NOT EXISTS package_redemptions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        property_id uuid NOT NULL,
        booking_package_id uuid NOT NULL,
        kind varchar(20) NOT NULL,
        ref_id uuid NOT NULL,
        quantity int NOT NULL,
        source_id uuid NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS package_redemptions;
      DROP TABLE IF EXISTS booking_packages;
      DROP TABLE IF EXISTS package_inclusions;
      DROP TABLE IF EXISTS stay_packages;
      DROP TABLE IF EXISTS activity_bookings;
      DROP TABLE IF EXISTS activity_sessions;
      DROP TABLE IF EXISTS spa_appointments;
      DROP TABLE IF EXISTS spa_services;
      DROP TABLE IF EXISTS spa_resources;
    `);
  }
}
