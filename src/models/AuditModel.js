const db = require('../config/database');

const AuditModel = {
  log({ user_id = null, username = 'system', action, entity_type = 'system', entity_id = '', details = '', ip_address = '127.0.0.1' }) {
    db.run(
      `INSERT INTO audit_logs (user_id, username, action, entity_type, entity_id, details, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        user_id ? Number(user_id) : null,
        String(username || 'system'),
        String(action),
        String(entity_type || 'system'),
        String(entity_id || ''),
        typeof details === 'string' ? details : JSON.stringify(details),
        String(ip_address || '127.0.0.1')
      ]
    );
    db.persist();
  },

  findRecent(limit = 100) {
    const safeLimit = Math.min(500, Math.max(1, Number(limit) || 100));
    return db.all('SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?', [safeLimit]);
  }
};

module.exports = AuditModel;
