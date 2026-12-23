import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Request,
  UnauthorizedException,
} from '@nestjs/common';
import { RoomsService } from './rooms.service';
import { CreateRoomDto } from './dto/create-room.dto';
import { UpdateRoomDto } from './dto/update-room.dto';
import { RoomStatus } from './entities/room.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums/user-role.enum';

interface AuthenticatedRequest {
  user?: {
    id?: string;
    propertyId?: string;
  };
}

@Controller('rooms')
@UseGuards(JwtAuthGuard)
@Roles(UserRole.HOUSEKEEPING)
export class RoomsController {
  constructor(private readonly roomsService: RoomsService) {}

  @Post()
  @Roles(UserRole.MANAGER)
  create(@Body() createRoomDto: CreateRoomDto, @Request() req: AuthenticatedRequest) {
    return this.roomsService.create(createRoomDto, this.requireUserId(req), this.requirePropertyId(req));
  }

  @Get()
  findAll(@Request() req: AuthenticatedRequest) {
    return this.roomsService.findAll(this.requirePropertyId(req));
  }

  @Get('available')
  findAvailable(@Request() req: AuthenticatedRequest) {
    return this.roomsService.findAvailable(this.requirePropertyId(req));
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Request() req: AuthenticatedRequest) {
    return this.roomsService.findOne(id, this.requirePropertyId(req));
  }

  @Patch(':id')
  @Roles(UserRole.MANAGER)
  update(
    @Param('id') id: string,
    @Body() updateRoomDto: UpdateRoomDto,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.roomsService.update(id, updateRoomDto, this.requireUserId(req), this.requirePropertyId(req));
  }

  @Patch(':id/status')
  updateStatus(
    @Param('id') id: string,
    @Body('status') status: RoomStatus,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.roomsService.updateStatus(id, status, this.requireUserId(req), this.requirePropertyId(req));
  }

  @Delete(':id')
  @Roles(UserRole.MANAGER)
  remove(@Param('id') id: string, @Request() req: AuthenticatedRequest) {
    return this.roomsService.remove(id, this.requirePropertyId(req));
  }

  private requireUserId(req: AuthenticatedRequest): string {
    const userId = req.user?.id;
    if (!userId) {
      throw new UnauthorizedException('Authenticated user id is required');
    }
    return userId;
  }

  private requirePropertyId(req: AuthenticatedRequest): string {
    const propertyId = req.user?.propertyId;
    if (!propertyId) {
      throw new UnauthorizedException('Property scope is required');
    }
    return propertyId;
  }
}
