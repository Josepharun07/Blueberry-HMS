import { Body, Controller, Get, Param, Post, Request, UnauthorizedException } from '@nestjs/common';
import { RequireCapability } from '../../common/decorators/capability.decorator';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { incidentalChargeSchema } from '../../common/validation/schemas';
import { FolioService } from './folio.service';

interface ActorRequest {
  user?: { id?: string; propertyId?: string };
}

@Controller('folios')
@RequireCapability('folio.read')
export class FolioController {
  constructor(private readonly folios: FolioService) {}

  @Get()
  list(@Request() req: ActorRequest) {
    return this.folios.listOpen(this.propertyId(req));
  }

  @Get('booking/:bookingId')
  byBooking(@Param('bookingId') bookingId: string, @Request() req: ActorRequest) {
    return this.folios.getByBooking(bookingId, this.propertyId(req));
  }

  @Post('booking/:bookingId/charges')
  @RequireCapability('folio.post')
  postCharge(
    @Param('bookingId') bookingId: string,
    @Body(new ZodValidationPipe(incidentalChargeSchema)) body: { amount: string; description: string },
    @Request() req: ActorRequest,
  ) {
    if (!req.user?.id) {
      throw new UnauthorizedException('Staff session is required');
    }
    return this.folios.postIncidental(bookingId, this.propertyId(req), req.user.id, body);
  }

  private propertyId(req: ActorRequest): string {
    if (!req.user?.propertyId) {
      throw new UnauthorizedException('Property scope is required');
    }
    return req.user.propertyId;
  }
}
