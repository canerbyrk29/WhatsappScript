# OmniAssist Studio — WhatsApp Business & Instagram Business AI Desktop App

<p align="center">
  <strong><a href="#-türkçe">🇹🇷 Türkçe Dokümantasyon</a></strong>
  &nbsp;&nbsp;|&nbsp;&nbsp;
  <strong><a href="#-english">🇬🇧 English Documentation</a></strong>
  &nbsp;&nbsp;|&nbsp;&nbsp;
  <strong><a href="./SECURITY.md">🔒 Security / Güvenlik</a></strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Architecture-MVC-10B981?style=flat-square" alt="MVC Architecture" />
  <img src="https://img.shields.io/badge/Desktop-Electron%20%2B%20Node.js-0F172A?style=flat-square" alt="Electron + Node.js" />
  <img src="https://img.shields.io/badge/Database-SQLite%20%7C%20MySQL%20%7C%20PostgreSQL-2563EB?style=flat-square" alt="SQLite MySQL PostgreSQL" />
  <img src="https://img.shields.io/badge/Channels-WhatsApp%20%26%20Instagram%20Business-E1306C?style=flat-square" alt="WhatsApp & Instagram Business" />
  <img src="https://img.shields.io/badge/License-MIT-F59E0B?style=flat-square" alt="MIT License" />
</p>

---

<a id="-türkçe"></a>
## 🇹🇷 Türkçe Dokümantasyon

**WhatsApp Business Cloud API** ve **Instagram Business Messaging API** için geliştirilmiş; veritabanındaki **`sss_table`** tablosunu ve yüklenen **PDF dokümanlarını** okuyarak otomatik müşteri yanıtı üreten, kullanıcı girişli, **MVC mimarili**, yüksek güvenlikli masaüstü uygulaması.

### Öne Çıkan Özellikler

- **Gerçek Masaüstü Uygulaması (Electron + Gömülü Webhook Sunucusu):** Windows, macOS ve Linux üzerinde tek komutla (`npm start`) açılır; arka planda WhatsApp & Instagram Webhook sunucusunu da otomatik başlatır.
- **`sss_table` Bilgi Tabanı Yönetimi:** Soru, cevap, kategori, anahtar kelimeler, hedef kanal (`all` / `whatsapp` / `instagram`), öncelik (1–10) ve kullanım istatistikleriyle tam CRUD, canlı arama (`Ctrl+K`), JSON/CSV dışa aktarım ve toplu JSON içe aktarım.
- **PDF Yükleme & Otomatik `sss_table` Doldurma:** Sürükle-bırak PDF yükleme, `%PDF-` magic-byte güvenlik doğrulaması, SHA-256 tekrar kontrolü, RAG parçalama (`pdf_chunks`) ve metin içinden **Soru-Cevap adaylarını otomatik çıkarıp tek tıkla `sss_table` tablosuna aktarma**.
- **Prompt Stüdyosu:** `system`, `whatsapp`, `instagram` ve `fallback` katmanları için dinamik değişkenli (`{{company_name}}`, `{{channel}}`, `{{sss_context}}`, `{{pdf_context}}`, `{{customer_name}}`, `{{current_date}}`) şablon editörü ve **canlı derlenmiş prompt önizleme**.
- **Esnek AI Motor Ayarları:**
  - **Yerel Akıllı Motor (`local_smart`):** API anahtarı ve ücret gerektirmeden Türkçe normalizasyonlu hibrit arama ile **klonlar klonlamaz çalışır!**
  - **Google Gemini API** (`gemini-2.5-flash`, `gemini-2.5-pro`)
  - **OpenAI API** (`gpt-4o-mini`, `gpt-4o`)
  - **Anthropic Claude API** (`claude-3-5-sonnet-latest`)
  - **Ollama (100% Yerel LLM)** (`llama3.1`, `qwen2.5`) ve özel OpenAI-uyumlu uçlar.
- **Canlı WhatsApp & Instagram Mesaj Simülatörü:** Meta hesabı veya API anahtarı olmadan gelen müşteri mesajlarını simüle edin; eşleşen `sss_table` kaydını, güven skorunu ve derlenen sistem promptunu anlık inceleyin.
- **Otomatik `ngrok` Algılama:** Sabit domaininiz yoksa `ngrok http 3456` çalıştırmanız yeterlidir; uygulama açık HTTPS tünelini otomatik algılar ve WhatsApp/Instagram Webhook URL'lerini tek tıkla kopyalamanız için hazırlar.
- **Boş Veritabanı + Demo Prototip Veritabanı:** Hem temiz başlangıç için **`database/empty.db`** hem de hemen test edilebilecek demo verileri + MySQL & PostgreSQL şemaları dahildir.
- **Kurumsal Güvenlik Önlemleri:** `scrypt` tuzlu şifre hashleme, brute-force hesap kilitleme, RBAC (`admin` / `editor` / `viewer`), API anahtarı ve Meta tokenları için **AES-256-GCM** şifreleme, Meta Webhook **`X-Hub-Signature-256` HMAC-SHA256** imza doğrulama, Rate Limiting, sıkı CSP ve Electron `sandbox: true` izolasyonu.

