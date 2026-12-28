import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { readPackage, run, workspacePackages } from './ci-workspace.mjs';

const rootPkg = readPackage('package.json');
const tsc = join(process.cwd(), 'node_modules', 'typescript', 'bin', 'tsc');

function typecheckPackage(dir) {
  const tsconfigBuild = join(dir, 'tsconfig.build.json');
  const tsconfig = join(dir, 'tsconfig.json');
  if (existsSync(tsconfigBuild)) {
    run(process.execPath, [tsc, '--noEmit', '-p', tsconfigBuild]);
    return;
  }
  if (existsSync(tsconfig)) {
    run(process.execPath, [tsc, '--noEmit', '-p', tsconfig]);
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
  if (!existsSync(tsc)) {
    console.error('TypeScript is not installed at node_modules/typescript/bin/tsc');
    process.exit(1);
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
