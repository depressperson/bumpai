// Lightweight in-memory sliding-window IP rate limiter.

export function createRateLimiter({ windowMs, max, message = '操作过于频繁，请稍后再试' }) {
  const hits = new Map();

  // Periodic cleanup
  setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, arr] of hits.entries()) {
      const kept = arr.filter((t) => t > cutoff);
      if (kept.length) hits.set(key, kept);
      else hits.delete(key);
    }
  }, Math.max(windowMs, 60000)).unref?.();

  return (req, res, next) => {
    const xff = req.headers['x-forwarded-for'];
    const ip =
      (typeof xff === 'string' ? xff.split(',')[0] : '') ||
      req.headers['x-real-ip'] ||
      req.ip ||
      'unknown';
    const key = String(ip).trim();
    const now = Date.now();
    const cutoff = now - windowMs;
    const arr = (hits.get(key) || []).filter((t) => t > cutoff);

    if (arr.length >= max) {
      return res.status(429).json({ error: message });
    }
    arr.push(now);
    hits.set(key, arr);
    next();
  };
}
