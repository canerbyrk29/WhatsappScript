-- ============================================================================
-- OmniAssist Desktop — SQLite Veritabanı Şeması (v1.0)
-- WhatsApp Business & Instagram Business Otomasyon ve sss_table Bilgi Tabanı
-- ============================================================================

PRAGMA foreign_keys = ON;

-- 1. Kullanıcılar & Yetkilendirme (RBAC + Brute-Force Koruması)
CREATE TABLE IF NOT EXISTS users (
    id                    INTEGER PRIMARY KEY AUTOINCREMENT,
    username              TEXT    NOT NULL UNIQUE COLLATE NOCASE,
    email                 TEXT    NOT NULL UNIQUE COLLATE NOCASE,
    full_name             TEXT    NOT NULL,
    password_hash         TEXT    NOT NULL,
    role                  TEXT    NOT NULL DEFAULT 'editor' CHECK (role IN ('admin', 'editor', 'viewer')),
    is_active             INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    failed_login_attempts INTEGER NOT NULL DEFAULT 0,
    locked_until          TEXT    DEFAULT NULL,
    last_login_at         TEXT    DEFAULT NULL,
    created_at            TEXT    NOT NULL DEFAULT (datetime('now')),
    updated_at            TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- 2. PDF Bilgi Dokümanları
CREATE TABLE IF NOT EXISTS pdf_documents (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    stored_filename TEXT    NOT NULL UNIQUE,
    original_name   TEXT    NOT NULL,
    file_size       INTEGER NOT NULL DEFAULT 0,
    page_count      INTEGER NOT NULL DEFAULT 0,
    extracted_text  TEXT    NOT NULL DEFAULT '',
    chunk_count     INTEGER NOT NULL DEFAULT 0,
    sha256_hash     TEXT    NOT NULL,
    status          TEXT    NOT NULL DEFAULT 'ready' CHECK (status IN ('processing', 'ready', 'error')),
    uploaded_by     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- 3. PDF Metin Parçaları (RAG Bağlamı için)
CREATE TABLE IF NOT EXISTS pdf_chunks (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    pdf_id      INTEGER NOT NULL REFERENCES pdf_documents(id) ON DELETE CASCADE,
    chunk_index INTEGER NOT NULL,
    content     TEXT    NOT NULL,
    char_count  INTEGER NOT NULL DEFAULT 0,
    created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- 4. SSS Bilgi Tabanı Tablosu (sss_table) — WhatsApp & Instagram Ana Kaynağı
CREATE TABLE IF NOT EXISTS sss_table (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    soru              TEXT    NOT NULL,
    cevap             TEXT    NOT NULL,
    kategori          TEXT    NOT NULL DEFAULT 'Genel',
    anahtar_kelimeler TEXT    NOT NULL DEFAULT '',
    kanal             TEXT    NOT NULL DEFAULT 'all' CHECK (kanal IN ('all', 'whatsapp', 'instagram')),
    oncelik           INTEGER NOT NULL DEFAULT 1 CHECK (oncelik BETWEEN 1 AND 10),
    kaynak_pdf_id     INTEGER DEFAULT NULL REFERENCES pdf_documents(id) ON DELETE SET NULL,
    aktif             INTEGER NOT NULL DEFAULT 1 CHECK (aktif IN (0, 1)),
    kullanim_sayisi   INTEGER NOT NULL DEFAULT 0,
    created_by        INTEGER DEFAULT NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at        TEXT    NOT NULL DEFAULT (datetime('now')),
    updated_at        TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- 5. Prompt Şablonları (Sistem, WhatsApp, Instagram, Fallback)
CREATE TABLE IF NOT EXISTS prompts (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    name           TEXT    NOT NULL,
    role_type      TEXT    NOT NULL CHECK (role_type IN ('system', 'whatsapp', 'instagram', 'fallback')),
    description    TEXT    NOT NULL DEFAULT '',
    content        TEXT    NOT NULL,
    variables_json TEXT    NOT NULL DEFAULT '["company_name","channel","sss_context","pdf_context","customer_name","current_date"]',
    is_active      INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    version        INTEGER NOT NULL DEFAULT 1,
    updated_by     INTEGER DEFAULT NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at     TEXT    NOT NULL DEFAULT (datetime('now')),
    updated_at     TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- 6. Yapay Zeka Motor Ayarları (API Anahtarları AES-256-GCM ile şifreli saklanır)
CREATE TABLE IF NOT EXISTS ai_settings (
    id                   INTEGER PRIMARY KEY CHECK (id = 1),
    company_name         TEXT    NOT NULL DEFAULT 'OmniAssist Demo Mağaza',
    provider             TEXT    NOT NULL DEFAULT 'local_smart' CHECK (provider IN ('local_smart', 'gemini', 'openai', 'anthropic', 'ollama', 'custom')),
    model_name           TEXT    NOT NULL DEFAULT 'local-rag-v1',
    api_key_encrypted    TEXT    NOT NULL DEFAULT '',
    base_url             TEXT    NOT NULL DEFAULT '',
    temperature          REAL    NOT NULL DEFAULT 0.35,
    max_tokens           INTEGER NOT NULL DEFAULT 512,
    top_p                REAL    NOT NULL DEFAULT 0.9,
    similarity_threshold REAL    NOT NULL DEFAULT 0.28,
    use_sss_table        INTEGER NOT NULL DEFAULT 1 CHECK (use_sss_table IN (0, 1)),
    use_pdf_context      INTEGER NOT NULL DEFAULT 1 CHECK (use_pdf_context IN (0, 1)),
    fallback_message     TEXT    NOT NULL DEFAULT 'Merhaba! Sorunuzla ilgili en doğru bilgiyi verebilmek için sizi müşteri temsilcimize aktarıyorum. En kısa sürede dönüş yapılacaktır.',
    auto_reply_enabled   INTEGER NOT NULL DEFAULT 1 CHECK (auto_reply_enabled IN (0, 1)),
    updated_by           INTEGER DEFAULT NULL REFERENCES users(id) ON DELETE SET NULL,
    updated_at           TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- 7. Kanal Konfigürasyonları (WhatsApp Business & Instagram Business)
CREATE TABLE IF NOT EXISTS channel_configs (
    id                      INTEGER PRIMARY KEY AUTOINCREMENT,
    channel                 TEXT    NOT NULL UNIQUE CHECK (channel IN ('whatsapp', 'instagram')),
    is_enabled              INTEGER NOT NULL DEFAULT 0 CHECK (is_enabled IN (0, 1)),
    api_version             TEXT    NOT NULL DEFAULT 'v21.0',
    phone_number_id         TEXT    NOT NULL DEFAULT '',
    business_account_id     TEXT    NOT NULL DEFAULT '',
    access_token_encrypted  TEXT    NOT NULL DEFAULT '',
    verify_token_encrypted  TEXT    NOT NULL DEFAULT '',
    app_secret_encrypted    TEXT    NOT NULL DEFAULT '',
    webhook_path            TEXT    NOT NULL,
    test_mode               INTEGER NOT NULL DEFAULT 1 CHECK (test_mode IN (0, 1)),
    updated_by              INTEGER DEFAULT NULL REFERENCES users(id) ON DELETE SET NULL,
    updated_at              TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- 8. Mesaj ve Simülasyon Logları
CREATE TABLE IF NOT EXISTS message_logs (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    channel          TEXT    NOT NULL CHECK (channel IN ('whatsapp', 'instagram')),
    sender_id        TEXT    NOT NULL,
    sender_name      TEXT    NOT NULL DEFAULT 'Müşteri',
    incoming_message TEXT    NOT NULL,
    bot_reply        TEXT    NOT NULL DEFAULT '',
    matched_sss_id   INTEGER DEFAULT NULL REFERENCES sss_table(id) ON DELETE SET NULL,
    matched_pdf_id   INTEGER DEFAULT NULL REFERENCES pdf_documents(id) ON DELETE SET NULL,
    ai_provider      TEXT    NOT NULL DEFAULT 'local_smart',
    confidence_score REAL    NOT NULL DEFAULT 0.0,
    response_time_ms INTEGER NOT NULL DEFAULT 0,
    is_simulation    INTEGER NOT NULL DEFAULT 0 CHECK (is_simulation IN (0, 1)),
    status           TEXT    NOT NULL DEFAULT 'replied' CHECK (status IN ('received', 'replied', 'fallback', 'error', 'skipped')),
    error_detail     TEXT    NOT NULL DEFAULT '',
    created_at       TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- 9. Güvenlik Denetim Kayıtları (Audit Logs)
CREATE TABLE IF NOT EXISTS audit_logs (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER DEFAULT NULL REFERENCES users(id) ON DELETE SET NULL,
    username    TEXT    NOT NULL DEFAULT 'system',
    action      TEXT    NOT NULL,
    entity_type TEXT    NOT NULL DEFAULT 'system',
    entity_id   TEXT    NOT NULL DEFAULT '',
    details     TEXT    NOT NULL DEFAULT '',
    ip_address  TEXT    NOT NULL DEFAULT '127.0.0.1',
    created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Performans İndeksleri
CREATE INDEX IF NOT EXISTS idx_sss_kanal_aktif ON sss_table (kanal, aktif);
CREATE INDEX IF NOT EXISTS idx_sss_kategori ON sss_table (kategori);
CREATE INDEX IF NOT EXISTS idx_pdf_chunks_pdf_id ON pdf_chunks (pdf_id);
CREATE INDEX IF NOT EXISTS idx_message_logs_channel_created ON message_logs (channel, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs (created_at DESC);
