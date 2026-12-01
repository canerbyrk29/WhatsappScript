const db = require('../config/database');
const { encryptSecret, decryptSecret, maskSecret } = require('../config/crypto');

const AiSettingsModel = {
  getRaw() {
    let row = db.get('SELECT * FROM ai_settings WHERE id = 1');
    if (!row) {
      db.ensureBaseConfigRows();
      row = db.get('SELECT * FROM ai_settings WHERE id = 1');
    }
    return row;
  },

  getSafe() {
    const row = this.getRaw();
    const decryptedKey = decryptSecret(row.api_key_encrypted);
    return {
      ...row,
      api_key_encrypted: undefined,
      has_api_key: Boolean(decryptedKey),
      api_key_masked: maskSecret(decryptedKey)
    };
  },

  getDecrypted() {
    const row = this.getRaw();
    return {
      ...row,
      api_key: decryptSecret(row.api_key_encrypted)
    };
  },

  update(fields, userId = null) {
    const current = this.getRaw();
    let nextEncryptedKey = current.api_key_encrypted;

    if (fields.clear_api_key === true) {
      nextEncryptedKey = '';
    } else if (typeof fields.api_key === 'string' && fields.api_key.trim() !== '') {
      nextEncryptedKey = encryptSecret(fields.api_key.trim());
    }

    const allowedProviders = ['local_smart', 'gemini', 'openai', 'anthropic', 'ollama', 'custom'];
    const provider = allowedProviders.includes(fields.provider) ? fields.provider : current.provider;

    db.run(
      `UPDATE ai_settings
       SET company_name = ?,
           provider = ?,
           model_name = ?,
           api_key_encrypted = ?,
           base_url = ?,
           temperature = ?,
           max_tokens = ?,
           top_p = ?,
           similarity_threshold = ?,
           use_sss_table = ?,
           use_pdf_context = ?,
           fallback_message = ?,
           auto_reply_enabled = ?,
           updated_by = ?,
           updated_at = datetime('now')
       WHERE id = 1`,
      [
        fields.company_name !== undefined ? String(fields.company_name).trim() : current.company_name,
        provider,
        fields.model_name !== undefined ? String(fields.model_name).trim() : current.model_name,
        nextEncryptedKey,
        fields.base_url !== undefined ? String(fields.base_url).trim() : current.base_url,
        fields.temperature !== undefined ? Math.min(2, Math.max(0, Number(fields.temperature))) : current.temperature,
        fields.max_tokens !== undefined ? Math.min(8192, Math.max(64, Number(fields.max_tokens))) : current.max_tokens,
        fields.top_p !== undefined ? Math.min(1, Math.max(0.05, Number(fields.top_p))) : current.top_p,
        fields.similarity_threshold !== undefined
          ? Math.min(0.95, Math.max(0.05, Number(fields.similarity_threshold)))
          : current.similarity_threshold,
        fields.use_sss_table !== undefined ? (fields.use_sss_table ? 1 : 0) : current.use_sss_table,
        fields.use_pdf_context !== undefined ? (fields.use_pdf_context ? 1 : 0) : current.use_pdf_context,
        fields.fallback_message !== undefined ? String(fields.fallback_message).trim() : current.fallback_message,
        fields.auto_reply_enabled !== undefined ? (fields.auto_reply_enabled ? 1 : 0) : current.auto_reply_enabled,
        userId ? Number(userId) : current.updated_by
      ]
    );

    db.persist();
    return this.getSafe();
  }
};

module.exports = AiSettingsModel;
