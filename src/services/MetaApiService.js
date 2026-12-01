const ChannelModel = require('../models/ChannelModel');

/**
 * MetaApiService
 * - WhatsApp Business Cloud API üzerinden gerçek mesaj gönderimi
 * - Instagram Business Messaging (Graph API) üzerinden gerçek DM gönderimi
 * - Yerel çalışan ngrok tünelini (http://127.0.0.1:4040/api/tunnels) otomatik tespit etme
 */
const MetaApiService = {
  async sendWhatsAppMessage({ to, text }) {
    const cfg = ChannelModel.findDecryptedByChannel('whatsapp');
    if (!cfg || !cfg.is_enabled) {
      return { sent: false, skipped: true, reason: 'WhatsApp kanalı pasif.' };
    }
    if (cfg.test_mode || !cfg.access_token || !cfg.phone_number_id) {
      return {
        sent: false,
        simulated: true,
        reason: 'Test modu aktif veya Access Token / Phone Number ID girilmemiş (Mesaj loglandı).'
      };
    }

    const version = cfg.api_version || 'v21.0';
    const url = `https://graph.facebook.com/${encodeURIComponent(version)}/${encodeURIComponent(cfg.phone_number_id)}/messages`;

    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.access_token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: String(to),
        type: 'text',
        text: { preview_url: false, body: String(text) }
      })
    });

    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data?.error?.message || `WhatsApp Cloud API Hatası (${resp.status})`);
    }
    return { sent: true, data };
  },

  async sendInstagramMessage({ recipientId, text }) {
    const cfg = ChannelModel.findDecryptedByChannel('instagram');
    if (!cfg || !cfg.is_enabled) {
      return { sent: false, skipped: true, reason: 'Instagram kanalı pasif.' };
    }
    if (cfg.test_mode || !cfg.access_token || !cfg.business_account_id) {
      return {
        sent: false,
        simulated: true,
        reason: 'Test modu aktif veya Page Access Token / Instagram Account ID girilmemiş (Mesaj loglandı).'
      };
    }

    const version = cfg.api_version || 'v21.0';
    const url = `https://graph.facebook.com/${encodeURIComponent(version)}/${encodeURIComponent(cfg.business_account_id)}/messages`;

    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.access_token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        recipient: { id: String(recipientId) },
        message: { text: String(text) }
      })
    });

    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data?.error?.message || `Instagram Graph API Hatası (${resp.status})`);
    }
    return { sent: true, data };
  },

  /**
   * Domaini olmayan geliştiriciler için bilgisayarda açık olan ngrok tünelini otomatik okur.
   */
  async detectNgrokTunnel() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    try {
      const resp = await fetch('http://127.0.0.1:4040/api/tunnels', { signal: controller.signal });
      if (!resp.ok) return { active: false, publicUrl: null };
      const data = await resp.json();
      const httpsTunnel = (data.tunnels || []).find((t) => String(t.public_url || '').startsWith('https://'));
      const firstTunnel = httpsTunnel || (data.tunnels || [])[0];
      if (!firstTunnel?.public_url) return { active: false, publicUrl: null };
      return {
        active: true,
        publicUrl: firstTunnel.public_url.replace(/\/+$/, ''),
        name: firstTunnel.name || 'ngrok'
      };
    } catch {
      return { active: false, publicUrl: null };
    } finally {
      clearTimeout(timer);
    }
  }
};

module.exports = MetaApiService;
