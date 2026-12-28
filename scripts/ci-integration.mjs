#!/usr/bin/env node
// Prepare an ephemeral local database and run the API integration tests.
// Secrets are generated for this process only. Nothing here is a deployment credential.

import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envPath = path.join(root, '.env');
const postgresName = 'blueberry-ci-postgres';
const redisName = 'blueberry-ci-redis';
const dockerBin = ['/usr/bin/docker', '/usr/local/bin/docker'].find((candidate) => existsSync(candidate));
const started = [];
let createdEnv = false;

function secret(bytes = 24) {
  return randomBytes(bytes).toString('hex');
}

function mask(value) {
  if (process.env.GITHUB_ACTIONS === 'true' && value) {
    process.stdout.write(`::add-mask::${value}\n`);
  }
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: 'inherit',
    env: process.env,
    ...options,
  });
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed with exit ${result.status}`);
  }
}

function canConnect(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port }, () => {
      socket.end();
      resolve(true);
    });
    socket.setTimeout(500, () => {
      socket.destroy();
      resolve(false);
    });
    socket.on('error', () => resolve(false));
  });
}

async function waitFor(port, label) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (await canConnect(port)) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`${label} did not start on port ${port}`);
}

function dockerAvailable() {
  if (!dockerBin) return false;
  const result = spawnSync(dockerBin, ['info'], { stdio: 'ignore' });
  return result.status === 0;
}

function startContainer(name, args) {
  spawnSync(dockerBin, ['rm', '-f', name], { stdio: 'ignore' });
  run(dockerBin, ['run', '-d', '--name', name, ...args]);
  started.push(name);
}

function writeEnv(values) {
  const body = Object.entries(values)
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');
  writeFileSync(envPath, `${body}\n`, { mode: 0o600 });
  createdEnv = true;
}

function cleanup() {
  if (dockerBin) {
    for (const name of started) {
      spawnSync(dockerBin, ['rm', '-f', name], { stdio: 'ignore' });
    }
  }
  if (createdEnv && existsSync(envPath)) {
    unlinkSync(envPath);
  }
}

function createSecrets() {
  const postgresAlreadyUp = process.env.DB_PASSWORD?.trim();
  const values = {
    dbPassword: postgresAlreadyUp || secret(16),
    jwtSecret: secret(32),
    integrationPassword: secret(12),
    adminPassword: secret(12),
    deskPassword: secret(12),
    managerPassword: secret(12),
    housekeepingPassword: secret(12),
  };
  for (const value of Object.values(values)) mask(value);
  return values;
}

async function waitForPostgresReady(dbUser, dbName) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const ready = spawnSync(dockerBin, ['exec', postgresName, 'pg_isready', '-U', dbUser, '-d', dbName], {
      stdio: 'ignore',
    });
    if (ready.status === 0) return;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('Postgres did not become ready');
}

async function ensurePostgres(dbUser, dbName, dbPassword) {
  if (await canConnect(5432)) {
    if (!process.env.DB_PASSWORD?.trim()) {
      throw new Error('Postgres is already running; set DB_PASSWORD for the local CI database');
    }
    return;
  }
  if (!dockerAvailable()) {
    throw new Error('Postgres is not running and Docker is unavailable');
  }
  startContainer(postgresName, [
    '-e',
    `POSTGRES_USER=${dbUser}`,
    '-e',
    `POSTGRES_PASSWORD=${dbPassword}`,
    '-e',
    `POSTGRES_DB=${dbName}`,
    '-p',
    '5432:5432',
    'postgres:16-alpine',
  ]);
  await waitFor(5432, 'Postgres');
  await waitForPostgresReady(dbUser, dbName);
}

async function ensureRedis() {
  if (await canConnect(6379)) return;
  if (!dockerAvailable()) {
    throw new Error('Redis is not running and Docker is unavailable');
  }
  startContainer(redisName, ['-p', '6379:6379', 'redis:7-alpine']);
  await waitFor(6379, 'Redis');
}

function envValues(secrets, dbUser, dbName) {
  return {
    NODE_ENV: 'test',
    API_PORT: '4000',
    DB_HOST: '127.0.0.1',
    DB_PORT: '5432',
    DB_USER: dbUser,
    DB_PASSWORD: secrets.dbPassword,
    DB_NAME: dbName,
    DB_SYNCHRONIZE: 'true',
    DB_SSL: 'false',
    JWT_SECRET: secrets.jwtSecret,
    JWT_EXPIRES_IN: '15m',
    REFRESH_EXPIRES_IN: '7d',
    SESSION_STORE: 'redis',
    REDIS_URL: process.env.REDIS_URL?.trim() || 'redis://127.0.0.1:6379',
    CORS_ORIGINS: 'http://127.0.0.1:5173,http://localhost:5173',
    TAX_ROOM_BASIS_POINTS: '1200',
    MAX_DISCOUNT_BASIS_POINTS: '1000',
    ALLOW_PUBLIC_REGISTER: 'false',
    PROPERTY_TIMEZONE: 'Asia/Kolkata',
    PROPERTY_LEGAL_NAME: 'Blueberry Hills',
    SEED_ENABLED: 'true',
    SEED_ALLOW_PRODUCTION: 'false',
    SEED_ADMIN_EMAIL: 'hannah@example.com',
    SEED_ADMIN_PASSWORD: secrets.adminPassword,
    SEED_ADMIN_FIRST_NAME: 'CI',
    SEED_ADMIN_LAST_NAME: 'Admin',
    SEED_DESK_PASSWORD: secrets.deskPassword,
    SEED_MANAGER_PASSWORD: secrets.managerPassword,
    SEED_HOUSEKEEPING_PASSWORD: secrets.housekeepingPassword,
    SEED_INTEGRATION_PASSWORD: secrets.integrationPassword,
    PUBLIC_API_REQUIRE_GATEWAY: 'false',
  };
}

function runIntegration(integrationPassword) {
  process.env.RUN_INTEGRATION = 'true';
  process.env.SEED_INTEGRATION_PASSWORD = integrationPassword;
  run('pnpm', ['--filter', '@blueberry/api-core', 'seed']);
  const rootPkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  const integrationEnv = {
    ...process.env,
    RUN_INTEGRATION: 'true',
    SEED_INTEGRATION_PASSWORD: integrationPassword,
  };
  if (rootPkg.scripts?.['test:integration']) {
    run('pnpm', ['test:integration'], { env: integrationEnv });
    return;
  }
  run('pnpm', ['--filter', '@blueberry/api-core', 'test:integration'], { env: integrationEnv });
}

async function main() {
  if (existsSync(envPath)) {
    throw new Error('Refusing to overwrite an existing .env');
  }

  const secrets = createSecrets();
  const dbUser = process.env.DB_USER?.trim() || 'blueberry_ci';
  const dbName = process.env.DB_NAME?.trim() || 'blueberry_ci';
  await ensurePostgres(dbUser, dbName, secrets.dbPassword);
  await ensureRedis();
  writeEnv(envValues(secrets, dbUser, dbName));
  runIntegration(secrets.integrationPassword);
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  cleanup();
}
