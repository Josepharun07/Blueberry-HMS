import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Website reservation requests hold a room until the stay desk confirms
 * or the hold expires. This migration is for hosted databases that keep
 * DB_SYNCHRONIZE=false. Do not apply it from this change set automatically.
 */
export class BookingEngine1740000000008 implements MigrationInterface {
  name = 'BookingEngine1740000000008';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE bookings
        ADD COLUMN IF NOT EXISTS hold_expires_at timestamptz;

      CREATE INDEX IF NOT EXISTS bookings_room_stay_idx
        ON bookings (room_id, check_in_date, check_out_date)
        WHERE status NOT IN ('CANCELLED', 'NO_SHOW', 'CHECKED_OUT');

      CREATE INDEX IF NOT EXISTS bookings_pending_hold_idx
        ON bookings (hold_expires_at)
        WHERE status = 'PENDING' AND hold_expires_at IS NOT NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS bookings_pending_hold_idx;
      DROP INDEX IF EXISTS bookings_room_stay_idx;
      ALTER TABLE bookings DROP COLUMN IF EXISTS hold_expires_at;
    `);
  }
}
