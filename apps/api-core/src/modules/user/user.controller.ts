import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Request,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { UserService } from './user.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateOwnUserDto } from './dto/update-own-user.dto';
import { CreateStaffInviteDto } from './dto/create-staff-invite.dto';
import { StaffInviteService } from './staff-invite.service';
import { UserRole } from '../../common/enums/user-role.enum';
import { Roles } from '../../common/decorators/roles.decorator';
import { Authenticated } from '../../common/decorators/authenticated.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

interface AuthenticatedRequest {
  user?: { id?: string; role?: UserRole; propertyId?: string };
}

@ApiTags('User Management')
@ApiBearerAuth()
@Controller('users')
@UseGuards(JwtAuthGuard)
@Authenticated()
export class UserController {
  constructor(
    private readonly userService: UserService,
    private readonly invites: StaffInviteService,
  ) {}

  @Post()
  @Roles(UserRole.OWNER)
  @ApiOperation({ summary: 'Create a staff account' })
  create(@Body() createUserDto: CreateUserDto, @Request() req: AuthenticatedRequest) {
    return this.userService.create(createUserDto, this.actor(req));
  }

  @Get()
  @Roles(UserRole.OWNER)
  @ApiOperation({ summary: 'List staff accounts' })
  @ApiQuery({ name: 'role', enum: UserRole, required: false })
  findAll(@Request() req: AuthenticatedRequest, @Query('role') role?: UserRole) {
    const propertyId = this.propertyId(req);
    if (role) {
      return this.userService.findByRole(role, propertyId);
    }
    return this.userService.findAll(propertyId);
  }

  @Get('me')
  @ApiOperation({ summary: 'Read the signed-in staff account' })
  me(@Request() req: AuthenticatedRequest) {
    return this.userService.findSelf(this.actorId(req), this.propertyId(req));
  }

  @Get('invites')
  @Roles(UserRole.OWNER)
  @ApiOperation({ summary: 'List pending staff invites' })
  listInvites(@Request() req: AuthenticatedRequest) {
    return this.invites.list(this.propertyId(req));
  }

  @Post('invites')
  @Roles(UserRole.OWNER)
  @ApiOperation({ summary: 'Invite a staff member with a role already assigned' })
  createInvite(@Body() dto: CreateStaffInviteDto, @Request() req: AuthenticatedRequest) {
    return this.invites.create(dto, this.actor(req));
  }

  @Patch('me')
  @ApiOperation({ summary: 'Edit the signed-in staff account' })
  updateMe(@Body() dto: UpdateOwnUserDto, @Request() req: AuthenticatedRequest) {
    return this.userService.updateSelf(this.actorId(req), dto, this.actor(req));
  }

  @Get(':id')
  @Roles(UserRole.OWNER)
  @ApiOperation({ summary: 'Get user by ID' })
  findOne(@Param('id') id: string, @Request() req: AuthenticatedRequest) {
    return this.userService.findOneInProperty(id, this.propertyId(req));
  }

  @Patch(':id')
  @Roles(UserRole.OWNER)
  @ApiOperation({ summary: 'Update user' })
  update(
    @Param('id') id: string,
    @Body() updateUserDto: UpdateUserDto,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.userService.update(id, updateUserDto, this.actor(req));
  }

  @Delete(':id')
  @Roles(UserRole.OWNER)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete user (soft delete)' })
  remove(@Param('id') id: string, @Request() req: AuthenticatedRequest) {
    return this.userService.remove(id, req.user?.id, this.propertyId(req), req.user?.role);
  }

  private actor(req: AuthenticatedRequest): { id?: string; role: UserRole; propertyId: string } {
    if (!req.user?.role) {
      throw new UnauthorizedException('Authenticated user id is required');
    }
    return { id: req.user.id, role: req.user.role, propertyId: this.propertyId(req) };
  }

  private actorId(req: AuthenticatedRequest): string {
    if (!req.user?.id) {
      throw new UnauthorizedException('Authenticated user id is required');
    }
    return req.user.id;
  }

  private propertyId(req: AuthenticatedRequest): string {
    if (!req.user?.propertyId) {
      throw new UnauthorizedException('Property scope is required');
    }
    return req.user.propertyId;
  }
}
