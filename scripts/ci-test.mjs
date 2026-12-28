import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { readPackage, run, workspacePackages } from './ci-workspace.mjs';

const rootPkg = readPackage('package.json');
const testFile = /\.(test|spec)\.(cjs|cts|js|jsx|mjs|mts|ts|tsx)$/;
const skipDirs = new Set(['.git', 'coverage', 'dist', 'node_modules']);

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
