import { BadRequestException, Body, Controller, Get, Headers, Param, Post, Put, Request, UnauthorizedException } from '@nestjs/common';
import { RequireCapability } from '../../common/decorators/capability.decorator';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { siteContentSchema, sitePublishSchema, siteRevisionParamSchema } from '../../common/validation/schemas';
import { SiteService } from './site.service';

interface ActorRequest {
  user?: { id?: string; propertyId?: string };
}

@Controller('site')
@RequireCapability('site.manage')
export class SiteController {
  constructor(private readonly site: SiteService) {}

  @Get()
  read(@Request() req: ActorRequest) {
    return this.site.readForStaff(this.propertyId(req));
  }

  @Put()
  save(
    @Request() req: ActorRequest,
    @Body(new ZodValidationPipe(siteContentSchema)) body: unknown,
    @Headers('x-draft-version') version?: string,
  ) {
    if (version !== undefined && !/^[1-9]\d{0,8}$/.test(version)) {
      throw new BadRequestException('Draft version is invalid');
    }
    return this.site.saveDraft(this.propertyId(req), this.actorId(req), body, version ? Number(version) : undefined);
  }

  @Post('publish')
  publish(
    @Request() req: ActorRequest,
    @Body(new ZodValidationPipe(sitePublishSchema)) body: { note?: string; draftVersion?: number },
  ) {
    return this.site.publish(this.propertyId(req), this.actorId(req), body);
  }

  @Post('discard')
  discard(@Request() req: ActorRequest) {
    return this.site.discardDraft(this.propertyId(req), this.actorId(req));
  }

  @Get('revisions')
  revisions(@Request() req: ActorRequest) {
    return this.site.listRevisions(this.propertyId(req));
  }

  @Post('revisions/:version/restore')
  restore(
    @Request() req: ActorRequest,
    @Param(new ZodValidationPipe(siteRevisionParamSchema)) params: { version: string },
  ) {
    return this.site.restoreRevision(this.propertyId(req), this.actorId(req), Number(params.version));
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
