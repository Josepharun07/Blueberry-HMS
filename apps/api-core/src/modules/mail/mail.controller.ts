import { Body, Controller, Get, Param, Post, Put, Request, UnauthorizedException } from '@nestjs/common';
import { RequireCapability } from '../../common/decorators/capability.decorator';
import { MailService } from './mail.service';

interface ActorRequest {
  user?: { propertyId?: string };
}

@Controller('mail')
@RequireCapability('mail.manage')
export class MailController {
  constructor(private readonly mail: MailService) {}

  @Get()
  desk(@Request() req: ActorRequest) {
    return this.mail.desk(this.propertyId(req));
  }

  @Put('reply-to')
  replyTo(@Request() req: ActorRequest, @Body() body: { replyTo?: string }) {
    return this.mail.saveReplyTo(this.propertyId(req), body.replyTo ?? '');
  }

  @Put('templates/:key')
  template(
    @Request() req: ActorRequest,
    @Param('key') key: string,
    @Body() body: { subject?: string; body?: string },
  ) {
    return this.mail.saveTemplate(this.propertyId(req), key, body.subject ?? '', body.body ?? '');
  }

  @Post('send')
  send(@Request() req: ActorRequest, @Body() body: { to?: string; subject?: string; body?: string }) {
    return this.mail.sendCustom(this.propertyId(req), {
      to: body.to ?? '',
      subject: body.subject ?? '',
      body: body.body ?? '',
    });
  }

  private propertyId(req: ActorRequest) {
    if (!req.user?.propertyId) throw new UnauthorizedException('Staff session is required');
    return req.user.propertyId;
  }
}
