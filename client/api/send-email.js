import crypto from 'node:crypto';
import nodemailer from 'nodemailer';

const BASE_ALLOWED_SMTP_HOSTS = [
  'smtp.gmail.com',
  'smtp.office365.com',
  'smtp-mail.outlook.com',
  'smtp.mail.yahoo.com',
  'smtp-relay.brevo.com',
];

function buildAllowedSmtpHosts() {
  const allowed = new Set(BASE_ALLOWED_SMTP_HOSTS);
  const customHost = String(process.env.ALLOWED_SMTP_HOST || '').trim().toLowerCase();
  if (customHost) {
    allowed.add(customHost);
  }
  return allowed;
}

function verifyRelaySecret(providedSecret, expectedSecret) {
  const a = Buffer.from(String(providedSecret || ''), 'utf8');
  const b = Buffer.from(expectedSecret, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function sendSmtpWithPort({ host, port, user, pass, from, to, subject, html, text }) {
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    family: 4,
    connectionTimeout: 4000,
    greetingTimeout: 4000,
    socketTimeout: 5000,
    auth: { user, pass },
  });

  try {
    return await transporter.sendMail({ from, to, subject, html, text });
  } finally {
    transporter.close();
  }
}

/**
 * Vercel serverless SMTP relay using callback verification against the Render backend.
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ ok: false, error: 'Invalid JSON body' });
    }
  }

  const relayId = String(body?.relayId || '').trim();
  if (!/^[a-f0-9]{64}$/.test(relayId)) {
    return res.status(400).json({ ok: false, error: 'Invalid relayId' });
  }

  const expectedSecret = String(process.env.EMAIL_WEBHOOK_SECRET || '').trim();
  if (expectedSecret) {
    const providedSecret = req.headers?.['x-relay-secret'];
    if (!verifyRelaySecret(providedSecret, expectedSecret)) {
      return res.status(401).json({ ok: false, error: 'Unauthorized relay request' });
    }
  }

  const rawApiUrl = String(process.env.API_URL || process.env.VITE_API_URL || '')
    .trim()
    .replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(rawApiUrl)) {
    return res
      .status(500)
      .json({ ok: false, error: 'Missing API_URL or VITE_API_URL on Vercel environment' });
  }

  let payload;
  try {
    const claimRes = await fetch(`${rawApiUrl}/auth/internal/email-relay/claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ relayId }),
      signal: AbortSignal.timeout(8000),
    });

    if (!claimRes.ok) {
      return res
        .status(claimRes.status === 404 ? 404 : claimRes.status)
        .json({ ok: false, error: 'Relay payload not found or expired' });
    }
    payload = await claimRes.json();
  } catch (err) {
    return res.status(502).json({ ok: false, error: err?.message || 'Failed to claim relay payload' });
  }

  const smtp = payload?.smtp || {};
  const host = String(smtp.host || '').trim().toLowerCase();
  const allowedHosts = buildAllowedSmtpHosts();
  if (!host || !allowedHosts.has(host)) {
    return res.status(400).json({ ok: false, error: 'SMTP host is not allowlisted' });
  }

  const user = String(smtp.user || '').trim();
  const pass = String(smtp.pass || '').trim();
  const from = String(smtp.from || user).trim();
  const to = String(payload?.to || '').trim();
  const subject = String(payload?.subject || '');
  const html = payload?.html;
  const text = payload?.text;

  if (!user || !pass || !to || !subject) {
    return res.status(400).json({ ok: false, error: 'Incomplete email relay payload' });
  }

  const primaryPort = Number(smtp.port) || 587;
  try {
    let info;
    try {
      info = await sendSmtpWithPort({
        host,
        port: primaryPort,
        user,
        pass,
        from,
        to,
        subject,
        html,
        text,
      });
    } catch (primaryErr) {
      if (primaryPort !== 465) {
        info = await sendSmtpWithPort({
          host,
          port: 465,
          user,
          pass,
          from,
          to,
          subject,
          html,
          text,
        });
      } else {
        throw primaryErr;
      }
    }

    return res.status(200).json({ ok: true, id: info?.messageId || 'sent' });
  } catch (err) {
    return res.status(502).json({ ok: false, error: err?.message || 'SMTP send failed' });
  }
}

