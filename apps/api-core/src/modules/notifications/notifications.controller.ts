import { Controller, Get, Param, Post, Request, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RequireCapability } from '../../common/decorators/capability.decorator';
import { StaffNotification } from './entities/staff-notification.entity';

interface ActorRequest {
  user?: { propertyId?: string };
}

@Controller('notifications')
@RequireCapability('notification.read')
export class NotificationsController {
  constructor(
    @InjectRepository(StaffNotification)
    private readonly notifications: Repository<StaffNotification>,
  ) {}

  @Get()
  list(@Request() req: ActorRequest) {
    return this.notifications.find({
      where: { propertyId: this.propertyId(req) },
      order: { createdAt: 'DESC' },
      take: 100,
    });
  }

  @Post('read-all')
  async readAll(@Request() req: ActorRequest) {
    await this.notifications
      .createQueryBuilder()
      .update(StaffNotification)
      .set({ readAt: new Date() })
      .where('property_id = :propertyId', { propertyId: this.propertyId(req) })
      .andWhere('read_at IS NULL')
      .execute();
    return { ok: true };
  }

  @Post(':id/read')
  async readOne(@Param('id') id: string, @Request() req: ActorRequest) {
    await this.notifications.update(
      { id, propertyId: this.propertyId(req) },
      { readAt: new Date() },
    );
    return { ok: true };
  }

  private propertyId(req: ActorRequest): string {
    if (!req.user?.propertyId) {
      throw new UnauthorizedException('Property scope is required');
    }
    return req.user.propertyId;
  }
}