### MVC Mimarisi ve Klasör Yapısı

```text
WhatsappScript/
├── main.js                          # Electron masaüstü ana süreci (contextIsolation + sandbox)
├── preload.js                       # Güvenli ContextBridge
├── server.js                        # Bağımsız / gömülü Express sunucu giriş noktası
├── package.json
├── .env.example                     # Ortam değişkeni şablonu (.env GitHub'a gönderilmez)
├── SECURITY.md                      # Detaylı güvenlik mimarisi (TR & EN)
├── database/
│   ├── schema.sql                   # SQLite tam şema (sss_table + 8 ilişkili tablo)
│   ├── schema_mysql.sql             # MySQL 8.0+ üretim şeması (FULLTEXT indeksli)
│   ├── schema_postgres.sql          # PostgreSQL 14+ üretim şeması
│   ├── seed_demo.sql                # Prototip test verileri (örnek sss_table & promptlar)
│   └── empty.db                     # %100 boş, sadece şemalı temiz SQLite veritabanı
├── scripts/
│   ├── init-databases.js            # Demo veya boş veritabanı oluşturma aracı
│   └── run-tests.js                 # Uçtan uca güvenlik & API test paketi
└── src/
    ├── app.js                       # Express uygulama fabrikası (rawBody + güvenlik başlıkları)
    ├── config/                      # env.js, crypto.js (AES-256-GCM/scrypt/JWT), database.js
    ├── middleware/                  # securityMiddleware.js (CSP, RateLimit, JWT, RBAC)
    ├── models/                      # [M] UserModel, SssModel (sss_table), PdfModel, PromptModel,
    │                                #     AiSettingsModel, ChannelModel, MessageLogModel, AuditModel
    ├── controllers/                 # [C] AuthController, SssController, PdfController, PromptController,
    │                                #     AiController, ChannelController, WebhookController, DashboardController
    ├── services/                    # İş katmanı: AiEngineService, PdfParserService, MetaApiService
    ├── routes/                      # Express API & Meta Webhook rotaları
    └── views/                       # [V] Masaüstü arayüz (index.html, css/styles.css, js/api.js, js/app.js)
```

### Hızlı Kurulum Rehberi

1. **Gereksinimler:** Node.js 18+ (önerilen 20/22 LTS), Git ve (domain yoksa) `ngrok`.
2. **Kurulum:**
   ```bash
   git clone <GITHUB-REPO-URL>
   cd WhatsappScript
   npm install
   ```
3. **Ortam Değişkenleri (`.env`):**
   ```bash
   # Windows PowerShell
   Copy-Item .env.example .env

   # macOS / Linux
   cp .env.example .env
   ```
   Güçlü 64 karakterlik anahtar üretmek için:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
4. **Veritabanı Hazırlama:**
   - **Demo Prototip DB (Hemen Test İçin):**
     ```bash
     npm run db:init
     ```
     - **Admin:** `admin` / `Admin123!`
     - **Editör:** `editor` / `Editor123!`
   - **Tamamen Boş DB (Temiz Üretim Kurulumu):**
     ```bash
     npm run db:reset-empty
     ```
     *(İlk açılışta otomatik **İlk Yönetici Kurulum Ekranı** açılır.)*
5. **Uygulamayı Başlatma:**
   ```bash
   npm start       # Electron Masaüstü Uygulaması
   npm run server  # Sadece Web / Sunucu Modu (http://127.0.0.1:3456)
   npm test        # Tüm güvenlik & entegrasyon testlerini çalıştır
   ```

### Domaininiz Yok mu? `ngrok` ile Canlı Webhook Kurulumu

Meta, WhatsApp ve Instagram webhook bağlantısı için SSL sertifikalı **HTTPS Callback URL** zorunlu tutar. Sabit domaininiz yoksa:

