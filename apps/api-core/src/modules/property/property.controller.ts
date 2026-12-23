import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  HttpCode,
  HttpStatus,
  Request,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { UseGuards } from '@nestjs/common';
import { PropertyService } from './property.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums/user-role.enum';
import { CreatePropertyDto } from './dto/create-property.dto';
import { UpdatePropertyDto } from './dto/update-property.dto';

interface ActorRequest {
  user?: { role?: string; propertyId?: string };
}

@ApiTags('Property Management')
@Controller('property')
@UseGuards(JwtAuthGuard)
@Roles(UserRole.OWNER)
export class PropertyController {
  constructor(private readonly propertyService: PropertyService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new property' })
  @ApiResponse({ status: 201, description: 'Property created successfully' })
  create(@Body() createPropertyDto: CreatePropertyDto) {
    return this.propertyService.create(createPropertyDto);
  }

  @Get()
  @Roles(UserRole.FRONT_DESK)
  @ApiOperation({ summary: 'Get properties visible to this session' })
  findAll(@Request() req: ActorRequest) {
    return this.propertyService.findAll(this.actor(req));
  }

  @Get('active')
  @Roles(UserRole.FRONT_DESK)
  @ApiOperation({ summary: 'Get the session property' })
  getActive(@Request() req: ActorRequest) {
    return this.propertyService.getActiveProperty(this.actor(req).propertyId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get property by ID' })
  findOne(@Param('id') id: string, @Request() req: ActorRequest) {
    return this.propertyService.findOne(id, this.actor(req));
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update property' })
  update(@Param('id') id: string, @Body() updatePropertyDto: UpdatePropertyDto, @Request() req: ActorRequest) {
    return this.propertyService.update(id, updatePropertyDto, this.actor(req));
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete property' })
  remove(@Param('id') id: string, @Request() req: ActorRequest) {
    return this.propertyService.remove(id, this.actor(req));
  }

  private actor(req: ActorRequest) {
    if (!req.user?.role || !req.user.propertyId) {
      throw new UnauthorizedException('Property scope is required');
    }
    return { role: req.user.role, propertyId: req.user.propertyId };
  }
}
