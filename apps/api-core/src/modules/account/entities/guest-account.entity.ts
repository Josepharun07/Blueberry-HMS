import { Check, Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

/** A website guest signed in through Supabase Auth. Staff roles never live here. */
@Entity('guest_accounts')
@Check('guest_accounts_status_check', `"status" IN ('ACTIVE', 'SUSPENDED')`)
export class GuestAccount {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'supabase_user_id', type: 'uuid', unique: true })
  supabaseUserId: string;

  @Column({ type: 'varchar', length: 254 })
  email: string;

  @Column({ name: 'first_name', type: 'varchar', length: 80, default: '' })
  firstName: string;

  @Column({ name: 'last_name', type: 'varchar', length: 80, default: '' })
  lastName: string;

  @Column({ type: 'varchar', length: 30, default: '' })
  phone: string;

  @Column({ name: 'auth_provider', type: 'varchar', length: 80, default: 'email' })
  authProvider: string;

  @Column({ type: 'varchar', length: 20, default: 'ACTIVE' })
  status: 'ACTIVE' | 'SUSPENDED';

  @Column({ name: 'last_seen_at', type: 'timestamptz', nullable: true })
  lastSeenAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
