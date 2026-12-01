/**
 * Veritabanı Kurulum Betiği
 * - database/empty.db (Tamamen boş şema — üretim & temiz başlangıç için)
 * - database/app.db   (Varsayılan prototip veritabanı — demo kullanıcı & sss_table ile)
 */
const db = require('../src/config/database');
const config = require('../src/config/env');

async function main() {
  const isEmptyOnly = process.argv.includes('--empty');

  await db.buildEmptyDatabaseFile(config.emptyDbPath);
  console.log(`[OK] Boş veritabanı şablonu oluşturuldu: ${config.emptyDbPath}`);

  if (isEmptyOnly) {
    await db.init(config.dbPath, { forceNew: true, seedDemo: false });
    console.log(`[OK] Aktif veritabanı tamamen BOŞ olarak sıfırlandı: ${config.dbPath}`);
    console.log('     İlk açılışta tarayıcı/masaüstü uygulaması İlk Yönetici Kurulum ekranını açacaktır.');
  } else {
    await db.init(config.dbPath, { forceNew: true, seedDemo: true });
    console.log(`[OK] Demo prototip veritabanı oluşturuldu: ${config.dbPath}`);
    console.log('     Demo Giriş Bilgileri -> Kullanıcı: admin | Şifre: Admin123!');
    console.log('     Tablo Kayıt Sayıları:', db.getTableCounts());
  }
}

main().catch((err) => {
  console.error('[HATA] Veritabanı başlatılamadı:', err);
  process.exit(1);
});
