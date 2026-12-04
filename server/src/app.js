import express from 'express';
import cors from 'cors';
import authRoutes, { createAuthRouter } from './routes/authRoutes.js';
import classRoutes from './routes/classRoutes.js';
import examRoutes from './routes/examRoutes.js';
import attemptRoutes from './routes/attemptRoutes.js';
import questionBankRoutes from './routes/questionBankRoutes.js';
import materialRoutes from './routes/materialRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import uploadRoutes from './routes/uploadRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

function buildAllowedOrigins() {
  const configured = (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const origins = new Set(configured);
  for (const orig of configured) {
    if (orig.includes('localhost')) {
      origins.add(orig.replace('localhost', '127.0.0.1'));
    } else if (orig.includes('127.0.0.1')) {
      origins.add(orig.replace('127.0.0.1', 'localhost'));
    }
  }
  return origins;
}

export function createApp(options = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const allowedOrigins = buildAllowedOrigins();

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (req.path.startsWith('/api/uploads/local')) {
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'"
      );
    } else {
      res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
      res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    }
    next();
  });

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
      exposedHeaders: ['Content-Disposition'],
    })
  );

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ ok: true, status: 'healthy', timestamp: new Date().toISOString() });
  });

  app.use(
    '/api/auth',
    options?.verifyGoogleCredential
      ? createAuthRouter({ verifyGoogleCredential: options.verifyGoogleCredential })
      : authRoutes
  );
  app.use('/api/classes', classRoutes);
  app.use('/api/exams', examRoutes);
  app.use('/api/attempts', attemptRoutes);
  app.use('/api/question-bank', questionBankRoutes);
  app.use('/api/materials', materialRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/uploads', uploadRoutes);
  app.use('/api/notifications', notificationRoutes);

  app.use('/api', notFoundHandler);
  app.use(errorHandler);

  return app;
}
