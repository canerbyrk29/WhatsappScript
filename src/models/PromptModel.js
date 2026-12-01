const db = require('../config/database');

const PromptModel = {
  findAll() {
    return db.all('SELECT * FROM prompts ORDER BY role_type ASC, is_active DESC, id DESC');
  },

  findById(id) {
    return db.get('SELECT * FROM prompts WHERE id = ?', [Number(id)]);
  },

  findActiveByRole(roleType) {
    return db.get(
      `SELECT * FROM prompts WHERE role_type = ? AND is_active = 1 ORDER BY updated_at DESC LIMIT 1`,
      [roleType]
    );
  },

  create({ name, role_type, description = '', content, is_active = 1, updated_by = null }) {
    if (is_active) {
      db.run('UPDATE prompts SET is_active = 0 WHERE role_type = ?', [role_type]);
    }
    const res = db.run(
      `INSERT INTO prompts (name, role_type, description, content, is_active, version, updated_by)
       VALUES (?, ?, ?, ?, ?, 1, ?)`,
      [
        String(name).trim(),
        role_type,
        String(description || '').trim(),
        String(content),
        is_active ? 1 : 0,
        updated_by ? Number(updated_by) : null
      ]
    );
    db.persist();
    return this.findById(res.lastInsertRowid);
  },

  update(id, { name, role_type, description, content, is_active, updated_by }) {
    const existing = this.findById(id);
    if (!existing) return null;

    const nextRole = role_type || existing.role_type;
    const nextActive = is_active !== undefined ? (is_active ? 1 : 0) : existing.is_active;

    if (nextActive === 1) {
      db.run('UPDATE prompts SET is_active = 0 WHERE role_type = ? AND id != ?', [nextRole, Number(id)]);
    }

    db.run(
      `UPDATE prompts
       SET name = ?, role_type = ?, description = ?, content = ?,
           is_active = ?, version = version + 1, updated_by = ?, updated_at = datetime('now')
       WHERE id = ?`,
      [
        name !== undefined ? String(name).trim() : existing.name,
        nextRole,
        description !== undefined ? String(description).trim() : existing.description,
        content !== undefined ? String(content) : existing.content,
        nextActive,
        updated_by ? Number(updated_by) : existing.updated_by,
        Number(id)
      ]
    );
    db.persist();
    return this.findById(id);
  },

  delete(id) {
    const res = db.run('DELETE FROM prompts WHERE id = ?', [Number(id)]);
    db.persist();
    return res.changes > 0;
  }
};

module.exports = PromptModel;
