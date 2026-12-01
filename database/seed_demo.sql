-- ============================================================================
-- OmniAssist Desktop — Prototip Test Verileri (Demo Seed)
-- Herkesin GitHub'dan indirdikten sonra hemen test edebilmesi için örnek kayıtlar.
-- ============================================================================

-- Varsayılan AI Ayarları (API anahtarı olmadan çalışan Yerel Akıllı Motor aktif)
INSERT OR IGNORE INTO ai_settings (
    id, company_name, provider, model_name, api_key_encrypted, base_url,
    temperature, max_tokens, top_p, similarity_threshold,
    use_sss_table, use_pdf_context, fallback_message, auto_reply_enabled
) VALUES (
    1,
    'OmniAssist Demo Mağaza',
    'local_smart',
    'local-rag-v1',
    '',
    '',
    0.35,
    512,
    0.9,
    0.26,
    1,
    1,
    'Merhaba! Sorunuzla ilgili en net bilgiyi paylaşabilmem için talebinizi canlı müşteri temsilcimize aktarıyorum. Kısa süre içinde dönüş sağlanacaktır.',
    1
);

-- Varsayılan WhatsApp & Instagram Kanal Kayıtları
INSERT OR IGNORE INTO channel_configs (channel, is_enabled, api_version, webhook_path, test_mode)
VALUES ('whatsapp', 1, 'v21.0', '/webhooks/whatsapp', 1);

INSERT OR IGNORE INTO channel_configs (channel, is_enabled, api_version, webhook_path, test_mode)
VALUES ('instagram', 1, 'v21.0', '/webhooks/instagram', 1);

-- Varsayılan Prompt Şablonları
INSERT INTO prompts (name, role_type, description, content, is_active, version)
SELECT
    'Ana Sistem Promptu (Varsayılan)',
    'system',
    'Tüm WhatsApp ve Instagram yanıtlarında kullanılan temel asistan kimliği ve güvenlik kuralları.',
    'Sen {{company_name}} markasının resmi yapay zeka müşteri asistanısın.
Şu an gelen mesaj kanalı: {{channel}} | Tarih: {{current_date}} | Müşteri: {{customer_name}}.

KURALLAR:
1. Yalnızca aşağıda verilen sss_table bilgi tabanı ve PDF doküman bağlamındaki doğrulanmış bilgileri kullan.
2. Bilmediğin fiyat, stok veya kampanya bilgisini ASLA uydurma; emin değilsen temsilciye yönlendir.
3. Kibar, net, çözüm odaklı ve Türkçe yanıt ver. Gereksiz uzun paragraflardan kaçın.
4. Müşteriden kredi kartı numarası, şifre veya hassas kişisel veri isteme.

[SSS_TABLE BAĞLAMI]
{{sss_context}}

[PDF DOKÜMAN BAĞLAMI]
{{pdf_context}}',
    1,
    1
WHERE NOT EXISTS (SELECT 1 FROM prompts WHERE role_type = 'system');

INSERT INTO prompts (name, role_type, description, content, is_active, version)
SELECT
    'WhatsApp Business Ton Ayarı',
    'whatsapp',
    'WhatsApp mesajları için kısa, maddeli ve profesyonel biçimlendirme talimatı.',
    'Yanıtını WhatsApp Business mesajına uygun biçimlendir: kısa paragraflar kullan, önemli bilgileri *kalın* vurgula, gerekirse madde işaretleri ekle. Samimi ama kurumsal bir ton koru.',
    1,
    1
WHERE NOT EXISTS (SELECT 1 FROM prompts WHERE role_type = 'whatsapp');

INSERT INTO prompts (name, role_type, description, content, is_active, version)
SELECT
    'Instagram DM Ton Ayarı',
    'instagram',
    'Instagram Direct Message için enerjik, kısa ve etkileşim odaklı ton.',
    'Yanıtını Instagram DM kullanıcılarına uygun şekilde sıcak, hızlı okunabilir ve 2-4 cümleyi geçmeyecek netlikte yaz. Markdown yıldız (*) işaretleri kullanma.',
    1,
    1
WHERE NOT EXISTS (SELECT 1 FROM prompts WHERE role_type = 'instagram');

-- Örnek sss_table Kayıtları (WhatsApp & Instagram için hemen test edilebilir)
INSERT INTO sss_table (soru, cevap, kategori, anahtar_kelimeler, kanal, oncelik, aktif)
SELECT
    'Kargo kaç günde teslim edilir ve kargo ücreti ne kadar?',
    'Siparişleriniz hafta içi saat 15:00''e kadar aynı gün kargoya verilir. Türkiye geneli teslimat süresi 1-3 iş günüdür. 750 TL ve üzeri alışverişlerde kargo ücretsizdir; altındaki siparişlerde sabit 59,90 TL kargo ücreti uygulanır.',
    'Kargo & Teslimat',
    'kargo, teslimat, kaç gün, ücret, ücretsiz kargo, gönderi, takip',
    'all',
    9,
    1
