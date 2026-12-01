const AiSettingsModel = require('../models/AiSettingsModel');
const MessageLogModel = require('../models/MessageLogModel');
const AuditModel = require('../models/AuditModel');
const AiEngineService = require('../services/AiEngineService');

const AiController = {
  getSettings(req, res) {
    return res.json({ ok: true, settings: AiSettingsModel.getSafe() });
  },

  updateSettings(req, res) {
    const updated = AiSettingsModel.update(req.body || {}, req.user.id);
    AuditModel.log({
      user_id: req.user.id,
      username: req.user.username,
      action: 'AI_SETTINGS_UPDATED',
      entity_type: 'ai_settings',
      entity_id: '1',
      details: `Provider: ${updated.provider}, Model: ${updated.model_name}, SSS: ${updated.use_sss_table}, PDF: ${updated.use_pdf_context}`,
      ip_address: req.ip
    });
    return res.json({ ok: true, settings: updated });
  },

  async testConnection(req, res) {
    const result = await AiEngineService.testConnection();
    return res.json(result);
  },

  /**
   * Canlı WhatsApp & Instagram Mesaj Simülatörü (Meta API gerekmeden tam uçtan uca test)
   */
  async simulateMessage(req, res) {
    const { channel = 'whatsapp', senderName = 'Test Müşteri', message } = req.body || {};
    if (!message || !String(message).trim()) {
      return res.status(400).json({ ok: false, error: 'Test mesajı boş olamaz.' });
    }
    const validChannel = channel === 'instagram' ? 'instagram' : 'whatsapp';

    const result = await AiEngineService.generateReply({
      channel: validChannel,
      message: String(message).trim(),
      customerName: senderName
    });

    const logEntry = MessageLogModel.create({
      channel: validChannel,
      sender_id: validChannel === 'whatsapp' ? '+905550000000' : '@demo_musteri',
      sender_name: senderName,
      incoming_message: String(message).trim(),
      bot_reply: result.reply,
      matched_sss_id: result.matchedSssId,
      matched_pdf_id: result.matchedPdfId,
      ai_provider: result.provider,
      confidence_score: result.confidence,
      response_time_ms: result.responseTimeMs,
      is_simulation: 1,
      status: result.status,
      error_detail: result.errorDetail || ''
    });

    return res.json({
      ok: true,
      simulation: result,
      log: logEntry
    });
  }
};

module.exports = AiController;
