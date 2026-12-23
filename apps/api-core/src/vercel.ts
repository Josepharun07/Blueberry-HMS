import type { INestApplication } from '@nestjs/common';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApplication } from './main';

let cached: Promise<INestApplication> | null = null;

function application(): Promise<INestApplication> {
  if (!cached) {
    cached = createApplication();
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
