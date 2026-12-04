import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';

describe('Express app & middleware (no DB required)', () => {
  let server;
  let baseUrl;

  before(async () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret_key';
    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}/api`;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('serves /api/health with security headers and configured CORS origin', async () => {
    const res = await fetch(`${baseUrl}/health`, {
      headers: { Origin: 'http://localhost:5173' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('access-control-allow-origin'), 'http://localhost:5173');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    const json = await res.json();
    assert.equal(json.ok, true);
  });

  it('rejects disallowed CORS origins with 403', async () => {
    const res = await fetch(`${baseUrl}/health`, {
      headers: { Origin: 'http://malicious.example.com' },
    });
    assert.equal(res.status, 403);
    assert.equal(res.headers.get('access-control-allow-origin'), null);
  });

  it('returns 401 on missing or invalid JWT', async () => {
    const res1 = await fetch(`${baseUrl}/auth/me`);
    assert.equal(res1.status, 401);

    const badToken = jwt.sign({ userId: '65f000000000000000000001' }, 'wrong-secret');
    const res2 = await fetch(`${baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${badToken}` },
    });
    assert.equal(res2.status, 401);
  });

  it('returns 400 on malformed JSON body and 404 on unknown /api route', async () => {
    const badJson = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"email": bad',
    });
    assert.equal(badJson.status, 400);
    const badJsonData = await badJson.json();
    assert.match(badJsonData.message, /JSON/i);

    const notFound = await fetch(`${baseUrl}/unknown-endpoint`);
    assert.equal(notFound.status, 404);
  });
});

