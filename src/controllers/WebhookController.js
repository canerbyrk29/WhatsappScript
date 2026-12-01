const ChannelModel = require('../models/ChannelModel');
const AiSettingsModel = require('../models/AiSettingsModel');
const MessageLogModel = require('../models/MessageLogModel');
const AuditModel = require('../models/AuditModel');
const AiEngineService = require('../services/AiEngineService');
const MetaApiService = require('../services/MetaApiService');
const { verifyMetaSignature } = require('../config/crypto');

const WebhookController = {
  /**
   * Meta Webhook Doğrulama (GET /webhooks/:channel)
   * WhatsApp Business & Instagram Business ilk bağlantı testinde Meta bu ucu çağırır.
   */
  verify(req, res) {
    const channel = req.params.channel;
    if (!['whatsapp', 'instagram'].includes(channel)) {
      return res.status(404).send('Unknown channel');
    }

    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    const cfg = ChannelModel.findDecryptedByChannel(channel);
    const expectedToken = cfg?.verify_token || '';

    if (mode === 'subscribe' && expectedToken && token === expectedToken) {
      AuditModel.log({
        username: 'meta-webhook',
        action: 'WEBHOOK_VERIFIED',
        entity_type: 'channel_configs',
        entity_id: channel,
        details: 'Meta webhook challenge doğrulandı.',
        ip_address: req.ip
      });
      return res.status(200).send(String(challenge));
    }

    return res.status(403).send('Webhook verify token mismatch');
  },

  /**
   * WhatsApp Business Cloud API gelen mesaj webhook'u (POST /webhooks/whatsapp)
   */
  async handleWhatsApp(req, res) {
    const cfg = ChannelModel.findDecryptedByChannel('whatsapp');
    const signature = req.headers['x-hub-signature-256'];
    if (cfg?.app_secret && !verifyMetaSignature(req.rawBody || Buffer.from(''), signature, cfg.app_secret)) {
      AuditModel.log({
        username: 'meta-webhook',
        action: 'WEBHOOK_SIGNATURE_REJECTED',
        entity_type: 'whatsapp',
        details: 'Geçersiz X-Hub-Signature-256 imzası reddedildi.',
        ip_address: req.ip
      });
      return res.status(401).json({ ok: false, error: 'Invalid webhook signature' });
    }

    // Meta 200 OK yanıtını hızlı bekler
    res.status(200).json({ ok: true, received: true });

    try {
      const settings = AiSettingsModel.getDecrypted();
      if (!cfg?.is_enabled || !settings.auto_reply_enabled) return;

      const entries = req.body?.entry || [];
      for (const entry of entries) {
        for (const change of entry.changes || []) {
          const value = change.value || {};
          const contacts = value.contacts || [];
          const messages = value.messages || [];

          for (const msg of messages) {
            if (msg.type !== 'text' || !msg.text?.body) continue;
            const senderId = msg.from;
            const senderName = contacts[0]?.profile?.name || senderId;
            const incomingText = msg.text.body;

            const aiResult = await AiEngineService.generateReply({
              channel: 'whatsapp',
              message: incomingText,
              customerName: senderName
            });

            let status = aiResult.status;
            let errorDetail = aiResult.errorDetail || '';
            try {
              await MetaApiService.sendWhatsAppMessage({ to: senderId, text: aiResult.reply });
            } catch (sendErr) {
              status = 'error';
              errorDetail = sendErr.message;
            }

            MessageLogModel.create({
              channel: 'whatsapp',
              sender_id: senderId,
              sender_name: senderName,
              incoming_message: incomingText,
              bot_reply: aiResult.reply,
              matched_sss_id: aiResult.matchedSssId,
              matched_pdf_id: aiResult.matchedPdfId,
              ai_provider: aiResult.provider,
              confidence_score: aiResult.confidence,
              response_time_ms: aiResult.responseTimeMs,
              is_simulation: 0,
              status,
              error_detail: errorDetail
            });
          }
        }
      }
    } catch (err) {
      AuditModel.log({
        username: 'meta-webhook',
        action: 'WHATSAPP_WEBHOOK_ERROR',
        entity_type: 'whatsapp',
        details: err.message,
        ip_address: req.ip
      });
    }
  },

  /**
   * Instagram Business Messaging gelen DM webhook'u (POST /webhooks/instagram)
   */
  async handleInstagram(req, res) {
    const cfg = ChannelModel.findDecryptedByChannel('instagram');
    const signature = req.headers['x-hub-signature-256'];
    if (cfg?.app_secret && !verifyMetaSignature(req.rawBody || Buffer.from(''), signature, cfg.app_secret)) {
      AuditModel.log({
        username: 'meta-webhook',
        action: 'WEBHOOK_SIGNATURE_REJECTED',
        entity_type: 'instagram',
        details: 'Geçersiz X-Hub-Signature-256 imzası reddedildi.',
        ip_address: req.ip
      });
      return res.status(401).json({ ok: false, error: 'Invalid webhook signature' });
    }

    res.status(200).json({ ok: true, received: true });

    try {
      const settings = AiSettingsModel.getDecrypted();
      if (!cfg?.is_enabled || !settings.auto_reply_enabled) return;

      const entries = req.body?.entry || [];
      for (const entry of entries) {
        const messagingEvents = entry.messaging || [];
        for (const event of messagingEvents) {
          if (event.message?.is_echo || !event.message?.text) continue;
          const senderId = event.sender?.id;
          if (!senderId) continue;

          const incomingText = event.message.text;
          const aiResult = await AiEngineService.generateReply({
            channel: 'instagram',
            message: incomingText,
            customerName: `IG:${senderId.slice(-6)}`
          });

          let status = aiResult.status;
          let errorDetail = aiResult.errorDetail || '';
          try {
            await MetaApiService.sendInstagramMessage({ recipientId: senderId, text: aiResult.reply });
          } catch (sendErr) {
            status = 'error';
            errorDetail = sendErr.message;
          }

          MessageLogModel.create({
            channel: 'instagram',
            sender_id: senderId,
            sender_name: `Instagram #${senderId.slice(-6)}`,
            incoming_message: incomingText,
            bot_reply: aiResult.reply,
            matched_sss_id: aiResult.matchedSssId,
            matched_pdf_id: aiResult.matchedPdfId,
            ai_provider: aiResult.provider,
            confidence_score: aiResult.confidence,
            response_time_ms: aiResult.responseTimeMs,
            is_simulation: 0,
            status,
            error_detail: errorDetail
          });
        }
      }
    } catch (err) {
      AuditModel.log({
        username: 'meta-webhook',
        action: 'INSTAGRAM_WEBHOOK_ERROR',
        entity_type: 'instagram',
        details: err.message,
        ip_address: req.ip
      });
    }
  }
};

module.exports = WebhookController;
