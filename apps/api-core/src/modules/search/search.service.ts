import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

@Injectable()
export class SearchService {
  constructor(private readonly dataSource: DataSource) {}

  async search(propertyId: string, query: string) {
    const term = query.replace(/[\u0000-\u001F\u007F]/g, '').trim();
    if (term.length < 2 || term.length > 80) {
      throw new BadRequestException('Search query must be between 2 and 80 characters');
    }
    const [guests, bookings, menu] = await Promise.all([
      this.dataSource.query(
        `SELECT id, first_name AS "firstName", last_name AS "lastName", email
         FROM guests
         WHERE property_id = $1
           AND to_tsvector('simple', coalesce(first_name, '') || ' ' || coalesce(last_name, '') || ' ' || coalesce(email, '') || ' ' || coalesce(phone, ''))
             @@ plainto_tsquery('simple', $2)
         ORDER BY last_name ASC
         LIMIT 20`,
        [propertyId, term],
      ),
      this.dataSource.query(
        `SELECT b.id, b.confirmation_number AS "confirmationNumber", b.status, b.check_in_date AS "checkInDate"
         FROM bookings b
         JOIN guests g ON g.id = b.guest_id
         WHERE b.property_id = $1
           AND (
             b.confirmation_number ILIKE $2 ESCAPE '\'
             OR g.first_name ILIKE $2 ESCAPE '\'
             OR g.last_name ILIKE $2 ESCAPE '\'
           )
         ORDER BY b.created_at DESC
         LIMIT 20`,
        [propertyId, `%${term.replace(/[\\%_]/g, '\\$&')}%`],
      ),
      this.dataSource.query(
        `SELECT id, name, category, price_paise AS "pricePaise"
         FROM menu_items
         WHERE property_id = $1
           AND deleted_at IS NULL
           AND name ILIKE $2 ESCAPE '\'
         ORDER BY name ASC
         LIMIT 20`,
        [propertyId, `%${term.replace(/[\\%_]/g, '\\$&')}%`],
      ),
    ]);
    return { guests, bookings, menu };
  }
}
