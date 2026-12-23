import * as path from 'path';
import * as dotenv from 'dotenv';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import * as bcrypt from 'bcryptjs';
import { DataSource } from 'typeorm';
import { AppModule } from '../../src/app.module';
import { Property } from '../../src/modules/property/entities/property.entity';
import { User } from '../../src/modules/user/entities/user.entity';
import { Room, RoomStatus, RoomType } from '../../src/modules/rooms/entities/room.entity';
import { Guest } from '../../src/modules/guests/entities/guest.entity';
import { UserRole } from '../../src/common/enums/user-role.enum';
import { UserStatus } from '../../src/common/enums/user-status.enum';

dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });

function integrationPassword(): string {
  const value = process.env.SEED_INTEGRATION_PASSWORD?.trim() ?? '';
  if (value.length < 12) {
    throw new Error('SEED_INTEGRATION_PASSWORD must be at least 12 characters');
  }
  return value;
}

const run = process.env.RUN_INTEGRATION === 'true' ? describe : describe.skip;

run('staff login and reservation create', () => {
  let app: INestApplication;
  let guestId = '';
  let roomId = '';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: false },
      }),
    );
    await app.init();

    const dataSource = app.get(DataSource);
    const propertyRepo = dataSource.getRepository(Property);
    let property = await propertyRepo.findOne({ where: { isActive: true } });
    if (!property) {
      property = await propertyRepo.save(
        propertyRepo.create({
          name: 'Blueberry Hills',
          domainUrl: 'blueberryhillsmunnar.in',
          city: 'Munnar',
          isActive: true,
          settings: {},
        }),
      );
    }
    const userRepo = dataSource.getRepository(User);
    const passwordHash = await bcrypt.hash(integrationPassword(), 12);
    const existingUser = await userRepo.findOne({ where: { email: 'desk-test@blueberryhills.example' } });
    if (!existingUser) {
      await userRepo.save(
        userRepo.create({
          email: 'desk-test@blueberryhills.example',
          password: passwordHash,
          firstName: 'Desk',
          lastName: 'Tester',
          role: UserRole.FRONT_DESK,
          status: UserStatus.ACTIVE,
          propertyId: property.id,
        }),
      );
    } else {
      existingUser.password = passwordHash;
      existingUser.propertyId = property.id;
      existingUser.status = UserStatus.ACTIVE;
      await userRepo.save(existingUser);
    }
    const roomRepo = dataSource.getRepository(Room);
    let room = await roomRepo.findOne({ where: { roomNumber: '901' } });
    if (!room) {
      room = await roomRepo.save(
        roomRepo.create({
          propertyId: property.id,
          roomNumber: '901',
          floor: 9,
          type: RoomType.DELUXE,
          status: RoomStatus.AVAILABLE,
          basePrice: '5500.00',
          maxOccupancy: 3,
          isActive: true,
        }),
      );
    }
    const guest = await dataSource.getRepository(Guest).save(
      dataSource.getRepository(Guest).create({
        propertyId: property.id,
        firstName: 'Test',
        lastName: 'Guest',
        email: `guest-${Date.now()}@example.com`,
        phone: '+919800009999',
      }),
    );
    roomId = room.id;
    guestId = guest.id;
    await dataSource.query(`DELETE FROM folio_lines WHERE folio_id IN (SELECT id FROM folios WHERE booking_id IN (SELECT id FROM bookings WHERE room_id = $1))`, [roomId]);
    await dataSource.query(`DELETE FROM folios WHERE booking_id IN (SELECT id FROM bookings WHERE room_id = $1)`, [roomId]);
    await dataSource.query(`DELETE FROM payments WHERE booking_id IN (SELECT id FROM bookings WHERE room_id = $1)`, [roomId]);
    await dataSource.query(`DELETE FROM bookings WHERE room_id = $1`, [roomId]);
  });

  afterAll(async () => {
    await app.close();
  });

  it('signs in and creates a reservation with a folio', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'desk-test@blueberryhills.example', password: integrationPassword() })
      .expect(201);

    expect(login.body.csrfToken).toEqual(expect.any(String));
    expect(login.body.user.role).toBe('FRONT_DESK');
    const cookies = login.headers['set-cookie'];
    expect(cookies).toBeDefined();

    const checkIn = '2026-12-24';
    const checkOut = '2026-12-26';
    const created = await request(app.getHttpServer())
      .post('/api/v1/bookings')
      .set('Cookie', cookies)
      .set('x-csrf-token', login.body.csrfToken)
      .send({
        guestId,
        roomId,
        checkInDate: checkIn,
        checkOutDate: checkOut,
        numberOfGuests: 2,
        bookingSource: 'desk',
      })
      .expect(201);

    expect(created.body.confirmationNumber).toMatch(/^BH/);
    expect(created.body.status).toBe('CONFIRMED');

    const folio = await request(app.getHttpServer())
      .get(`/api/v1/folios/booking/${created.body.id}`)
      .set('Cookie', cookies)
      .expect(200);

    expect(folio.body.lines.length).toBeGreaterThan(0);
    expect(folio.body.balancePaise).toBeGreaterThan(0);
  });

  it('rejects a coerced guest count', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'desk-test@blueberryhills.example', password: integrationPassword() })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/bookings')
      .set('Cookie', login.headers['set-cookie'])
      .set('x-csrf-token', login.body.csrfToken)
      .send({
        guestId,
        roomId,
        checkInDate: '2026-12-28',
        checkOutDate: '2026-12-29',
        numberOfGuests: '2',
      })
      .expect(400);
  });
});
