import crypto from 'node:crypto';
import nodemailer from 'nodemailer';

const SMTP_CONNECT_TIMEOUT_MS = 5000;
const SMTP_SOCKET_TIMEOUT_MS = 7000;
const RELAY_TTL_MS = 25000;
const RELAY_ID_RE = /^[a-f0-9]{64}$/;

// shortcut: in-memory relay map assumes single Render instance; use BREVO_API_KEY or Redis when scaling horizontally
const pendingRelays = new Map();

export function claimEmailRelayPayload(relayId) {
  if (typeof relayId !== 'string' || !RELAY_ID_RE.test(relayId)) {
    return null;
  }
  const entry = pendingRelays.get(relayId);
  pendingRelays.delete(relayId);
  if (!entry || Date.now() > entry.expiresAt) {
    return null;
  }
  return entry.payload;
}

export function getVercelRelayUrl() {
  const explicitUrl = process.env.EMAIL_RELAY_URL?.trim();
  if (explicitUrl) {
    return explicitUrl.replace(/\/+$/, '');
  }
  const origins = String(process.env.CLIENT_URL || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const httpsOrigin = origins.find((orig) => orig.startsWith('https://'));
  if (!httpsOrigin) return '';
  return `${httpsOrigin.replace(/\/+$/, '')}/api/send-email`;
}

async function parseJsonOrThrowHtml(res, errorPrefix) {
  let data = {};
  if (typeof res.text === 'function') {
    const raw = await res.text().catch(() => '');
    const trimmed = raw.trim();
    if (trimmed) {
      try {
        data = JSON.parse(trimmed);
      } catch {
        if (/^<(?:!doctype|html)/i.test(trimmed)) {
          throw new Error(`${errorPrefix} returned HTML instead of JSON`);
        }
      }
    }
  } else if (typeof res.json === 'function') {
    data = await res.json().catch(() => ({}));
  }
  if (!res.ok || data?.ok === false) {
    throw new Error(data?.error || `${errorPrefix} HTTP ${res.status}`);
  }
  return data;
}

export function isSmtpConfigured() {
  return Boolean(
    process.env.EMAIL_WEBHOOK_URL?.trim() ||
    process.env.BREVO_API_KEY?.trim() ||
    process.env.RESEND_API_KEY?.trim() ||
    (process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim())
  );
}

async function sendViaWebhook({ to, subject, html, text }) {
  const webhookUrl = process.env.EMAIL_WEBHOOK_URL.trim();
  const webhookSecret = String(process.env.EMAIL_WEBHOOK_SECRET || '').trim();
  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      to,
      subject,
      html,
      text,
      ...(webhookSecret ? { secret: webhookSecret } : {}),
    }),
    signal: AbortSignal.timeout(12000),
  });
  const data = await parseJsonOrThrowHtml(res, 'Email webhook');
  return { sent: true, previewMode: false, messageId: data?.id || 'webhook' };
}

async function sendViaVercelRelay({ host, port, user, pass, from, to, subject, html, text }) {
  const relayUrl = getVercelRelayUrl();
  if (!relayUrl) {
    throw new Error('Vercel relay URL is not configured');
  }

  if (pendingRelays.size > 100) {
    const now = Date.now();
    for (const [key, entry] of pendingRelays.entries()) {
      if (now > entry.expiresAt) pendingRelays.delete(key);
    }
  }

  const relayId = crypto.randomBytes(32).toString('hex');
  pendingRelays.set(relayId, {
    payload: {
      to,
      subject,
      html,
      text,
      smtp: { host, port, user, pass, from },
    },
    expiresAt: Date.now() + RELAY_TTL_MS,
  });

  const webhookSecret = String(process.env.EMAIL_WEBHOOK_SECRET || '').trim();
  try {
    const res = await fetch(relayUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(webhookSecret ? { 'x-relay-secret': webhookSecret } : {}),
      },
      body: JSON.stringify({ relayId }),
      signal: AbortSignal.timeout(20000),
    });
    const data = await parseJsonOrThrowHtml(res, 'Email relay');
    return { sent: true, previewMode: false, messageId: data?.id || 'vercel-relay' };
  } finally {
    pendingRelays.delete(relayId);
  }
}

