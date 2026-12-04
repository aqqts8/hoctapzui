import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { isSmtpConfigured, sendEmail } from '../src/services/emailService.js';

describe('emailService HTTPS providers', () => {
  const originalFetch = globalThis.fetch;
  const savedEnv = {
    EMAIL_WEBHOOK_URL: process.env.EMAIL_WEBHOOK_URL,
    EMAIL_WEBHOOK_SECRET: process.env.EMAIL_WEBHOOK_SECRET,
    BREVO_API_KEY: process.env.BREVO_API_KEY,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    EMAIL_FROM: process.env.EMAIL_FROM,
    SMTP_USER: process.env.SMTP_USER,
    SMTP_PASS: process.env.SMTP_PASS,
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
});

