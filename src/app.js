const express = require('express');
const path = require('path');
const config = require('./config/env');
const { securityHeaders, createRateLimiter } = require('./middleware/securityMiddleware');
const routes = require('./routes');

function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(securityHeaders);

  // Meta Webhook X-Hub-Signature-256 doğrulaması için ham gövdeyi (rawBody) sakla
  app.use(
    express.json({
      limit: '2mb',
      verify: (req, res, buf) => {
        req.rawBody = buf;
      }
    })
  );
  app.use(express.urlencoded({ extended: false, limit: '2mb' }));

  // Genel API Rate Limit
  app.use(
    '/api',
    createRateLimiter({
      windowMs: config.rateLimitWindowMs,
      max: config.rateLimitMaxRequests
    })
  );

  // MVC Views (Statik Masaüstü Arayüz Dosyaları)
  const viewsDir = path.join(__dirname, 'views');
  app.use(express.static(viewsDir));

  // API & Webhook Rotaları
  app.use('/', routes);

  // SPA Fallback
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/webhooks')) {
      return res.status(404).json({ ok: false, error: 'Endpoint bulunamadı.' });
    }
    return res.sendFile(path.join(viewsDir, 'index.html'));
  });

  // Merkezi Hata Yakalayıcı
  app.use((err, req, res, next) => {
    console.error('[OmniAssist Error]', err);
    res.status(500).json({
      ok: false,
      error: config.nodeEnv === 'production' ? 'Beklenmeyen sunucu hatası.' : err.message
    });
  });

  return app;
}

module.exports = createApp;
