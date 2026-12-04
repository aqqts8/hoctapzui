import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from './e2e/node_modules/@playwright/test/index.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const apiPort = Number(process.env.E2E_API_PORT || 5000);
const clientPort = Number(process.env.E2E_CLIENT_PORT || 5173);
const baseURL = process.env.E2E_BASE_URL || `http://localhost:${clientPort}`;
const apiURL = process.env.E2E_API_URL || `http://localhost:${apiPort}/api`;

const edgePaths = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
];
const hasMsEdge = process.platform === 'win32' && edgePaths.some((p) => fs.existsSync(p));

const skipWebServer = process.env.E2E_SKIP_WEBSERVER === '1';

export default defineConfig({
  testDir: path.join(__dirname, 'e2e'),
  testMatch: /.*\.spec\.mjs/,
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [['list']],
  use: {
    baseURL,
    viewport: { width: 1366, height: 820 },
    headless: true,
    ...(hasMsEdge ? { channel: 'msedge' } : {}),
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  ...(skipWebServer
    ? {}
    : {
        webServer: [
          {
            command: 'node src/server.js',
            cwd: path.join(__dirname, 'server'),
            url: `${apiURL.replace(/\/+$/, '')}/health`,
            reuseExistingServer: true,
            timeout: 60_000,
            env: {
              ...process.env,
              PORT: String(apiPort),
              CLIENT_URL: baseURL,
              DISABLE_RATE_LIMIT: 'true',
              // Keep E2E deterministic regardless of local .env SMTP/cloud credentials.
              EMAIL_WEBHOOK_URL: '',
              BREVO_API_KEY: '',
              RESEND_API_KEY: '',
              SMTP_USER: '',
              SMTP_PASS: '',
              CLOUDINARY_CLOUD_NAME: '',
              CLOUDINARY_API_KEY: '',
              CLOUDINARY_API_SECRET: '',
              GEMINI_API_KEY: '',
            },
          },
          {
            command: `npm run dev -- --port ${clientPort} --strictPort`,
            cwd: path.join(__dirname, 'client'),
            url: baseURL,
            reuseExistingServer: true,
            timeout: 60_000,
            env: {
              ...process.env,
              VITE_API_URL: apiURL,
            },
          },
        ],
      }),
});
