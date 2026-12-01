const path = require('path');
const crypto = require('crypto');
const dotenv = require('dotenv');

const ROOT_DIR = path.resolve(__dirname, '..', '..');
dotenv.config({ path: path.join(ROOT_DIR, '.env') });

// Yerel kurulumda .env yoksa kararlı ama uyarı veren varsayılan anahtarlar (yalnızca dev/prototip için)
const DEFAULT_DEV_ENC_KEY = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';
const DEFAULT_DEV_JWT_KEY = 'omniassist-local-dev-jwt-secret-change-in-production';

const rawEncKey = process.env.APP_ENCRYPTION_KEY || DEFAULT_DEV_ENC_KEY;
const encryptionKeyBuffer = crypto
  .createHash('sha256')
  .update(String(rawEncKey))
  .digest();

const config = {
  rootDir: ROOT_DIR,
  port: Number(process.env.PORT || 3456),
  host: process.env.HOST || '127.0.0.1',
  nodeEnv: process.env.NODE_ENV || 'development',
  dbPath: path.resolve(ROOT_DIR, process.env.DB_PATH || './database/app.db'),
  emptyDbPath: path.resolve(ROOT_DIR, './database/empty.db'),
  schemaPath: path.resolve(ROOT_DIR, './database/schema.sql'),
  seedDemoPath: path.resolve(ROOT_DIR, './database/seed_demo.sql'),
  uploadsDir: path.resolve(ROOT_DIR, './uploads'),
  encryptionKey: encryptionKeyBuffer,
  usingDefaultSecrets:
    !process.env.APP_ENCRYPTION_KEY ||
    !process.env.JWT_SECRET ||
    process.env.APP_ENCRYPTION_KEY.includes('change-this'),
  jwtSecret: process.env.JWT_SECRET || DEFAULT_DEV_JWT_KEY,
  sessionExpiresHours: Number(process.env.SESSION_EXPIRES_HOURS || 12),
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000),
  rateLimitMaxRequests: Number(process.env.RATE_LIMIT_MAX_REQUESTS || 400),
  authMaxLoginAttempts: Number(process.env.AUTH_MAX_LOGIN_ATTEMPTS || 5),
  authLockoutMinutes: Number(process.env.AUTH_LOCKOUT_MINUTES || 15),
  publicWebhookUrl: (process.env.PUBLIC_WEBHOOK_URL || '').replace(/\/+$/, ''),
  seedDemoOnFirstRun: String(process.env.SEED_DEMO_ON_FIRST_RUN || 'true').toLowerCase() === 'true'
};

module.exports = config;
