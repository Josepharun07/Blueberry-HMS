#!/usr/bin/env node
// Static security checks for CI. No network, no secrets, no hosted database.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const failures = [];

function fail(message) {
  failures.push(message);
}

const gitBin = ['/usr/bin/git', '/usr/local/bin/git'].find((candidate) => existsSync(candidate)) ?? '/usr/bin/git';
const tracked = execFileSync(gitBin, ['ls-files', '-z'], { encoding: 'utf8' })
  .split('\0')
  .filter(Boolean);

const secretName = /^(?:export\s+)?(SUPABASE_SECRET_KEY|JWT_SECRET|DB_PASSWORD|RESEND_API_KEY|SEED_[A-Z0-9_]*PASSWORD|ADMIN_PASSWORD|SESSION_SECRET)\s*=\s*(\S*)/;

for (const file of tracked) {
  const base = file.split('/').pop() ?? file;
  if (base === '.env' || base.startsWith('.env.') && base !== '.env.example' && !base.endsWith('.example')) {
    fail(`${file} is tracked. Keep environment files out of git.`);
  }
  if (file.endsWith('.png') || file.endsWith('.jpg') || file.endsWith('.webp') || file.endsWith('.woff2')) continue;
  let text = '';
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    continue;
  }
  if (/sb_secret_[A-Za-z0-9_-]{16,}/.test(text)) {
    fail(`${file} contains a Supabase secret key value.`);
  }
  for (const line of text.split('\n')) {
    const match = secretName.exec(line.trim());
    if (!match) continue;
    const value = match[2].replace(/^['"]|['"]$/g, '');
    if (value !== '') {
      fail(`${file} assigns a value to ${match[1]}. Leave secrets blank in git.`);
    }
  }
}

const inviteMigration = 'apps/api-core/src/database/migrations/1740000000013-StaffInvites.ts';
const migration = readFileSync(inviteMigration, 'utf8');
for (const required of [
  'ENABLE ROW LEVEL SECURITY',
  'REVOKE ALL ON TABLE ${table} FROM PUBLIC',
  "REVOKE ALL ON TABLE ${table} FROM anon",
  "REVOKE ALL ON TABLE ${table} FROM authenticated",
]) {
  if (!migration.includes(required)) {
    fail(`${inviteMigration} is missing ${required}`);
  }
}
if (/GRANT .+ TO (anon|authenticated|PUBLIC)/i.test(migration)) {
  fail(`${inviteMigration} grants the invite table to a public role.`);
}

const inviteService = readFileSync('apps/api-core/src/modules/user/staff-invite.service.ts', 'utf8');
const publicInvite = inviteService.slice(inviteService.indexOf('private publicInvite'));
for (const leaked of ['password', 'supabaseUserId', 'action_link', 'token']) {
  if (publicInvite.includes(leaked)) {
    fail(`publicInvite exposes ${leaked}.`);
  }
}

if (failures.length > 0) {
  console.error('Security checks failed:');
  for (const message of failures) console.error(`- ${message}`);
  process.exit(1);
}

console.log(`Security checks passed for ${tracked.length} tracked files.`);
