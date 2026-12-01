const db = require('../config/database');
const { encryptSecret, decryptSecret, maskSecret } = require('../config/crypto');

const ChannelModel = {
  findAllSafe() {
    const rows = db.all('SELECT * FROM channel_configs ORDER BY channel ASC');
    return rows.map((row) => this._toSafe(row));
  },

  findSafeByChannel(channel) {
    const row = db.get('SELECT * FROM channel_configs WHERE channel = ?', [channel]);
    return row ? this._toSafe(row) : null;
  },

  findDecryptedByChannel(channel) {
    const row = db.get('SELECT * FROM channel_configs WHERE channel = ?', [channel]);
    if (!row) return null;
    return {
      ...row,
      access_token: decryptSecret(row.access_token_encrypted),
      verify_token: decryptSecret(row.verify_token_encrypted),
      app_secret: decryptSecret(row.app_secret_encrypted)
    };
  },

  updateChannel(channel, fields, userId = null) {
    const current = db.get('SELECT * FROM channel_configs WHERE channel = ?', [channel]);
    if (!current) return null;

    let accessTokenEnc = current.access_token_encrypted;
    if (fields.clear_access_token) accessTokenEnc = '';
    else if (typeof fields.access_token === 'string' && fields.access_token.trim() !== '') {
      accessTokenEnc = encryptSecret(fields.access_token.trim());
    }

    let verifyTokenEnc = current.verify_token_encrypted;
    if (fields.clear_verify_token) verifyTokenEnc = '';
    else if (typeof fields.verify_token === 'string' && fields.verify_token.trim() !== '') {
      verifyTokenEnc = encryptSecret(fields.verify_token.trim());
    }

    let appSecretEnc = current.app_secret_encrypted;
    if (fields.clear_app_secret) appSecretEnc = '';
    else if (typeof fields.app_secret === 'string' && fields.app_secret.trim() !== '') {
      appSecretEnc = encryptSecret(fields.app_secret.trim());
    }

    db.run(
      `UPDATE channel_configs
       SET is_enabled = ?,
           api_version = ?,
           phone_number_id = ?,
           business_account_id = ?,
           access_token_encrypted = ?,
           verify_token_encrypted = ?,
           app_secret_encrypted = ?,
           test_mode = ?,
           updated_by = ?,
           updated_at = datetime('now')
       WHERE channel = ?`,
      [
        fields.is_enabled !== undefined ? (fields.is_enabled ? 1 : 0) : current.is_enabled,
        fields.api_version !== undefined ? String(fields.api_version).trim() : current.api_version,
        fields.phone_number_id !== undefined ? String(fields.phone_number_id).trim() : current.phone_number_id,
        fields.business_account_id !== undefined
          ? String(fields.business_account_id).trim()
          : current.business_account_id,
        accessTokenEnc,
        verifyTokenEnc,
        appSecretEnc,
        fields.test_mode !== undefined ? (fields.test_mode ? 1 : 0) : current.test_mode,
        userId ? Number(userId) : current.updated_by,
        channel
      ]
    );
    db.persist();
    return this.findSafeByChannel(channel);
  },

  _toSafe(row) {
    const accessToken = decryptSecret(row.access_token_encrypted);
    const verifyToken = decryptSecret(row.verify_token_encrypted);
    const appSecret = decryptSecret(row.app_secret_encrypted);
    return {
      id: row.id,
      channel: row.channel,
      is_enabled: row.is_enabled,
      api_version: row.api_version,
      phone_number_id: row.phone_number_id,
      business_account_id: row.business_account_id,
      webhook_path: row.webhook_path,
      test_mode: row.test_mode,
      has_access_token: Boolean(accessToken),
      access_token_masked: maskSecret(accessToken),
      has_verify_token: Boolean(verifyToken),
      verify_token_masked: maskSecret(verifyToken),
      has_app_secret: Boolean(appSecret),
      app_secret_masked: maskSecret(appSecret),
      updated_at: row.updated_at
    };
  }
};

module.exports = ChannelModel;
