import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';

const DEFAULT_DB_URL =
  'postgresql://postgres:postgres@127.0.0.1:5432/postgres?schema=public&pgbouncer=true&connection_limit=1';

function loadRootEnv() {
  const envPath = path.resolve(process.cwd(), '.env');
  const vars = { ...process.env };
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const idx = trimmed.indexOf('=');
      if (idx === -1) continue;
      const key = trimmed.slice(0, idx).trim();
      const val = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
      if (!vars[key]) vars[key] = val;
    }
  }
  if (!vars.DATABASE_URL) vars.DATABASE_URL = DEFAULT_DB_URL;
  return vars;
}

function isPortOpen(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(500);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('error', () => {
      resolve(false);
    });
    socket.connect(port, host);
  });
}

function runAndWait(command, args, cwd, env) {
  return new Promise((resolve, reject) => {
    const proc = spawn(command, args, {
      cwd,
      env,
      stdio: 'inherit',
      shell: true,
    });
    proc.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} ${args.join(' ')} exited with code ${code}`));
    });
  });
}

async function main() {
  const childEnv = loadRootEnv();
  const children = [];
  const seededMarker = path.resolve(process.cwd(), '.data/.seeded');
  const needsInit = !fs.existsSync(seededMarker);
  const isLocalDb = /127\.0\.0\.1|localhost/.test(childEnv.DATABASE_URL);
  const pgUp = isLocalDb ? await isPortOpen(5432) : true;

  if (isLocalDb && !pgUp) {
    console.log('[dev] Starting embedded PostgreSQL on 127.0.0.1:5432...');
    const pgProc = spawn('npm', ['run', 'db:local'], {
      env: childEnv,
      stdio: 'inherit',
      shell: true,
    });
    children.push(pgProc);

    let ready = false;
    for (let i = 0; i < 60; i++) {
      if (await isPortOpen(5432)) {
        ready = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 250));
    }
    if (!ready) {
      throw new Error('Local PostgreSQL did not start within 15s');
    }
  } else if (isLocalDb) {
    console.log('[dev] PostgreSQL already listening on 127.0.0.1:5432');
  } else {
    console.log('[dev] Using external cloud PostgreSQL database');
  }

  if (needsInit) {
    console.log('[dev] Pushing Prisma schema and seeding database...');
    const serverDir = path.resolve(process.cwd(), 'server');
    await runAndWait('npx', ['prisma', 'db', 'push', '--skip-generate'], serverDir, childEnv);
    await runAndWait('npx', ['tsx', 'prisma/seed.ts'], serverDir, childEnv);
    fs.mkdirSync(path.dirname(seededMarker), { recursive: true });
    fs.writeFileSync(seededMarker, new Date().toISOString());
  }

  const serverProc = spawn('npm', ['run', 'dev:server'], {
    env: childEnv,
    stdio: ['ignore', 'inherit', 'inherit'],
    shell: true,
  });
  const clientProc = spawn('npm', ['run', 'dev:client'], {
    env: childEnv,
    stdio: ['ignore', 'inherit', 'inherit'],
    shell: true,
  });
  children.push(serverProc, clientProc);

  const cleanup = () => {
    for (const c of children) {
      c.kill('SIGTERM');
    }
    process.exit(0);
  };
  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);
}

main().catch((err) => {
  console.error('[dev] Startup error:', err);
  process.exit(1);
});