WHERE NOT EXISTS (SELECT 1 FROM sss_table);

INSERT INTO sss_table (soru, cevap, kategori, anahtar_kelimeler, kanal, oncelik, aktif)
SELECT
    'İade ve değişim şartlarınız nelerdir?',
    'Ürünü teslim aldığınız tarihten itibaren 14 gün içerisinde kullanılmamış ve orijinal ambalajıyla ücretsiz iade veya değişim yapabilirsiniz. İade kodunuzu almak için sipariş numaranızı bu sohbete yazmanız yeterlidir.',
    'İade & Değişim',
    'iade, değişim, geri gönderme, iptal, 14 gün, para iadesi',
    'all',
    9,
    1
WHERE (SELECT COUNT(*) FROM sss_table) < 2;

INSERT INTO sss_table (soru, cevap, kategori, anahtar_kelimeler, kanal, oncelik, aktif)
SELECT
    'Çalışma saatleriniz ve mağaza adresiniz nedir?',
    'Müşteri destek ekibimiz Pazartesi - Cumartesi 09:00 ile 19:00 saatleri arasında hizmet vermektedir. Yapay zeka asistanımız ise WhatsApp ve Instagram üzerinden 7/24 aktiftir. Merkez ofisimiz İstanbul / Kadıköy''dedir.',
    'İletişim & Mağaza',
    'çalışma saatleri, mesai, adres, konum, nerede, açık mı, telefon',
    'all',
    7,
    1
WHERE (SELECT COUNT(*) FROM sss_table) < 3;

INSERT INTO sss_table (soru, cevap, kategori, anahtar_kelimeler, kanal, oncelik, aktif)
SELECT
    'Hangi ödeme yöntemlerini kabul ediyorsunuz? Kapıda ödeme var mı?',
    'Kredi kartı (9 taksite kadar), banka kartı, havale/EFT ve Apple Pay / Google Pay ile güvenli ödeme yapabilirsiniz. Kapıda nakit veya kartla ödeme seçeneğimiz +29 TL tahsilat hizmet bedeli ile aktiftir.',
    'Ödeme',
    'ödeme, kredi kartı, taksit, havale, eft, kapıda ödeme, nakit',
    'all',
    8,
    1
WHERE (SELECT COUNT(*) FROM sss_table) < 4;

INSERT INTO sss_table (soru, cevap, kategori, anahtar_kelimeler, kanal, oncelik, aktif)
SELECT
    'WhatsApp üzerinden sipariş durumu nasıl sorgulanır?',
    'WhatsApp üzerinden sipariş durumunuzu öğrenmek için sipariş numaranızı (#SIP-12345 formatında) göndermeniz yeterlidir. Kargo takip linkiniz otomatik olarak sohbete iletilir.',
    'Sipariş',
    'sipariş durumu, nerede, kargo takip, whatsapp sipariş, sip',
    'whatsapp',
    8,
    1
WHERE (SELECT COUNT(*) FROM sss_table) < 5;

INSERT INTO sss_table (soru, cevap, kategori, anahtar_kelimeler, kanal, oncelik, aktif)
SELECT
    'Instagram Reels veya hikayede gördüğüm ürünün linkini nasıl alabilirim?',
    'Beğendiğiniz ürünün ekran görüntüsünü veya ürün kodunu DM üzerinden paylaşmanız yeterli! Güncel fiyat, beden/stok durumu ve direkt satın alma linkini hemen iletiyoruz.',
    'Instagram Mağaza',
    'reels, hikaye, story, link, ürün kodu, dm, fiyat nedir, stok',
    'instagram',
    8,
    1
WHERE (SELECT COUNT(*) FROM sss_table) < 6;

INSERT INTO sss_table (soru, cevap, kategori, anahtar_kelimeler, kanal, oncelik, aktif)
SELECT
    'Kurumsal toplu alım ve bayilik indirimi yapıyor musunuz?',
    'Evet! 20 adet ve üzeri kurumsal veya toptan alımlarda %15 ile %30 arasında özel iskonto uyguluyoruz. Vergi levhanız ve talep listenizle kurumsal@omniassist.demo adresine ulaşabilir veya temsilcimizle görüşebilirsiniz.',
    'Kurumsal',
    'toptan, kurumsal, bayilik, toplu alım, fatura, indirim, teklif',
    'all',
    6,
    1
WHERE (SELECT COUNT(*) FROM sss_table) < 7;
