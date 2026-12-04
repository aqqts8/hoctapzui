import nodemailer from 'nodemailer';

const SMTP_CONNECT_TIMEOUT_MS = 5000;
const SMTP_SOCKET_TIMEOUT_MS = 7000;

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
  let data = {};
  if (typeof res.text === 'function') {
    const raw = await res.text().catch(() => '');
    const trimmed = raw.trim();
    if (trimmed) {
      try {
        data = JSON.parse(trimmed);
      } catch {
        if (/^<(?:!doctype|html)/i.test(trimmed)) {
          throw new Error('Email webhook returned HTML instead of JSON');
        }
      }
    }
  } else if (typeof res.json === 'function') {
    data = await res.json().catch(() => ({}));
  }
  if (!res.ok || data?.ok === false) {
    throw new Error(data?.error || `Email webhook HTTP ${res.status}`);
  }
  return { sent: true, previewMode: false, messageId: data?.id || 'webhook' };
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

  const host = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
  const port = Number(process.env.SMTP_PORT) || 587;
  const user = process.env.SMTP_USER.trim();
  const pass = process.env.SMTP_PASS.trim();
  const from = process.env.SMTP_FROM?.trim() || user;

  try {
    return await sendSmtpWithPort({ host, port, user, pass, from, to, subject, html, text });
  } catch (err) {
    if (port === 587) {
      return sendSmtpWithPort({ host, port: 465, user, pass, from, to, subject, html, text });
    }
    throw err;
  }
}
