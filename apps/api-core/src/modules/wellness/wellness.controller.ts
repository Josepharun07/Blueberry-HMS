import { Body, Controller, Get, Param, Post, Request, UnauthorizedException } from '@nestjs/common';
import { RequireCapability } from '../../common/decorators/capability.decorator';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { WellnessService } from './wellness.service';
import { z } from 'zod';

const guestRef = {
  roomNumber: z.string().trim().min(1).max(20).optional(),
  guestLastName: z.string().trim().min(1).max(80).optional(),
  guestEmail: z.string().trim().email().max(120).optional(),
};

const bookSpaSchema = z
  .object({
    serviceId: z.string().uuid(),
    resourceId: z.string().uuid(),
    startsAt: z.string().trim().min(10).max(40),
    ...guestRef,
  })
  .strict();

const bookActivitySchema = z
  .object({
    seats: z.number().int().min(1).max(8),
    ...guestRef,
  })
  .strict();

const attachPackageSchema = z
  .object({
    bookingId: z.string().uuid(),
    packageId: z.string().uuid(),
  })
  .strict();

interface ActorRequest {
  user?: { propertyId?: string };
}

@Controller('wellness')
export class WellnessController {
  constructor(private readonly wellness: WellnessService) {}

  @Get('catalog')
  @RequireCapability('spa.access')
  catalog(@Request() req: ActorRequest) {
    return this.wellness.catalog(this.propertyId(req));
  }

  @Get('stays')
  @RequireCapability('spa.access')
  stays(@Request() req: ActorRequest) {
    return this.wellness.stays(this.propertyId(req));
  }

  @Get('spa/appointments')
  @RequireCapability('spa.access')
  appointments(@Request() req: ActorRequest) {
    return this.wellness.listAppointments(this.propertyId(req));
  }

  @Post('spa/appointments')
  @RequireCapability('spa.book')
  bookSpa(
    @Request() req: ActorRequest,
    @Body(new ZodValidationPipe(bookSpaSchema)) body: z.infer<typeof bookSpaSchema>,
  ) {
    return this.wellness.bookSpa(this.propertyId(req), body);
  }

  @Post('spa/appointments/:id/complete')
  @RequireCapability('spa.book')
  complete(@Request() req: ActorRequest, @Param('id') id: string) {
    return this.wellness.completeSpa(this.propertyId(req), id);
  }

  @Post('spa/appointments/:id/cancel')
  @RequireCapability('spa.book')
  cancel(@Request() req: ActorRequest, @Param('id') id: string) {
    return this.wellness.cancelSpa(this.propertyId(req), id);
  }

  @Post('activities/:id/book')
  @RequireCapability('activity.book')
  bookActivity(
    @Request() req: ActorRequest,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(bookActivitySchema)) body: z.infer<typeof bookActivitySchema>,
  ) {
    return this.wellness.bookActivity(this.propertyId(req), id, body);
  }

  @Post('packages/attach')
  @RequireCapability('package.attach')
  attach(
    @Request() req: ActorRequest,
    @Body(new ZodValidationPipe(attachPackageSchema)) body: { bookingId: string; packageId: string },
  ) {
    return this.wellness.attachPackage(this.propertyId(req), body.bookingId, body.packageId);
  }

  private propertyId(req: ActorRequest): string {
    if (!req.user?.propertyId) {
      throw new UnauthorizedException('Property scope is required');
    }
    return req.user.propertyId;
  }
}
