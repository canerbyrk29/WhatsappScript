const SssModel = require('../models/SssModel');
const AuditModel = require('../models/AuditModel');

const SssController = {
  list(req, res) {
    const { search, kategori, kanal, aktif } = req.query;
    const rows = SssModel.findAll({ search, kategori, kanal, aktif });
    const categories = SssModel.getCategories();
    return res.json({ ok: true, items: rows, categories, total: rows.length });
  },

  create(req, res) {
    const { soru, cevap, kategori, anahtar_kelimeler, kanal, oncelik, aktif } = req.body || {};
    if (!soru || !cevap) {
      return res.status(400).json({ ok: false, error: 'Soru ve cevap alanları zorunludur.' });
    }

    const created = SssModel.create({
      soru,
      cevap,
      kategori,
      anahtar_kelimeler,
      kanal,
      oncelik,
      aktif,
      created_by: req.user.id
    });

    AuditModel.log({
      user_id: req.user.id,
      username: req.user.username,
      action: 'SSS_CREATED',
      entity_type: 'sss_table',
      entity_id: created.id,
      details: created.soru.slice(0, 100),
      ip_address: req.ip
    });

    return res.status(201).json({ ok: true, item: created });
  },

  bulkImport(req, res) {
    const { items } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ ok: false, error: 'İçe aktarılacak geçerli kayıt listesi bulunamadı.' });
    }
    if (items.length > 500) {
      return res.status(400).json({ ok: false, error: 'Tek seferde en fazla 500 kayıt aktarılabilir.' });
    }

    const inserted = SssModel.bulkCreate(items, req.user.id);
    AuditModel.log({
      user_id: req.user.id,
      username: req.user.username,
      action: 'SSS_BULK_IMPORT',
      entity_type: 'sss_table',
      entity_id: `count:${inserted.length}`,
      details: `${inserted.length} adet kayıt sss_table tablosuna toplu eklendi.`,
      ip_address: req.ip
    });

    return res.status(201).json({ ok: true, count: inserted.length, items: inserted });
  },

  update(req, res) {
    const id = Number(req.params.id);
    const updated = SssModel.update(id, req.body || {});
    if (!updated) return res.status(404).json({ ok: false, error: 'sss_table kaydı bulunamadı.' });

    AuditModel.log({
      user_id: req.user.id,
      username: req.user.username,
      action: 'SSS_UPDATED',
      entity_type: 'sss_table',
      entity_id: id,
      details: updated.soru.slice(0, 100),
      ip_address: req.ip
    });

    return res.json({ ok: true, item: updated });
  },

  remove(req, res) {
    const id = Number(req.params.id);
    const ok = SssModel.delete(id);
    if (!ok) return res.status(404).json({ ok: false, error: 'Kayıt bulunamadı.' });

    AuditModel.log({
      user_id: req.user.id,
      username: req.user.username,
      action: 'SSS_DELETED',
      entity_type: 'sss_table',
      entity_id: id,
      details: 'sss_table kaydı silindi.',
      ip_address: req.ip
    });
    return res.json({ ok: true });
  },

  exportJson(req, res) {
    const rows = SssModel.findAll();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="sss_table_export.json"');
    return res.send(JSON.stringify(rows, null, 2));
  },

  exportCsv(req, res) {
    const rows = SssModel.findAll();
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = 'id,soru,cevap,kategori,anahtar_kelimeler,kanal,oncelik,aktif';
    const lines = rows.map((r) =>
      [r.id, r.soru, r.cevap, r.kategori, r.anahtar_kelimeler, r.kanal, r.oncelik, r.aktif]
        .map(esc)
        .join(',')
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="sss_table_export.csv"');
    return res.send(`\uFEFF${header}\n${lines.join('\n')}`);
  }
};

module.exports = SssController;
