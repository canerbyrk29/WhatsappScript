-- ============================================================================
-- OmniAssist Desktop — PostgreSQL 14+ Üretim Veritabanı Şeması
-- Aktarmak için: psql -U postgres -d omniassist_db -f schema_postgres.sql
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
    id                    SERIAL PRIMARY KEY,
    username              VARCHAR(64)  NOT NULL UNIQUE,
    email                 VARCHAR(190) NOT NULL UNIQUE,
    full_name             VARCHAR(120) NOT NULL,
    password_hash         TEXT         NOT NULL,
    role                  VARCHAR(16)  NOT NULL DEFAULT 'editor' CHECK (role IN ('admin', 'editor', 'viewer')),
    is_active             BOOLEAN      NOT NULL DEFAULT TRUE,
    failed_login_attempts INTEGER      NOT NULL DEFAULT 0,
    locked_until          TIMESTAMPTZ  NULL,
    last_login_at         TIMESTAMPTZ  NULL,
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pdf_documents (
    id              SERIAL PRIMARY KEY,
    stored_filename VARCHAR(255) NOT NULL UNIQUE,
    original_name   VARCHAR(255) NOT NULL,
    file_size       BIGINT       NOT NULL DEFAULT 0,
    page_count      INTEGER      NOT NULL DEFAULT 0,
    extracted_text  TEXT         NOT NULL DEFAULT '',
    chunk_count     INTEGER      NOT NULL DEFAULT 0,
    sha256_hash     CHAR(64)     NOT NULL,
    status          VARCHAR(16)  NOT NULL DEFAULT 'ready' CHECK (status IN ('processing', 'ready', 'error')),
    uploaded_by     INTEGER      NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pdf_chunks (
    id          SERIAL PRIMARY KEY,
    pdf_id      INTEGER     NOT NULL REFERENCES pdf_documents(id) ON DELETE CASCADE,
    chunk_index INTEGER     NOT NULL,
    content     TEXT        NOT NULL,
    char_count  INTEGER     NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sss_table (
    id                SERIAL PRIMARY KEY,
    soru              TEXT         NOT NULL,
    cevap             TEXT         NOT NULL,
    kategori          VARCHAR(100) NOT NULL DEFAULT 'Genel',
    anahtar_kelimeler TEXT         NOT NULL DEFAULT '',
    kanal             VARCHAR(16)  NOT NULL DEFAULT 'all' CHECK (kanal IN ('all', 'whatsapp', 'instagram')),
    oncelik           SMALLINT     NOT NULL DEFAULT 1 CHECK (oncelik BETWEEN 1 AND 10),
    kaynak_pdf_id     INTEGER      NULL REFERENCES pdf_documents(id) ON DELETE SET NULL,
    aktif             BOOLEAN      NOT NULL DEFAULT TRUE,
    kullanim_sayisi   INTEGER      NOT NULL DEFAULT 0,
    created_by        INTEGER      NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS prompts (
    id             SERIAL PRIMARY KEY,
    name           VARCHAR(120) NOT NULL,
    role_type      VARCHAR(16)  NOT NULL CHECK (role_type IN ('system', 'whatsapp', 'instagram', 'fallback')),
    description    VARCHAR(255) NOT NULL DEFAULT '',
    content        TEXT         NOT NULL,
    variables_json JSONB        NOT NULL DEFAULT '["company_name","channel","sss_context","pdf_context","customer_name","current_date"]'::jsonb,
    is_active      BOOLEAN      NOT NULL DEFAULT TRUE,
    version        INTEGER      NOT NULL DEFAULT 1,
    updated_by     INTEGER      NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_settings (
    id                   SMALLINT PRIMARY KEY CHECK (id = 1),
    company_name         VARCHAR(150) NOT NULL DEFAULT 'OmniAssist Demo Mağaza',
    provider             VARCHAR(24)  NOT NULL DEFAULT 'local_smart',
    model_name           VARCHAR(120) NOT NULL DEFAULT 'local-rag-v1',
    api_key_encrypted    TEXT         NOT NULL DEFAULT '',
    base_url             VARCHAR(255) NOT NULL DEFAULT '',
    temperature          REAL         NOT NULL DEFAULT 0.35,
    max_tokens           INTEGER      NOT NULL DEFAULT 512,
    top_p                REAL         NOT NULL DEFAULT 0.9,
    similarity_threshold REAL         NOT NULL DEFAULT 0.28,
    use_sss_table        BOOLEAN      NOT NULL DEFAULT TRUE,
    use_pdf_context      BOOLEAN      NOT NULL DEFAULT TRUE,
    fallback_message     TEXT         NOT NULL DEFAULT '',
    auto_reply_enabled   BOOLEAN      NOT NULL DEFAULT TRUE,
    updated_by           INTEGER      NULL REFERENCES users(id) ON DELETE SET NULL,
    updated_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS channel_configs (
    id                      SERIAL PRIMARY KEY,
    channel                 VARCHAR(16)  NOT NULL UNIQUE CHECK (channel IN ('whatsapp', 'instagram')),
    is_enabled              BOOLEAN      NOT NULL DEFAULT FALSE,
    api_version             VARCHAR(16)  NOT NULL DEFAULT 'v21.0',
    phone_number_id         VARCHAR(120) NOT NULL DEFAULT '',
    business_account_id     VARCHAR(120) NOT NULL DEFAULT '',
    access_token_encrypted  TEXT         NOT NULL DEFAULT '',
    verify_token_encrypted  TEXT         NOT NULL DEFAULT '',
    app_secret_encrypted    TEXT         NOT NULL DEFAULT '',
    webhook_path            VARCHAR(120) NOT NULL,
    test_mode               BOOLEAN      NOT NULL DEFAULT TRUE,
    updated_by              INTEGER      NULL REFERENCES users(id) ON DELETE SET NULL,
    updated_at              TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS message_logs (
    id               BIGSERIAL PRIMARY KEY,
    channel          VARCHAR(16)  NOT NULL CHECK (channel IN ('whatsapp', 'instagram')),
    sender_id        VARCHAR(128) NOT NULL,
    sender_name      VARCHAR(128) NOT NULL DEFAULT 'Müşteri',
    incoming_message TEXT         NOT NULL,
    bot_reply        TEXT         NOT NULL DEFAULT '',
    matched_sss_id   INTEGER      NULL REFERENCES sss_table(id) ON DELETE SET NULL,
    matched_pdf_id   INTEGER      NULL REFERENCES pdf_documents(id) ON DELETE SET NULL,
    ai_provider      VARCHAR(40)  NOT NULL DEFAULT 'local_smart',
    confidence_score REAL         NOT NULL DEFAULT 0.0,
    response_time_ms INTEGER      NOT NULL DEFAULT 0,
    is_simulation    BOOLEAN      NOT NULL DEFAULT FALSE,
    status           VARCHAR(16)  NOT NULL DEFAULT 'replied',
    error_detail     TEXT         NOT NULL DEFAULT '',
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id          BIGSERIAL PRIMARY KEY,
    user_id     INTEGER      NULL REFERENCES users(id) ON DELETE SET NULL,
    username    VARCHAR(64)  NOT NULL DEFAULT 'system',
    action      VARCHAR(100) NOT NULL,
    entity_type VARCHAR(60)  NOT NULL DEFAULT 'system',
    entity_id   VARCHAR(64)  NOT NULL DEFAULT '',
    details     TEXT         NOT NULL DEFAULT '',
    ip_address  VARCHAR(64)  NOT NULL DEFAULT '127.0.0.1',
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pg_sss_kanal_aktif ON sss_table (kanal, aktif);
CREATE INDEX IF NOT EXISTS idx_pg_pdf_chunks_pdf_id ON pdf_chunks (pdf_id);
CREATE INDEX IF NOT EXISTS idx_pg_message_logs_created ON message_logs (channel, created_at DESC);
