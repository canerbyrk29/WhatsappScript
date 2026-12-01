const db = require('../config/database');

const MessageLogModel = {
  create({
    channel,
    sender_id,
    sender_name = 'Müşteri',
    incoming_message,
    bot_reply = '',
    matched_sss_id = null,
    matched_pdf_id = null,
    ai_provider = 'local_smart',
    confidence_score = 0,
    response_time_ms = 0,
    is_simulation = 0,
    status = 'replied',
    error_detail = ''
  }) {
    const res = db.run(
      `INSERT INTO message_logs
         (channel, sender_id, sender_name, incoming_message, bot_reply,
          matched_sss_id, matched_pdf_id, ai_provider, confidence_score,
          response_time_ms, is_simulation, status, error_detail)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        channel,
        String(sender_id || 'unknown'),
        String(sender_name || 'Müşteri'),
        String(incoming_message || ''),
        String(bot_reply || ''),
        matched_sss_id ? Number(matched_sss_id) : null,
        matched_pdf_id ? Number(matched_pdf_id) : null,
        String(ai_provider || 'local_smart'),
        Number(confidence_score) || 0,
        Math.round(Number(response_time_ms) || 0),
        is_simulation ? 1 : 0,
        status,
        String(error_detail || '')
      ]
    );
    db.persist();
    return db.get('SELECT * FROM message_logs WHERE id = ?', [res.lastInsertRowid]);
  },

  findAll({ channel = '', limit = 100 } = {}) {
    const safeLimit = Math.min(500, Math.max(1, Number(limit) || 100));
    if (channel && ['whatsapp', 'instagram'].includes(channel)) {
      return db.all(
        `SELECT m.*, s.soru AS matched_sss_soru, p.original_name AS matched_pdf_adi
         FROM message_logs m
         LEFT JOIN sss_table s ON s.id = m.matched_sss_id
         LEFT JOIN pdf_documents p ON p.id = m.matched_pdf_id
         WHERE m.channel = ?
         ORDER BY m.id DESC
         LIMIT ?`,
        [channel, safeLimit]
      );
    }
    return db.all(
      `SELECT m.*, s.soru AS matched_sss_soru, p.original_name AS matched_pdf_adi
       FROM message_logs m
       LEFT JOIN sss_table s ON s.id = m.matched_sss_id
       LEFT JOIN pdf_documents p ON p.id = m.matched_pdf_id
       ORDER BY m.id DESC
       LIMIT ?`,
      [safeLimit]
    );
  },

  getStats() {
    const totals = db.get(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN channel = 'whatsapp' THEN 1 ELSE 0 END) AS whatsapp_count,
         SUM(CASE WHEN channel = 'instagram' THEN 1 ELSE 0 END) AS instagram_count,
         SUM(CASE WHEN status = 'replied' THEN 1 ELSE 0 END) AS replied_count,
         SUM(CASE WHEN status = 'fallback' THEN 1 ELSE 0 END) AS fallback_count,
         AVG(response_time_ms) AS avg_latency_ms
       FROM message_logs`
    );
    return {
      total: Number(totals?.total || 0),
      whatsapp_count: Number(totals?.whatsapp_count || 0),
      instagram_count: Number(totals?.instagram_count || 0),
      replied_count: Number(totals?.replied_count || 0),
      fallback_count: Number(totals?.fallback_count || 0),
      avg_latency_ms: Math.round(Number(totals?.avg_latency_ms || 0))
    };
  },

  clearAll() {
    db.run('DELETE FROM message_logs');
    db.persist();
  }
};

module.exports = MessageLogModel;
