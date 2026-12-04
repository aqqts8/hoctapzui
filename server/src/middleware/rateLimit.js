export function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  max = 60,
  message = 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.',
} = {}) {
  const hits = new Map();

  return (req, res, next) => {
    if (process.env.DISABLE_RATE_LIMIT === 'true') {
      return next();
    }

    const now = Date.now();
    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    let entry = hits.get(key);

    if (!entry || now > entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }

    entry.count += 1;

    // Periodic cleanup to keep memory bounded
    if (hits.size > 5000) {
      for (const [k, v] of hits.entries()) {
        if (now > v.resetAt) hits.delete(k);
      }
    }

    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - entry.count)));

    if (entry.count > max) {
      return res.status(429).json({
        message,
        code: 'RATE_LIMITED',
      });
    }

    return next();
  };
}

