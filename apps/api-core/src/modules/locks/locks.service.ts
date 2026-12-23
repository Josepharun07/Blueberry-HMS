import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { LockAction, LockJob, LockJobStatus } from './entities/lock-job.entity';

@Injectable()
export class LocksService {
  constructor(
    @InjectRepository(LockJob) private readonly jobs: Repository<LockJob>,
  ) {}

  async enqueue(
    manager: EntityManager,
    input: { propertyId: string; bookingId: string; roomId: string; action: LockAction },
  ): Promise<void> {
    await manager.save(manager.create(LockJob, {
      propertyId: input.propertyId,
      bookingId: input.bookingId,
      roomId: input.roomId,
      action: input.action,
      status: LockJobStatus.QUEUED,
      detail: 'Waiting for the lock desk. Check-in and check-out are not blocked.',
    }));
  }

  list(propertyId: string): Promise<LockJob[]> {
    return this.jobs.find({
      where: { propertyId },
      order: { createdAt: 'DESC' },
      take: 100,
    });
  }

  async markDone(propertyId: string, id: string): Promise<LockJob> {
    const job = await this.jobs.findOne({ where: { id, propertyId } });
    if (!job) {
      throw new NotFoundException('Lock job not found');
    }
    job.status = LockJobStatus.DONE;
    job.detail = 'Marked complete at the desk.';
    return this.jobs.save(job);
  }
}
