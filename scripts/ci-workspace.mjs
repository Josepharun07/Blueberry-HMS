import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export function readPackage(pkgPath) {
  return JSON.parse(readFileSync(pkgPath, 'utf8'));
}

export function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', ...options });
  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status ?? 1);
}

export function workspacePackages() {
  const packages = [];
  for (const dir of ['apps', 'services']) {
    let names = [];
    try {
      names = readdirSync(dir);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      continue;
    }
    for (const name of names) {
      const pkgPath = join(dir, name, 'package.json');
      try {
        packages.push({
          dir: join(dir, name),
          pkg: readPackage(pkgPath),
        });
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
    }
  }
  return packages;
}
