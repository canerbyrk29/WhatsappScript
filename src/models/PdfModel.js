const db = require('../config/database');

const PdfModel = {
  findAll() {
    return db.all(
      `SELECT id, stored_filename, original_name, file_size, page_count,
              chunk_count, sha256_hash, status, uploaded_by, created_at,
              LENGTH(extracted_text) AS text_length
       FROM pdf_documents
       ORDER BY id DESC`
    );
  },

  findById(id) {
    return db.get('SELECT * FROM pdf_documents WHERE id = ?', [Number(id)]);
  },

  findByHash(sha256Hash) {
    return db.get('SELECT * FROM pdf_documents WHERE sha256_hash = ?', [sha256Hash]);
  },

  createWithChunks({
    stored_filename,
    original_name,
    file_size,
    page_count,
    extracted_text,
    sha256_hash,
    uploaded_by,
    chunks = []
  }) {
    const res = db.run(
      `INSERT INTO pdf_documents
         (stored_filename, original_name, file_size, page_count, extracted_text, chunk_count, sha256_hash, status, uploaded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'ready', ?)`,
      [
        stored_filename,
        original_name,
        Number(file_size) || 0,
        Number(page_count) || 0,
        extracted_text || '',
        chunks.length,
        sha256_hash,
        uploaded_by ? Number(uploaded_by) : null
      ]
    );
    const pdfId = res.lastInsertRowid;

    chunks.forEach((chunkText, idx) => {
      db.run(
        `INSERT INTO pdf_chunks (pdf_id, chunk_index, content, char_count)
         VALUES (?, ?, ?, ?)`,
        [pdfId, idx + 1, chunkText, chunkText.length]
      );
    });

    db.persist();
    return this.findById(pdfId);
  },

  getAllChunks() {
    return db.all(
      `SELECT c.id, c.pdf_id, c.chunk_index, c.content, d.original_name
       FROM pdf_chunks c
       INNER JOIN pdf_documents d ON d.id = c.pdf_id
       WHERE d.status = 'ready'
       ORDER BY c.pdf_id DESC, c.chunk_index ASC`
    );
  },

  getChunksByPdfId(pdfId) {
    return db.all(
      `SELECT id, pdf_id, chunk_index, content, char_count
       FROM pdf_chunks WHERE pdf_id = ? ORDER BY chunk_index ASC`,
      [Number(pdfId)]
    );
  },

  delete(id) {
    const doc = this.findById(id);
    if (!doc) return null;
    db.run('DELETE FROM pdf_documents WHERE id = ?', [Number(id)]);
    db.persist();
    return doc;
  }
};

module.exports = PdfModel;
