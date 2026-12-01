const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');
const config = require('./env');
const { hashPassword } = require('./crypto');

class DatabaseManager {
  constructor() {
    this.SQL = null;
    this.db = null;
    this.dbPath = config.dbPath;
    this.initialized = false;
  }

  async init(customDbPath = null, options = {}) {
    if (!this.SQL) {
      this.SQL = await initSqlJs();
    }
    if (customDbPath) {
      this.dbPath = path.resolve(customDbPath);
    }

    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    fs.mkdirSync(config.uploadsDir, { recursive: true });

    const fileExists = fs.existsSync(this.dbPath);
    if (fileExists && !options.forceNew) {
      const buffer = fs.readFileSync(this.dbPath);
      this.db = new this.SQL.Database(buffer);
    } else {
      this.db = new this.SQL.Database();
    }

    this.db.run('PRAGMA foreign_keys = ON;');
    this.applySchema();

    const shouldSeed =
      options.seedDemo !== undefined
        ? options.seedDemo
        : !fileExists && config.seedDemoOnFirstRun;

    if (shouldSeed) {
      this.seedDemoData();
      this.ensureDefaultDemoUsers();
    } else {
      this.ensureBaseConfigRows();
    }

    this.persist();
    this.initialized = true;
    return this;
  }

  applySchema() {
    const schemaSql = fs.readFileSync(config.schemaPath, 'utf8');
    this.db.exec(schemaSql);
  }

  ensureBaseConfigRows() {
    this.run(
      `INSERT OR IGNORE INTO ai_settings (id, company_name, provider, model_name)
       VALUES (1, 'Şirketim', 'local_smart', 'local-rag-v1')`
    );
    this.run(
      `INSERT OR IGNORE INTO channel_configs (channel, is_enabled, api_version, webhook_path, test_mode)
       VALUES ('whatsapp', 0, 'v21.0', '/webhooks/whatsapp', 1)`
    );
    this.run(
      `INSERT OR IGNORE INTO channel_configs (channel, is_enabled, api_version, webhook_path, test_mode)
       VALUES ('instagram', 0, 'v21.0', '/webhooks/instagram', 1)`
    );
  }

  seedDemoData() {
    const seedSql = fs.readFileSync(config.seedDemoPath, 'utf8');
    this.db.exec(seedSql);
    this.persist();
  }

  ensureDefaultDemoUsers() {
    const countRow = this.get('SELECT COUNT(*) AS cnt FROM users');
    if (countRow && countRow.cnt > 0) return;

    const adminHash = hashPassword('Admin123!');
    const editorHash = hashPassword('Editor123!');

    this.run(
      `INSERT INTO users (username, email, full_name, password_hash, role, is_active)
       VALUES (?, ?, ?, ?, ?, 1)`,
      ['admin', 'admin@omniassist.local', 'Sistem Yöneticisi', adminHash, 'admin']
    );
    this.run(
      `INSERT INTO users (username, email, full_name, password_hash, role, is_active)
       VALUES (?, ?, ?, ?, ?, 1)`,
      ['editor', 'editor@omniassist.local', 'İçerik Editörü', editorHash, 'editor']
    );
    this.persist();
  }

  all(sql, params = []) {
    const stmt = this.db.prepare(sql);
    try {
      stmt.bind(params);
      const rows = [];
      while (stmt.step()) {
        rows.push(stmt.getAsObject());
      }
      return rows;
    } finally {
      stmt.free();
    }
  }

  get(sql, params = []) {
    const rows = this.all(sql, params);
    return rows.length > 0 ? rows[0] : null;
  }

  run(sql, params = []) {
    const stmt = this.db.prepare(sql);
    try {
      stmt.bind(params);
      stmt.step();
    } finally {
      stmt.free();
    }
    const changesRow = this.get('SELECT changes() AS changes, last_insert_rowid() AS lastId');
    return {
      changes: changesRow ? Number(changesRow.changes) : 0,
      lastInsertRowid: changesRow ? Number(changesRow.lastId) : 0
    };
  }

  persist() {
    if (!this.db) return;
    const data = Buffer.from(this.db.export());
    const tmpPath = `${this.dbPath}.tmp`;
    fs.writeFileSync(tmpPath, data);
    fs.renameSync(tmpPath, this.dbPath);
  }

  exportBuffer() {
    return Buffer.from(this.db.export());
  }

  /**
   * Veritabanını tamamen boş şema haline sıfırlar (isteğe bağlı olarak mevcut kullanıcıyı korur).
   */
  resetToEmpty(options = { keepUsers: true }) {
    const preservedUsers = options.keepUsers ? this.all('SELECT * FROM users') : [];

    this.db.close();
    this.db = new this.SQL.Database();
    this.db.run('PRAGMA foreign_keys = ON;');
    this.applySchema();
    this.ensureBaseConfigRows();

    if (options.keepUsers && preservedUsers.length > 0) {
      for (const u of preservedUsers) {
        this.run(
          `INSERT INTO users (id, username, email, full_name, password_hash, role, is_active, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [u.id, u.username, u.email, u.full_name, u.password_hash, u.role, u.is_active, u.created_at, u.updated_at]
        );
      }
    }

    this.persist();
  }

  /**
   * GitHub dağıtımı için %100 boş, sadece şemalı (sss_table dahil) temiz SQLite dosyası üretir.
   */
  async buildEmptyDatabaseFile(targetPath = config.emptyDbPath) {
    if (!this.SQL) {
      this.SQL = await initSqlJs();
    }
    const cleanDb = new this.SQL.Database();
    cleanDb.run('PRAGMA foreign_keys = ON;');
    const schemaSql = fs.readFileSync(config.schemaPath, 'utf8');
    cleanDb.exec(schemaSql);
    cleanDb.run(
      `INSERT OR IGNORE INTO ai_settings (id, company_name, provider, model_name)
       VALUES (1, 'Şirketim', 'local_smart', 'local-rag-v1')`
    );
    cleanDb.run(
      `INSERT OR IGNORE INTO channel_configs (channel, is_enabled, api_version, webhook_path, test_mode)
       VALUES ('whatsapp', 0, 'v21.0', '/webhooks/whatsapp', 1)`
    );
    cleanDb.run(
      `INSERT OR IGNORE INTO channel_configs (channel, is_enabled, api_version, webhook_path, test_mode)
       VALUES ('instagram', 0, 'v21.0', '/webhooks/instagram', 1)`
    );

    const data = Buffer.from(cleanDb.export());
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, data);
    cleanDb.close();
    return targetPath;
  }

  getTableCounts() {
    const tables = [
      'users',
      'sss_table',
      'pdf_documents',
      'pdf_chunks',
      'prompts',
      'ai_settings',
      'channel_configs',
      'message_logs',
      'audit_logs'
    ];
    const counts = {};
    for (const t of tables) {
      const row = this.get(`SELECT COUNT(*) AS cnt FROM ${t}`);
      counts[t] = row ? Number(row.cnt) : 0;
    }
    return counts;
  }
}

const dbManager = new DatabaseManager();
module.exports = dbManager;
