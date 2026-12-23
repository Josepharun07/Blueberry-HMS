import { Controller, Get, Param, Post, Request, UnauthorizedException } from '@nestjs/common';
import { RequireCapability } from '../../common/decorators/capability.decorator';
import { LocksService } from './locks.service';

interface ActorRequest {
  user?: { propertyId?: string };
}

@Controller('locks')
export class LocksController {
  constructor(private readonly locks: LocksService) {}

  @Get('jobs')
  @RequireCapability('lock.read')
  list(@Request() req: ActorRequest) {
    return this.locks.list(this.propertyId(req));
  }

  @Post('jobs/:id/done')
  @RequireCapability('lock.manage')
  done(@Request() req: ActorRequest, @Param('id') id: string) {
    return this.locks.markDone(this.propertyId(req), id);
  }

  private propertyId(req: ActorRequest): string {
    if (!req.user?.propertyId) {
      throw new UnauthorizedException('Property scope is required');
    }
    return req.user.propertyId;
  }
}
