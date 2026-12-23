import { MigrationInterface, QueryRunner } from 'typeorm';

export class ReadIndexes1740000000006 implements MigrationInterface {
  name = 'ReadIndexes1740000000006';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS payments_booking_created_idx
        ON payments (booking_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS bookings_property_created_idx
        ON bookings (property_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS guests_property_created_idx
        ON guests (property_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS users_property_idx
        ON users (property_id)
        WHERE deleted_at IS NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS payments_booking_created_idx;
      DROP INDEX IF EXISTS bookings_property_created_idx;
      DROP INDEX IF EXISTS guests_property_created_idx;
      DROP INDEX IF EXISTS users_property_idx;
    `);
  }
}
