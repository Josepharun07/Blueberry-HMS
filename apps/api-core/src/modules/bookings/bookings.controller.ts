import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Request,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../../common/enums/user-role.enum';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { BookingsService, DeskActor } from './bookings.service';
import type { StayAvailabilityQuery } from './bookings.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import {
  createBookingSchema,
  paymentSchema,
  staffAvailabilitySchema,
  updateBookingSchema,
} from '../../common/validation/schemas';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { ReversePaymentDto } from './dto/reverse-payment.dto';
import { UpdateBookingDto } from './dto/update-booking.dto';

interface AuthenticatedRequest {
  user?: { id?: string; role?: UserRole; propertyId?: string };
}

@ApiTags('Bookings')
@ApiBearerAuth()
@Controller('bookings')
@UseGuards(JwtAuthGuard)
@Roles(UserRole.FRONT_DESK)
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Post('availability')
  availability(
    @Body(new ZodValidationPipe(staffAvailabilitySchema)) body: StayAvailabilityQuery,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.bookingsService.searchAvailability(body, this.propertyId(req));
  }

  @Post('quote')
  quote(
    @Body(new ZodValidationPipe(createBookingSchema)) dto: CreateBookingDto,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.bookingsService.quote(dto, this.actor(req));
  }

  @Post()
  create(
    @Body(new ZodValidationPipe(createBookingSchema)) dto: CreateBookingDto,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.bookingsService.create(dto, this.actor(req));
  }

  @Get()
  findAll(@Request() req: AuthenticatedRequest) {
    return this.bookingsService.findAll(this.propertyId(req));
  }

  @Get('calendar')
  calendar(@Request() req: AuthenticatedRequest) {
    const today = new Date();
    const from = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1))
      .toISOString()
      .slice(0, 10);
    const to = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 2, 1))
      .toISOString()
      .slice(0, 10);
    return this.bookingsService.calendar(from, to, this.propertyId(req));
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Request() req: AuthenticatedRequest) {
    return this.bookingsService.findOne(id, this.propertyId(req));
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateBookingSchema)) dto: UpdateBookingDto,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.bookingsService.update(id, dto, this.actor(req));
  }

  @Post(':id/confirm')
  confirm(@Param('id') id: string, @Request() req: AuthenticatedRequest) {
    return this.bookingsService.confirm(id, this.actor(req));
  }

  @Post(':id/check-in')
  checkIn(@Param('id') id: string, @Request() req: AuthenticatedRequest) {
    return this.bookingsService.checkIn(id, this.actor(req));
  }

  @Post(':id/check-out')
  checkOut(@Param('id') id: string, @Request() req: AuthenticatedRequest) {
    return this.bookingsService.checkOut(id, this.actor(req));
  }

  @Post(':id/cancel')
  cancel(@Param('id') id: string, @Request() req: AuthenticatedRequest) {
    return this.bookingsService.cancel(id, this.actor(req));
  }

  @Post(':id/no-show')
  noShow(@Param('id') id: string, @Request() req: AuthenticatedRequest) {
    return this.bookingsService.markNoShow(id, this.actor(req));
  }

  @ApiHeader({ name: 'Idempotency-Key', required: true, description: 'UUID. Retry the same key to avoid a double receipt.' })
  @Post(':id/payments')
  recordPayment(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(paymentSchema)) dto: CreatePaymentDto,
    @Headers('idempotency-key') idempotencyKey: string,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.bookingsService.recordPayment(id, dto, idempotencyKey, this.actor(req));
  }

  @Roles(UserRole.MANAGER)
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @Post(':id/payments/:paymentId/reversal')
  reversePayment(
    @Param('id') id: string,
    @Param('paymentId') paymentId: string,
    @Body() dto: ReversePaymentDto,
    @Headers('idempotency-key') idempotencyKey: string,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.bookingsService.reversePayment(id, paymentId, dto.reason, idempotencyKey, this.actor(req));
  }

  @Get(':id/invoice')
  invoice(@Param('id') id: string, @Request() req: AuthenticatedRequest) {
    return this.bookingsService.invoice(id, this.propertyId(req));
  }

  @Get(':id/payments')
  getPayments(@Param('id') id: string, @Request() req: AuthenticatedRequest) {
    return this.bookingsService.getPayments(id, this.propertyId(req));
  }

  @Delete(':id')
  remove() {
    return this.bookingsService.remove();
  }

  private actor(req: AuthenticatedRequest): DeskActor {
    if (!req.user?.id || !req.user.role) {
      throw new UnauthorizedException('Authenticated user id is required');
    }
    return { id: req.user.id, role: req.user.role, propertyId: req.user.propertyId };
  }

  private propertyId(req: AuthenticatedRequest): string {
    if (!req.user?.propertyId) {
      throw new UnauthorizedException('Property scope is required');
    }
    return req.user.propertyId;
  }
}