1. [ngrok.com](https://ngrok.com) üzerinden ücretsiz hesap açın ve `ngrok` aracını kurun.
2. Token tanımlayın:
   ```bash
   ngrok config add-authtoken <NGROK_TOKENINIZ>
   ```
3. Masaüstü uygulaması açıkken yeni bir terminalde çalıştırın:
   ```bash
   ngrok http 3456
   ```
4. Uygulama içinde **WA & IG + ngrok → "ngrok Tünelini Tara"** butonuna tıklayın. HTTPS adresleriniz otomatik oluşur:
   - **WhatsApp Callback URL:** `https://<ngrok-adresiniz>/webhooks/whatsapp`
   - **Instagram Callback URL:** `https://<ngrok-adresiniz>/webhooks/instagram`

### Meta Developer Console Bağlantı Özeti

- **WhatsApp Business Cloud API:** Meta Developer Console → Business App → **WhatsApp → API Setup** bölümünden `Phone Number ID`, `WABA ID`, `Access Token` ve **App Settings → Basic** altından `App Secret` değerini uygulamadaki WhatsApp kartına girin. **Configuration → Webhook** ekranında `messages` alanına abone olun.
- **Instagram Business Messaging API:** Profesyonel Instagram hesabınızı bir Facebook Sayfasına bağlayın. Meta App Panelinde **Instagram → Webhooks** ekranında `https://<domain-veya-ngrok>/webhooks/instagram` adresini doğrulayıp `messages` alanına abone olun; `Instagram Business Account ID`, `Page/IG Access Token` ve `App Secret` bilgilerini kaydedin.

### Veritabanı Şeması (`sss_table`)

| Sütun | Tip | Açıklama |
|---|---|---|
| `id` | INTEGER PK | Otomatik artan kayıt kimliği |
| `soru` | TEXT | Müşterinin sorabileceği soru |
| `cevap` | TEXT | Botun vereceği doğrulanmış yanıt |
| `kategori` | TEXT | Kargo, İade, Ödeme, Instagram Mağaza vb. |
| `anahtar_kelimeler` | TEXT | Virgülle ayrılmış eşleştirme kelimeleri |
| `kanal` | TEXT | `all` (ortak), `whatsapp`, `instagram` |
| `oncelik` | INTEGER (1–10) | Eşleşme öncelik ağırlığı |
| `kaynak_pdf_id` | INTEGER FK | PDF'ten aktarıldıysa `pdf_documents.id` |
| `aktif` | INTEGER (0/1) | Aktif/pasif durumu |
| `kullanim_sayisi` | INTEGER | Yanıt olarak kullanılma sayısı |

Diğer tablolar: `users`, `pdf_documents`, `pdf_chunks`, `prompts`, `ai_settings`, `channel_configs`, `message_logs`, `audit_logs`. Üretim için `database/schema_mysql.sql` ve `database/schema_postgres.sql` dahildir.

---

<a id="-english"></a>
## 🇬🇧 English Documentation

A security-hardened, **MVC-structured Desktop Application** built for **WhatsApp Business Cloud API** and **Instagram Business Messaging API**. It powers automated customer replies directly from your **`sss_table`** FAQ database and uploaded **PDF knowledge documents**, featuring user authentication, a live simulator, Prompt Studio, flexible AI provider settings, and automatic **`ngrok`** tunnel detection.

### Key Features

- **Native Desktop App (Electron + Embedded Webhook Server):** Runs on Windows, macOS, and Linux via a single command (`npm start`) while hosting an embedded Express webhook server (`:3456`) for Meta APIs.
- **`sss_table` FAQ Knowledge Base Manager:** Full CRUD for questions, answers, categories, keywords, target channel (`all` / `whatsapp` / `instagram`), priority (1–10), and hit counters, plus instant search (`Ctrl+K`), JSON/CSV export, and bulk JSON import.
- **PDF Ingestion & Automatic `sss_table` Extraction:** Drag-and-drop PDF uploader with strict `%PDF-` magic-byte verification, SHA-256 deduplication, overlapping RAG text chunking (`pdf_chunks`), and **one-click automatic Q&A extraction directly into `sss_table`**.
- **Prompt Studio:** Manage versioned templates across `system`, `whatsapp`, `instagram`, and `fallback` layers with dynamic placeholders (`{{company_name}}`, `{{channel}}`, `{{sss_context}}`, `{{pdf_context}}`, `{{customer_name}}`, `{{current_date}}`) and **live compiled prompt preview**.
- **Multi-Provider AI Engine:**
  - **Local Smart Engine (`local_smart`):** Zero-cost, zero-API-key hybrid matcher over `sss_table` + PDF chunks — **works out of the box immediately after cloning!**
  - **Google Gemini API** (`gemini-2.5-flash`, `gemini-2.5-pro`)
  - **OpenAI API** (`gpt-4o-mini`, `gpt-4o`)
  - **Anthropic Claude API** (`claude-3-5-sonnet-latest`)
  - **Ollama (100% Local Private LLM)** (`llama3.1`, `qwen2.5`) and Custom OpenAI-compatible endpoints.
- **Live WhatsApp & Instagram Simulator:** Test end-to-end conversations without a Meta account or API key. Inspect the matched `sss_table` row ID, confidence score, latency, and exact compiled system prompt in real time.
- **Automatic `ngrok` Detection:** No domain or public VPS? Run `ngrok http 3456` locally and the app automatically discovers the HTTPS tunnel (`127.0.0.1:4040`) and populates copy-ready WhatsApp & Instagram Webhook URLs.
- **Empty & Demo Databases Included:** Ships with a clean **`database/empty.db`** template for fresh production setups, an instant demo seed (`npm run db:init`) for testing, plus production **MySQL 8+** and **PostgreSQL 14+** DDL schemas.
- **Defense-in-Depth Security:** Salted `scrypt` password hashing, brute-force account lockout, RBAC (`admin` / `editor` / `viewer`), **AES-256-GCM** encryption at rest for API keys & Meta tokens, Meta **`X-Hub-Signature-256` HMAC-SHA256** webhook signature validation, rate limiting, strict CSP, and Electron `sandbox: true` isolation.

### Quick Start Guide

1. **Prerequisites:** Node.js 18+ (20/22 LTS recommended), Git, and optionally `ngrok` (if you don't own a domain).
2. **Clone & Install:**
   ```bash
   git clone <GITHUB-REPO-URL>
   cd WhatsappScript
   npm install
   ```
3. **Configure Environment (`.env`):**
   ```bash
   # Windows PowerShell
   Copy-Item .env.example .env

   # macOS / Linux
   cp .env.example .env
   ```
   Generate secure 64-char hex keys for `APP_ENCRYPTION_KEY` and `JWT_SECRET`:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
4. **Initialize the Database (Demo Prototype or Clean Empty DB):**
   - **Option A — Demo Prototype Database (Instant Testing):**
     ```bash
     npm run db:init
     ```
     - **Admin:** `admin` / `Admin123!`
     - **Editor:** `editor` / `Editor123!`
   - **Option B — Clean Empty Database (Fresh Production Start):**
     ```bash
     npm run db:reset-empty
     ```
     *(Alternatively, copy `database/empty.db` to `database/app.db`. On first launch, the app automatically displays the **Initial Admin Setup** screen.)*
5. **Run the Application:**
   ```bash
   npm start       # Launch Electron Desktop App
   npm run server  # Headless / Web Server Mode (http://127.0.0.1:3456)
   npm test        # Run automated security & integration test suite
   ```

### No Domain? Expose Local Webhooks with `ngrok`

Meta requires a valid HTTPS callback URL for WhatsApp and Instagram webhooks. If you do not have a domain or server yet:

1. Create a free account at [ngrok.com](https://ngrok.com) and install the `ngrok` CLI.
2. Authenticate once:
   ```bash
   ngrok config add-authtoken <YOUR_NGROK_TOKEN>
   ```
3. While OmniAssist is running (`npm start`), open a second terminal and run:
   ```bash
   ngrok http 3456
   ```
4. Open **WA & IG + ngrok** inside the app and click **Scan ngrok Tunnel**. Your live HTTPS webhook endpoints will be populated automatically:
   - **WhatsApp Callback URL:** `https://<your-ngrok-domain>/webhooks/whatsapp`
   - **Instagram Callback URL:** `https://<your-ngrok-domain>/webhooks/instagram`

### Meta Developer Console Setup Summary

- **WhatsApp Business Cloud API:** In [Meta for Developers](https://developers.facebook.com), create a Business App and add **WhatsApp**. Copy `Phone Number ID`, `WABA ID`, `Access Token`, and `App Secret` (from **App Settings → Basic**) into the app's WhatsApp card. Configure the Webhook Callback URL + Verify Token and subscribe to the **`messages`** field. Disable **Safe Test Mode** when ready to send real replies.
- **Instagram Business Messaging API:** Connect your Professional Instagram account to a Facebook Page, add **Instagram** to your Meta App, verify `https://<domain-or-ngrok>/webhooks/instagram` with your Verify Token, subscribe to **`messages`**, and enter `Instagram Business Account ID`, `Page/IG Access Token`, and `App Secret` in the app.

### Database Overview (`sss_table`)

Core FAQ table **`sss_table`** columns: `id`, `soru` (question), `cevap` (answer), `kategori` (category), `anahtar_kelimeler` (keywords), `kanal` (`all`/`whatsapp`/`instagram`), `oncelik` (priority 1–10), `kaynak_pdf_id` (FK to `pdf_documents`), `aktif` (active flag), `kullanim_sayisi` (usage count).  
Supporting tables: `users`, `pdf_documents`, `pdf_chunks`, `prompts`, `ai_settings`, `channel_configs`, `message_logs`, `audit_logs`. Ready-to-import schemas are available in `database/schema.sql`, `database/schema_mysql.sql`, and `database/schema_postgres.sql`.

---

## Security / Güvenlik

See [SECURITY.md](./SECURITY.md) for the full bilingual security architecture, threat controls, and production hardening checklist.

## License / Lisans

Licensed under the [MIT License](./LICENSE).
