import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const rootPkg = JSON.parse(readFileSync('package.json', 'utf8'));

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

function typecheckPackage(dir) {
  const tsconfigBuild = join(dir, 'tsconfig.build.json');
  const tsconfig = join(dir, 'tsconfig.json');
  try {
    readFileSync(tsconfigBuild);
    run('pnpm', ['--dir', dir, 'exec', 'tsc', '--noEmit', '-p', 'tsconfig.build.json']);
    return;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  try {
    readFileSync(tsconfig);
    run('pnpm', ['--dir', dir, 'exec', 'tsc', '--noEmit']);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

if (rootPkg.scripts?.lint) {
  run('pnpm', ['lint']);
} else {
  console.log('No root lint script in package.json; running package lint scripts when they exist.');
  let ranPackageLint = false;
  for (const { dir, pkg } of workspacePackages()) {
    const lintScript = pkg.scripts?.lint;
    if (!lintScript) continue;
    // The current API lint script rewrites files with --fix. Skip it until a
    // non-mutating lint script is added; typecheck still covers that package.
    if (/\s--fix(?:\s|$)/.test(lintScript)) {
      console.log(`Skipping ${pkg.name ?? dir} lint because the script uses --fix.`);
      continue;
    }
    console.log(`Running lint for ${pkg.name ?? dir}`);
    run('pnpm', ['--dir', dir, 'lint']);
    ranPackageLint = true;
  }
  if (!ranPackageLint) {
    console.log('No package lint script is ready for CI; running the TypeScript checker and Node syntax checks.');
  }
  for (const { dir } of workspacePackages()) {
    typecheckPackage(dir);
  }
  try {
    for (const name of readdirSync('api')) {
      if (name.endsWith('.js')) run(process.execPath, ['--check', join('api', name)]);
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}
