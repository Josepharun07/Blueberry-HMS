import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { Booking, BookingStatus } from '../bookings/entities/booking.entity';
import { FolioService } from '../folio/folio.service';
import { Guest } from '../guests/entities/guest.entity';
import { ActivityBooking } from './entities/activity-booking.entity';
import { ActivitySession } from './entities/activity-session.entity';
import { BookingPackage } from './entities/booking-package.entity';
import { PackageInclusion } from './entities/package-inclusion.entity';
import { PackageRedemption } from './entities/package-redemption.entity';
import { SpaAppointment, SpaAppointmentStatus } from './entities/spa-appointment.entity';
import { SpaResource } from './entities/spa-resource.entity';
import { SpaService } from './entities/spa-service.entity';
import { StayPackage } from './entities/stay-package.entity';
import { appointmentEnd, canBookSeats, remainingSeats } from './wellness-capacity';

@Injectable()
export class WellnessService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly folios: FolioService,
    @InjectRepository(SpaResource) private readonly resources: Repository<SpaResource>,
    @InjectRepository(SpaService) private readonly services: Repository<SpaService>,
    @InjectRepository(SpaAppointment) private readonly appointments: Repository<SpaAppointment>,
    @InjectRepository(ActivitySession) private readonly sessions: Repository<ActivitySession>,
    @InjectRepository(ActivityBooking) private readonly activityBookings: Repository<ActivityBooking>,
    @InjectRepository(StayPackage) private readonly packages: Repository<StayPackage>,
    @InjectRepository(PackageInclusion) private readonly inclusions: Repository<PackageInclusion>,
    @InjectRepository(BookingPackage) private readonly bookingPackages: Repository<BookingPackage>,
    @InjectRepository(Booking) private readonly bookings: Repository<Booking>,
    @InjectRepository(Guest) private readonly guests: Repository<Guest>,
  ) {}

  async catalog(propertyId: string) {
    const [resources, services, sessions, packages, inclusions] = await Promise.all([
      this.resources.find({ where: { propertyId }, order: { name: 'ASC' } }),
      this.services.find({ where: { propertyId }, order: { name: 'ASC' } }),
      this.sessions.find({ where: { propertyId }, order: { startsAt: 'ASC' } }),
      this.packages.find({ where: { propertyId }, order: { name: 'ASC' } }),
      this.inclusions.find({ where: { propertyId } }),
    ]);
    const booked = await this.activityBookings.find({ where: { propertyId, status: 'BOOKED' } });
    const seatsBySession = new Map<string, number>();
    for (const row of booked) {
      seatsBySession.set(row.sessionId, (seatsBySession.get(row.sessionId) ?? 0) + row.seats);
    }
    return {
      resources,
      services,
      sessions: sessions.map((session) => ({
        ...session,
        remainingSeats: remainingSeats(session.capacity, seatsBySession.get(session.id) ?? 0),
      })),
      packages: packages.map((item) => ({
        ...item,
        inclusions: inclusions.filter((inclusion) => inclusion.packageId === item.id),
      })),
    };
  }

  async stays(propertyId: string) {
    const stays = await this.bookings.find({
      where: { propertyId, status: BookingStatus.CHECKED_IN },
      order: { checkInDate: 'ASC' },
    });
    const attached = await this.bookingPackages.find({ where: { propertyId } });
    return stays.map((stay) => ({
      bookingId: stay.id,
      guestId: stay.guestId,
      roomNumber: stay.room?.roomNumber ?? '',
      guestName: `${stay.guest?.firstName ?? ''} ${stay.guest?.lastName ?? ''}`.trim(),
      guestLastName: stay.guest?.lastName ?? '',
      packageIds: attached.filter((row) => row.bookingId === stay.id).map((row) => row.packageId),
    }));
  }

  async listAppointments(propertyId: string) {
    return this.appointments.find({
      where: { propertyId, status: In([SpaAppointmentStatus.BOOKED, SpaAppointmentStatus.COMPLETED]) },
      order: { startsAt: 'ASC' },
    });
  }

  async bookSpa(
    propertyId: string,
    input: {
      serviceId: string;
      resourceId: string;
      startsAt: string;
      roomNumber?: string;
      guestLastName?: string;
      guestEmail?: string;
    },
  ) {
    const startsAt = new Date(input.startsAt);
    if (Number.isNaN(startsAt.getTime())) {
      throw new BadRequestException('Start time is invalid');
    }
    return this.dataSource.transaction(async (manager) => {
      const service = await manager.findOne(SpaService, { where: { id: input.serviceId, propertyId } });
      const resource = await manager.findOne(SpaResource, {
        where: { id: input.resourceId, propertyId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!service || !resource) {
        throw new NotFoundException('Spa service or room not found');
      }
      let endsAt: Date;
      try {
        endsAt = appointmentEnd(startsAt, service.durationMinutes);
      } catch (error) {
        throw new BadRequestException(error instanceof Error ? error.message : 'Duration is invalid');
      }
      const guest = await this.resolveGuest(manager, propertyId, input);
      const busy = await manager
        .createQueryBuilder(SpaAppointment, 'appointment')
        .setLock('pessimistic_write')
        .where('appointment.property_id = :propertyId', { propertyId })
        .andWhere('appointment.resource_id = :resourceId', { resourceId: resource.id })
        .andWhere('appointment.status = :status', { status: SpaAppointmentStatus.BOOKED })
        .andWhere('appointment.starts_at < :endsAt', { endsAt })
        .andWhere('appointment.ends_at > :startsAt', { startsAt })
        .getOne();
      if (busy) {
        throw new ConflictException('That spa room is already booked for this time');
      }
      return manager.save(
        manager.create(SpaAppointment, {
          propertyId,
          serviceId: service.id,
          resourceId: resource.id,
          guestId: guest.guestId,
          bookingId: guest.bookingId,
          guestName: guest.guestName,
          serviceName: service.name,
          resourceName: resource.name,
          startsAt,
          endsAt,
          status: SpaAppointmentStatus.BOOKED,
          pricePaise: service.pricePaise,
          settlement: null,
        }),
      );
    });
  }

  async completeSpa(propertyId: string, appointmentId: string) {
    return this.dataSource.transaction(async (manager) => {
      const appointment = await manager.findOne(SpaAppointment, {
        where: { id: appointmentId, propertyId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!appointment) {
        throw new NotFoundException('Appointment not found');
      }
      if (appointment.status === SpaAppointmentStatus.COMPLETED) {
        return appointment;
      }
      if (appointment.status !== SpaAppointmentStatus.BOOKED) {
        throw new ConflictException('Only a booked appointment can be completed');
      }
      const settlement = await this.settle(
        manager,
        propertyId,
        appointment.bookingId,
        'SPA',
        appointment.serviceId,
        1,
        appointment.pricePaise,
        `Spa ${appointment.serviceName}`,
        appointment.id,
      );
      appointment.status = SpaAppointmentStatus.COMPLETED;
      appointment.settlement = settlement;
      return manager.save(appointment);
    });
  }

  async cancelSpa(propertyId: string, appointmentId: string) {
    const appointment = await this.appointments.findOne({ where: { id: appointmentId, propertyId } });
    if (!appointment) {
      throw new NotFoundException('Appointment not found');
    }
    if (appointment.status === SpaAppointmentStatus.COMPLETED) {
      throw new ConflictException('A completed appointment cannot be cancelled');
    }
    appointment.status = SpaAppointmentStatus.CANCELLED;
    return this.appointments.save(appointment);
  }

  async bookActivity(
    propertyId: string,
    sessionId: string,
    input: { seats: number; roomNumber?: string; guestLastName?: string; guestEmail?: string },
  ) {
    return this.dataSource.transaction(async (manager) => {
      const session = await manager.findOne(ActivitySession, {
        where: { id: sessionId, propertyId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!session) {
        throw new NotFoundException('Activity session not found');
      }
      const existing = await manager.find(ActivityBooking, {
        where: { propertyId, sessionId: session.id, status: 'BOOKED' },
      });
      const bookedSeats = existing.reduce((sum, row) => sum + row.seats, 0);
      if (!canBookSeats(session.capacity, bookedSeats, input.seats)) {
        throw new ConflictException('That session does not have enough seats');
      }
      const guest = await this.resolveGuest(manager, propertyId, input);
      const booking = manager.create(ActivityBooking, {
        propertyId,
        sessionId: session.id,
        guestId: guest.guestId,
        bookingId: guest.bookingId,
        guestName: guest.guestName,
        seats: input.seats,
        status: 'BOOKED',
        chargedPaise: 0,
        settlement: null,
      });
      const saved = await manager.save(booking);
      const amount = session.pricePaise * input.seats;
      const settlement = await this.settle(
        manager,
        propertyId,
        guest.bookingId,
        'ACTIVITY',
        session.id,
        input.seats,
        amount,
        `Activity ${session.name}`,
        saved.id,
      );
      saved.settlement = settlement;
      saved.chargedPaise = settlement === 'ROOM' ? amount : 0;
      return manager.save(saved);
    });
  }

  async attachPackage(propertyId: string, bookingId: string, packageId: string) {
    return this.dataSource.transaction(async (manager) => {
      const stay = await manager.findOne(Booking, {
        where: { id: bookingId, propertyId, status: BookingStatus.CHECKED_IN },
      });
      if (!stay) {
        throw new BadRequestException('Package can be attached only to an in-house stay');
      }
      const pack = await manager.findOne(StayPackage, { where: { id: packageId, propertyId } });
      if (!pack) {
        throw new NotFoundException('Package not found');
      }
      const existing = await manager.findOne(BookingPackage, { where: { bookingId, packageId } });
      if (existing) {
        return existing;
      }
      await this.folios.postCharge(manager, bookingId, {
        amountPaise: pack.pricePaise,
        description: `Package ${pack.name}`,
        sourceType: 'stay_package',
        sourceId: pack.id,
      });
      return manager.save(
        manager.create(BookingPackage, {
          propertyId,
          bookingId,
          packageId,
          pricePaise: pack.pricePaise,
        }),
      );
    });
  }

  private async resolveGuest(
    manager: EntityManager,
    propertyId: string,
    input: { roomNumber?: string; guestLastName?: string; guestEmail?: string },
  ): Promise<{ guestId: string; bookingId: string | null; guestName: string }> {
    if (input.roomNumber && input.guestLastName) {
      const stays = await manager.find(Booking, {
        where: { propertyId, status: BookingStatus.CHECKED_IN },
      });
      const stay = stays.find(
        (item) =>
          item.room?.roomNumber === input.roomNumber?.trim() &&
          item.guest?.lastName?.toLowerCase() === input.guestLastName?.trim().toLowerCase(),
      );
      if (!stay) {
        throw new BadRequestException('Room and guest name do not match an in-house stay');
      }
      return {
        guestId: stay.guestId,
        bookingId: stay.id,
        guestName: `${stay.guest?.firstName ?? ''} ${stay.guest?.lastName ?? ''}`.trim(),
      };
    }
    if (input.guestEmail) {
      const guest = await manager
        .createQueryBuilder(Guest, 'guest')
        .where('guest.property_id = :propertyId', { propertyId })
        .andWhere('lower(guest.email) = :email', { email: input.guestEmail.trim().toLowerCase() })
        .getOne();
      if (!guest) {
        throw new NotFoundException('Guest not found');
      }
      return {
        guestId: guest.id,
        bookingId: null,
        guestName: `${guest.firstName} ${guest.lastName}`.trim(),
      };
    }
    throw new BadRequestException('Choose an in-house room or a guest email');
  }

  private async settle(
    manager: EntityManager,
    propertyId: string,
    bookingId: string | null,
    kind: 'SPA' | 'ACTIVITY',
    refId: string,
    quantity: number,
    amountPaise: number,
    description: string,
    sourceId: string,
  ): Promise<string> {
    if (!bookingId) {
      return 'DESK';
    }
    const attached = await manager.find(BookingPackage, { where: { propertyId, bookingId } });
    for (const bookingPackage of attached) {
      const inclusion = await manager.findOne(PackageInclusion, {
        where: { propertyId, packageId: bookingPackage.packageId, kind, refId },
      });
      if (!inclusion) {
        continue;
      }
      const usedRows = await manager.find(PackageRedemption, {
        where: { bookingPackageId: bookingPackage.id, kind, refId },
      });
      const used = usedRows.reduce((sum, row) => sum + row.quantity, 0);
      if (used + quantity <= inclusion.quantity) {
        await manager.save(
          manager.create(PackageRedemption, {
            propertyId,
            bookingPackageId: bookingPackage.id,
            kind,
            refId,
            quantity,
            sourceId,
          }),
        );
        return 'PACKAGE';
      }
    }
    await this.folios.postCharge(manager, bookingId, {
      amountPaise,
      description,
      sourceType: kind === 'SPA' ? 'spa_appointment' : 'activity_booking',
      sourceId,
    });
    return 'ROOM';
  }
}
