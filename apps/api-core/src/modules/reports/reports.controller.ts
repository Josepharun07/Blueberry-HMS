import { Controller, Get, Request, UnauthorizedException, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../../common/enums/user-role.enum';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ReportsService } from './reports.service';

interface ActorRequest {
  user?: { propertyId?: string };
}

@ApiTags('Reports')
@ApiBearerAuth()
@Controller('reports')
@UseGuards(JwtAuthGuard)
@Roles(UserRole.FRONT_DESK)
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('desk')
  desk(@Request() req: ActorRequest) {
    if (!req.user?.propertyId) {
      throw new UnauthorizedException('Property scope is required');
    }
    return this.reports.desk(req.user.propertyId);
  }
}
