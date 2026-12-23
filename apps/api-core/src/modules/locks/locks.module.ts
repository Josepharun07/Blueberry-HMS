import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LockJob } from './entities/lock-job.entity';
import { LocksController } from './locks.controller';
import { LocksService } from './locks.service';

@Module({
  imports: [TypeOrmModule.forFeature([LockJob])],
  controllers: [LocksController],
  providers: [LocksService],
  exports: [LocksService],
})
export class LocksModule {}
