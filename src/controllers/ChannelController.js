const ChannelModel = require('../models/ChannelModel');
const AuditModel = require('../models/AuditModel');
const MetaApiService = require('../services/MetaApiService');
const config = require('../config/env');

const ChannelController = {
  async list(req, res) {
    const channels = ChannelModel.findAllSafe();
    const ngrok = await MetaApiService.detectNgrokTunnel();
    const publicBase = ngrok.active
      ? ngrok.publicUrl
      : config.publicWebhookUrl || `http://localhost:${config.port}`;

    return res.json({
      ok: true,
      channels,
      ngrok,
      localPort: config.port,
      webhookBaseUrl: publicBase,
      webhooks: {
        whatsapp: `${publicBase}/webhooks/whatsapp`,
        instagram: `${publicBase}/webhooks/instagram`
      }
    });
  },

  update(req, res) {
    const channel = req.params.channel;
    if (!['whatsapp', 'instagram'].includes(channel)) {
      return res.status(400).json({ ok: false, error: 'Kanal yalnızca whatsapp veya instagram olabilir.' });
    }

    const updated = ChannelModel.updateChannel(channel, req.body || {}, req.user.id);
    if (!updated) return res.status(404).json({ ok: false, error: 'Kanal yapılandırması bulunamadı.' });

    AuditModel.log({
      user_id: req.user.id,
      username: req.user.username,
      action: 'CHANNEL_UPDATED',
      entity_type: 'channel_configs',
      entity_id: channel,
      details: `Aktif: ${updated.is_enabled}, Test Modu: ${updated.test_mode}, API: ${updated.api_version}`,
      ip_address: req.ip
    });

    return res.json({ ok: true, channel: updated });
  },

  async detectNgrok(req, res) {
    const ngrok = await MetaApiService.detectNgrokTunnel();
    const publicBase = ngrok.active
      ? ngrok.publicUrl
      : config.publicWebhookUrl || `http://localhost:${config.port}`;

    return res.json({
      ok: true,
      ngrok,
      localPort: config.port,
      webhooks: {
        whatsapp: `${publicBase}/webhooks/whatsapp`,
        instagram: `${publicBase}/webhooks/instagram`
      }
    });
  }
};

module.exports = ChannelController;
