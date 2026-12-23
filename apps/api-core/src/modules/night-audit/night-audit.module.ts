import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Property } from '../property/entities/property.entity';
import { NightAuditRun } from './entities/night-audit-run.entity';
import { NightAuditController } from './night-audit.controller';
import { NightAuditService } from './night-audit.service';
import { InsightsModule } from '../insights/insights.module';

@Module({
  imports: [TypeOrmModule.forFeature([NightAuditRun, Property]), InsightsModule],
  controllers: [NightAuditController],
  providers: [NightAuditService],
})
export class NightAuditModule {}
