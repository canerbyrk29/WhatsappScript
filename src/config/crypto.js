const crypto = require('crypto');
const config = require('./env');

const AES_ALGO = 'aes-256-gcm';
const IV_LENGTH = 12;
const SCRYPT_KEYLEN = 64;

/**
 * Hassas verileri (API anahtarları, WhatsApp/Instagram Token, App Secret)
 * AES-256-GCM authenticated encryption ile şifreler.
 */
function encryptSecret(plaintext) {
  if (!plaintext) return '';
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(AES_ALGO, config.encryptionKey, iv);
  const encrypted = Buffer.concat([
    cipher.update(String(plaintext), 'utf8'),
    cipher.final()
  ]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * AES-256-GCM ile şifrelenmiş metni çözer.
 */
function decryptSecret(ciphertext) {
  if (!ciphertext) return '';
  if (!String(ciphertext).startsWith('v1:')) return String(ciphertext);
  try {
    const [, ivHex, tagHex, dataHex] = String(ciphertext).split(':');
    const decipher = crypto.createDecipheriv(
      AES_ALGO,
      config.encryptionKey,
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final()
    ]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
}

/**
 * Arayüzde gösterim için gizli anahtarı maskeler (asla tam anahtar dönmez).
 */
function maskSecret(plaintext) {
  if (!plaintext) return '';
  const str = String(plaintext);
  if (str.length <= 8) return '••••••••';
  return `${str.slice(0, 4)}••••••••${str.slice(-4)}`;
}

/**
 * Şifreleri rastgele 16-byte salt ile scrypt algoritmasıyla hashler.
 */
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

/**
 * Timing-attack korumalı şifre doğrulama.
 */
function verifyPassword(password, storedHash) {
  if (!password || !storedHash || !storedHash.startsWith('scrypt:')) return false;
  const [, salt, originalHex] = storedHash.split(':');
  if (!salt || !originalHex) return false;
  const derived = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

/**
 * Harici kütüphane bağımlılığı olmadan güvenli HMAC-SHA256 JWT üretir.
 */
function signToken(payload, expiresHours = config.sessionExpiresHours) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const nowSec = Math.floor(Date.now() / 1000);
  const body = Buffer.from(
    JSON.stringify({
      ...payload,
      iat: nowSec,
      exp: nowSec + Math.max(1, expiresHours) * 3600
    })
  ).toString('base64url');
  const signature = crypto
    .createHmac('sha256', config.jwtSecret)
    .update(`${header}.${body}`)
    .digest('base64url');
  return `${header}.${body}.${signature}`;
}

/**
 * HMAC-SHA256 JWT doğrular (timing-safe karşılaştırma ile).
 */
function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, signature] = parts;
  const expectedSig = crypto
    .createHmac('sha256', config.jwtSecret)
    .update(`${header}.${body}`)
    .digest('base64url');

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

/**
 * Meta (WhatsApp / Instagram) X-Hub-Signature-256 webhook imzasını doğrular.
 */
function verifyMetaSignature(rawBodyBuffer, signatureHeader, appSecret) {
  if (!appSecret) return true; // App Secret tanımlı değilse geliştirici test modunda geçer
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) return false;
  const providedHex = signatureHeader.slice(7);
  const expectedHex = crypto
    .createHmac('sha256', appSecret)
    .update(rawBodyBuffer)
    .digest('hex');
  const a = Buffer.from(providedHex, 'hex');
  const b = Buffer.from(expectedHex, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Dosya veya içerik için SHA-256 özeti üretir.
 */
function sha256(bufferOrString) {
  return crypto.createHash('sha256').update(bufferOrString).digest('hex');
}

module.exports = {
  encryptSecret,
  decryptSecret,
  maskSecret,
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
  verifyMetaSignature,
  sha256
};
