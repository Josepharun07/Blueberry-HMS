import { BadRequestException, Body, Controller, Get, Headers, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { Public } from '../../common/decorators/public.decorator';
import { RequireCapability } from '../../common/decorators/capability.decorator';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { ChannelsService } from './channels.service';
import type { ChannelBookingInput } from './channels.service';

const channelBookingSchema = z.object({
  externalId: z.string().trim().min(1).max(80),
  roomId: z.string().uuid(),
  checkInDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkOutDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  numberOfGuests: z.number().int().min(1).max(10),
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  email: z.string().email().max(120),
  phone: z.string().trim().min(6).max(30),
}).strict();

@Controller('channels')
export class ChannelsController {
  constructor(private readonly channels: ChannelsService) {}

  @Get('status')
  @RequireCapability('channel.manage')
  status() {
    return this.channels.status();
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('webhook')
  webhook(
    @Req() req: { rawBody?: Buffer },
    @Headers('x-channel-timestamp') timestamp: string | undefined,
    @Headers('x-channel-signature') signature: string | undefined,
    @Body(new ZodValidationPipe(channelBookingSchema)) body: ChannelBookingInput,
  ) {
    if (!req.rawBody) {
      throw new BadRequestException('Channel webhook body is required');
    }
    return this.channels.ingest({
      timestamp,
      signature,
      rawBody: req.rawBody.toString('utf8'),
      payload: body,
    });
  }
}
