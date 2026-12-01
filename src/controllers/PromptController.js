const PromptModel = require('../models/PromptModel');
const AiSettingsModel = require('../models/AiSettingsModel');
const AuditModel = require('../models/AuditModel');
const AiEngineService = require('../services/AiEngineService');

const PromptController = {
  list(req, res) {
    return res.json({ ok: true, prompts: PromptModel.findAll() });
  },

  create(req, res) {
    const { name, role_type, description, content, is_active = 1 } = req.body || {};
    if (!name || !role_type || !content) {
      return res.status(400).json({ ok: false, error: 'Prompt adı, rol tipi ve içerik zorunludur.' });
    }
    if (!['system', 'whatsapp', 'instagram', 'fallback'].includes(role_type)) {
      return res.status(400).json({ ok: false, error: 'Geçersiz prompt rol tipi.' });
    }

    const created = PromptModel.create({
      name,
      role_type,
      description,
      content,
      is_active,
      updated_by: req.user.id
    });

    AuditModel.log({
      user_id: req.user.id,
      username: req.user.username,
      action: 'PROMPT_CREATED',
      entity_type: 'prompts',
      entity_id: created.id,
      details: `${created.name} (${created.role_type})`,
      ip_address: req.ip
    });

    return res.status(201).json({ ok: true, prompt: created });
  },

  update(req, res) {
    const id = Number(req.params.id);
    const updated = PromptModel.update(id, {
      ...(req.body || {}),
      updated_by: req.user.id
    });
    if (!updated) return res.status(404).json({ ok: false, error: 'Prompt şablonu bulunamadı.' });

    AuditModel.log({
      user_id: req.user.id,
      username: req.user.username,
      action: 'PROMPT_UPDATED',
      entity_type: 'prompts',
      entity_id: id,
      details: `${updated.name} v${updated.version}`,
      ip_address: req.ip
    });

    return res.json({ ok: true, prompt: updated });
  },

  remove(req, res) {
    const id = Number(req.params.id);
    const ok = PromptModel.delete(id);
    if (!ok) return res.status(404).json({ ok: false, error: 'Prompt bulunamadı.' });

    AuditModel.log({
      user_id: req.user.id,
      username: req.user.username,
      action: 'PROMPT_DELETED',
      entity_type: 'prompts',
      entity_id: id,
      details: 'Prompt şablonu silindi.',
      ip_address: req.ip
    });
    return res.json({ ok: true });
  },

  preview(req, res) {
    const { channel = 'whatsapp', sampleMessage = 'Kargo kaç günde gelir?' } = req.body || {};
    const settings = AiSettingsModel.getDecrypted();
    const { topSss, topPdf } = AiEngineService.retrieveContext(sampleMessage, channel, settings);
    const compiled = AiEngineService.buildSystemPrompt({
      channel,
      customerName: 'Ayşe Yılmaz',
      settings,
      topSss,
      topPdf
    });
    return res.json({ ok: true, compiled, matchedSssCount: topSss.length, matchedPdfCount: topPdf.length });
  }
};

module.exports = PromptController;
