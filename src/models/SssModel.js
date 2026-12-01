const db = require('../config/database');

/**
 * SssModel — Veritabanındaki sss_table tablosu için MVC Model katmanı.
 * WhatsApp Business ve Instagram Business otomatik yanıt motoru buradan beslenir.
 */
const SssModel = {
  findAll({ search = '', kategori = '', kanal = '', aktif = '' } = {}) {
    const clauses = [];
    const params = [];

    if (search && search.trim()) {
      const q = `%${search.trim()}%`;
      clauses.push('(s.soru LIKE ? OR s.cevap LIKE ? OR s.anahtar_kelimeler LIKE ? OR s.kategori LIKE ?)');
      params.push(q, q, q, q);
    }
    if (kategori && kategori !== 'all') {
      clauses.push('s.kategori = ?');
      params.push(kategori);
    }
    if (kanal && kanal !== 'all_filter') {
      clauses.push('s.kanal = ?');
      params.push(kanal);
    }
    if (aktif === '1' || aktif === '0') {
      clauses.push('s.aktif = ?');
      params.push(Number(aktif));
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    return db.all(
      `SELECT s.*, p.original_name AS kaynak_pdf_adi
       FROM sss_table s
       LEFT JOIN pdf_documents p ON p.id = s.kaynak_pdf_id
       ${where}
       ORDER BY s.oncelik DESC, s.id DESC`,
      params
    );
  },

  findActiveForChannel(channel) {
    return db.all(
      `SELECT * FROM sss_table
       WHERE aktif = 1 AND (kanal = 'all' OR kanal = ?)
       ORDER BY oncelik DESC, id DESC`,
      [channel]
    );
  },

  findById(id) {
    return db.get('SELECT * FROM sss_table WHERE id = ?', [Number(id)]);
  },

  getCategories() {
    return db
      .all('SELECT DISTINCT kategori FROM sss_table ORDER BY kategori ASC')
      .map((r) => r.kategori);
  },

  create({
    soru,
    cevap,
    kategori = 'Genel',
    anahtar_kelimeler = '',
    kanal = 'all',
    oncelik = 5,
    kaynak_pdf_id = null,
    aktif = 1,
    created_by = null
  }) {
    const res = db.run(
      `INSERT INTO sss_table
         (soru, cevap, kategori, anahtar_kelimeler, kanal, oncelik, kaynak_pdf_id, aktif, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        String(soru).trim(),
        String(cevap).trim(),
        String(kategori || 'Genel').trim(),
        String(anahtar_kelimeler || '').trim(),
        ['all', 'whatsapp', 'instagram'].includes(kanal) ? kanal : 'all',
        Math.min(10, Math.max(1, Number(oncelik) || 5)),
        kaynak_pdf_id ? Number(kaynak_pdf_id) : null,
        aktif ? 1 : 0,
        created_by ? Number(created_by) : null
      ]
    );
    db.persist();
    return this.findById(res.lastInsertRowid);
  },

  bulkCreate(items, created_by = null) {
    const inserted = [];
    for (const item of items) {
      if (!item || !item.soru || !item.cevap) continue;
      const res = db.run(
        `INSERT INTO sss_table
           (soru, cevap, kategori, anahtar_kelimeler, kanal, oncelik, kaynak_pdf_id, aktif, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          String(item.soru).trim(),
          String(item.cevap).trim(),
          String(item.kategori || 'PDF İçe Aktarım').trim(),
          String(item.anahtar_kelimeler || '').trim(),
          ['all', 'whatsapp', 'instagram'].includes(item.kanal) ? item.kanal : 'all',
          Math.min(10, Math.max(1, Number(item.oncelik) || 5)),
          item.kaynak_pdf_id ? Number(item.kaynak_pdf_id) : null,
          item.aktif === 0 ? 0 : 1,
          created_by ? Number(created_by) : null
        ]
      );
      inserted.push(this.findById(res.lastInsertRowid));
    }
    db.persist();
    return inserted;
  },

  update(id, fields) {
    const existing = this.findById(id);
    if (!existing) return null;

    const soru = fields.soru !== undefined ? String(fields.soru).trim() : existing.soru;
    const cevap = fields.cevap !== undefined ? String(fields.cevap).trim() : existing.cevap;
    const kategori = fields.kategori !== undefined ? String(fields.kategori).trim() : existing.kategori;
    const anahtar_kelimeler =
      fields.anahtar_kelimeler !== undefined
        ? String(fields.anahtar_kelimeler).trim()
        : existing.anahtar_kelimeler;
    const kanal =
      fields.kanal && ['all', 'whatsapp', 'instagram'].includes(fields.kanal)
        ? fields.kanal
        : existing.kanal;
    const oncelik =
      fields.oncelik !== undefined
        ? Math.min(10, Math.max(1, Number(fields.oncelik) || 5))
        : existing.oncelik;
    const aktif = fields.aktif !== undefined ? (fields.aktif ? 1 : 0) : existing.aktif;

    db.run(
      `UPDATE sss_table
       SET soru = ?, cevap = ?, kategori = ?, anahtar_kelimeler = ?,
           kanal = ?, oncelik = ?, aktif = ?, updated_at = datetime('now')
       WHERE id = ?`,
      [soru, cevap, kategori, anahtar_kelimeler, kanal, oncelik, aktif, Number(id)]
    );
    db.persist();
    return this.findById(id);
  },

  incrementUsage(id) {
    db.run('UPDATE sss_table SET kullanim_sayisi = kullanim_sayisi + 1 WHERE id = ?', [Number(id)]);
    db.persist();
  },

  delete(id) {
    const res = db.run('DELETE FROM sss_table WHERE id = ?', [Number(id)]);
    db.persist();
    return res.changes > 0;
  },

  clearAll() {
    db.run('DELETE FROM sss_table');
    db.persist();
  }
};

module.exports = SssModel;
