import * as path from 'path';
import * as dotenv from 'dotenv';
import { NestFactory } from '@nestjs/core';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { AppModule } from '../../app.module';
import { Room, RoomStatus, RoomType } from '../../modules/rooms/entities/room.entity';
import { User } from '../../modules/user/entities/user.entity';
import { UserRole } from '../../common/enums/user-role.enum';
import { UserStatus } from '../../common/enums/user-status.enum';
import { Property } from '../../modules/property/entities/property.entity';
import { Guest } from '../../modules/guests/entities/guest.entity';
import { Booking, BookingStatus, PaymentStatus } from '../../modules/bookings/entities/booking.entity';
import { Payment, PaymentEntryType, PaymentMethod } from '../../modules/bookings/entities/payment.entity';
import { StaffNotification } from '../../modules/notifications/entities/staff-notification.entity';
import { DataSource } from 'typeorm';
import { FolioService } from '../../modules/folio/folio.service';
import { Folio } from '../../modules/folio/entities/folio.entity';
import { FolioLine, FolioLineKind } from '../../modules/folio/entities/folio-line.entity';
import { decimalToPaise } from '../../common/money/money';
import { PrepStation } from '../../modules/fnb/entities/prep-station.entity';
import { MenuItem } from '../../modules/fnb/entities/menu-item.entity';
import { InventoryItem } from '../../modules/fnb/entities/inventory-item.entity';
import { RecipeLine } from '../../modules/fnb/entities/recipe-line.entity';
import { DiningTable } from '../../modules/fnb/entities/dining-table.entity';
import { SpaResource } from '../../modules/wellness/entities/spa-resource.entity';
import { SpaService } from '../../modules/wellness/entities/spa-service.entity';
import { ActivitySession } from '../../modules/wellness/entities/activity-session.entity';
import { StayPackage } from '../../modules/wellness/entities/stay-package.entity';
import { PackageInclusion } from '../../modules/wellness/entities/package-inclusion.entity';

