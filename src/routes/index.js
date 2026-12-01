const express = require('express');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const config = require('../config/env');

const {
  createRateLimiter,
  requireAuth,
  requireRole
} = require('../middleware/securityMiddleware');

const AuthController = require('../controllers/AuthController');
const SssController = require('../controllers/SssController');
const PdfController = require('../controllers/PdfController');
const PromptController = require('../controllers/PromptController');
const AiController = require('../controllers/AiController');
const ChannelController = require('../controllers/ChannelController');
const WebhookController = require('../controllers/WebhookController');
const DashboardController = require('../controllers/DashboardController');

const router = express.Router();

// Güvenli PDF Yükleme Politikası (max 15 MB, yalnızca .pdf, rastgele dosya adı)
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, config.uploadsDir),
  filename: (req, file, cb) => {
    const safeName = `${Date.now()}_${crypto.randomBytes(8).toString('hex')}.pdf`;
    cb(null, safeName);
  }
});

const pdfUpload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const isPdfMime = file.mimetype === 'application/pdf' || file.mimetype === 'application/octet-stream';
    if (ext !== '.pdf' || !isPdfMime) {
      return cb(new Error('Yalnızca PDF (.pdf) dosyaları yüklenebilir.'));
    }
    return cb(null, true);
  }
});

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 35,
  message: 'Çok fazla oturum açma denemesi. 15 dakika sonra tekrar deneyin.'
});

const webhookLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 180,
  message: 'Webhook hız sınırı aşıldı.'
});

// ---------------------------------------------------------------------------
// Sağlık Kontrolü
// ---------------------------------------------------------------------------
router.get('/api/health', (req, res) => {
  res.json({ ok: true, service: 'OmniAssist Desktop MVC', timestamp: new Date().toISOString() });
});

// ---------------------------------------------------------------------------
// Meta Webhooks (WhatsApp Business & Instagram Business) — Public (İmza Korumalı)
// ---------------------------------------------------------------------------
router.get('/webhooks/:channel', webhookLimiter, WebhookController.verify);
router.post('/webhooks/whatsapp', webhookLimiter, WebhookController.handleWhatsApp);
router.post('/webhooks/instagram', webhookLimiter, WebhookController.handleInstagram);

// ---------------------------------------------------------------------------
// Kimlik Doğrulama & İlk Kurulum
// ---------------------------------------------------------------------------
router.get('/api/auth/status', AuthController.getStatus);
router.post('/api/auth/setup', authLimiter, AuthController.initialSetup);
router.post('/api/auth/login', authLimiter, AuthController.login);
router.get('/api/auth/me', requireAuth, AuthController.me);
router.post('/api/auth/change-password', requireAuth, AuthController.changePassword);

// Kullanıcı Yönetimi (Sadece Admin)
router.get('/api/users', requireAuth, requireRole('admin'), AuthController.listUsers);
router.post('/api/users', requireAuth, requireRole('admin'), AuthController.createUser);
router.put('/api/users/:id', requireAuth, requireRole('admin'), AuthController.updateUser);
router.delete('/api/users/:id', requireAuth, requireRole('admin'), AuthController.deleteUser);

// ---------------------------------------------------------------------------
// Genel Bakış, Mesaj Logları, Audit & Veritabanı Stüdyosu
// ---------------------------------------------------------------------------
router.get('/api/dashboard', requireAuth, DashboardController.getOverview);
router.get('/api/messages', requireAuth, DashboardController.listMessages);
router.delete('/api/messages', requireAuth, requireRole('admin'), DashboardController.clearMessages);
router.get('/api/audit-logs', requireAuth, requireRole('admin', 'editor'), DashboardController.listAuditLogs);

router.get('/api/database/info', requireAuth, DashboardController.getDatabaseInfo);
router.post('/api/database/reset-empty', requireAuth, requireRole('admin'), DashboardController.resetToEmpty);
router.post('/api/database/seed-demo', requireAuth, requireRole('admin'), DashboardController.seedDemo);
router.get('/api/database/backup', requireAuth, requireRole('admin'), DashboardController.downloadBackup);
router.get('/api/database/empty-template', requireAuth, DashboardController.downloadEmptyDb);
router.get('/api/database/schema/:dialect', requireAuth, DashboardController.downloadSchemaSql);

// ---------------------------------------------------------------------------
// sss_table Yönetimi (CRUD + Toplu İçe/Dışa Aktarım)
// ---------------------------------------------------------------------------
router.get('/api/sss', requireAuth, SssController.list);
router.post('/api/sss', requireAuth, requireRole('admin', 'editor'), SssController.create);
router.post('/api/sss/bulk', requireAuth, requireRole('admin', 'editor'), SssController.bulkImport);
router.put('/api/sss/:id', requireAuth, requireRole('admin', 'editor'), SssController.update);
router.delete('/api/sss/:id', requireAuth, requireRole('admin', 'editor'), SssController.remove);
router.get('/api/sss/export/json', requireAuth, SssController.exportJson);
router.get('/api/sss/export/csv', requireAuth, SssController.exportCsv);

// ---------------------------------------------------------------------------
// PDF Yükleme, RAG Parçalama & sss_table Otomatik Doldurma
// ---------------------------------------------------------------------------
router.get('/api/pdfs', requireAuth, PdfController.list);
router.get('/api/pdfs/:id', requireAuth, PdfController.getDetail);
router.post(
  '/api/pdfs/upload',
  requireAuth,
  requireRole('admin', 'editor'),
  (req, res, next) => {
    pdfUpload.single('pdf')(req, res, (err) => {
      if (err) {
        return res.status(400).json({ ok: false, error: err.message });
      }
      return next();
    });
  },
  PdfController.upload
);
router.post('/api/pdfs/:id/import-sss', requireAuth, requireRole('admin', 'editor'), PdfController.importQaToSss);
router.delete('/api/pdfs/:id', requireAuth, requireRole('admin', 'editor'), PdfController.remove);

// ---------------------------------------------------------------------------
// Prompt Stüdyosu
// ---------------------------------------------------------------------------
router.get('/api/prompts', requireAuth, PromptController.list);
router.post('/api/prompts', requireAuth, requireRole('admin', 'editor'), PromptController.create);
router.put('/api/prompts/:id', requireAuth, requireRole('admin', 'editor'), PromptController.update);
router.delete('/api/prompts/:id', requireAuth, requireRole('admin', 'editor'), PromptController.remove);
router.post('/api/prompts/preview', requireAuth, PromptController.preview);

// ---------------------------------------------------------------------------
// AI Motor Ayarları & Canlı Mesaj Simülatörü
// ---------------------------------------------------------------------------
router.get('/api/ai/settings', requireAuth, AiController.getSettings);
router.put('/api/ai/settings', requireAuth, requireRole('admin', 'editor'), AiController.updateSettings);
router.post('/api/ai/test', requireAuth, AiController.testConnection);
router.post('/api/ai/simulate', requireAuth, AiController.simulateMessage);

// ---------------------------------------------------------------------------
// WhatsApp Business & Instagram Business Kanal Ayarları + ngrok Tespiti
// ---------------------------------------------------------------------------
router.get('/api/channels', requireAuth, ChannelController.list);
router.put('/api/channels/:channel', requireAuth, requireRole('admin'), ChannelController.update);
router.get('/api/channels/ngrok', requireAuth, ChannelController.detectNgrok);

module.exports = router;
