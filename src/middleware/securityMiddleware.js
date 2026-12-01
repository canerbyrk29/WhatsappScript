const { verifyToken } = require('../config/crypto');
const UserModel = require('../models/UserModel');

/**
 * HTTP Güvenlik Başlıkları (CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy)
 */
function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; " +
      "script-src 'self'; " +
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
      "font-src 'self' https://fonts.gstatic.com data:; " +
      "img-src 'self' data: blob:; " +
      "connect-src 'self' http://127.0.0.1:* http://localhost:*;"
  );
  next();
}

/**
 * Bellek içi pencere bazlı Rate Limiter (Brute-force & DoS koruması)
 */
function createRateLimiter({ windowMs, max, message }) {
  const buckets = new Map();

  // Eski kayıtları temizle
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of buckets.entries()) {
      if (entry.resetAt <= now) buckets.delete(key);
    }
  }, Math.max(30000, windowMs));
  if (timer.unref) timer.unref();

  return (req, res, next) => {
    const key = req.ip || req.socket?.remoteAddress || 'local';
    const now = Date.now();
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }
    bucket.count += 1;
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - bucket.count)));

    if (bucket.count > max) {
      return res.status(429).json({
        ok: false,
        error: message || 'Çok fazla istek gönderildi. Lütfen kısa süre sonra tekrar deneyin.'
      });
    }
    return next();
  };
}

/**
 * JWT kimlik doğrulama katmanı
 */
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  if (!token) {
    return res.status(401).json({ ok: false, error: 'Oturum açmanız gerekiyor.' });
  }

  const decoded = verifyToken(token);
  if (!decoded || !decoded.sub) {
    return res.status(401).json({ ok: false, error: 'Oturum süresi doldu veya geçersiz token.' });
  }

  const user = UserModel.findById(decoded.sub);
  if (!user || !user.is_active) {
    return res.status(401).json({ ok: false, error: 'Kullanıcı hesabı pasif veya bulunamadı.' });
  }

  req.user = user;
  return next();
}

/**
 * Rol bazlı yetkilendirme (RBAC: admin, editor, viewer)
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ ok: false, error: 'Yetkisiz erişim.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        ok: false,
        error: `Bu işlem için yetkiniz yok (Gerekli rol: ${allowedRoles.join(' / ')}).`
      });
    }
    return next();
  };
}

module.exports = {
  securityHeaders,
  createRateLimiter,
  requireAuth,
  requireRole
};