async function sendViaBrevo({ to, subject, html, text }) {
  const apiKey = process.env.BREVO_API_KEY.trim();
  const senderEmail =
    process.env.EMAIL_FROM?.trim() ||
    process.env.SMTP_FROM?.trim() ||
    process.env.SMTP_USER?.trim();

  if (!senderEmail) {
    throw new Error('BREVO_API_KEY requires EMAIL_FROM or SMTP_USER');
  }

  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      sender: { name: 'hoctapzui', email: senderEmail },
      to: [{ email: to }],
      subject,
      htmlContent: html,
      textContent: text,
    }),
    signal: AbortSignal.timeout(10000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.message || `Brevo HTTP ${res.status}`);
  }
  return { sent: true, previewMode: false, messageId: data?.messageId || '' };
}

async function sendViaResend({ to, subject, html, text }) {
  const apiKey = process.env.RESEND_API_KEY.trim();
  const from =
    process.env.EMAIL_FROM?.trim() ||
    process.env.SMTP_FROM?.trim() ||
    'onboarding@resend.dev';

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from, to: [to], subject, html, text }),
    signal: AbortSignal.timeout(10000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.message || `Resend HTTP ${res.status}`);
  }
  return {
    sent: true,
    previewMode: false,
    messageId: data?.id || '',
  };
}

async function sendSmtpWithPort({ host, port, user, pass, from, to, subject, html, text }) {
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    family: 4,
    connectionTimeout: SMTP_CONNECT_TIMEOUT_MS,
    greetingTimeout: SMTP_CONNECT_TIMEOUT_MS,
    socketTimeout: SMTP_SOCKET_TIMEOUT_MS,
    auth: { user, pass },
  });

  try {
    const info = await Promise.race([
      transporter.sendMail({ from, to, subject, html, text }),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('SMTP_TIMEOUT')), SMTP_SOCKET_TIMEOUT_MS + 1500)
      ),
    ]);
    return {
      sent: true,
      previewMode: false,
      messageId: info?.messageId || '',
    };
  } finally {
    transporter.close();
  }
}

export async function sendEmail({ to, subject, html, text }) {
  if (!isSmtpConfigured()) {
    return { sent: false, previewMode: true };
  }

  if (process.env.EMAIL_WEBHOOK_URL?.trim()) {
    return sendViaWebhook({ to, subject, html, text });
  }
  if (process.env.BREVO_API_KEY?.trim()) {
    return sendViaBrevo({ to, subject, html, text });
  }
  if (process.env.RESEND_API_KEY?.trim()) {
    return sendViaResend({ to, subject, html, text });
  }

  const smtpConfig = {
    host: process.env.SMTP_HOST?.trim() || 'smtp.gmail.com',
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER.trim(),
    pass: process.env.SMTP_PASS.trim(),
    from: process.env.SMTP_FROM?.trim() || process.env.SMTP_USER.trim(),
  };

  const sendDirectSmtp = async () => {
    try {
      return await sendSmtpWithPort({ ...smtpConfig, to, subject, html, text });
    } catch (err) {
      if (smtpConfig.port === 587) {
        return sendSmtpWithPort({ ...smtpConfig, port: 465, to, subject, html, text });
      }
      throw err;
    }
  };

  const relayUrl = getVercelRelayUrl();
  if (process.env.RENDER === 'true' && relayUrl) {
    try {
      return await sendViaVercelRelay({ ...smtpConfig, to, subject, html, text });
    } catch (relayErr) {
      console.warn('Email relay failed, falling back to direct SMTP:', relayErr?.message || relayErr);
      return sendDirectSmtp();
    }
  }

  try {
    return await sendDirectSmtp();
  } catch (smtpErr) {
    if (relayUrl) {
      return sendViaVercelRelay({ ...smtpConfig, to, subject, html, text });
    }
    throw smtpErr;
  }
}
