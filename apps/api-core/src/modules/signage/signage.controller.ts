import { Body, Controller, Delete, Get, Param, Post, Put, Request, UnauthorizedException } from '@nestjs/common';
import { RequireCapability } from '../../common/decorators/capability.decorator';
import { SignageService, type ContentInput, type DisplayInput } from './signage.service';

interface ActorRequest {
  user?: { propertyId?: string };
}

@Controller('signage')
@RequireCapability('signage.manage')
export class SignageController {
  constructor(private readonly signage: SignageService) {}

  @Get()
  desk(@Request() req: ActorRequest) {
    return this.signage.desk(this.propertyId(req));
  }

  @Post('contents')
  createContent(@Request() req: ActorRequest, @Body() body: ContentInput) {
    return this.signage.saveContent(this.propertyId(req), body);
  }

  @Put('contents/:id')
  updateContent(@Request() req: ActorRequest, @Param('id') id: string, @Body() body: ContentInput) {
    return this.signage.saveContent(this.propertyId(req), body, id);
  }

  @Post('displays')
  createDisplay(@Request() req: ActorRequest, @Body() body: DisplayInput) {
    return this.signage.saveDisplay(this.propertyId(req), body);
  }

  @Put('displays/:id')
  updateDisplay(@Request() req: ActorRequest, @Param('id') id: string, @Body() body: DisplayInput) {
    return this.signage.saveDisplay(this.propertyId(req), body, id);
  }

  @Delete('displays/:id')
  removeDisplay(@Request() req: ActorRequest, @Param('id') id: string) {
    return this.signage.removeDisplay(this.propertyId(req), id);
  }

  private propertyId(req: ActorRequest) {
    if (!req.user?.propertyId) throw new UnauthorizedException('Staff session is required');
    return req.user.propertyId;
  }
}
