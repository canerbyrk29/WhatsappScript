const db = require('../config/database');

const UserModel = {
  count() {
    const row = db.get('SELECT COUNT(*) AS cnt FROM users');
    return row ? Number(row.cnt) : 0;
  },

  findAll() {
    return db.all(
      `SELECT id, username, email, full_name, role, is_active,
              failed_login_attempts, locked_until, last_login_at, created_at
       FROM users
       ORDER BY id ASC`
    );
  },

  findById(id) {
    return db.get(
      `SELECT id, username, email, full_name, role, is_active,
              failed_login_attempts, locked_until, last_login_at, created_at
       FROM users WHERE id = ?`,
      [Number(id)]
    );
  },

  findByUsernameOrEmail(identifier) {
    return db.get(
      `SELECT * FROM users WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?) LIMIT 1`,
      [String(identifier).trim(), String(identifier).trim()]
    );
  },

  findRawById(id) {
    return db.get('SELECT * FROM users WHERE id = ?', [Number(id)]);
  },

  create({ username, email, full_name, password_hash, role = 'editor', is_active = 1 }) {
    const result = db.run(
      `INSERT INTO users (username, email, full_name, password_hash, role, is_active)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [username.trim(), email.trim().toLowerCase(), full_name.trim(), password_hash, role, is_active ? 1 : 0]
    );
    db.persist();
    return this.findById(result.lastInsertRowid);
  },

  recordLoginSuccess(id) {
    db.run(
      `UPDATE users
       SET failed_login_attempts = 0, locked_until = NULL,
           last_login_at = datetime('now'), updated_at = datetime('now')
       WHERE id = ?`,
      [Number(id)]
    );
    db.persist();
  },

  recordLoginFailure(id, attempts, lockedUntilIso = null) {
    db.run(
      `UPDATE users
       SET failed_login_attempts = ?, locked_until = ?, updated_at = datetime('now')
       WHERE id = ?`,
      [Number(attempts), lockedUntilIso, Number(id)]
    );
    db.persist();
  },

  updateRoleAndStatus(id, { role, is_active, full_name }) {
    db.run(
      `UPDATE users
       SET role = ?, is_active = ?, full_name = ?, updated_at = datetime('now')
       WHERE id = ?`,
      [role, is_active ? 1 : 0, full_name.trim(), Number(id)]
    );
    db.persist();
    return this.findById(id);
  },

  updatePassword(id, password_hash) {
    db.run(
      `UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`,
      [password_hash, Number(id)]
    );
    db.persist();
  },

  delete(id) {
    const res = db.run('DELETE FROM users WHERE id = ?', [Number(id)]);
    db.persist();
    return res.changes > 0;
  }
};

module.exports = UserModel;
