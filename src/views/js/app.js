/**
 * OmniAssist Studio — Masaüstü Arayüz Kontrol Katmanı (CSP-Güvenli, XSS-Korumalı)
 */
(() => {
  const api = window.OmniApi;

  const state = {
    user: null,
    currentView: 'dashboard',
    simChannel: 'whatsapp',
    sssItems: [],
    prompts: [],
    selectedPromptId: null,
    activePdfId: null,
    extractedQa: [],
    localPort: 3456
  };

  const VIEW_META = {
    dashboard: ['Genel Bakış', 'WhatsApp Business & Instagram Business otomasyon özeti'],
    simulator: ['Canlı Mesaj Simülatörü', 'Meta API olmadan sss_table + PDF + Prompt + AI test alanı'],
    sss: ['sss_table Bilgi Tabanı', 'WhatsApp ve Instagram otomatik yanıt kaynak tablosu'],
    pdfs: ['PDF Bilgi Tabanı & Otomatik Aktarım', 'PDF yükleyin, parçalayın ve sss_table tablosuna tek tıkla aktarın'],
    prompts: ['Prompt Stüdyosu', 'Asistan kişiliği, kanal tonları ve dinamik değişken yönetimi'],
    'ai-settings': ['AI Motor Ayarları', 'Yerel Akıllı Motor, Gemini, OpenAI, Anthropic veya Ollama yapılandırması'],
    channels: ['WhatsApp & Instagram + ngrok', 'Meta Cloud API kimlik bilgileri ve otomatik ngrok webhook tespiti'],
    messages: ['Mesaj Logları', 'Gelen müşteri mesajları, eşleşen sss_table kayıtları ve performans metrikleri'],
    database: ['Veritabanı & SQL Stüdyosu', 'Aktif SQLite veritabanı, boş şablon sıfırlama ve MySQL/PostgreSQL şemaları'],
    security: ['Kullanıcılar & Güvenlik', 'RBAC rol yönetimi, şifre güncelleme ve güvenlik denetim kayıtları']
  };

  // ==================== HELPERS ====================
  const $ = (id) => document.getElementById(id);

  function escapeHtml(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function toast(message, type = 'ok') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    $('toastStack').appendChild(el);
    setTimeout(() => el.remove(), 3800);
  }

  function formatBytes(bytes) {
    const n = Number(bytes || 0);
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  function openModal(title, htmlContent) {
    $('modalTitle').textContent = title;
    $('modalBody').innerHTML = htmlContent;
    $('modalOverlay').classList.remove('hidden');
  }

  function closeModal() {
    $('modalOverlay').classList.add('hidden');
    $('modalBody').innerHTML = '';
  }

  function channelBadge(ch) {
    if (ch === 'whatsapp') return '<span class="pill pill-emerald">WhatsApp</span>';
    if (ch === 'instagram') return '<span class="pill pill-rose">Instagram</span>';
    return '<span class="pill">WA + IG</span>';
  }

  // ==================== BOOT & AUTH ====================
  async function boot() {
    initTheme();
    bindGlobalEvents();

    try {
      const status = await api.get('/api/auth/status');
      state.localPort = status.serverPort || 3456;
      $('serverPortText').textContent = `Sunucu :${state.localPort}`;
      $('ngrokCmdCode').textContent = `ngrok http ${state.localPort}`;

      if (status.hasDefaultSecretsWarning) {
        $('defaultSecretBanner').classList.remove('hidden');
      }

      if (status.needsInitialSetup) {
        showAuthScreen(true);
        return;
      }

      if (api.getToken()) {
        try {
          const me = await api.get('/api/auth/me');
          enterWorkspace(me.user);
          return;
        } catch {
          api.setToken('');
        }
      }
      showAuthScreen(false);
    } catch (err) {
      showAuthScreen(false);
      showAuthError(`Sunucuya bağlanılamadı: ${err.message}`);
    }
  }

  function showAuthScreen(isInitialSetup) {
    $('appShell').classList.add('hidden');
    $('authScreen').classList.remove('hidden');
    $('authError').classList.add('hidden');
    if (isInitialSetup) {
      $('initialSetupForm').classList.remove('hidden');
      $('loginForm').classList.add('hidden');
    } else {
      $('initialSetupForm').classList.add('hidden');
      $('loginForm').classList.remove('hidden');
    }
  }

  function showAuthError(msg) {
    const box = $('authError');
    box.textContent = msg;
    box.classList.remove('hidden');
  }

  function enterWorkspace(user) {
    state.user = user;
    $('authScreen').classList.add('hidden');
    $('appShell').classList.remove('hidden');
    $('userFullName').textContent = user.full_name || user.username;
    $('userRoleLabel').textContent = user.role;
    $('userAvatar').textContent = (user.full_name || user.username || 'A')[0].toUpperCase();
    switchView('dashboard');
  }

  // ==================== NAVIGATION ====================
  function switchView(viewName) {
    state.currentView = viewName;
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });
    document.querySelectorAll('.view-section').forEach((sec) => {
      sec.classList.toggle('active', sec.id === `view-${viewName}`);
    });
    const [title, sub] = VIEW_META[viewName] || ['OmniAssist', ''];
    $('viewTitle').textContent = title;
    $('viewSubtitle').textContent = sub;

    loadViewData(viewName);
  }

  async function loadViewData(viewName) {
    try {
      if (viewName === 'dashboard') await loadDashboard();
      else if (viewName === 'sss') await loadSss();
      else if (viewName === 'pdfs') await loadPdfs();
      else if (viewName === 'prompts') await loadPrompts();
      else if (viewName === 'ai-settings') await loadAiSettings();
      else if (viewName === 'channels') await loadChannels();
      else if (viewName === 'messages') await loadMessages();
      else if (viewName === 'database') await loadDatabaseInfo();
      else if (viewName === 'security') await loadSecurityView();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  // ==================== 1. DASHBOARD ====================
  async function loadDashboard() {
    const data = await api.get('/api/dashboard');
    $('kpiSssCount').textContent = data.counts.sss_table;
    $('navSssCount').textContent = data.counts.sss_table;
    $('kpiPdfCount').textContent = data.counts.pdf_documents;
    $('navPdfCount').textContent = data.counts.pdf_documents;
    $('kpiChunkSub').textContent = `${data.counts.pdf_chunks} indekslenmiş RAG parçası`;
    $('kpiMsgCount').textContent = data.messageStats.total;
    $('kpiChannelBreakdown').textContent = `${data.messageStats.whatsapp_count} WhatsApp · ${data.messageStats.instagram_count} Instagram`;
    $('kpiLatency').textContent = `${data.messageStats.avg_latency_ms} ms`;
    $('kpiProviderSub').textContent = `Motor: ${data.aiSettings.provider} (${data.aiSettings.model_name})`;

    updateNgrokIndicator(data.ngrok);

    // Son mesajlar
    const list = $('dashboardRecentMsgs');
    if (!data.recentMessages.length) {
      list.innerHTML = '<div class="empty-state">Henüz mesaj kaydı yok. Canlı Simülatör sekmesinden ilk mesajınızı gönderin.</div>';
    } else {
      list.innerHTML = data.recentMessages
        .map(
          (m) => `
          <div class="recent-item">
            <div style="min-width:0; flex:1">
              <div style="display:flex; gap:8px; align-items:center; margin-bottom:4px">
                ${channelBadge(m.channel)}
                <strong>${escapeHtml(m.sender_name)}</strong>
                ${m.is_simulation ? '<span class="pill">Simülasyon</span>' : '<span class="pill pill-amber">Canlı Webhook</span>'}
                ${m.matched_sss_id ? `<span class="pill pill-emerald">sss #${m.matched_sss_id}</span>` : ''}
              </div>
              <div class="small"><strong>Soru:</strong> ${escapeHtml(m.incoming_message)}</div>
              <div class="small muted"><strong>Yanıt:</strong> ${escapeHtml(m.bot_reply.slice(0, 140))}${m.bot_reply.length > 140 ? '…' : ''}</div>
            </div>
            <div class="small muted" style="white-space:nowrap">${m.response_time_ms} ms</div>
          </div>`
        )
        .join('');
    }

    // Kanal kartları
    $('dashboardChannelCards').innerHTML = data.channels
      .map(
        (c) => `
        <div class="recent-item">
          <div>
            <strong>${c.channel === 'whatsapp' ? 'WhatsApp Business' : 'Instagram Business'}</strong>
            <div class="small muted"><code>${escapeHtml(c.webhook_path)}</code></div>
          </div>
          <div style="display:flex; gap:6px">
            <span class="pill ${c.is_enabled ? 'pill-emerald' : ''}">${c.is_enabled ? 'Aktif' : 'Pasif'}</span>
            <span class="pill ${c.test_mode ? 'pill-amber' : 'pill-emerald'}">${c.test_mode ? 'Test' : 'Canlı'}</span>
          </div>
        </div>`
      )
      .join('');

    $('dashboardSecurityBadges').innerHTML = `
      <span class="pill pill-emerald">🔒 ${escapeHtml(data.security.encryption)}</span>
      <span class="pill pill-emerald">🔑 ${escapeHtml(data.security.passwordHash)}</span>
      <span class="pill pill-emerald">✓ ${escapeHtml(data.security.webhookAuth)}</span>
    `;
  }

  function updateNgrokIndicator(ngrok) {
    const pill = $('ngrokStatusPill');
    const dot = pill.querySelector('.pulse-dot');
    const txt = $('ngrokStatusText');
    if (ngrok && ngrok.active) {
      dot.className = 'pulse-dot ok';
      txt.textContent = `ngrok Aktif`;
      pill.title = `Canlı Tünel: ${ngrok.publicUrl}`;
    } else {
      dot.className = 'pulse-dot warn';
      txt.textContent = 'ngrok Bekleniyor';
      pill.title = 'Domain yoksa terminalde: ngrok http ' + state.localPort;
    }
  }

  // ==================== 2. SIMULATOR ====================
  function appendSimBubble(type, text, meta = '') {
    const feed = $('simChatFeed');
    const welcome = feed.querySelector('.sim-welcome');
    if (welcome) welcome.remove();

    const div = document.createElement('div');
    div.className = `chat-bubble ${type} ${state.simChannel === 'whatsapp' ? 'wa' : 'ig'}`;
    div.innerHTML = `<div>${escapeHtml(text)}</div>${meta ? `<div class="bubble-meta">${meta}</div>` : ''}`;
    feed.appendChild(div);
    feed.scrollTop = feed.scrollHeight;
  }

  async function sendSimulation(messageText) {
    const senderName = $('simSenderName').value.trim() || 'Test Müşteri';
    appendSimBubble('incoming', messageText, `<span>${escapeHtml(senderName)}</span>`);
    $('simMessageInput').value = '';

    try {
      const res = await api.post('/api/ai/simulate', {
        channel: state.simChannel,
        senderName,
        message: messageText
      });
      const sim = res.simulation;
      const meta = `<span>Motor: ${escapeHtml(sim.provider)}</span><span>•</span><span>Skor: ${Math.round((sim.confidence || 0) * 100)}%</span><span>•</span><span>${sim.responseTimeMs} ms</span>`;
      appendSimBubble('outgoing', sim.reply, meta);

      $('simInspectorProvider').textContent = sim.provider;
      $('insMatchedSss').textContent = sim.matchedSssId ? `sss_table #${sim.matchedSssId}` : 'Eşleşme yok';
      $('insConfidence').textContent = `${Math.round((sim.confidence || 0) * 100)}%`;
      $('insLatency').textContent = `${sim.responseTimeMs} ms`;
      $('insStatus').textContent = sim.status === 'replied' ? 'Başarılı Yanıt' : 'Fallback Aktarım';
      $('insPromptPreview').textContent = sim.systemPromptPreview || '';
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  // ==================== 3. sss_table ====================
  async function loadSss() {
    const params = new URLSearchParams({
      search: $('sssSearchInput').value.trim(),
      kategori: $('sssCategoryFilter').value,
      kanal: $('sssChannelFilter').value
    });
    const data = await api.get(`/api/sss?${params.toString()}`);
    state.sssItems = data.items;
    $('navSssCount').textContent = data.total;

    // Kategori dropdown'ını güncelle
    const currentCat = $('sssCategoryFilter').value;
    $('sssCategoryFilter').innerHTML =
      '<option value="all">Tüm Kategoriler</option>' +
      data.categories.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    if (data.categories.includes(currentCat)) $('sssCategoryFilter').value = currentCat;

    const tbody = $('sssTableBody');
    if (!data.items.length) {
      tbody.innerHTML = '<tr><td colspan="8" class="empty-state">sss_table içinde eşleşen kayıt bulunamadı. Yeni kayıt ekleyin veya PDF yükleyip otomatik doldurun.</td></tr>';
      return;
    }

    tbody.innerHTML = data.items
      .map(
        (item) => `
        <tr>
          <td class="muted">#${item.id}</td>
          <td>
            <div class="sss-question">${escapeHtml(item.soru)}</div>
            <div class="sss-answer">${escapeHtml(item.cevap)}</div>
            ${item.anahtar_kelimeler ? `<div class="sss-kw">Anahtar: ${escapeHtml(item.anahtar_kelimeler)}</div>` : ''}
            ${item.kaynak_pdf_adi ? `<div class="sss-kw">PDF Kaynağı: ${escapeHtml(item.kaynak_pdf_adi)}</div>` : ''}
          </td>
          <td><span class="pill">${escapeHtml(item.kategori)}</span></td>
          <td>${channelBadge(item.kanal)}</td>
          <td>${item.oncelik}/10</td>
          <td>${item.kullanim_sayisi}</td>
          <td><span class="pill ${item.aktif ? 'pill-emerald' : 'pill-danger'}">${item.aktif ? 'Aktif' : 'Pasif'}</span></td>
          <td>
            <div class="btn-group">
              <button class="btn btn-ghost btn-xs" data-sss-edit="${item.id}">Düzenle</button>
              <button class="btn btn-danger btn-xs" data-sss-del="${item.id}">Sil</button>
            </div>
          </td>
        </tr>`
      )
      .join('');
  }

  function openSssModal(item = null) {
    const isEdit = Boolean(item);
    openModal(
      isEdit ? `sss_table Kaydını Düzenle (#${item.id})` : 'Yeni sss_table Kaydı Ekle',
      `
      <form id="sssModalForm" class="stack-form">
        <div class="field">
          <label>Müşteri Sorusu</label>
          <input id="mSssSoru" type="text" required value="${escapeHtml(item?.soru || '')}" placeholder="Örn: Kargo takip numaramı nasıl öğrenirim?" />
        </div>
        <div class="field">
          <label>Bot Yanıtı</label>
          <textarea id="mSssCevap" rows="5" required placeholder="Müşteriye verilecek net ve kibar cevap...">${escapeHtml(item?.cevap || '')}</textarea>
        </div>
        <div class="form-row-2">
          <div class="field">
            <label>Kategori</label>
            <input id="mSssKategori" type="text" value="${escapeHtml(item?.kategori || 'Genel')}" />
          </div>
          <div class="field">
            <label>Hedef Kanal</label>
            <select id="mSssKanal">
              <option value="all" ${(!item || item.kanal === 'all') ? 'selected' : ''}>Ortak (WhatsApp + Instagram)</option>
              <option value="whatsapp" ${item?.kanal === 'whatsapp' ? 'selected' : ''}>Sadece WhatsApp Business</option>
              <option value="instagram" ${item?.kanal === 'instagram' ? 'selected' : ''}>Sadece Instagram Business</option>
            </select>
          </div>
        </div>
        <div class="form-row-2">
          <div class="field">
            <label>Anahtar Kelimeler (virgülle)</label>
            <input id="mSssKw" type="text" value="${escapeHtml(item?.anahtar_kelimeler || '')}" placeholder="kargo, takip, gönderi" />
          </div>
          <div class="field">
            <label>Öncelik (1 - 10)</label>
            <input id="mSssOncelik" type="number" min="1" max="10" value="${item?.oncelik ?? 6}" />
          </div>
        </div>
        <label class="toggle-label">
          <input type="checkbox" id="mSssAktif" ${!item || item.aktif ? 'checked' : ''} />
          <span>Aktif (Otomatik yanıtlarda kullanılsın)</span>
        </label>
        <div class="form-actions end">
          <button type="button" class="btn btn-ghost btn-sm" id="modalCancelBtn">Vazgeç</button>
          <button type="submit" class="btn btn-primary btn-sm">${isEdit ? 'Güncelle' : 'sss_table Tablosuna Ekle'}</button>
        </div>
      </form>
      `
    );

    $('modalCancelBtn').addEventListener('click', closeModal);
    $('sssModalForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        soru: $('mSssSoru').value.trim(),
        cevap: $('mSssCevap').value.trim(),
        kategori: $('mSssKategori').value.trim() || 'Genel',
        kanal: $('mSssKanal').value,
        anahtar_kelimeler: $('mSssKw').value.trim(),
        oncelik: Number($('mSssOncelik').value) || 5,
        aktif: $('mSssAktif').checked ? 1 : 0
      };
      try {
        if (isEdit) {
          await api.put(`/api/sss/${item.id}`, payload);
          toast('sss_table kaydı güncellendi.');
        } else {
          await api.post('/api/sss', payload);
          toast('Yeni kayıt sss_table tablosuna eklendi.');
        }
        closeModal();
        await loadSss();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  function openBulkSssModal() {
    const sample = JSON.stringify(
      [
        {
          soru: 'Garanti süresi ne kadar?',
          cevap: 'Tüm ürünlerimiz 2 yıl resmi distribütör garantilidir.',
          kategori: 'Garanti',
          anahtar_kelimeler: 'garanti, servis, bozuk',
          kanal: 'all',
          oncelik: 7
        }
      ],
      null,
      2
    );
    openModal(
      'Toplu JSON ile sss_table Doldur',
      `
      <form id="bulkSssForm" class="stack-form">
        <div class="field">
          <label>JSON Dizi Formatı (soru, cevap, kategori, anahtar_kelimeler, kanal)</label>
          <textarea id="bulkSssTextarea" rows="11" class="mono-area">${escapeHtml(sample)}</textarea>
        </div>
        <div class="form-actions end">
          <button type="button" class="btn btn-ghost btn-sm" id="modalCancelBtn">Vazgeç</button>
          <button type="submit" class="btn btn-primary btn-sm">Toplu İçe Aktar</button>
        </div>
      </form>`
    );
    $('modalCancelBtn').addEventListener('click', closeModal);
    $('bulkSssForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const items = JSON.parse($('bulkSssTextarea').value);
        const res = await api.post('/api/sss/bulk', { items });
        toast(`${res.count} kayıt sss_table tablosuna eklendi.`);
        closeModal();
        await loadSss();
      } catch (err) {
        toast(`JSON hatası: ${err.message}`, 'error');
      }
    });
  }

  // ==================== 4. PDF UPLOAD & AUTO SSS ====================
  async function loadPdfs() {
    const data = await api.get('/api/pdfs');
    $('navPdfCount').textContent = data.documents.length;
    const container = $('pdfListContainer');
    if (!data.documents.length) {
      container.innerHTML = '<div class="empty-state">Henüz PDF yüklenmedi. Ürün kataloğu veya SSS dokümanınızı yukarıya sürükleyin.</div>';
      return;
    }

    container.innerHTML = data.documents
      .map(
        (d) => `
        <div class="pdf-item">
          <div style="min-width:0">
            <div style="font-weight:600; word-break:break-word">${escapeHtml(d.original_name)}</div>
            <div class="small muted">${d.page_count} sayfa · ${d.chunk_count} RAG parçası · ${formatBytes(d.file_size)}</div>
          </div>
          <div class="btn-group">
            <button class="btn btn-secondary btn-xs" data-pdf-extract="${d.id}">SSS Çıkar</button>
            <button class="btn btn-danger btn-xs" data-pdf-del="${d.id}">Sil</button>
          </div>
        </div>`
      )
      .join('');
  }

  async function handlePdfUpload(file) {
    if (!file) return;
    const progress = $('pdfUploadProgress');
    progress.classList.remove('hidden');
    progress.textContent = `⏳ "${file.name}" doğrulanıyor ve metin çıkarılıyor...`;

    const fd = new FormData();
    fd.append('pdf', file);

    try {
      const res = await api.upload('/api/pdfs/upload', fd);
      progress.textContent = `✓ ${res.message}`;
      toast(res.message);
      await loadPdfs();
      renderExtractedQa(res.document.id, res.document.original_name, res.suggestedQa || []);
    } catch (err) {
      progress.textContent = `✕ ${err.message}`;
      toast(err.message, 'error');
    } finally {
      $('pdfFileInput').value = '';
    }
  }

  function renderExtractedQa(pdfId, pdfName, qaList) {
    state.activePdfId = pdfId;
    state.extractedQa = qaList;
    $('pdfExtractSubtitle').textContent = `"${pdfName}" içinden ${qaList.length} adet soru-cevap adayı bulundu.`;
    $('pdfImportSelectedBtn').disabled = qaList.length === 0;

    const list = $('pdfQaPreviewList');
    if (!qaList.length) {
      list.innerHTML = '<div class="empty-state">Bu PDF dosyasından otomatik soru-cevap çıkarılamadı (metin içermeyen taranmış görsel olabilir).</div>';
      return;
    }

    list.innerHTML = qaList
      .map(
        (qa, idx) => `
        <div class="qa-candidate" data-qa-idx="${idx}">
          <div class="qa-candidate-head">
            <input type="checkbox" class="qa-check" checked />
            <input type="text" class="qa-soru" value="${escapeHtml(qa.soru)}" />
          </div>
          <textarea class="qa-cevap" rows="3">${escapeHtml(qa.cevap)}</textarea>
          <div class="form-row-2">
            <input type="text" class="qa-cat" value="${escapeHtml(qa.kategori)}" placeholder="Kategori" />
            <input type="text" class="qa-kw" value="${escapeHtml(qa.anahtar_kelimeler)}" placeholder="Anahtar kelimeler" />
          </div>
        </div>`
      )
      .join('');
  }

  // ==================== 5. PROMPT STUDIO ====================
  async function loadPrompts() {
    const data = await api.get('/api/prompts');
    state.prompts = data.prompts;
    const container = $('promptList');
    if (!data.prompts.length) {
      container.innerHTML = '<div class="empty-state">Prompt şablonu bulunamadı. Yeni bir şablon ekleyin.</div>';
      resetPromptEditor();
      return;
    }

    container.innerHTML = data.prompts
      .map(
        (p) => `
        <div class="prompt-item ${state.selectedPromptId === p.id ? 'selected' : ''}" data-prompt-id="${p.id}">
          <div style="width:100%; display:flex; justify-content:space-between; align-items:center">
            <strong>${escapeHtml(p.name)}</strong>
            <div style="display:flex; gap:5px">
              <span class="pill">${escapeHtml(p.role_type)}</span>
              ${p.is_active ? '<span class="pill pill-emerald">Aktif</span>' : ''}
            </div>
          </div>
          <div class="small muted">${escapeHtml(p.description || 'Açıklama yok')} · v${p.version}</div>
        </div>`
      )
      .join('');

    const target = data.prompts.find((p) => p.id === state.selectedPromptId) || data.prompts[0];
    selectPrompt(target);
  }

  function selectPrompt(p) {
    state.selectedPromptId = p.id;
    $('promptEditorTitle').textContent = `Düzenle: ${p.name}`;
    $('promptVersionBadge').textContent = `v${p.version}`;
    $('promptId').value = p.id;
    $('promptName').value = p.name;
    $('promptRoleType').value = p.role_type;
    $('promptDescription').value = p.description || '';
    $('promptContent').value = p.content;
    $('promptIsActive').checked = Boolean(p.is_active);
    $('promptDeleteBtn').classList.remove('hidden');

    document.querySelectorAll('.prompt-item').forEach((el) => {
      el.classList.toggle('selected', Number(el.dataset.promptId) === p.id);
    });
  }

  function resetPromptEditor() {
    state.selectedPromptId = null;
    $('promptEditorTitle').textContent = 'Yeni Prompt Şablonu';
    $('promptVersionBadge').textContent = 'Yeni';
    $('promptId').value = '';
    $('promptName').value = '';
    $('promptRoleType').value = 'system';
    $('promptDescription').value = '';
    $('promptContent').value = 'Sen {{company_name}} asistanısın.\n\n[SSS_TABLE]\n{{sss_context}}\n\n[PDF]\n{{pdf_context}}';
    $('promptIsActive').checked = true;
    $('promptDeleteBtn').classList.add('hidden');
  }

  // ==================== 6. AI SETTINGS ====================
  async function loadAiSettings() {
    const { settings } = await api.get('/api/ai/settings');
    $('aiCompanyName').value = settings.company_name || '';
    $('aiProvider').value = settings.provider || 'local_smart';
    $('aiModelName').value = settings.model_name || '';
    $('aiApiKey').value = '';
    $('aiBaseUrl').value = settings.base_url || '';
    $('aiTemperature').value = settings.temperature ?? 0.35;
    $('valTemp').textContent = Number(settings.temperature ?? 0.35).toFixed(2);
    $('aiTopP').value = settings.top_p ?? 0.9;
    $('valTopP').textContent = Number(settings.top_p ?? 0.9).toFixed(2);
    $('aiThreshold').value = settings.similarity_threshold ?? 0.26;
    $('valThreshold').textContent = Number(settings.similarity_threshold ?? 0.26).toFixed(2);
    $('aiMaxTokens').value = settings.max_tokens ?? 512;
    $('aiUseSss').checked = Boolean(settings.use_sss_table);
    $('aiUsePdf').checked = Boolean(settings.use_pdf_context);
    $('aiAutoReply').checked = Boolean(settings.auto_reply_enabled);
    $('aiFallbackMsg').value = settings.fallback_message || '';

    const keyPill = $('aiKeyStatus');
    if (settings.has_api_key) {
      keyPill.className = 'pill pill-emerald';
      keyPill.textContent = `Şifreli Kayıtlı: ${settings.api_key_masked}`;
    } else {
      keyPill.className = 'pill';
      keyPill.textContent = 'Anahtar tanımlı değil';
    }
  }

  // ==================== 7. CHANNELS & NGROK ====================
  async function loadChannels() {
    const data = await api.get('/api/channels');
    updateNgrokIndicator(data.ngrok);
    $('ngrokCmdCode').textContent = `ngrok http ${data.localPort}`;
    $('waWebhookUrl').textContent = data.webhooks.whatsapp;
    $('igWebhookUrl').textContent = data.webhooks.instagram;

    const wa = data.channels.find((c) => c.channel === 'whatsapp');
    const ig = data.channels.find((c) => c.channel === 'instagram');

    if (wa) {
      $('waEnabled').checked = Boolean(wa.is_enabled);
      $('waTestMode').checked = Boolean(wa.test_mode);
      $('waApiVersion').value = wa.api_version || 'v21.0';
      $('waPhoneNumberId').value = wa.phone_number_id || '';
      $('waBusinessAccountId').value = wa.business_account_id || '';
      $('waAccessToken').value = '';
      $('waVerifyToken').value = '';
      $('waAppSecret').value = '';
      $('waAccessTokenMask').textContent = wa.has_access_token ? `Kayıtlı (${wa.access_token_masked})` : 'Girilmedi';
      $('waVerifyTokenMask').textContent = wa.has_verify_token ? `Kayıtlı (${wa.verify_token_masked})` : 'Girilmedi';
      $('waAppSecretMask').textContent = wa.has_app_secret ? `Kayıtlı (${wa.app_secret_masked})` : 'Opsiyonel';
      $('waBadge').textContent = wa.test_mode ? 'Test Modu' : (wa.is_enabled ? 'Canlı Aktif' : 'Pasif');
    }

    if (ig) {
      $('igEnabled').checked = Boolean(ig.is_enabled);
      $('igTestMode').checked = Boolean(ig.test_mode);
      $('igApiVersion').value = ig.api_version || 'v21.0';
      $('igBusinessAccountId').value = ig.business_account_id || '';
      $('igPageId').value = ig.phone_number_id || '';
      $('igAccessToken').value = '';
      $('igVerifyToken').value = '';
      $('igAppSecret').value = '';
      $('igAccessTokenMask').textContent = ig.has_access_token ? `Kayıtlı (${ig.access_token_masked})` : 'Girilmedi';
      $('igVerifyTokenMask').textContent = ig.has_verify_token ? `Kayıtlı (${ig.verify_token_masked})` : 'Girilmedi';
      $('igAppSecretMask').textContent = ig.has_app_secret ? `Kayıtlı (${ig.app_secret_masked})` : 'Opsiyonel';
      $('igBadge').textContent = ig.test_mode ? 'Test Modu' : (ig.is_enabled ? 'Canlı Aktif' : 'Pasif');
    }
  }

  // ==================== 8. MESSAGE LOGS ====================
  async function loadMessages() {
    const ch = $('msgChannelFilter').value;
    const data = await api.get(`/api/messages?channel=${encodeURIComponent(ch)}&limit=150`);
    const tbody = $('msgLogsBody');
    if (!data.messages.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-state">Kayıtlı mesaj bulunamadı.</td></tr>';
      return;
    }
    tbody.innerHTML = data.messages
      .map(
        (m) => `
        <tr>
          <td>${channelBadge(m.channel)}<div class="small muted" style="margin-top:4px">${m.is_simulation ? 'Simülasyon' : 'Webhook'}</div></td>
          <td><strong>${escapeHtml(m.sender_name)}</strong><div class="small muted">${escapeHtml(m.sender_id)}</div></td>
          <td>
            <div style="margin-bottom:4px"><strong>Müşteri:</strong> ${escapeHtml(m.incoming_message)}</div>
            <div class="muted"><strong>Asistan:</strong> ${escapeHtml(m.bot_reply)}</div>
          </td>
          <td>
            <div>${m.matched_sss_id ? `<code>sss #${m.matched_sss_id}</code>` : '<span class="muted">Doğrudan/AI</span>'}</div>
            <div class="small muted">${Math.round((m.confidence_score || 0) * 100)}% · ${m.response_time_ms}ms</div>
          </td>
          <td><span class="pill ${m.status === 'replied' ? 'pill-emerald' : m.status === 'fallback' ? 'pill-amber' : 'pill-danger'}">${escapeHtml(m.status)}</span></td>
          <td class="small muted">${escapeHtml(m.created_at)}</td>
        </tr>`
      )
      .join('');
  }

  // ==================== 9. DATABASE STUDIO ====================
  async function loadDatabaseInfo() {
    const data = await api.get('/api/database/info');
    $('dbPathLabel').textContent = data.dbPath;
    $('dbSizeLabel').textContent = formatBytes(data.dbSizeBytes);
    $('dbSchemaCode').textContent = data.schemaPreview;

    $('dbTableCountsGrid').innerHTML = Object.entries(data.counts)
      .map(
        ([tbl, cnt]) => `
        <div class="db-count-tile">
          <div class="t-name">${escapeHtml(tbl)}</div>
          <div class="t-val">${cnt}</div>
        </div>`
      )
      .join('');
  }

  // ==================== 10. SECURITY & USERS ====================
  async function loadSecurityView() {
    const auditRes = await api.get('/api/audit-logs');
    $('auditLogsBody').innerHTML = auditRes.logs
      .map(
        (l) => `
        <tr>
          <td class="small muted">${escapeHtml(l.created_at)}</td>
          <td><strong>${escapeHtml(l.username)}</strong></td>
          <td><code>${escapeHtml(l.action)}</code></td>
          <td>${escapeHtml(l.entity_type)} ${l.entity_id ? `#${escapeHtml(l.entity_id)}` : ''}</td>
          <td class="small muted">${escapeHtml(l.details)}</td>
        </tr>`
      )
      .join('');

    const usersBox = $('usersListContainer');
    if (state.user.role !== 'admin') {
      $('newUserBtn').classList.add('hidden');
      usersBox.innerHTML = '<div class="empty-state">Kullanıcı yönetimi yalnızca <strong>Admin</strong> rolündeki hesaplara açıktır.</div>';
      return;
    }

    $('newUserBtn').classList.remove('hidden');
    const uRes = await api.get('/api/users');
    usersBox.innerHTML = uRes.users
      .map(
        (u) => `
        <div class="user-row">
          <div>
            <strong>${escapeHtml(u.full_name)}</strong> <span class="muted">(@${escapeHtml(u.username)})</span>
            <div class="small muted">${escapeHtml(u.email)} · Son giriş: ${escapeHtml(u.last_login_at || 'Yok')}</div>
          </div>
          <div class="btn-group" style="align-items:center">
            <span class="pill ${u.role === 'admin' ? 'pill-emerald' : ''}">${escapeHtml(u.role)}</span>
            <span class="pill ${u.is_active ? 'pill-emerald' : 'pill-danger'}">${u.is_active ? 'Aktif' : 'Pasif'}</span>
            ${u.id !== state.user.id ? `<button class="btn btn-danger btn-xs" data-user-del="${u.id}">Sil</button>` : ''}
          </div>
        </div>`
      )
      .join('');
  }

  function openNewUserModal() {
    openModal(
      'Yeni Kullanıcı Oluştur (RBAC)',
      `
      <form id="newUserForm" class="stack-form">
        <div class="form-row-2">
          <div class="field"><label>Ad Soyad</label><input id="nuFull" type="text" required /></div>
          <div class="field"><label>Kullanıcı Adı</label><input id="nuUser" type="text" required /></div>
        </div>
        <div class="form-row-2">
          <div class="field"><label>E-Posta</label><input id="nuEmail" type="email" required /></div>
          <div class="field">
            <label>Rol</label>
            <select id="nuRole">
              <option value="editor">Editor (SSS, PDF, Prompt)</option>
              <option value="viewer">Viewer (Salt Okunur)</option>
              <option value="admin">Admin (Tam Yetki)</option>
            </select>
          </div>
        </div>
        <div class="field"><label>Geçici Güçlü Şifre</label><input id="nuPwd" type="password" required minlength="8" placeholder="En az 8 karakter, büyük/küçük harf, rakam" /></div>
        <div class="form-actions end">
          <button type="button" class="btn btn-ghost btn-sm" id="modalCancelBtn">Vazgeç</button>
          <button type="submit" class="btn btn-primary btn-sm">Kullanıcıyı Oluştur</button>
        </div>
      </form>`
    );
    $('modalCancelBtn').addEventListener('click', closeModal);
    $('newUserForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api.post('/api/users', {
          full_name: $('nuFull').value.trim(),
          username: $('nuUser').value.trim(),
          email: $('nuEmail').value.trim(),
          role: $('nuRole').value,
          password: $('nuPwd').value
        });
        toast('Yeni kullanıcı oluşturuldu.');
        closeModal();
        await loadSecurityView();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  // ==================== THEME & GLOBAL EVENT BINDINGS ====================
  function initTheme() {
    const saved = localStorage.getItem('omni_theme') || 'dark';
    document.documentElement.setAttribute('data-theme', saved);
  }

  function bindGlobalEvents() {
    window.addEventListener('omni:unauthorized', () => showAuthScreen(false));

    // Ctrl+K kısayolu ile sss_table arama
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && state.user) {
        e.preventDefault();
        switchView('sss');
        setTimeout(() => $('sssSearchInput').focus(), 60);
      }
      if (e.key === 'Escape') closeModal();
    });

    // Tema geçişi
    $('themeToggleBtn').addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('omni_theme', next);
    });

    $('refreshCurrentBtn').addEventListener('click', () => loadViewData(state.currentView));
    $('modalCloseBtn').addEventListener('click', closeModal);
    $('modalOverlay').addEventListener('click', (e) => {
      if (e.target === $('modalOverlay')) closeModal();
    });

    // Auth forms
    $('fillDemoAdminBtn').addEventListener('click', () => {
      $('loginIdentifier').value = 'admin';
      $('loginPassword').value = 'Admin123!';
    });

    $('loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      $('authError').classList.add('hidden');
      try {
        const res = await api.post('/api/auth/login', {
          identifier: $('loginIdentifier').value.trim(),
          password: $('loginPassword').value
        });
        api.setToken(res.token);
        enterWorkspace(res.user);
        toast(`Hoş geldiniz, ${res.user.full_name}!`);
      } catch (err) {
        showAuthError(err.message);
      }
    });

    $('initialSetupForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      $('authError').classList.add('hidden');
      try {
        const res = await api.post('/api/auth/setup', {
          full_name: $('setupFullName').value.trim(),
          username: $('setupUsername').value.trim(),
          email: $('setupEmail').value.trim(),
          password: $('setupPassword').value
        });
        api.setToken(res.token);
        enterWorkspace(res.user);
        toast('İlk yönetici hesabı oluşturuldu!');
      } catch (err) {
        showAuthError(err.message);
      }
    });

    $('logoutBtn').addEventListener('click', () => {
      api.setToken('');
      state.user = null;
      showAuthScreen(false);
    });

    // Sidebar navigation & dashboard jump buttons
    $('sidebarNav').addEventListener('click', (e) => {
      const btn = e.target.closest('.nav-item');
      if (btn) switchView(btn.dataset.view);
    });

    document.body.addEventListener('click', (e) => {
      const jump = e.target.closest('[data-nav-jump]');
      if (jump) switchView(jump.dataset.navJump);

      const copyBtn = e.target.closest('.copy-btn');
      if (copyBtn) {
        const target = $(copyBtn.dataset.copyTarget);
        if (target && navigator.clipboard) {
          navigator.clipboard.writeText(target.textContent.trim());
          toast('Panoya kopyalandı!');
        }
      }
    });

    // Simulator events
    document.querySelectorAll('.sim-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        state.simChannel = tab.dataset.simChannel;
        document.querySelectorAll('.sim-tab').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        $('simChatFeed').className = `sim-chat-feed ${state.simChannel === 'whatsapp' ? 'wa' : 'ig'}`;
      });
    });

    document.querySelectorAll('[data-sim-sample]').forEach((chip) => {
      chip.addEventListener('click', () => sendSimulation(chip.dataset.simSample));
    });

    $('simForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const text = $('simMessageInput').value.trim();
      if (text) sendSimulation(text);
    });

    $('simClearChatBtn').addEventListener('click', () => {
      $('simChatFeed').innerHTML = '<div class="sim-welcome"><div class="sim-welcome-badge">Sohbet Temizlendi</div><p>Yeni bir test mesajı yazabilirsiniz.</p></div>';
    });

    // sss_table events
    let sssTimer = null;
    $('sssSearchInput').addEventListener('input', () => {
      clearTimeout(sssTimer);
      sssTimer = setTimeout(loadSss, 220);
    });
    $('sssCategoryFilter').addEventListener('change', loadSss);
    $('sssChannelFilter').addEventListener('change', loadSss);
    $('sssNewBtn').addEventListener('click', () => openSssModal(null));
    $('sssBulkModalBtn').addEventListener('click', openBulkSssModal);
    $('sssExportJsonBtn').addEventListener('click', () => api.downloadFile('/api/sss/export/json', 'sss_table.json'));
    $('sssExportCsvBtn').addEventListener('click', () => api.downloadFile('/api/sss/export/csv', 'sss_table.csv'));

    $('sssTableBody').addEventListener('click', async (e) => {
      const editBtn = e.target.closest('[data-sss-edit]');
      if (editBtn) {
        const item = state.sssItems.find((i) => i.id === Number(editBtn.dataset.sssEdit));
        if (item) openSssModal(item);
        return;
      }
      const delBtn = e.target.closest('[data-sss-del]');
      if (delBtn) {
        if (!confirm('Bu sss_table kaydını silmek istediğinize emin misiniz?')) return;
        try {
          await api.del(`/api/sss/${delBtn.dataset.sssDel}`);
          toast('Kayıt silindi.');
          await loadSss();
        } catch (err) {
          toast(err.message, 'error');
        }
      }
    });

    // PDF Upload & Extraction events
    const dz = $('pdfDropzone');
    $('pdfSelectBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      $('pdfFileInput').click();
    });
    dz.addEventListener('click', () => $('pdfFileInput').click());
    dz.addEventListener('dragover', (e) => {
      e.preventDefault();
      dz.classList.add('dragover');
    });
    dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
    dz.addEventListener('drop', (e) => {
      e.preventDefault();
      dz.classList.remove('dragover');
      const file = e.dataTransfer?.files?.[0];
      if (file) handlePdfUpload(file);
    });
    $('pdfFileInput').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) handlePdfUpload(file);
    });

    $('pdfListContainer').addEventListener('click', async (e) => {
      const extBtn = e.target.closest('[data-pdf-extract]');
      if (extBtn) {
        try {
          const detail = await api.get(`/api/pdfs/${extBtn.dataset.pdfExtract}`);
          renderExtractedQa(detail.document.id, detail.document.original_name, detail.suggestedQa);
        } catch (err) {
          toast(err.message, 'error');
        }
        return;
      }
      const delBtn = e.target.closest('[data-pdf-del]');
      if (delBtn) {
        if (!confirm('Bu PDF dokümanını ve RAG parçalarını silmek istiyor musunuz?')) return;
        try {
          await api.del(`/api/pdfs/${delBtn.dataset.pdfDel}`);
          toast('PDF dokümanı silindi.');
          await loadPdfs();
        } catch (err) {
          toast(err.message, 'error');
        }
      }
    });

    $('pdfImportSelectedBtn').addEventListener('click', async () => {
      if (!state.activePdfId) return;
      const cards = document.querySelectorAll('#pdfQaPreviewList .qa-candidate');
      const selected = [];
      cards.forEach((card) => {
        if (card.querySelector('.qa-check').checked) {
          selected.push({
            soru: card.querySelector('.qa-soru').value.trim(),
            cevap: card.querySelector('.qa-cevap').value.trim(),
            kategori: card.querySelector('.qa-cat').value.trim() || 'PDF Bilgi Tabanı',
            anahtar_kelimeler: card.querySelector('.qa-kw').value.trim(),
            kanal: 'all',
            oncelik: 6
          });
        }
      });
      if (!selected.length) return toast('En az bir aday seçmelisiniz.', 'warn');
      try {
        const res = await api.post(`/api/pdfs/${state.activePdfId}/import-sss`, { items: selected });
        toast(`${res.count} kayıt PDF'ten sss_table tablosuna eklendi!`);
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    // Prompt Studio events
    $('promptNewBtn').addEventListener('click', resetPromptEditor);
    $('promptList').addEventListener('click', (e) => {
      const card = e.target.closest('[data-prompt-id]');
      if (!card) return;
      const p = state.prompts.find((item) => item.id === Number(card.dataset.promptId));
      if (p) selectPrompt(p);
    });

    $('promptVarChips').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-var]');
      if (!btn) return;
      const area = $('promptContent');
      const start = area.selectionStart || area.value.length;
      area.value = area.value.slice(0, start) + btn.dataset.var + area.value.slice(area.selectionEnd || start);
      area.focus();
    });

    $('promptForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = $('promptId').value;
      const payload = {
        name: $('promptName').value.trim(),
        role_type: $('promptRoleType').value,
        description: $('promptDescription').value.trim(),
        content: $('promptContent').value,
        is_active: $('promptIsActive').checked ? 1 : 0
      };
      try {
        if (id) {
          const res = await api.put(`/api/prompts/${id}`, payload);
          state.selectedPromptId = res.prompt.id;
          toast('Prompt şablonu güncellendi.');
        } else {
          const res = await api.post('/api/prompts', payload);
          state.selectedPromptId = res.prompt.id;
          toast('Yeni prompt şablonu kaydedildi.');
        }
        await loadPrompts();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    $('promptDeleteBtn').addEventListener('click', async () => {
      const id = $('promptId').value;
      if (!id || !confirm('Bu prompt şablonunu silmek istiyor musunuz?')) return;
      try {
        await api.del(`/api/prompts/${id}`);
        state.selectedPromptId = null;
        toast('Prompt silindi.');
        await loadPrompts();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    $('promptPreviewBtn').addEventListener('click', async () => {
      try {
        const res = await api.post('/api/prompts/preview', { channel: 'whatsapp' });
        $('promptLivePreviewWrap').classList.remove('hidden');
        $('promptLivePreview').textContent = res.compiled;
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    // AI Settings events
    $('aiTemperature').addEventListener('input', (e) => ($('valTemp').textContent = Number(e.target.value).toFixed(2)));
    $('aiTopP').addEventListener('input', (e) => ($('valTopP').textContent = Number(e.target.value).toFixed(2)));
    $('aiThreshold').addEventListener('input', (e) => ($('valThreshold').textContent = Number(e.target.value).toFixed(2)));

    $('aiProvider').addEventListener('change', (e) => {
      const defaults = {
        local_smart: 'local-rag-v1',
        gemini: 'gemini-2.5-flash',
        openai: 'gpt-4o-mini',
        anthropic: 'claude-3-5-sonnet-latest',
        ollama: 'llama3.1',
        custom: 'custom-model'
      };
      $('aiModelName').value = defaults[e.target.value] || '';
    });

    $('aiSettingsForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api.put('/api/ai/settings', {
          company_name: $('aiCompanyName').value.trim(),
          provider: $('aiProvider').value,
          model_name: $('aiModelName').value.trim(),
          api_key: $('aiApiKey').value.trim(),
          base_url: $('aiBaseUrl').value.trim(),
          temperature: Number($('aiTemperature').value),
          top_p: Number($('aiTopP').value),
          similarity_threshold: Number($('aiThreshold').value),
          max_tokens: Number($('aiMaxTokens').value),
          use_sss_table: $('aiUseSss').checked,
          use_pdf_context: $('aiUsePdf').checked,
          auto_reply_enabled: $('aiAutoReply').checked,
          fallback_message: $('aiFallbackMsg').value.trim()
        });
        toast('AI ayarları AES-256-GCM şifreleme ile kaydedildi.');
        await loadAiSettings();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    $('aiTestBtn').addEventListener('click', async () => {
      $('aiTestResultBox').innerHTML = '⏳ Bağlantı ve sss_table yanıt testi çalışıyor...';
      try {
        const res = await api.post('/api/ai/test', {});
        $('aiTestResultBox').innerHTML = `
          <div style="text-align:left">
            <div style="margin-bottom:8px">
              <span class="pill ${res.ok ? 'pill-emerald' : 'pill-danger'}">${res.ok ? 'Bağlantı Başarılı' : 'Hata / Yerel Yedeğe Düştü'}</span>
              <span class="pill">${escapeHtml(res.provider)}</span>
              <span class="pill">${res.responseTimeMs} ms</span>
            </div>
            ${res.error ? `<div class="small" style="color:#f87171; margin-bottom:8px">Hata: ${escapeHtml(res.error)}</div>` : ''}
            <div class="code-box">${escapeHtml(res.reply)}</div>
          </div>`;
      } catch (err) {
        $('aiTestResultBox').innerHTML = `<div style="color:#f87171">${escapeHtml(err.message)}</div>`;
      }
    });

    // Channels & ngrok events
    $('detectNgrokBtn').addEventListener('click', async () => {
      await loadChannels();
      toast('ngrok tünel taraması tamamlandı.');
    });

    $('waChannelForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api.put('/api/channels/whatsapp', {
          is_enabled: $('waEnabled').checked,
          test_mode: $('waTestMode').checked,
          api_version: $('waApiVersion').value.trim(),
          phone_number_id: $('waPhoneNumberId').value.trim(),
          business_account_id: $('waBusinessAccountId').value.trim(),
          access_token: $('waAccessToken').value.trim(),
          verify_token: $('waVerifyToken').value.trim(),
          app_secret: $('waAppSecret').value.trim()
        });
        toast('WhatsApp Business ayarları güvenle kaydedildi.');
        await loadChannels();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    $('igChannelForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api.put('/api/channels/instagram', {
          is_enabled: $('igEnabled').checked,
          test_mode: $('igTestMode').checked,
          api_version: $('igApiVersion').value.trim(),
          business_account_id: $('igBusinessAccountId').value.trim(),
          phone_number_id: $('igPageId').value.trim(),
          access_token: $('igAccessToken').value.trim(),
          verify_token: $('igVerifyToken').value.trim(),
          app_secret: $('igAppSecret').value.trim()
        });
        toast('Instagram Business ayarları güvenle kaydedildi.');
        await loadChannels();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    // Messages
    $('msgChannelFilter').addEventListener('change', loadMessages);
    $('msgClearAllBtn').addEventListener('click', async () => {
      if (!confirm('Tüm mesaj loglarını kalıcı olarak silmek istiyor musunuz?')) return;
      try {
        await api.del('/api/messages');
        toast('Mesaj logları temizlendi.');
        await loadMessages();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    // Database Studio
    $('dbSeedDemoBtn').addEventListener('click', async () => {
      try {
        const res = await api.post('/api/database/seed-demo', {});
        toast(res.message);
        await loadDatabaseInfo();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    $('dbResetEmptyBtn').addEventListener('click', async () => {
      if (!confirm('Veritabanındaki tüm sss_table, PDF, prompt ve log kayıtları temizlenecek (kullanıcı hesapları korunur). Onaylıyor musunuz?')) return;
      try {
        const res = await api.post('/api/database/reset-empty', { keepUsers: true });
        toast(res.message, 'warn');
        await loadDatabaseInfo();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    $('dlBackupDbBtn').addEventListener('click', () => api.downloadFile('/api/database/backup', 'omniassist_backup.db'));
    $('dlEmptyDbBtn').addEventListener('click', () => api.downloadFile('/api/database/empty-template', 'omniassist_empty.db'));
    document.querySelectorAll('[data-dl-sql]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dialect = btn.dataset.dlSql;
        api.downloadFile(`/api/database/schema/${dialect}`, `schema_${dialect}.sql`);
      });
    });

    // Security & Users
    $('newUserBtn').addEventListener('click', openNewUserModal);
    $('usersListContainer').addEventListener('click', async (e) => {
      const delBtn = e.target.closest('[data-user-del]');
      if (!delBtn) return;
      if (!confirm('Bu kullanıcı hesabını silmek istiyor musunuz?')) return;
      try {
        await api.del(`/api/users/${delBtn.dataset.userDel}`);
        toast('Kullanıcı silindi.');
        await loadSecurityView();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    $('changePwdForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await api.post('/api/auth/change-password', {
          currentPassword: $('curPwd').value,
          newPassword: $('newPwd').value
        });
        toast(res.message);
        $('curPwd').value = '';
        $('newPwd').value = '';
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
