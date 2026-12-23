import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import Redis from 'ioredis';
import { DataSource } from 'typeorm';
import { PostgresSessionStore } from './postgres-session.store';
import { SessionStoreClient } from './session-store';

@Injectable()
export class RedisService implements OnModuleDestroy {
  readonly client: SessionStoreClient;

  constructor(
    config: ConfigService,
    @InjectDataSource() dataSource: DataSource,
  ) {
    if (config.get<string>('SESSION_STORE') === 'postgres') {
      this.client = new PostgresSessionStore(dataSource);
      return;
    }
    this.client = new Redis(config.getOrThrow<string>('REDIS_URL'), {
      maxRetriesPerRequest: 2,
      enableReadyCheck: true,
      lazyConnect: false,
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.quit();
  }

  async ping(): Promise<boolean> {
    if ('ping' in this.client && typeof this.client.ping === 'function') {
      return (await (this.client as Redis).ping()) === 'PONG';
    }
    return true;
  }
}
