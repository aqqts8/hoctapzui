import assert from 'node:assert/strict';
import http from 'node:http';
import { afterEach, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import {
  claimEmailRelayPayload,
  isSmtpConfigured,
  sendEmail,
} from '../src/services/emailService.js';

describe('emailService HTTPS providers', () => {
  const originalFetch = globalThis.fetch;
  const savedEnv = {
    EMAIL_WEBHOOK_URL: process.env.EMAIL_WEBHOOK_URL,
    EMAIL_WEBHOOK_SECRET: process.env.EMAIL_WEBHOOK_SECRET,
    EMAIL_RELAY_URL: process.env.EMAIL_RELAY_URL,
    BREVO_API_KEY: process.env.BREVO_API_KEY,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    EMAIL_FROM: process.env.EMAIL_FROM,
    SMTP_HOST: process.env.SMTP_HOST,
    SMTP_PORT: process.env.SMTP_PORT,
    SMTP_USER: process.env.SMTP_USER,
    SMTP_PASS: process.env.SMTP_PASS,
    RENDER: process.env.RENDER,
    CLIENT_URL: process.env.CLIENT_URL,
  };

  afterEach(() => {
    globalThis.fetch = originalFetch;
    for (const [key, val] of Object.entries(savedEnv)) {
      if (val === undefined) delete process.env[key];
      else process.env[key] = val;
    }
  });

  it('sends via EMAIL_WEBHOOK_URL over HTTPS when configured', async () => {
    process.env.EMAIL_WEBHOOK_URL = 'https://script.google.com/macros/s/demo/exec';
    process.env.EMAIL_WEBHOOK_SECRET = 'sec-123';
    delete process.env.BREVO_API_KEY;
    delete process.env.RESEND_API_KEY;

    let captured = null;
    globalThis.fetch = async (url, init) => {
      captured = { url, body: JSON.parse(init.body) };
      return { ok: true, json: async () => ({ ok: true, id: 'hook-1' }) };
    };

    assert.equal(isSmtpConfigured(), true);
    const res = await sendEmail({
      to: 'student@thpt.edu.vn',
      subject: 'Test',
      html: '<p>Hi</p>',
      text: 'Hi',
    });
    assert.equal(res.sent, true);
    assert.equal(res.messageId, 'hook-1');
    assert.equal(captured.url, 'https://script.google.com/macros/s/demo/exec');
    assert.equal(captured.body.secret, 'sec-123');
    assert.equal(captured.body.to, 'student@thpt.edu.vn');
  });

  it('sends via BREVO_API_KEY over HTTPS when configured', async () => {
    delete process.env.EMAIL_WEBHOOK_URL;
    process.env.BREVO_API_KEY = 'brevo-key';
    process.env.EMAIL_FROM = 'noreply@thpt.edu.vn';

    let captured = null;
    globalThis.fetch = async (url, init) => {
      captured = { url, headers: init.headers, body: JSON.parse(init.body) };
      return { ok: true, json: async () => ({ messageId: 'brevo-1' }) };
    };

    assert.equal(isSmtpConfigured(), true);
    const res = await sendEmail({
      to: 'gv@thpt.edu.vn',
      subject: 'Reset',
      html: '<p>Code</p>',
      text: 'Code',
    });
    assert.equal(res.sent, true);
    assert.equal(res.messageId, 'brevo-1');
    assert.equal(captured.url, 'https://api.brevo.com/v3/smtp/email');
    assert.equal(captured.headers['api-key'], 'brevo-key');
    assert.equal(captured.body.sender.email, 'noreply@thpt.edu.vn');
  });

  it('rejects EMAIL_WEBHOOK_URL response that returns HTML instead of JSON', async () => {
    process.env.EMAIL_WEBHOOK_URL = 'https://script.google.com/macros/s/demo/exec';
    delete process.env.BREVO_API_KEY;
    delete process.env.RESEND_API_KEY;

    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      text: async () => '<!DOCTYPE html><html><body>Sign in</body></html>',
    });

    await assert.rejects(
      () => sendEmail({ to: 'a@b.com', subject: 'Reset', html: '<p>Hi</p>', text: 'Hi' }),
      /HTML instead of JSON/
    );
  });

  it('claimEmailRelayPayload rejects invalid hex tokens', () => {
    assert.equal(claimEmailRelayPayload('not-hex'), null);
    assert.equal(claimEmailRelayPayload('abcd'), null);
    assert.equal(claimEmailRelayPayload(null), null);
  });

  it('sends via Vercel relay on Render and allows claiming relay payload once', async () => {
    delete process.env.EMAIL_WEBHOOK_URL;
    delete process.env.EMAIL_RELAY_URL;
    delete process.env.BREVO_API_KEY;
    delete process.env.RESEND_API_KEY;
    process.env.RENDER = 'true';
    process.env.CLIENT_URL = 'http://localhost:5173,https://hoctapzui-client.vercel.app';
    process.env.SMTP_HOST = 'smtp.gmail.com';
    process.env.SMTP_PORT = '587';
    process.env.SMTP_USER = 'sender@gmail.com';
    process.env.SMTP_PASS = 'app-pass';

    let seenUrl = '';
    let seenRelayId = '';
    let claimed = null;
    let secondClaim = 'untested';

    globalThis.fetch = async (url, init) => {
      seenUrl = url;
      const body = JSON.parse(init.body);
      seenRelayId = body.relayId;
      claimed = claimEmailRelayPayload(seenRelayId);
      secondClaim = claimEmailRelayPayload(seenRelayId);
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ ok: true, id: 'relay-msg-1' }),
      };
    };

    const res = await sendEmail({
      to: 'student@thpt.edu.vn',
      subject: 'Đặt lại mật khẩu - hoctapzui',
      html: '<p>Token</p>',
      text: 'Token',
    });

    assert.equal(seenUrl, 'https://hoctapzui-client.vercel.app/api/send-email');
    assert.match(seenRelayId, /^[a-f0-9]{64}$/);
    assert.equal(res.sent, true);
    assert.equal(res.messageId, 'relay-msg-1');
    assert.equal(claimed.to, 'student@thpt.edu.vn');
    assert.equal(claimed.subject, 'Đặt lại mật khẩu - hoctapzui');
    assert.deepEqual(claimed.smtp, {
      host: 'smtp.gmail.com',
      port: 587,
      user: 'sender@gmail.com',
      pass: 'app-pass',
      from: 'sender@gmail.com',
    });
    assert.equal(secondClaim, null);
  });

  it('POST /api/auth/internal/email-relay/claim serves payload once with no-store', async () => {
    delete process.env.EMAIL_WEBHOOK_URL;
    delete process.env.EMAIL_RELAY_URL;
    delete process.env.BREVO_API_KEY;
    delete process.env.RESEND_API_KEY;
    process.env.RENDER = 'true';
    process.env.CLIENT_URL = 'https://hoctapzui-client.vercel.app';
    process.env.SMTP_HOST = 'smtp.gmail.com';
    process.env.SMTP_PORT = '587';
    process.env.SMTP_USER = 'sender@gmail.com';
    process.env.SMTP_PASS = 'app-pass';

    const app = createApp();
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      const unknownRes = await originalFetch(`${baseUrl}/api/auth/internal/email-relay/claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ relayId: 'a'.repeat(64) }),
      });
      assert.equal(unknownRes.status, 404);

      let firstClaimRes = null;
      let firstClaimBody = null;
      let replayStatus = null;

      globalThis.fetch = async (_url, init) => {
        const { relayId } = JSON.parse(init.body);
        firstClaimRes = await originalFetch(`${baseUrl}/api/auth/internal/email-relay/claim`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ relayId }),
        });
        firstClaimBody = await firstClaimRes.json();

        const replayRes = await originalFetch(`${baseUrl}/api/auth/internal/email-relay/claim`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ relayId }),
        });
        replayStatus = replayRes.status;

        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ ok: true, id: 'http-claim-ok' }),
        };
      };

      const sendRes = await sendEmail({
        to: 'user@thpt.edu.vn',
        subject: 'Reset HTTP',
        html: '<p>Code</p>',
        text: 'Code',
      });

      assert.equal(sendRes.sent, true);
      assert.equal(firstClaimRes.status, 200);
      assert.equal(firstClaimRes.headers.get('cache-control'), 'no-store');
      assert.equal(firstClaimBody.ok, true);
      assert.equal(firstClaimBody.to, 'user@thpt.edu.vn');
      assert.equal(firstClaimBody.smtp.host, 'smtp.gmail.com');
      assert.equal(replayStatus, 404);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