dotenv.config({ path: path.resolve(__dirname, '../../../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

function required(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === '') {
    throw new Error(`Missing required environment variable ${name}`);
  }
  return value.trim();
}

async function seed() {
  if (process.env.SEED_ENABLED !== 'true') {
    console.log('SEED_ENABLED is not true. Nothing was written.');
    return;
  }
  if (process.env.NODE_ENV === 'production' && process.env.SEED_ALLOW_PRODUCTION !== 'true') {
    throw new Error('Refusing to seed production. Set SEED_ALLOW_PRODUCTION=true to override.');
  }

  const email = required('SEED_ADMIN_EMAIL');
  const password = required('SEED_ADMIN_PASSWORD');
  const firstName = required('SEED_ADMIN_FIRST_NAME');
  const lastName = required('SEED_ADMIN_LAST_NAME');
  if (password.length < 12) {
    throw new Error('SEED_ADMIN_PASSWORD must be at least 12 characters');
  }
  const deskPassword = required('SEED_DESK_PASSWORD');
  const housekeepingPassword = required('SEED_HOUSEKEEPING_PASSWORD');
  const managerPassword = required('SEED_MANAGER_PASSWORD');
  const kitchenPassword = process.env.SEED_KITCHEN_PASSWORD?.trim() ?? '';
  for (const [name, value] of [
    ['SEED_DESK_PASSWORD', deskPassword],
    ['SEED_HOUSEKEEPING_PASSWORD', housekeepingPassword],
    ['SEED_MANAGER_PASSWORD', managerPassword],
  ] as const) {
    if (value.length < 12) {
      throw new Error(`${name} must be at least 12 characters`);
    }
  }

  const app = await NestFactory.createApplicationContext(AppModule);
  const roomRepo = app.get(getRepositoryToken(Room));
  const userRepo = app.get(getRepositoryToken(User));
  const propertyRepo = app.get(getRepositoryToken(Property));
  const guestRepo = app.get(getRepositoryToken(Guest));
  const bookingRepo = app.get(getRepositoryToken(Booking));
  const notificationRepo = app.get(getRepositoryToken(StaffNotification));
  const folioRepo = app.get(getRepositoryToken(Folio));
  const folios = app.get(FolioService);
  const dataSource = app.get(DataSource);

  let property = await propertyRepo.findOne({ where: { isActive: true } });
  if (!property) {
    property = await propertyRepo.save(
      propertyRepo.create({
        name: 'Blueberry Hills',
        tagline: 'A hill resort above the tea gardens of Munnar',
        domainUrl: 'blueberryhillsmunnar.in',
        address: 'Chithirapuram',
        city: 'Munnar',
        state: 'Kerala',
        country: 'India',
        phone: '+91 4865 230 100',
        email: 'stay@blueberryhillsmunnar.in',
        isActive: true,
        settings: {},
      }),
    );
    console.log('Property created');
  }

  const staff = [
    { email, password, firstName, lastName, role: UserRole.SUPER_ADMIN },
    {
      email: 'concierge@blueberryhillsmunnar.in',
      password: deskPassword,
      firstName: 'Meera',
      lastName: 'Nair',
      role: UserRole.FRONT_DESK,
    },
    {
      email: 'housekeeping@blueberryhillsmunnar.in',
      password: housekeepingPassword,
      firstName: 'Anil',
      lastName: 'Kumar',
      role: UserRole.HOUSEKEEPING,
    },
    {
      email: 'manager@blueberryhillsmunnar.in',
      password: managerPassword,
      firstName: 'Sara',
      lastName: 'Thomas',
      role: UserRole.MANAGER,
    },
  ];
  if (kitchenPassword) {
    if (kitchenPassword.length < 12) {
      throw new Error('SEED_KITCHEN_PASSWORD must be at least 12 characters');
    }
    staff.push({
      email: 'kitchen@blueberryhillsmunnar.in',
      password: kitchenPassword,
      firstName: 'Ravi',
      lastName: 'Menon',
      role: UserRole.KITCHEN,
    });
  }

  for (const person of staff) {
    const existing = await userRepo.findOne({ where: { email: person.email } });
    if (!existing) {
      await userRepo.save(
        userRepo.create({
          email: person.email,
          password: await bcrypt.hash(person.password, 12),
          firstName: person.firstName,
          lastName: person.lastName,
          role: person.role,
          status: UserStatus.ACTIVE,
          propertyId: property.id,
        }),
      );
      console.log(`Staff account created for ${person.role}`);
    } else {
      existing.propertyId = property.id;
      existing.password = await bcrypt.hash(person.password, 12);
      existing.role = person.role;
      existing.status = UserStatus.ACTIVE;
      await userRepo.save(existing);
    }
  }

  if ((await roomRepo.count()) === 0) {
    const rooms = [
      { roomNumber: '101', floor: 1, type: RoomType.STANDARD, basePrice: '3500.00', maxOccupancy: 2, viewType: 'Garden', description: 'Garden room with a quiet sit-out' },
      { roomNumber: '102', floor: 1, type: RoomType.STANDARD, basePrice: '3500.00', maxOccupancy: 2, viewType: 'Valley', description: 'Valley room facing the morning mist' },
      { roomNumber: '201', floor: 2, type: RoomType.DELUXE, basePrice: '5500.00', maxOccupancy: 3, viewType: 'Tea estate', description: 'Deluxe room with a balcony over the estate' },
      { roomNumber: '202', floor: 2, type: RoomType.DELUXE, basePrice: '5500.00', maxOccupancy: 3, viewType: 'Tea estate', description: 'Deluxe room with a writing desk' },
      { roomNumber: '301', floor: 3, type: RoomType.SUITE, basePrice: '8500.00', maxOccupancy: 4, viewType: 'Panoramic', description: 'Suite with a separate sitting room' },
      { roomNumber: '302', floor: 3, type: RoomType.FAMILY, basePrice: '7500.00', maxOccupancy: 5, viewType: 'Garden', description: 'Family room with two sleeping areas' },
    ];
    for (const roomData of rooms) {
      await roomRepo.save(
        roomRepo.create({
          ...roomData,
          propertyId: property.id,
          status: RoomStatus.AVAILABLE,
          amenities: ['WiFi', 'Hot water'],
        }),
      );
    }
    console.log('Room inventory created');
  } else {
    await roomRepo
      .createQueryBuilder()
      .update(Room)
      .set({ propertyId: property.id })
      .where('property_id IS NULL')
      .execute();
  }

  if ((await guestRepo.count()) === 0) {
    const guests = [
      { firstName: 'Emma', lastName: 'Wilson', email: 'emma.wilson@example.com', phone: '+919800000101', city: 'Kochi', country: 'India' },
      { firstName: 'Michael', lastName: 'Brown', email: 'michael.brown@example.com', phone: '+919800000102', city: 'Bengaluru', country: 'India' },
      { firstName: 'Daniel', lastName: 'Johnson', email: 'daniel.johnson@example.com', phone: '+919800000103', city: 'Chennai', country: 'India' },
      { firstName: 'Sophie', lastName: 'Davis', email: 'sophie.davis@example.com', phone: '+919800000104', city: 'Mumbai', country: 'India' },
    ];
    for (const guest of guests) {
      await guestRepo.save(
        guestRepo.create({
          ...guest,
          propertyId: property.id,
          idType: 'passport',
          idNumber: `SEED-${guest.phone.slice(-4)}`,
          nationality: 'Indian',
        }),
      );
    }
    console.log('Guest directory created');
  }

  await guestRepo
    .createQueryBuilder()
    .update(Guest)
    .set({ idType: 'passport', idNumber: 'SEED-DEMO', nationality: 'Indian', propertyId: property.id })
    .where('id_number IS NULL')
    .execute();

  if ((await bookingRepo.count()) === 0) {
    const guests = await guestRepo.find({ order: { createdAt: 'ASC' } });
    const rooms = await roomRepo.find({ order: { roomNumber: 'ASC' } });
    const today = new Date();
    const iso = (offset: number) => {
      const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + offset));
      return date.toISOString().slice(0, 10);
    };
    const samples = [
      { guest: guests[0], room: rooms[2], checkIn: iso(0), checkOut: iso(2), status: BookingStatus.CONFIRMED, total: '12320.00' },
      { guest: guests[1], room: rooms[0], checkIn: iso(-1), checkOut: iso(1), status: BookingStatus.CHECKED_IN, total: '7840.00' },
      { guest: guests[2], room: rooms[4], checkIn: iso(3), checkOut: iso(6), status: BookingStatus.CONFIRMED, total: '28560.00' },
      { guest: guests[3], room: rooms[1], checkIn: iso(-4), checkOut: iso(-2), status: BookingStatus.CHECKED_OUT, total: '7840.00' },
    ];
    for (const sample of samples) {
      if (!sample.guest || !sample.room) continue;
      const nights = Math.round(
        (Date.parse(`${sample.checkOut}T00:00:00Z`) - Date.parse(`${sample.checkIn}T00:00:00Z`)) / 86_400_000,
      );
      await bookingRepo.save(
        bookingRepo.create({
          propertyId: property.id,
          guestId: sample.guest.id,
          roomId: sample.room.id,
          checkInDate: sample.checkIn,
          checkOutDate: sample.checkOut,
          numberOfGuests: 2,
          numberOfNights: nights,
          roomRate: sample.room.basePrice,
          taxAmount: '0.00',
          discountAmount: '0.00',
          totalAmount: sample.total,
          paidAmount: sample.status === BookingStatus.CHECKED_OUT ? sample.total : '0.00',
          status: sample.status,
          paymentStatus: sample.status === BookingStatus.CHECKED_OUT ? PaymentStatus.PAID : PaymentStatus.PENDING,
          bookingSource: 'seed',
          confirmationNumber: `BHSEED${sample.room.roomNumber}`,
        }),
      );
      if (sample.status === BookingStatus.CHECKED_IN) {
        sample.room.status = RoomStatus.OCCUPIED;
        await roomRepo.save(sample.room);
      }
      if (sample.status === BookingStatus.CHECKED_OUT) {
        sample.room.status = RoomStatus.CLEANING;
        await roomRepo.save(sample.room);
      }
    }
    console.log('Sample reservations created');
  }

  await bookingRepo.query(`
    UPDATE bookings
    SET number_of_nights = (check_out_date - check_in_date)
    WHERE confirmation_number LIKE 'BHSEED%'
  `);

  const bookings = await bookingRepo.find();
  for (const booking of bookings) {
    const existingFolio = await folioRepo.findOne({ where: { bookingId: booking.id } });
    if (existingFolio || !booking.propertyId) continue;
    await dataSource.transaction(async (manager) => {
      await folios.openForBooking(manager, {
        propertyId: booking.propertyId as string,
        bookingId: booking.id,
        guestId: booking.guestId,
        roomPaise: decimalToPaise(booking.totalAmount),
        discountPaise: 0,
        taxPaise: 0,
      });
    });
  }

  for (const booking of bookings) {
    if (booking.status !== BookingStatus.CHECKED_OUT || !booking.propertyId) continue;
    const paidPaise = decimalToPaise(booking.paidAmount);
    const totalPaise = decimalToPaise(booking.totalAmount);
    if (paidPaise < totalPaise || paidPaise <= 0) continue;
    await dataSource.transaction(async (manager) => {
      const folio = await manager.findOne(Folio, { where: { bookingId: booking.id } });
      if (!folio) return;
      let receipt = await manager.findOne(Payment, {
        where: { bookingId: booking.id, entryType: PaymentEntryType.RECEIPT },
      });
      if (!receipt) {
        receipt = await manager.save(manager.create(Payment, {
          bookingId: booking.id,
          amount: booking.paidAmount,
          amountPaise: String(paidPaise),
          paymentMethod: PaymentMethod.CASH,
          entryType: PaymentEntryType.RECEIPT,
          idempotencyKey: `seed-checkout-${booking.id}`,
          notes: 'Seed checkout receipt',
        }));
      }
      const lines = await manager.find(FolioLine, { where: { folioId: folio.id } });
      const posted = lines.some((line) => line.kind === FolioLineKind.PAYMENT && line.sourceId === receipt.id);
      if (!posted) {
        await folios.postPayment(manager, booking.id, receipt.id, paidPaise);
      }
      const settled = await manager.find(FolioLine, { where: { folioId: folio.id } });
      const balance = settled.reduce((sum, line) => sum + Number(line.amountPaise), 0);
      if (balance !== 0) {
        throw new Error(`Seed checkout folio for ${booking.confirmationNumber} is not settled`);
      }
      await folios.closeForBooking(manager, booking.id);
    });
  }

  if ((await notificationRepo.count()) === 0) {
    await notificationRepo.save(
      notificationRepo.create({
        propertyId: property.id,
        category: 'system',
        title: 'Desk is ready',
        body: 'Blueberry Hills demo data is loaded for the stay desk.',
        href: '/',
      }),
    );
  }

  await seedRestaurant(app, property.id);
  await seedWellness(app, property.id);

  await app.close();
}

