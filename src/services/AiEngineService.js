const SssModel = require('../models/SssModel');
const PdfModel = require('../models/PdfModel');
const PromptModel = require('../models/PromptModel');
const AiSettingsModel = require('../models/AiSettingsModel');

/**
 * Türkçe duyarlı metin normalizasyonu ve tokenleştirme.
 */
function normalizeTurkish(text) {
  return String(text || '')
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const STOP_WORDS = new Set([
  'merhaba', 'selam', 'iyi', 'gunler', 'aksamlar', 'lutfen', 'acaba', 'bir', 'bu', 'su',
  've', 'veya', 'ile', 'icin', 'mi', 'miyim', 'misiniz', 'nedir', 'nasil', 'var', 'yok',
  'ben', 'sen', 'biz', 'siz', 'olarak', 'da', 'de', 'ki', 'ama', 'fakat', 'cok', 'az',
  'ne', 'zaman', 'kac', 'hangi', 'hakkinda', 'bilgi', 'alabilir', 'istiyorum'
]);

function tokenize(text) {
  const norm = normalizeTurkish(text);
  if (!norm) return [];
  return norm.split(' ').filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

/**
 * İki metin arasında hibrit kelime + kök önek + anahtar kelime benzerlik skoru [0..1]
 */
function scoreMatch(queryText, targetSoru, targetKeywords, targetCevap, priority = 5) {
  const qNorm = normalizeTurkish(queryText);
  const qTokens = tokenize(queryText);
  if (qTokens.length === 0) return 0;

  const soruTokens = tokenize(targetSoru);
  const kwTokens = tokenize(targetKeywords);
  const cevapTokens = tokenize(targetCevap);

  let matchedWeight = 0;
  let maxPossible = 0;

  for (const qt of qTokens) {
    maxPossible += 1;
    const stem = qt.length >= 5 ? qt.slice(0, 5) : qt;

    const exactKw = kwTokens.some((k) => k === qt || k.startsWith(stem) || qt.startsWith(k.slice(0, 5)));
    const exactSoru = soruTokens.some((s) => s === qt || (s.length >= 4 && (s.startsWith(stem) || qt.startsWith(s.slice(0, 5)))));
    const exactCevap = cevapTokens.some((c) => c === qt || (c.length >= 5 && c.startsWith(stem)));

    if (exactKw && exactSoru) matchedWeight += 1.25;
    else if (exactKw) matchedWeight += 1.05;
    else if (exactSoru) matchedWeight += 0.95;
    else if (exactCevap) matchedWeight += 0.45;
  }

  // Tam ifade alt-string bonusu
  const kwList = String(targetKeywords || '')
    .split(',')
    .map((k) => normalizeTurkish(k))
    .filter((k) => k.length >= 3);
  let phraseBonus = 0;
  for (const phrase of kwList) {
    if (qNorm.includes(phrase)) phraseBonus += 0.22;
  }

  const baseScore = matchedWeight / Math.max(1, maxPossible);
  const priorityFactor = 1 + ((Number(priority) || 5) - 5) * 0.015;
  return Math.min(0.99, Number(((baseScore + Math.min(0.35, phraseBonus)) * priorityFactor).toFixed(4)));
}

function renderTemplate(template, variables) {
  return String(template || '').replace(/\{\{(\w+)\}\}/g, (_, key) => {
    return variables[key] !== undefined ? String(variables[key]) : '';
  });
}

const AiEngineService = {
  /**
   * sss_table ve pdf_chunks içinde en alakalı bağlamları arar.
   */
  retrieveContext(incomingMessage, channel, settings) {
    const sssMatches = [];
    if (settings.use_sss_table) {
      const rows = SssModel.findActiveForChannel(channel);
      for (const row of rows) {
        const score = scoreMatch(
          incomingMessage,
          row.soru,
          row.anahtar_kelimeler,
          row.cevap,
          row.oncelik
        );
        if (score > 0.08) {
          sssMatches.push({ row, score });
        }
      }
      sssMatches.sort((a, b) => b.score - a.score);
    }

    const pdfMatches = [];
    if (settings.use_pdf_context) {
      const chunks = PdfModel.getAllChunks();
      for (const chunk of chunks) {
        const score = scoreMatch(incomingMessage, '', '', chunk.content, 5);
        if (score > 0.12) {
          pdfMatches.push({ chunk, score });
        }
      }
      pdfMatches.sort((a, b) => b.score - a.score);
    }

    return {
      topSss: sssMatches.slice(0, 4),
      topPdf: pdfMatches.slice(0, 3)
    };
  },

  buildSystemPrompt({ channel, customerName, settings, topSss, topPdf }) {
    const sysPromptObj = PromptModel.findActiveByRole('system');
    const channelPromptObj = PromptModel.findActiveByRole(channel);

    const sssContext =
      topSss.length > 0
        ? topSss
            .map(
              (m, i) =>
                `[SSS #${m.row.id} | Skor: ${(m.score * 100).toFixed(0)}% | Kategori: ${m.row.kategori}]\nSoru: ${m.row.soru}\nCevap: ${m.row.cevap}`
            )
            .join('\n\n')
        : 'Eşleşen sss_table kaydı bulunamadı.';

    const pdfContext =
      topPdf.length > 0
        ? topPdf
            .map(
              (m) =>
                `[PDF: ${m.chunk.original_name} - Bölüm #${m.chunk.chunk_index}]\n${m.chunk.content}`
            )
            .join('\n\n')
        : 'Eşleşen PDF doküman parçası bulunamadı.';

    const vars = {
      company_name: settings.company_name || 'Şirketimiz',
      channel: channel === 'whatsapp' ? 'WhatsApp Business' : 'Instagram Business DM',
      sss_context: sssContext,
      pdf_context: pdfContext,
      customer_name: customerName || 'Değerli Müşterimiz',
      current_date: new Date().toLocaleDateString('tr-TR')
    };

    const baseTemplate =
      sysPromptObj?.content ||
      'Sen {{company_name}} müşteri asistanısın. Yalnızca sss_table ve PDF bilgilerine dayanarak kibar Türkçe yanıt ver.\n\n{{sss_context}}\n\n{{pdf_context}}';

    let finalPrompt = renderTemplate(baseTemplate, vars);
    if (channelPromptObj?.content) {
      finalPrompt += `\n\n[KANAL TALİMATI - ${channel.toUpperCase()}]\n${renderTemplate(channelPromptObj.content, vars)}`;
    }
    return finalPrompt;
  },

  /**
   * Gelen mesaj için yanıt üretir (Yerel Akıllı Motor veya Harici LLM API).
   */
  async generateReply({ channel = 'whatsapp', message, customerName = 'Müşteri' }) {
    const startTime = Date.now();
    const settings = AiSettingsModel.getDecrypted();
    const { topSss, topPdf } = this.retrieveContext(message, channel, settings);

    const bestSss = topSss[0] || null;
    const bestPdf = topPdf[0] || null;
    const threshold = Number(settings.similarity_threshold || 0.26);

    const systemPrompt = this.buildSystemPrompt({
      channel,
      customerName,
      settings,
      topSss,
      topPdf
    });

    // 1) Yerel Akıllı Motor (API anahtarı olmadan çalışan prototip ve hızlı RAG modu)
    if (settings.provider === 'local_smart' || (!settings.api_key && settings.provider !== 'ollama')) {
      const replyObj = this._generateLocalSmartReply({
        channel,
        message,
        customerName,
        settings,
        bestSss,
        bestPdf,
        threshold
      });
      if (replyObj.matchedSssId) {
        SssModel.incrementUsage(replyObj.matchedSssId);
      }
      return {
        ...replyObj,
        provider: 'local_smart',
        systemPromptPreview: systemPrompt,
        responseTimeMs: Date.now() - startTime
      };
    }

    // 2) Harici Yapay Zeka Sağlayıcıları (Gemini / OpenAI / Anthropic / Ollama / Custom)
    try {
      const llmReply = await this._callExternalLlm({
        settings,
        systemPrompt,
        userMessage: message
      });

      const matchedSssId = bestSss && bestSss.score >= threshold ? bestSss.row.id : null;
      const matchedPdfId = bestPdf && bestPdf.score >= threshold ? bestPdf.chunk.pdf_id : null;
      if (matchedSssId) SssModel.incrementUsage(matchedSssId);

      return {
        reply: llmReply,
        status: 'replied',
        matchedSssId,
        matchedPdfId,
        confidence: bestSss ? bestSss.score : bestPdf ? bestPdf.score : 0.75,
        provider: settings.provider,
        systemPromptPreview: systemPrompt,
        responseTimeMs: Date.now() - startTime
      };
    } catch (err) {
      // Harici API hata verirse sss_table yerel motoruna zarifçe düş (fail-safe)
      const fallbackLocal = this._generateLocalSmartReply({
        channel,
        message,
        customerName,
        settings,
        bestSss,
        bestPdf,
        threshold
      });
      return {
        ...fallbackLocal,
        provider: `${settings.provider}->local_fallback`,
        errorDetail: err.message,
        systemPromptPreview: systemPrompt,
        responseTimeMs: Date.now() - startTime
      };
    }
  },

  _generateLocalSmartReply({ channel, message, customerName, settings, bestSss, bestPdf, threshold }) {
    const qNorm = normalizeTurkish(message);
    const greetings = ['merhaba', 'selam', 'selamlar', 'iyi gunler', 'gunaydin', 'iyi aksamlar', 'hey', 'hi'];
    const isOnlyGreeting = greetings.includes(qNorm) || (qNorm.length <= 16 && greetings.some((g) => qNorm.startsWith(g)));

    if (bestSss && bestSss.score >= threshold) {
      let text = bestSss.row.cevap;
      if (channel === 'whatsapp') {
        text = `Merhaba ${customerName !== 'Müşteri' ? customerName : ''}! 👋\n\n${text}\n\n_${settings.company_name} Dijital Asistanı_`.replace('Merhaba !', 'Merhaba!');
      } else {
        text = `Merhaba! ${text}`;
      }
      return {
        reply: text,
        status: 'replied',
        matchedSssId: bestSss.row.id,
        matchedPdfId: bestSss.row.kaynak_pdf_id || null,
        confidence: bestSss.score
      };
    }

    if (bestPdf && bestPdf.score >= Math.max(0.22, threshold)) {
      const snippet = bestPdf.chunk.content.slice(0, 420);
      return {
        reply: `Merhaba! İlgili dokümanımızda (${bestPdf.chunk.original_name}) şu bilgi yer alıyor:\n\n${snippet}`,
        status: 'replied',
        matchedSssId: null,
        matchedPdfId: bestPdf.chunk.pdf_id,
        confidence: bestPdf.score
      };
    }

    if (isOnlyGreeting) {
      return {
        reply: `Merhaba! ${settings.company_name} ${channel === 'whatsapp' ? 'WhatsApp' : 'Instagram'} destek hattına hoş geldiniz. Kargo, iade, ödeme veya ürünlerimiz hakkında sorunuzu yazabilirsiniz.`,
        status: 'replied',
        matchedSssId: null,
        matchedPdfId: null,
        confidence: 0.9
      };
    }

    return {
      reply: settings.fallback_message,
      status: 'fallback',
      matchedSssId: null,
      matchedPdfId: null,
      confidence: bestSss ? bestSss.score : 0
    };
  },

  async _callExternalLlm({ settings, systemPrompt, userMessage }) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);

    try {
      if (settings.provider === 'gemini') {
        const model = settings.model_name || 'gemini-2.5-flash';
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(settings.api_key)}`;
        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: userMessage }] }],
            generationConfig: {
              temperature: Number(settings.temperature ?? 0.35),
              maxOutputTokens: Number(settings.max_tokens ?? 512),
              topP: Number(settings.top_p ?? 0.9)
            }
          })
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data?.error?.message || `Gemini API hatası (${resp.status})`);
        return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || settings.fallback_message;
      }

      if (settings.provider === 'anthropic') {
        const resp = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': settings.api_key,
            'anthropic-version': '2023-06-01'
          },
          signal: controller.signal,
          body: JSON.stringify({
            model: settings.model_name || 'claude-3-5-sonnet-latest',
            max_tokens: Number(settings.max_tokens ?? 512),
            temperature: Number(settings.temperature ?? 0.35),
            system: systemPrompt,
            messages: [{ role: 'user', content: userMessage }]
          })
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data?.error?.message || `Anthropic API hatası (${resp.status})`);
        return data?.content?.[0]?.text?.trim() || settings.fallback_message;
      }

      // OpenAI, Ollama ve Custom OpenAI-Compatible Endpointler
      const defaultBase =
        settings.provider === 'ollama'
          ? 'http://127.0.0.1:11434/v1'
          : 'https://api.openai.com/v1';
      const baseUrl = (settings.base_url || defaultBase).replace(/\/+$/, '');
      const headers = { 'Content-Type': 'application/json' };
      if (settings.api_key) headers.Authorization = `Bearer ${settings.api_key}`;

      const resp = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          model: settings.model_name || (settings.provider === 'ollama' ? 'llama3.1' : 'gpt-4o-mini'),
          temperature: Number(settings.temperature ?? 0.35),
          max_tokens: Number(settings.max_tokens ?? 512),
          top_p: Number(settings.top_p ?? 0.9),
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userMessage }
          ]
        })
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error?.message || `LLM API hatası (${resp.status})`);
      return data?.choices?.[0]?.message?.content?.trim() || settings.fallback_message;
    } finally {
      clearTimeout(timeout);
    }
  },

  async testConnection() {
    const result = await this.generateReply({
      channel: 'whatsapp',
      message: 'Kargo kaç günde teslim edilir?',
      customerName: 'Bağlantı Testi'
    });
    return {
      ok: !result.errorDetail,
      provider: result.provider,
      reply: result.reply,
      confidence: result.confidence,
      responseTimeMs: result.responseTimeMs,
      error: result.errorDetail || null
    };
  }
};

module.exports = AiEngineService;
