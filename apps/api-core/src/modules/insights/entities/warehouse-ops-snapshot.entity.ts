import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('warehouse_ops_snapshots')
export class WarehouseOpsSnapshot {
  @PrimaryColumn({ name: 'property_id', type: 'uuid' })
  propertyId: string;

  @Column({ name: 'business_date', type: 'date' })
  businessDate: string;

  @Column({ name: 'sellable_rooms', type: 'int', default: 0 })
  sellableRooms: number;

  @Column({ name: 'occupied_rooms', type: 'int', default: 0 })
  occupiedRooms: number;

  @Column({ name: 'arrivals_today', type: 'int', default: 0 })
  arrivalsToday: number;

  @Column({ name: 'departures_today', type: 'int', default: 0 })
  departuresToday: number;

  @Column({ name: 'open_checks', type: 'int', default: 0 })
  openChecks: number;

  @Column({ name: 'queued_tickets', type: 'int', default: 0 })
  queuedTickets: number;

  @Column({ name: 'oldest_ticket_minutes', type: 'int', default: 0 })
  oldestTicketMinutes: number;

  @Column({ name: 'spa_appointments_today', type: 'int', default: 0 })
  spaAppointmentsToday: number;

  @Column({ name: 'room_discrepancies', type: 'int', default: 0 })
  roomDiscrepancies: number;

  @Column({ name: 'refreshed_at', type: 'timestamptz' })
  refreshedAt: Date;
}
