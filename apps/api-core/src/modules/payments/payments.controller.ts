import { Controller, Get } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RequireCapability } from '../../common/decorators/capability.decorator';
import { Payment } from '../bookings/entities/payment.entity';

@Controller('payments')
@RequireCapability('folio.read')
export class PaymentsController {
  constructor(
    @InjectRepository(Payment)
    private readonly payments: Repository<Payment>,
  ) {}

  @Get()
  async list() {
    const rows = await this.payments.find({
      relations: ['booking', 'booking.guest'],
      order: { createdAt: 'DESC' },
      take: 200,
    });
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
