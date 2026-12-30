import type { INestApplication } from '@nestjs/common';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { DataSource } from 'typeorm';
import { createApplication } from './main';
import { CustomLoggerService } from './common/logging/logger.service';
import { seedStaffOnVercel } from './database/seeds/staff-seed';

let cached: Promise<INestApplication> | null = null;

async function start(): Promise<INestApplication> {
  const app = await createApplication();
  await seedStaffOnVercel(app.get(DataSource), app.get(CustomLoggerService));
  return app;
}

function application(): Promise<INestApplication> {
  if (!cached) {
    cached = start();
  }
  return cached;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const app = await application();
  const server = app.getHttpAdapter().getInstance() as (
    request: IncomingMessage,
    response: ServerResponse,
  ) => void;
  server(req, res);
}
