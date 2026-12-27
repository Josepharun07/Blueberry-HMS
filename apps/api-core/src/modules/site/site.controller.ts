import { Body, Controller, Get, Post, Put, Request, UnauthorizedException } from '@nestjs/common';
import { RequireCapability } from '../../common/decorators/capability.decorator';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { siteContentSchema } from '../../common/validation/schemas';
import { SiteService } from './site.service';

interface ActorRequest {
  user?: { id?: string; propertyId?: string };
}

@Controller('site')
export class SiteController {
  constructor(private readonly site: SiteService) {}

  @Get()
  @RequireCapability('site.manage')
  read(@Request() req: ActorRequest) {
    return this.site.readForStaff(this.propertyId(req));
  }

  @Put()
  @RequireCapability('site.manage')
  save(
    @Request() req: ActorRequest,
    @Body(new ZodValidationPipe(siteContentSchema)) body: unknown,
  ) {
    return this.site.saveDraft(this.propertyId(req), this.actorId(req), body);
  }

  @Post('publish')
  @RequireCapability('site.manage')
  publish(@Request() req: ActorRequest) {
    return this.site.publish(this.propertyId(req), this.actorId(req));
  }

  private propertyId(req: ActorRequest) {
    if (!req.user?.propertyId) throw new UnauthorizedException('Staff session is required');
    return req.user.propertyId;
  }

  private actorId(req: ActorRequest) {
    if (!req.user?.id) throw new UnauthorizedException('Staff session is required');
    return req.user.id;
  }
}
