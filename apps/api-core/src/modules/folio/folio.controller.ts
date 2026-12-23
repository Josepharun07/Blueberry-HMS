import { Controller, Get, Param, Request, UnauthorizedException } from '@nestjs/common';
import { RequireCapability } from '../../common/decorators/capability.decorator';
import { FolioService } from './folio.service';

interface ActorRequest {
  user?: { propertyId?: string };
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

  private propertyId(req: ActorRequest): string {
    if (!req.user?.propertyId) {
      throw new UnauthorizedException('Property scope is required');
    }
    return req.user.propertyId;
  }
}
