import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLog } from '../audit/entities/audit-log.entity';
import { Property } from '../property/entities/property.entity';
import { WarehouseDailySnapshot } from './entities/warehouse-daily-snapshot.entity';
import { WarehouseOpsSnapshot } from './entities/warehouse-ops-snapshot.entity';
import { InsightsController } from './insights.controller';
import { InsightsService } from './insights.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Property,
      WarehouseDailySnapshot,
      WarehouseOpsSnapshot,
      AuditLog,
    ]),
  ],
  controllers: [InsightsController],
  providers: [InsightsService],
  exports: [InsightsService],
})
export class InsightsModule {}
