/**
 * OmniAssist Desktop — Uçtan Uca Entegrasyon & Güvenlik Test Paketi
 * Çalıştırmak için: npm test
 */
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const http = require('http');

const config = require('../src/config/env');
const {
  encryptSecret,
  decryptSecret,
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
  verifyMetaSignature
} = require('../src/config/crypto');
const db = require('../src/config/database');
const createApp = require('../src/app');
const PdfParserService = require('../src/services/PdfParserService');

async function reqJson(baseUrl, method, route, body = null, headers = {}) {
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json', ...headers }
  };
  if (body !== null) opts.body = typeof body === 'string' ? body : JSON.stringify(body);
  const resp = await fetch(`${baseUrl}${route}`, opts);
  const text = await resp.text();
  let data = text;
  try {
    data = JSON.parse(text);
  } catch {
    // Plain text response
  }
  return { status: resp.status, data };
}

async function runTests() {
  const testDbPath = path.join(config.rootDir, 'database', '_test_runner.db');
  if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);

  console.log('1) Kriptografi ve Güvenlik Katmanı test ediliyor...');
  const secret = 'sk-test-super-secret-key-999';
  const enc = encryptSecret(secret);
  assert(enc.startsWith('v1:'), 'AES-256-GCM formatı hatalı');
  assert(!enc.includes(secret), 'Şifreli metin düz anahtarı içeremez');
  assert.strictEqual(decryptSecret(enc), secret, 'AES-256-GCM çözme başarısız');

  const pwdHash = hashPassword('GucluSifre123!');
  assert(verifyPassword('GucluSifre123!', pwdHash), 'Doğru şifre kabul edilmeli');
  assert(!verifyPassword('YanlisSifre123!', pwdHash), 'Yanlış şifre reddedilmeli');

  const jwt = signToken({ sub: 1, username: 'admin', role: 'admin' }, 1);
  assert.strictEqual(verifyToken(jwt).username, 'admin', 'JWT doğrulaması başarısız');
  assert.strictEqual(verifyToken(`${jwt}tampered`), null, 'Bozulmuş JWT reddedilmeli');

  const sampleRaw = Buffer.from('{"object":"whatsapp_business_account"}');
  const validSig = 'sha256=' + crypto.createHmac('sha256', 'my_app_secret').update(sampleRaw).digest('hex');
  assert(verifyMetaSignature(sampleRaw, validSig, 'my_app_secret'), 'Geçerli Meta imzası doğrulanmalı');
  assert(!verifyMetaSignature(sampleRaw, 'sha256=deadbeef', 'my_app_secret'), 'Sahte Meta imzası reddedilmeli');
  console.log('   [OK] AES-256-GCM, scrypt, JWT, HMAC-SHA256 doğrulandı.');

  console.log('2) PDF Magic Bytes ve Q&A çıkarıcı test ediliyor...');
  assert(PdfParserService.validatePdfMagicBytes(Buffer.from('%PDF-1.7\n...')), 'Geçerli PDF imzası tanınmalı');
  assert(!PdfParserService.validatePdfMagicBytes(Buffer.from('MZ\x90\x00exe')), 'Sahte dosya reddedilmeli');
  const extracted = PdfParserService.extractQaCandidates(
    'Soru: Garanti süresi nedir?\nCevap: Tüm ürünlerde 24 ay resmi garanti vardır.\n\nSoru: Fatura gönderiliyor mu?\nCevap: E-fatura sipariş tesliminde e-postanıza iletilir.'
  );
  assert(extracted.length >= 2, 'PDF Q&A çıkarıcı en az 2 soru-cevap bulmalı');
  console.log(`   [OK] PDF doğrulama & ${extracted.length} soru-cevap çıkarımı başarılı.`);

  console.log('3) Veritabanı ve Express MVC sunucusu ayağa kaldırılıyor...');
  await db.init(testDbPath, { forceNew: true, seedDemo: true });
  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Health
    const health = await reqJson(baseUrl, 'GET', '/api/health');
    assert.strictEqual(health.status, 200);

    // Unauthorized access blocked
    const unauth = await reqJson(baseUrl, 'GET', '/api/sss');
    assert.strictEqual(unauth.status, 401, 'Yetkisiz istek 401 dönmeli');

    // Login
    const badLogin = await reqJson(baseUrl, 'POST', '/api/auth/login', {
      identifier: 'admin',
      password: 'WrongPassword1!'
    });
    assert.strictEqual(badLogin.status, 401);

    const login = await reqJson(baseUrl, 'POST', '/api/auth/login', {
      identifier: 'admin',
      password: 'Admin123!'
    });
    assert.strictEqual(login.status, 200);
    const authHeader = { Authorization: `Bearer ${login.data.token}` };
    console.log('   [OK] Kimlik doğrulama ve 401 koruması geçti.');

    // sss_table CRUD
    const sssList = await reqJson(baseUrl, 'GET', '/api/sss', null, authHeader);
    assert(sssList.data.items.length >= 5, 'Demo sss_table kayıtları mevcut olmalı');

    const createdSss = await reqJson(
      baseUrl,
      'POST',
      '/api/sss',
      {
        soru: 'Hediye paketi yapıyor musunuz?',
        cevap: 'Evet, sipariş notunda belirttiğiniz tüm ürünler ücretsiz hediye paketiyle gönderilir.',
        kategori: 'Paketleme',
        anahtar_kelimeler: 'hediye paketi, paket, not',
        kanal: 'all',
        oncelik: 8
      },
      authHeader
    );
    assert.strictEqual(createdSss.status, 201);
    const createdId = createdSss.data.item.id;
    console.log(`   [OK] sss_table CRUD testi geçti (Eklenen ID: #${createdId}).`);

    // AI Settings secret masking check
    const aiUpdate = await reqJson(
      baseUrl,
      'PUT',
      '/api/ai/settings',
      {
        provider: 'local_smart',
        api_key: 'sk-gizli-anahtar-1234567890'
      },
      authHeader
    );
    assert.strictEqual(aiUpdate.status, 200);
    assert.strictEqual(aiUpdate.data.settings.has_api_key, true);
    assert(!JSON.stringify(aiUpdate.data).includes('sk-gizli-anahtar-1234567890'), 'API anahtarı düz metin dönmemeli');
    console.log('   [OK] AI API anahtarı şifreleme & maskeleme doğrulandı.');

    // Live Simulator hitting newly inserted sss_table record
    const simWa = await reqJson(
      baseUrl,
      'POST',
      '/api/ai/simulate',
      {
        channel: 'whatsapp',
        senderName: 'Test Kullanıcı',
        message: 'Merhaba, hediye paketi yapıyor musunuz?'
      },
      authHeader
    );
    assert.strictEqual(simWa.status, 200);
    assert.strictEqual(simWa.data.simulation.matchedSssId, createdId, 'Simülatör yeni eklenen sss_table kaydını eşleştirmeli');
    assert(simWa.data.simulation.reply.includes('ücretsiz hediye paketi'), 'Bot cevabı sss_table içeriğini dönmeli');

    const simIg = await reqJson(
      baseUrl,
      'POST',
      '/api/ai/simulate',
      {
        channel: 'instagram',
        senderName: 'ig_user',
        message: 'Reels videoda gördüğüm ürünün linkini atar mısınız?'
      },
      authHeader
    );
    assert.strictEqual(simIg.status, 200);
    assert.strictEqual(simIg.data.simulation.status, 'replied');
    console.log('   [OK] WhatsApp & Instagram sss_table simülasyonu doğrulandı.');

    // Webhook Verification + HMAC-SHA256 Signature Check
    await reqJson(
      baseUrl,
      'PUT',
      '/api/channels/whatsapp',
      {
        is_enabled: true,
        test_mode: true,
        verify_token: 'benim_verify_token_123',
        app_secret: 'meta_secret_key_xyz'
      },
      authHeader
    );

    const whVerifyOk = await reqJson(
      baseUrl,
      'GET',
      '/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=benim_verify_token_123&hub.challenge=CHALLENGE_999'
    );
    assert.strictEqual(whVerifyOk.status, 200);
    assert.strictEqual(String(whVerifyOk.data), 'CHALLENGE_999');

    const whVerifyBad = await reqJson(
      baseUrl,
      'GET',
      '/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=yanlis_token&hub.challenge=CHALLENGE_999'
    );
    assert.strictEqual(whVerifyBad.status, 403);

    const waPayloadStr = JSON.stringify({
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              value: {
                contacts: [{ profile: { name: 'Mehmet' } }],
                messages: [{ from: '905551112233', type: 'text', text: { body: 'Kargo kaç günde gelir?' } }]
              }
            }
          ]
        }
      ]
    });

    const badSigResp = await reqJson(baseUrl, 'POST', '/webhooks/whatsapp', waPayloadStr, {
      'x-hub-signature-256': 'sha256=0000000000000000000000000000000000000000000000000000000000000000'
    });
    assert.strictEqual(badSigResp.status, 401, 'Sahte imzalı webhook 401 ile reddedilmeli');

    const goodSig = 'sha256=' + crypto.createHmac('sha256', 'meta_secret_key_xyz').update(waPayloadStr).digest('hex');
    const goodSigResp = await reqJson(baseUrl, 'POST', '/webhooks/whatsapp', waPayloadStr, {
      'x-hub-signature-256': goodSig
    });
    assert.strictEqual(goodSigResp.status, 200);
    console.log('   [OK] Meta Webhook doğrulama & HMAC-SHA256 imza kontrolü geçti.');

    // Reset to Empty DB + Seed Demo check
    const resetRes = await reqJson(baseUrl, 'POST', '/api/database/reset-empty', { keepUsers: true }, authHeader);
    assert.strictEqual(resetRes.status, 200);
    assert.strictEqual(resetRes.data.counts.sss_table, 0, 'Boş veritabanı sıfırlamasında sss_table 0 olmalı');

    const seedRes = await reqJson(baseUrl, 'POST', '/api/database/seed-demo', {}, authHeader);
    assert.strictEqual(seedRes.status, 200);
    assert(seedRes.data.counts.sss_table >= 5, 'Demo seed sonrası sss_table yeniden dolmalı');
    console.log('   [OK] Boş Veritabanı sıfırlama ve Demo Seed döngüsü doğrulandı.');

    console.log('\n================================================================');
    console.log(' TÜM TESTLER BAŞARIYLA GEÇTİ! (100% PASS)');
    console.log('================================================================');
  } finally {
    server.close();
    if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
  }
}

runTests().catch((err) => {
  console.error('\n[TEST HATASI]', err);
  process.exit(1);
});
