const fs = require('fs');
const pdfParse = require('pdf-parse');

/**
 * PdfParserService
 * - PDF dosyasının gerçek "%PDF-" magic bytes imzasını doğrular
 * - Metni çıkarır ve RAG için örtüşmeli parçalara (chunks) böler
 * - Metin içinden sss_table'a otomatik eklenebilecek Soru-Cevap adaylarını çıkarır
 */
const PdfParserService = {
  validatePdfMagicBytes(buffer) {
    if (!buffer || buffer.length < 5) return false;
    const header = buffer.subarray(0, 5).toString('ascii');
    return header === '%PDF-';
  },

  async parsePdfFile(filePath) {
    const buffer = fs.readFileSync(filePath);
    if (!this.validatePdfMagicBytes(buffer)) {
      throw new Error('Geçersiz dosya formatı: Yalnızca gerçek PDF (%PDF-) dosyaları kabul edilir.');
    }

    const parsed = await pdfParse(buffer);
    const cleanedText = this.normalizeText(parsed.text || '');
    const chunks = this.chunkText(cleanedText, 750, 120);

    return {
      pageCount: Number(parsed.numpages || 1),
      text: cleanedText,
      chunks
    };
  },

  normalizeText(raw) {
    return String(raw || '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  },

  chunkText(text, chunkSize = 750, overlap = 120) {
    if (!text) return [];
    const paragraphs = text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
    const chunks = [];
    let current = '';

    for (const para of paragraphs) {
      if ((current + '\n\n' + para).length <= chunkSize) {
        current = current ? `${current}\n\n${para}` : para;
      } else {
        if (current) chunks.push(current);
        if (para.length > chunkSize) {
          let start = 0;
          while (start < para.length) {
            chunks.push(para.slice(start, start + chunkSize).trim());
            start += Math.max(100, chunkSize - overlap);
          }
          current = '';
        } else {
          const tail = current ? current.slice(-overlap) : '';
          current = tail ? `${tail}\n${para}` : para;
        }
      }
    }
    if (current.trim()) chunks.push(current.trim());
    return chunks;
  },

  /**
   * PDF metninden otomatik olarak sss_table adayları (Soru / Cevap / Anahtar Kelimeler) çıkarır.
   * Hem "Soru: ... Cevap: ..." biçimini hem soru işareti (?) ile biten satırları destekler.
   */
  extractQaCandidates(text, defaultCategory = 'PDF Bilgi Tabanı') {
    const normalized = this.normalizeText(text);
    if (!normalized) return [];

    const candidates = [];
    const seen = new Set();

    // 1) Açık Soru/Cevap kalıpları: "Soru: ... Cevap: ..." veya "S: ... C: ..." veya "Q: ... A: ..."
    const qaRegex = /(?:^|\n)\s*(?:Soru|S|Q)\s*[:.-]\s*(.+?)\n+\s*(?:Cevap|C|A|Yanıt)\s*[:.-]\s*([\s\S]+?)(?=\n\s*(?:Soru|S|Q)\s*[:.-]|\n{2,}|$)/gi;
    let match;
    while ((match = qaRegex.exec(normalized)) !== null) {
      const soru = match[1].replace(/\s+/g, ' ').trim();
      const cevap = match[2].replace(/\s+/g, ' ').trim();
      if (soru.length >= 6 && cevap.length >= 6 && !seen.has(soru.toLowerCase())) {
        seen.add(soru.toLowerCase());
        candidates.push({
          soru,
          cevap,
          kategori: defaultCategory,
          anahtar_kelimeler: this.extractKeywords(`${soru} ${cevap}`),
          kanal: 'all',
          oncelik: 6
        });
      }
    }

    // 2) Soru işareti ile biten başlık/satır + takip eden açıklama paragrafı
    if (candidates.length < 3) {
      const lines = normalized.split('\n').map((l) => l.trim()).filter(Boolean);
      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];
        if (line.endsWith('?') && line.length >= 10 && line.length <= 220) {
          const answerLines = [];
          let j = i + 1;
          while (j < lines.length && !lines[j].endsWith('?') && answerLines.join(' ').length < 600) {
            answerLines.push(lines[j]);
            j += 1;
          }
          const cevap = answerLines.join(' ').trim();
          const cleanSoru = line.replace(/^\d+[.)]\s*/, '').trim();
          if (cevap.length >= 10 && !seen.has(cleanSoru.toLowerCase())) {
            seen.add(cleanSoru.toLowerCase());
            candidates.push({
              soru: cleanSoru,
              cevap,
              kategori: defaultCategory,
              anahtar_kelimeler: this.extractKeywords(`${cleanSoru} ${cevap}`),
              kanal: 'all',
              oncelik: 5
            });
          }
          i = j - 1;
        }
      }
    }

    // 3) Eğer PDF'te açık soru formatı yoksa paragraflardan bilgi kartı üret
    if (candidates.length === 0) {
      const chunks = this.chunkText(normalized, 500, 50).slice(0, 12);
      chunks.forEach((chunk, index) => {
        const firstSentence = chunk.split(/[.!?\n]/)[0].trim().slice(0, 110);
        const soru = firstSentence.length > 12
          ? `${firstSentence} hakkında bilgi verir misiniz?`
          : `Doküman Bölümü #${index + 1} nedir?`;
        candidates.push({
          soru,
          cevap: chunk,
          kategori: defaultCategory,
          anahtar_kelimeler: this.extractKeywords(chunk),
          kanal: 'all',
          oncelik: 4
        });
      });
    }

    return candidates.slice(0, 50);
  },

  extractKeywords(text) {
    const stopWords = new Set([
      've', 'veya', 'ile', 'için', 'bir', 'bu', 'şu', 'da', 'de', 'mi', 'mı', 'mu', 'mü',
      'nedir', 'nasıl', 'hangi', 'kadar', 'gibi', 'olarak', 'olan', 'daha', 'çok', 'en',
      'her', 'tüm', 'bize', 'size', 'sizin', 'bizim', 'hakkında', 'bilgi', 'verir', 'misiniz',
      'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'you', 'your'
    ]);
    const tokens = String(text || '')
      .toLocaleLowerCase('tr-TR')
      .replace(/[^a-zçğıöşü0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !stopWords.has(w));

    const freq = new Map();
    for (const token of tokens) {
      freq.set(token, (freq.get(token) || 0) + 1);
    }
    return [...freq.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 7)
      .map(([w]) => w)
      .join(', ');
  }
};

module.exports = PdfParserService;