async function seedRestaurant(app: Awaited<ReturnType<typeof NestFactory.createApplicationContext>>, propertyId: string) {
  const stationRepo = app.get(getRepositoryToken(PrepStation));
  const menuRepo = app.get(getRepositoryToken(MenuItem));
  const inventoryRepo = app.get(getRepositoryToken(InventoryItem));
  const recipeRepo = app.get(getRepositoryToken(RecipeLine));
  const tableRepo = app.get(getRepositoryToken(DiningTable));
  if ((await stationRepo.count()) > 0) {
    return;
  }

  const kitchen = await stationRepo.save(stationRepo.create({ propertyId, code: 'KITCHEN', name: 'Hot kitchen' }));
  const bar = await stationRepo.save(stationRepo.create({ propertyId, code: 'BAR', name: 'Bar' }));
  const tea = await inventoryRepo.save(inventoryRepo.create({ propertyId, name: 'Tea leaves', unit: 'g', quantityOnHand: 2000 }));
  const rice = await inventoryRepo.save(inventoryRepo.create({ propertyId, name: 'Rice', unit: 'g', quantityOnHand: 8000 }));
  const coffee = await inventoryRepo.save(inventoryRepo.create({ propertyId, name: 'Coffee', unit: 'g', quantityOnHand: 1500 }));

  const dishes = [
    { name: 'Estate tea', category: 'Drinks', pricePaise: 12000, stationId: bar.id, ingredient: tea.id, quantity: 8 },
    { name: 'Filter coffee', category: 'Drinks', pricePaise: 14000, stationId: bar.id, ingredient: coffee.id, quantity: 12 },
    { name: 'Lemon rice', category: 'Mains', pricePaise: 28000, stationId: kitchen.id, ingredient: rice.id, quantity: 180 },
  ];
  for (const dish of dishes) {
    const item = await menuRepo.save(menuRepo.create({
      propertyId,
      stationId: dish.stationId,
      name: dish.name,
      category: dish.category,
      pricePaise: dish.pricePaise,
      isAvailable: true,
    }));
    await recipeRepo.save(recipeRepo.create({
      propertyId,
      menuItemId: item.id,
      inventoryItemId: dish.ingredient,
      quantity: dish.quantity,
    }));
  }
  for (const label of ['T1', 'T2', 'T3', 'T4']) {
    await tableRepo.save(tableRepo.create({ propertyId, label, seats: 4 }));
  }
  console.log('Restaurant menu and tables created');
}

