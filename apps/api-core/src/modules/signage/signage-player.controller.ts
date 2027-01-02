import { Body, Controller, Get, Headers, Param, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import { SignageService } from './signage.service';

@Public()
@Controller('signage/player')
export class SignagePlayerController {
  constructor(private readonly signage: SignageService) {}

  @Throttle({ default: { limit: 8, ttl: 60000 } })
  @Post(':slug/login')
  login(
    @Param('slug') slug: string,
    @Body() body: { username?: string; password?: string; deviceId?: string },
    @Req() req: Request,
  ) {
    return this.signage.login(
      slug,
      body.username ?? '',
      body.password ?? '',
      body.deviceId,
      typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '',
    );
  }

  @Get('session')
  session(@Headers('authorization') authorization?: string) {
    const token = authorization?.toLowerCase().startsWith('bearer ') ? authorization.slice(7).trim() : undefined;
    return this.signage.playerState(token);
  }

  @Post('heartbeat')
  heartbeat(@Headers('authorization') authorization?: string) {
    const token = authorization?.toLowerCase().startsWith('bearer ') ? authorization.slice(7).trim() : undefined;
    return this.signage.playerState(token);
  }
}
