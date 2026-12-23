import {
  Controller,
  Get,
  Header,
  Post,
  Request,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { RequireCapability } from '../../common/decorators/capability.decorator';
import { InsightsService } from './insights.service';

interface ActorRequest {
  user?: { id?: string; propertyId?: string };
}

@Controller('insights')
export class InsightsController {
  constructor(private readonly insights: InsightsService) {}

  @Get()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @RequireCapability('insights.read')
  read(@Request() req: ActorRequest) {
    return this.insights.read(this.propertyId(req));
  }

  @Post('refresh')
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  @RequireCapability('insights.refresh')
  refresh(@Request() req: ActorRequest) {
    return this.insights.refresh(this.propertyId(req));
  }

  @Get('export')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @RequireCapability('insights.export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  async export(@Request() req: ActorRequest, @Res() res: Response) {
    if (!req.user?.id) {
      throw new UnauthorizedException('Staff session is required');
    }
    const csv = await this.insights.exportCsv(this.propertyId(req), req.user.id);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="insights.csv"');
    res.setHeader('Cache-Control', 'no-store');
    res.send(csv);
  }

  private propertyId(req: ActorRequest): string {
    if (!req.user?.propertyId) {
      throw new UnauthorizedException('Property scope is required');
    }
    return req.user.propertyId;
  }
}
