import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const SERVER_DIR = path.join(ROOT_DIR, 'server');
const CLIENT_DIR = path.join(ROOT_DIR, 'client');
const IS_WIN = process.platform === 'win32';
const NPM_CMD = IS_WIN ? 'npm.cmd' : 'npm';

const setupOnly = process.argv.includes('--setup-only');

function checkNodeVersion() {
  const major = Number(String(process.versions.node || '0').split('.')[0]);
  if (!Number.isFinite(major) || major < 18) {
    console.error(
      `[Loi] Can Node.js phien ban >= 18 (hien tai: ${process.versions.node}). Hay cai Node.js LTS tai https://nodejs.org/`
    );
    process.exit(1);
  }
}

function ensureDependencies(dirPath, label) {
  const modulesDir = path.join(dirPath, 'node_modules');
  if (fs.existsSync(modulesDir)) {
    return;
  }
  console.log(`[Setup] Dang cai dat thu vien cho ${label} (npm install)...`);
  const res = spawnSync(NPM_CMD, ['install'], {
    cwd: dirPath,
    stdio: 'inherit',
    shell: IS_WIN,
  });
  if (res.status !== 0) {
    console.error(`[Loi] npm install that bai trong thu muc ${label}.`);
    process.exit(res.status || 1);
  }
}

function ensureLocalServerEnv() {
  const envPath = path.join(SERVER_DIR, '.env');
  if (fs.existsSync(envPath)) {
    return;
  }
  const generatedJwt = crypto.randomBytes(32).toString('hex');
  const content = [
    'PORT=5000',
    'CLIENT_URL=http://localhost:5173',
    `JWT_SECRET=${generatedJwt}`,
    '',
    '# De trong MONGO_URI de tu dong dung MongoDB local hoac MongoDB nhung tren may.',
    '# MONGO_URI=',
    '',
  ].join('\n');
  fs.writeFileSync(envPath, content, 'utf8');
  console.log('[Setup] Da tu dong tao server/.env mac dinh cho moi truong local.');
}

function spawnChild(cmd, args, cwd, label) {
  const child = spawn(cmd, args, {
    cwd,
    stdio: 'inherit',
    shell: IS_WIN,
    env: process.env,
  });
  child.on('error', (err) => {
    console.error(`[${label}] Loi khoi chay:`, err?.message || err);
  });
  return child;
}

checkNodeVersion();
ensureDependencies(SERVER_DIR, 'server');
ensureDependencies(CLIENT_DIR, 'client');
ensureLocalServerEnv();

if (setupOnly) {
  console.log('[Setup] Moi truong local da san sang. Chay "npm start" de mo website.');
  process.exit(0);
}

console.log('\n==================================================');
console.log(' hoctapzui - Dang khoi dong may chu local...');
console.log(' Frontend: http://localhost:5173');
console.log(' Backend : http://localhost:5000');
console.log(' Tai khoan mau (mat khau: 123456):');
console.log('  - Admin    : admin@thpt.edu.vn');
console.log('  - Giao vien: giaovientoan@thpt.edu.vn');
console.log('  - Hoc sinh : hocsinh1@thpt.edu.vn');
console.log('==================================================\n');

const serverProc = spawnChild(process.execPath, ['src/server.js'], SERVER_DIR, 'Backend');
const clientProc = spawnChild(NPM_CMD, ['run', 'dev'], CLIENT_DIR, 'Frontend');

let shuttingDown = false;
function stopAll(signal = 'SIGINT') {
  if (shuttingDown) return;
  shuttingDown = true;
  if (!serverProc.killed) serverProc.kill(signal);
  if (!clientProc.killed) clientProc.kill(signal);
  setTimeout(() => process.exit(0), 500);
}

process.on('SIGINT', () => stopAll('SIGINT'));
process.on('SIGTERM', () => stopAll('SIGTERM'));

serverProc.on('exit', (code) => {
  if (!shuttingDown) {
    console.error(`[Backend] Da dung voi ma ${code}.`);
    stopAll('SIGTERM');
    process.exit(code || 1);
  }
});

clientProc.on('exit', (code) => {
  if (!shuttingDown) {
    console.error(`[Frontend] Da dung voi ma ${code}.`);
    stopAll('SIGTERM');
    process.exit(code || 1);
  }
});

