const fs = require('fs');
const path = require('path');
const PdfModel = require('../models/PdfModel');
const SssModel = require('../models/SssModel');
const AuditModel = require('../models/AuditModel');
const PdfParserService = require('../services/PdfParserService');
const config = require('../config/env');
const { sha256 } = require('../config/crypto');

const PdfController = {
  list(req, res) {
    const docs = PdfModel.findAll();
    return res.json({ ok: true, documents: docs });
  },

  getDetail(req, res) {
    const doc = PdfModel.findById(req.params.id);
    if (!doc) return res.status(404).json({ ok: false, error: 'PDF dokümanı bulunamadı.' });
    const chunks = PdfModel.getChunksByPdfId(doc.id);
    const suggestedQa = PdfParserService.extractQaCandidates(
      doc.extracted_text,
      doc.original_name.replace(/\.pdf$/i, '')
    );
    return res.json({ ok: true, document: doc, chunks, suggestedQa });
  },

  async upload(req, res) {
    if (!req.file) {
      return res.status(400).json({ ok: false, error: 'Lütfen bir PDF dosyası seçin.' });
    }

    const uploadedPath = req.file.path;
    try {
      const buffer = fs.readFileSync(uploadedPath);
      if (!PdfParserService.validatePdfMagicBytes(buffer)) {
        fs.unlinkSync(uploadedPath);
        return res.status(400).json({
          ok: false,
          error: 'Güvenlik reddi: Yüklenen dosya geçerli bir PDF (%PDF-) başlığına sahip değil.'
        });
      }

      const fileHash = sha256(buffer);
      const duplicate = PdfModel.findByHash(fileHash);
      if (duplicate) {
        fs.unlinkSync(uploadedPath);
        return res.status(409).json({
          ok: false,
          error: `Bu PDF dosyası zaten yüklenmiş (${duplicate.original_name}).`,
          document: duplicate
        });
      }

      const parsed = await PdfParserService.parsePdfFile(uploadedPath);
      const originalName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');

      const doc = PdfModel.createWithChunks({
        stored_filename: req.file.filename,
        original_name: originalName,
        file_size: req.file.size,
        page_count: parsed.pageCount,
        extracted_text: parsed.text,
        sha256_hash: fileHash,
        uploaded_by: req.user.id,
        chunks: parsed.chunks
      });

      const suggestedQa = PdfParserService.extractQaCandidates(
        parsed.text,
        originalName.replace(/\.pdf$/i, '')
      );

      AuditModel.log({
        user_id: req.user.id,
        username: req.user.username,
        action: 'PDF_UPLOADED',
        entity_type: 'pdf_documents',
        entity_id: doc.id,
        details: `${originalName} (${parsed.pageCount} sayfa, ${parsed.chunks.length} parça)`,
        ip_address: req.ip
      });

      return res.status(201).json({
        ok: true,
        document: doc,
        suggestedQa,
        message: `PDF başarıyla işlendi (${parsed.pageCount} sayfa, ${parsed.chunks.length} RAG parçası, ${suggestedQa.length} SSS adayı).`
      });
    } catch (err) {
      if (fs.existsSync(uploadedPath)) fs.unlinkSync(uploadedPath);
      return res.status(400).json({ ok: false, error: `PDF işlenemedi: ${err.message}` });
    }
  },

  importQaToSss(req, res) {
    const pdfId = Number(req.params.id);
    const doc = PdfModel.findById(pdfId);
    if (!doc) return res.status(404).json({ ok: false, error: 'PDF dokümanı bulunamadı.' });

    const { items } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ ok: false, error: 'Aktarılacak en az bir Soru-Cevap seçmelisiniz.' });
    }

    const enriched = items.map((item) => ({
      ...item,
      kaynak_pdf_id: pdfId
    }));
    const inserted = SssModel.bulkCreate(enriched, req.user.id);

    AuditModel.log({
      user_id: req.user.id,
      username: req.user.username,
      action: 'PDF_TO_SSS_IMPORT',
      entity_type: 'sss_table',
      entity_id: `pdf:${pdfId}`,
      details: `${doc.original_name} dosyasından ${inserted.length} kayıt sss_table tablosuna eklendi.`,
      ip_address: req.ip
    });

    return res.status(201).json({
      ok: true,
      count: inserted.length,
      items: inserted
    });
  },

  remove(req, res) {
    const id = Number(req.params.id);
    const deleted = PdfModel.delete(id);
    if (!deleted) return res.status(404).json({ ok: false, error: 'PDF bulunamadı.' });

    const filePath = path.join(config.uploadsDir, deleted.stored_filename);
    if (fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch {
        // Ignore unlink errors
      }
    }

    AuditModel.log({
      user_id: req.user.id,
      username: req.user.username,
      action: 'PDF_DELETED',
      entity_type: 'pdf_documents',
      entity_id: id,
      details: deleted.original_name,
      ip_address: req.ip
    });

    return res.json({ ok: true });
  }
};

module.exports = PdfController;
