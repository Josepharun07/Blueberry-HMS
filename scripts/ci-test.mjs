import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const rootPkg = JSON.parse(readFileSync('package.json', 'utf8'));
const testFile = /\.(test|spec)\.(cjs|cts|js|jsx|mjs|mts|ts|tsx)$/;
const skipDirs = new Set(['.git', 'coverage', 'dist', 'node_modules']);

function run(command, args) {
  const result = spawnSync(command, args, { stdio: 'inherit' });
  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status ?? 1);
}

function workspacePackages() {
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
          pkg: JSON.parse(readFileSync(pkgPath, 'utf8')),
        });
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
    }
  }
  return packages;
}

function findTestFiles(dir, found = []) {
  for (const name of readdirSync(dir)) {
    if (skipDirs.has(name)) continue;
    const path = join(dir, name);
    const stats = statSync(path);
    if (stats.isDirectory()) findTestFiles(path, found);
    else if (testFile.test(name) && !name.includes('integration-spec')) found.push(path);
  }
  return found;
}

if (rootPkg.scripts?.test) {
  run('pnpm', ['test']);
}

let ranPackageTest = Boolean(rootPkg.scripts?.test);
for (const { dir, pkg } of workspacePackages()) {
  if (!pkg.scripts?.test) continue;
  const coveredByRoot =
    rootPkg.scripts?.test &&
    (rootPkg.scripts.test.includes(pkg.name) || rootPkg.scripts.test.includes(dir));
  if (coveredByRoot) continue;
  console.log(`Running tests for ${pkg.name ?? dir}`);
  run('pnpm', ['--dir', dir, 'test']);
  ranPackageTest = true;
}

if (!ranPackageTest) {
  const files = findTestFiles('.');
  if (files.length > 0) {
    console.error('Test files are present, but no test script is available:');
    for (const file of files) console.error(`  ${file}`);
    process.exit(1);
  }
  console.log('No test script or test files yet; the test step passed with nothing to run.');
}
