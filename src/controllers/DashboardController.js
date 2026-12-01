const fs = require('fs');
const path = require('path');
const db = require('../config/database');
const config = require('../config/env');
const MessageLogModel = require('../models/MessageLogModel');
const AuditModel = require('../models/AuditModel');
const AiSettingsModel = require('../models/AiSettingsModel');
const ChannelModel = require('../models/ChannelModel');
const MetaApiService = require('../services/MetaApiService');

const DashboardController = {
  async getOverview(req, res) {
    const counts = db.getTableCounts();
    const messageStats = MessageLogModel.getStats();
    const recentMessages = MessageLogModel.findAll({ limit: 8 });
    const aiSettings = AiSettingsModel.getSafe();
    const channels = ChannelModel.findAllSafe();
    const ngrok = await MetaApiService.detectNgrokTunnel();

    return res.json({
      ok: true,
      counts,
      messageStats,
      recentMessages,
      aiSettings,
      channels,
      ngrok,
      security: {
        usingDefaultSecrets: config.usingDefaultSecrets,
        encryption: 'AES-256-GCM',
        passwordHash: 'scrypt + timingSafeEqual',
        webhookAuth: 'HMAC-SHA256 (X-Hub-Signature-256)'
      }
    });
  },

  listMessages(req, res) {
    const { channel, limit } = req.query;
    return res.json({
      ok: true,
      messages: MessageLogModel.findAll({ channel, limit }),
      stats: MessageLogModel.getStats()
    });
  },

  clearMessages(req, res) {
    MessageLogModel.clearAll();
    AuditModel.log({
      user_id: req.user.id,
      username: req.user.username,
      action: 'MESSAGE_LOGS_CLEARED',
      entity_type: 'message_logs',
      details: 'Tüm mesaj logları temizlendi.',
      ip_address: req.ip
    });
    return res.json({ ok: true });
  },

  listAuditLogs(req, res) {
    return res.json({
      ok: true,
      logs: AuditModel.findRecent(150)
    });
  },

  getDatabaseInfo(req, res) {
    const counts = db.getTableCounts();
    const dbStats = fs.existsSync(db.dbPath) ? fs.statSync(db.dbPath) : { size: 0 };
    const schemaPreview = fs.readFileSync(config.schemaPath, 'utf8');

    return res.json({
      ok: true,
      dbPath: db.dbPath,
      dbSizeBytes: dbStats.size,
      emptyTemplateExists: fs.existsSync(config.emptyDbPath),
      counts,
      schemaPreview
    });
  },

  resetToEmpty(req, res) {
    const keepUsers = req.body?.keepUsers !== false;
    db.resetToEmpty({ keepUsers });
    AuditModel.log({
      user_id: keepUsers ? req.user.id : null,
      username: req.user.username,
      action: 'DATABASE_RESET_EMPTY',
      entity_type: 'database',
      details: `Veritabanı boş şema durumuna sıfırlandı (keepUsers=${keepUsers}).`,
      ip_address: req.ip
    });
    return res.json({
      ok: true,
      counts: db.getTableCounts(),
      message: 'Veritabanı başarıyla temizlendi ve boş sss_table yapısına döndürüldü.'
    });
  },

  seedDemo(req, res) {
    db.seedDemoData();
    AuditModel.log({
      user_id: req.user.id,
      username: req.user.username,
      action: 'DATABASE_SEED_DEMO',
      entity_type: 'database',
      details: 'Örnek prototip SSS, prompt ve kanal ayarları yüklendi.',
      ip_address: req.ip
    });
    return res.json({
      ok: true,
      counts: db.getTableCounts(),
      message: 'Demo test verileri (sss_table, promptlar) başarıyla yüklendi.'
    });
  },

  downloadBackup(req, res) {
    const buf = db.exportBuffer();
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', 'attachment; filename="omniassist_backup.db"');
    return res.send(buf);
  },

  async downloadEmptyDb(req, res) {
    await db.buildEmptyDatabaseFile(config.emptyDbPath);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', 'attachment; filename="omniassist_empty.db"');
    return res.sendFile(config.emptyDbPath);
  },

  downloadSchemaSql(req, res) {
    const dialect = req.params.dialect || 'sqlite';
    const map = {
      sqlite: 'schema.sql',
      mysql: 'schema_mysql.sql',
      postgres: 'schema_postgres.sql',
      demo: 'seed_demo.sql'
    };
    const fileName = map[dialect];
    if (!fileName) return res.status(400).json({ ok: false, error: 'Desteklenmeyen SQL şeması.' });
    const fullPath = path.join(config.rootDir, 'database', fileName);
    res.setHeader('Content-Type', 'text/sql; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    return res.sendFile(fullPath);
  }
};

module.exports = DashboardController;
