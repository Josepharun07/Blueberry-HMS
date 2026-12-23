import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { canReadProperty, canSwitchProperty } from '../../common/authz/property-access';
import { calendarDateInTimeZone } from '../../common/money/money';
import { Property } from './entities/property.entity';
import { CreatePropertyDto } from './dto/create-property.dto';
import { UpdatePropertyDto } from './dto/update-property.dto';

interface PropertyActor {
  role: string;
  propertyId: string;
}

@Injectable()
export class PropertyService {
  constructor(
    @InjectRepository(Property)
    private propertyRepository: Repository<Property>,
    private readonly config: ConfigService,
  ) {}

  async create(createPropertyDto: CreatePropertyDto): Promise<Property> {
    const property = this.propertyRepository.create({
      ...createPropertyDto,
      businessDate: calendarDateInTimeZone(this.config.getOrThrow<string>('PROPERTY_TIMEZONE')),
    });
    return await this.propertyRepository.save(property);
  }

  async findAll(actor: PropertyActor): Promise<Property[]> {
    if (canSwitchProperty(actor.role)) {
      return this.propertyRepository.find({ order: { name: 'ASC' }, take: 50 });
    }
    const property = await this.propertyRepository.findOne({ where: { id: actor.propertyId } });
    return property ? [property] : [];
  }

  async findOne(id: string, actor?: PropertyActor): Promise<Property> {
    if (actor && !canReadProperty(actor.role, actor.propertyId, id)) {
      throw new ForbiddenException('Property is outside this session');
    }
    const property = await this.propertyRepository.findOne({ where: { id } });
    if (!property) {
      throw new NotFoundException(`Property with ID "${id}" not found`);
    }
    return property;
  }

  async update(id: string, updatePropertyDto: UpdatePropertyDto, actor: PropertyActor): Promise<Property> {
    const property = await this.findOne(id, actor);
    Object.assign(property, updatePropertyDto);
    return await this.propertyRepository.save(property);
  }

  async remove(id: string, actor: PropertyActor): Promise<void> {
    const property = await this.findOne(id, actor);
    await this.propertyRepository.remove(property);
  }

  async getActiveProperty(propertyId: string): Promise<Property> {
    const property = await this.propertyRepository.findOne({
      where: { id: propertyId, isActive: true },
    });
    if (!property) {
      throw new NotFoundException('No active property found');
    }
    return property;
  }
}
