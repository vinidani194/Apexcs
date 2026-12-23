import fs from 'fs';
import path from 'path';
import { execFileSync, spawn } from 'child_process';
import { pathToFileURL } from 'url';

process.env.NODE_ENV = process.env.NODE_ENV || 'production';

const ROOT = process.cwd();
const DIST_INDEX = path.join(ROOT, 'dist', 'index.html');
const SERVER_ENTRY = path.join(ROOT, 'server.ts');
const SERVER_BUNDLE = path.join(ROOT, 'dist-server', 'server.mjs');

function getNewestMtime(targetPath) {
  try {
    const stat = fs.statSync(targetPath);
    if (!stat.isDirectory()) return stat.mtimeMs;
    let newest = stat.mtimeMs;
    for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'data') continue;
      const childNewest = getNewestMtime(path.join(targetPath, entry.name));
      if (childNewest > newest) newest = childNewest;
    }
    return newest;
  } catch {
    return 0;
  }
}

function getFileMtime(filePath) {
  try {
    return fs.statSync(filePath).mtimeMs;
  } catch {
    return 0;
  }
}

function runLocalBin(binName, args) {
  const localBin = path.join(ROOT, 'node_modules', '.bin', binName);
  if (fs.existsSync(localBin)) {
    execFileSync(localBin, args, { stdio: 'inherit', cwd: ROOT, env: process.env });
    return;
  }
  execFileSync('npx', [binName, ...args], { stdio: 'inherit', cwd: ROOT, env: process.env });
}

async function main() {
  const newestSrc = Math.max(
    getNewestMtime(path.join(ROOT, 'src')),
    getFileMtime(SERVER_ENTRY),
    getFileMtime(path.join(ROOT, 'index.html'))
  );

  // 1. Ensure frontend production bundle exists and is up to date
  if (getFileMtime(DIST_INDEX) < newestSrc) {
    console.log('[start-prod] Building frontend with Vite...');
    runLocalBin('vite', ['build']);
  }

  // 2. Ensure compiled server bundle exists and is up to date
  const newestServerSrc = Math.max(
    getFileMtime(SERVER_ENTRY),
    getNewestMtime(path.join(ROOT, 'src', 'server')),
    getNewestMtime(path.join(ROOT, 'src', 'lib')),
    getNewestMtime(path.join(ROOT, 'src', 'types'))
  );

  if (getFileMtime(SERVER_BUNDLE) < newestServerSrc) {
    try {
      console.log('[start-prod] Bundling server with esbuild...');
      runLocalBin('esbuild', [
        'server.ts',
        '--bundle',
        '--platform=node',
        '--format=esm',
        '--packages=external',
        '--outfile=dist-server/server.mjs',
      ]);
    } catch (err) {
      console.warn('[start-prod] esbuild failed, will fall back to TypeScript runtime:', err?.message ?? err);
    }
  }

  // 3. Boot compiled server in-process (lowest RAM, works on both Node and Bun)
  if (fs.existsSync(SERVER_BUNDLE)) {
    await import(pathToFileURL(SERVER_BUNDLE).href);
    return;
  }

  // 4. Fallback if bundle was not created
  if (process.versions.bun) {
    await import(pathToFileURL(SERVER_ENTRY).href);
    return;
  }

  const tsxBin = path.join(ROOT, 'node_modules', '.bin', 'tsx');
  const child = spawn(fs.existsSync(tsxBin) ? tsxBin : 'npx', fs.existsSync(tsxBin) ? ['server.ts'] : ['tsx', 'server.ts'], {
    stdio: 'inherit',
    cwd: ROOT,
    env: process.env,
  });
  child.on('exit', (code) => process.exit(code ?? 1));
}

main().catch((err) => {
  console.error('[start-prod] Fatal startup error:', err);
  process.exit(1);
});
