import { Controller, Get, Post, Request, UnauthorizedException } from '@nestjs/common';
import { RequireCapability } from '../../common/decorators/capability.decorator';
import { NightAuditService } from './night-audit.service';

interface ActorRequest {
  user?: { id?: string; propertyId?: string };
}

@Controller('night-audit')
export class NightAuditController {
  constructor(private readonly audit: NightAuditService) {}

  @Get()
  @RequireCapability('night_audit.run')
  status(@Request() req: ActorRequest) {
    return this.audit.status(this.propertyId(req));
  }

  @Post('run')
  @RequireCapability('night_audit.run')
  run(@Request() req: ActorRequest) {
    if (!req.user?.id) {
      throw new UnauthorizedException('Staff session is required');
    }
    return this.audit.run(this.propertyId(req), req.user.id);
  }

  private propertyId(req: ActorRequest): string {
    if (!req.user?.propertyId) {
      throw new UnauthorizedException('Property scope is required');
    }
    return req.user.propertyId;
  }
}
