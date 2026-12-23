import { Controller, Get, Request, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RequireCapability } from '../../common/decorators/capability.decorator';
import { Payment } from '../bookings/entities/payment.entity';

interface ActorRequest {
  user?: { propertyId?: string };
}

@Controller('payments')
@RequireCapability('folio.read')
export class PaymentsController {
  constructor(
    @InjectRepository(Payment)
    private readonly payments: Repository<Payment>,
  ) {}

  @Get()
  async list(@Request() req: ActorRequest) {
    if (!req.user?.propertyId) {
      throw new UnauthorizedException('Property scope is required');
    }
    const rows = await this.payments
      .createQueryBuilder('payment')
      .innerJoinAndSelect('payment.booking', 'booking')
      .leftJoinAndSelect('booking.guest', 'guest')
      .where('booking.propertyId = :propertyId', { propertyId: req.user.propertyId })
      .orderBy('payment.createdAt', 'DESC')
      .take(200)
      .getMany();
    return rows.map((payment) => ({
      id: payment.id,
      bookingId: payment.bookingId,
      confirmationNumber: payment.booking?.confirmationNumber ?? null,
      guestName: payment.booking?.guest
        ? `${payment.booking.guest.firstName} ${payment.booking.guest.lastName}`
        : null,
      entryType: payment.entryType,
      paymentMethod: payment.paymentMethod,
      amount: payment.amount,
      createdAt: payment.createdAt,
    }));
  }
}
