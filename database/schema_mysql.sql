-- ============================================================================
-- OmniAssist Desktop — MySQL 8.0+ Üretim Veritabanı Şeması
-- Mevcut bir MySQL sunucusuna aktarmak için: mysql -u root -p < schema_mysql.sql
-- ============================================================================

CREATE DATABASE IF NOT EXISTS omniassist_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_turkish_ci;

USE omniassist_db;

CREATE TABLE IF NOT EXISTS users (
    id                    INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    username              VARCHAR(64)  NOT NULL UNIQUE,
    email                 VARCHAR(190) NOT NULL UNIQUE,
    full_name             VARCHAR(120) NOT NULL,
    password_hash         VARCHAR(255) NOT NULL,
    role                  ENUM('admin', 'editor', 'viewer') NOT NULL DEFAULT 'editor',
    is_active             TINYINT(1)   NOT NULL DEFAULT 1,
    failed_login_attempts INT          NOT NULL DEFAULT 0,
    locked_until          DATETIME     NULL,
    last_login_at         DATETIME     NULL,
    created_at            DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at            DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS pdf_documents (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    stored_filename VARCHAR(255) NOT NULL UNIQUE,
    original_name   VARCHAR(255) NOT NULL,
    file_size       BIGINT       NOT NULL DEFAULT 0,
    page_count      INT          NOT NULL DEFAULT 0,
    extracted_text  LONGTEXT     NOT NULL,
    chunk_count     INT          NOT NULL DEFAULT 0,
    sha256_hash     CHAR(64)     NOT NULL,
    status          ENUM('processing', 'ready', 'error') NOT NULL DEFAULT 'ready',
    uploaded_by     INT UNSIGNED NULL,
    created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_pdf_user FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS pdf_chunks (
    id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    pdf_id      INT UNSIGNED NOT NULL,
    chunk_index INT          NOT NULL,
    content     TEXT         NOT NULL,
    char_count  INT          NOT NULL DEFAULT 0,
    created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_pdf_chunks_pdf_id (pdf_id),
    CONSTRAINT fk_chunk_pdf FOREIGN KEY (pdf_id) REFERENCES pdf_documents(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sss_table (
    id                INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    soru              TEXT         NOT NULL,
    cevap             TEXT         NOT NULL,
    kategori          VARCHAR(100) NOT NULL DEFAULT 'Genel',
    anahtar_kelimeler TEXT         NOT NULL,
    kanal             ENUM('all', 'whatsapp', 'instagram') NOT NULL DEFAULT 'all',
    oncelik           TINYINT      NOT NULL DEFAULT 1,
    kaynak_pdf_id     INT UNSIGNED NULL,
    aktif             TINYINT(1)   NOT NULL DEFAULT 1,
    kullanim_sayisi   INT UNSIGNED NOT NULL DEFAULT 0,
    created_by        INT UNSIGNED NULL,
    created_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_sss_kanal_aktif (kanal, aktif),
    INDEX idx_sss_kategori (kategori),
    FULLTEXT INDEX ft_sss_search (soru, cevap, anahtar_kelimeler),
    CONSTRAINT fk_sss_pdf FOREIGN KEY (kaynak_pdf_id) REFERENCES pdf_documents(id) ON DELETE SET NULL,
    CONSTRAINT fk_sss_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS prompts (
    id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name           VARCHAR(120) NOT NULL,
    role_type      ENUM('system', 'whatsapp', 'instagram', 'fallback') NOT NULL,
    description    VARCHAR(255) NOT NULL DEFAULT '',
    content        LONGTEXT     NOT NULL,
    variables_json JSON         NOT NULL,
    is_active      TINYINT(1)   NOT NULL DEFAULT 1,
    version        INT          NOT NULL DEFAULT 1,
    updated_by     INT UNSIGNED NULL,
    created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_prompt_user FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS ai_settings (
    id                   TINYINT PRIMARY KEY,
    company_name         VARCHAR(150) NOT NULL DEFAULT 'OmniAssist Demo Mağaza',
    provider             ENUM('local_smart', 'gemini', 'openai', 'anthropic', 'ollama', 'custom') NOT NULL DEFAULT 'local_smart',
    model_name           VARCHAR(120) NOT NULL DEFAULT 'local-rag-v1',
    api_key_encrypted    TEXT         NOT NULL,
    base_url             VARCHAR(255) NOT NULL DEFAULT '',
    temperature          DECIMAL(3,2) NOT NULL DEFAULT 0.35,
    max_tokens           INT          NOT NULL DEFAULT 512,
    top_p                DECIMAL(3,2) NOT NULL DEFAULT 0.90,
    similarity_threshold DECIMAL(3,2) NOT NULL DEFAULT 0.28,
    use_sss_table        TINYINT(1)   NOT NULL DEFAULT 1,
    use_pdf_context      TINYINT(1)   NOT NULL DEFAULT 1,
    fallback_message     TEXT         NOT NULL,
    auto_reply_enabled   TINYINT(1)   NOT NULL DEFAULT 1,
    updated_by           INT UNSIGNED NULL,
    updated_at           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS channel_configs (
    id                      INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    channel                 ENUM('whatsapp', 'instagram') NOT NULL UNIQUE,
    is_enabled              TINYINT(1)   NOT NULL DEFAULT 0,
    api_version             VARCHAR(16)  NOT NULL DEFAULT 'v21.0',
    phone_number_id         VARCHAR(120) NOT NULL DEFAULT '',
    business_account_id     VARCHAR(120) NOT NULL DEFAULT '',
    access_token_encrypted  TEXT         NOT NULL,
    verify_token_encrypted  TEXT         NOT NULL,
    app_secret_encrypted    TEXT         NOT NULL,
    webhook_path            VARCHAR(120) NOT NULL,
    test_mode               TINYINT(1)   NOT NULL DEFAULT 1,
    updated_by              INT UNSIGNED NULL,
    updated_at              DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS message_logs (
    id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    channel          ENUM('whatsapp', 'instagram') NOT NULL,
    sender_id        VARCHAR(128) NOT NULL,
    sender_name      VARCHAR(128) NOT NULL DEFAULT 'Müşteri',
    incoming_message TEXT         NOT NULL,
    bot_reply        TEXT         NOT NULL,
    matched_sss_id   INT UNSIGNED NULL,
    matched_pdf_id   INT UNSIGNED NULL,
    ai_provider      VARCHAR(40)  NOT NULL DEFAULT 'local_smart',
    confidence_score DECIMAL(5,4) NOT NULL DEFAULT 0.0000,
    response_time_ms INT          NOT NULL DEFAULT 0,
    is_simulation    TINYINT(1)   NOT NULL DEFAULT 0,
    status           ENUM('received', 'replied', 'fallback', 'error', 'skipped') NOT NULL DEFAULT 'replied',
    error_detail     TEXT         NOT NULL,
    created_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_msg_channel_created (channel, created_at DESC)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS audit_logs (
    id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id     INT UNSIGNED NULL,
    username    VARCHAR(64)  NOT NULL DEFAULT 'system',
    action      VARCHAR(100) NOT NULL,
    entity_type VARCHAR(60)  NOT NULL DEFAULT 'system',
    entity_id   VARCHAR(64)  NOT NULL DEFAULT '',
    details     TEXT         NOT NULL,
    ip_address  VARCHAR(64)  NOT NULL DEFAULT '127.0.0.1',
    created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_audit_created (created_at DESC)
) ENGINE=InnoDB;