async function seedWellness(app: Awaited<ReturnType<typeof NestFactory.createApplicationContext>>, propertyId: string) {
  const resourceRepo = app.get(getRepositoryToken(SpaResource));
  const serviceRepo = app.get(getRepositoryToken(SpaService));
  const sessionRepo = app.get(getRepositoryToken(ActivitySession));
  const packageRepo = app.get(getRepositoryToken(StayPackage));
  const inclusionRepo = app.get(getRepositoryToken(PackageInclusion));
  if ((await resourceRepo.count()) > 0) {
    return;
  }

  await resourceRepo.save(resourceRepo.create({ propertyId, name: 'Treatment room 1' }));
  await resourceRepo.save(resourceRepo.create({ propertyId, name: 'Treatment room 2' }));
  const massage = await serviceRepo.save(serviceRepo.create({
    propertyId,
    name: 'Ayurveda massage',
    durationMinutes: 60,
    pricePaise: 350000,
  }));
  await serviceRepo.save(serviceRepo.create({
    propertyId,
    name: 'Head massage',
    durationMinutes: 30,
    pricePaise: 180000,
  }));

  const tomorrow = new Date();
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  tomorrow.setUTCHours(4, 30, 0, 0);
  const walk = await sessionRepo.save(sessionRepo.create({
    propertyId,
    name: 'Plantation walk',
    startsAt: tomorrow,
    capacity: 8,
    pricePaise: 80000,
  }));
  const tastingAt = new Date(tomorrow);
  tastingAt.setUTCHours(9, 30, 0, 0);
  await sessionRepo.save(sessionRepo.create({
    propertyId,
    name: 'Tea tasting',
    startsAt: tastingAt,
    capacity: 10,
    pricePaise: 60000,
  }));

  const pack = await packageRepo.save(packageRepo.create({
    propertyId,
    code: 'HILLS',
    name: 'Hills retreat',
    pricePaise: 450000,
  }));
  await inclusionRepo.save(inclusionRepo.create({
    propertyId,
    packageId: pack.id,
    kind: 'SPA',
    refId: massage.id,
    quantity: 1,
  }));
  await inclusionRepo.save(inclusionRepo.create({
    propertyId,
    packageId: pack.id,
    kind: 'ACTIVITY',
    refId: walk.id,
    quantity: 2,
  }));
  console.log('Spa rooms, activities, and the hills package created');
}

seed().catch((error) => {
  console.error('Seeding failed');
  console.error(error instanceof Error ? error.message : 'Unknown error');
  process.exit(1);
});
