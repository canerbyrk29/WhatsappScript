# Security Policy & Architecture / Güvenlik Politikası ve Mimari

<p align="center">
  <strong><a href="#-türkçe-güvenlik-mimarisi">🇹🇷 Türkçe</a></strong>
  &nbsp;&nbsp;|&nbsp;&nbsp;
  <strong><a href="#-english-security-architecture">🇬🇧 English</a></strong>
</p>

---

<a id="-türkçe-güvenlik-mimarisi"></a>
## 🇹🇷 Türkçe Güvenlik Mimarisi

OmniAssist Studio, hem masaüstü istemcisinde hem de gömülü WhatsApp/Instagram webhook sunucusunda **savunma derinliği (defense-in-depth)** ilkelerine göre tasarlanmıştır.

### Uygulanan Güvenlik Kontrolleri

| Katman | Uygulanan Önlem | Kaynak Dosya |
|---|---|---|
| **Şifre Güvenliği** | 16-byte rastgele salt + `crypto.scryptSync` (64 byte) + `crypto.timingSafeEqual` | `src/config/crypto.js` |
| **Brute-Force Koruması** | 5 hatalı girişte 15 dakika hesap kilitleme + `/api/auth/*` hız sınırı (rate limit) | `src/controllers/AuthController.js`, `src/middleware/securityMiddleware.js` |
| **Yetkilendirme (RBAC)** | `admin`, `editor`, `viewer` rollerine göre uç nokta erişim denetimi | `src/middleware/securityMiddleware.js` |
| **Gizli Veri Şifreleme** | AI API anahtarları, WhatsApp/IG Token & App Secret verileri veritabanında **AES-256-GCM** (rastgele IV + Auth Tag) ile şifrelenir; istemciye yalnızca maskeli görünüm döner | `src/config/crypto.js`, `src/models/AiSettingsModel.js`, `src/models/ChannelModel.js` |
| **Meta Webhook Güvenliği** | `GET` challenge verify token kontrolü + `POST` ham gövde (`rawBody`) üzerinde **`X-Hub-Signature-256` (HMAC-SHA256)** timing-safe imza doğrulama | `src/controllers/WebhookController.js`, `src/app.js` |
| **SQL Injection Koruması** | Tüm veritabanı sorgularında %100 parametreli prepared statements (`?`) | `src/models/*.js` |
| **XSS & CSP Koruması** | `Content-Security-Policy: script-src 'self'` (inline JS yasak), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff` ve tüm dinamik HTML çıktılarında escape | `src/middleware/securityMiddleware.js`, `src/views/js/app.js` |
| **Dosya Yükleme Güvenliği** | Yalnızca `.pdf`, maks. 15 MB, rastgele dosya adı, **`%PDF-` magic bytes** başlık kontrolü ve SHA-256 tekrar kontrolü | `src/routes/index.js`, `src/services/PdfParserService.js` |
| **Electron İzolasyonu** | `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, dış URL navigasyon engeli | `main.js`, `preload.js` |
| **Denetim İzi (Audit)** | Giriş denemeleri, imza redleri, `sss_table`/AI/kanal/veritabanı değişiklikleri `audit_logs` tablosuna işlenir | `src/models/AuditModel.js` |

### Üretim Ortamına Almadan Önce Yapılacaklar

1. `.env.example` dosyasını `.env` olarak kopyalayın ve **64 karakterlik rastgele** `APP_ENCRYPTION_KEY` ile `JWT_SECRET` tanımlayın.
2. Demo kullanıcıların (`admin` / `Admin123!`) şifrelerini derhal değiştirin veya `npm run db:reset-empty` ile temiz kurulum yapın.
3. Meta Developer Console'daki **App Secret** değerini mutlaka WhatsApp ve Instagram kanal ayarlarına girin ki sahte webhook POST istekleri `401` ile reddedilsin.
4. `.env` ve çalışma anı `database/app.db` dosyalarını asla herkese açık GitHub reposuna göndermeyin (`.gitignore` içinde otomatik engellenmiştir).

---

<a id="-english-security-architecture"></a>
## 🇬🇧 English Security Architecture

OmniAssist Studio is engineered with **defense-in-depth** security controls across both the Electron desktop renderer and the embedded WhatsApp/Instagram webhook server.

### Implemented Security Controls

| Layer | Control Implemented | Source File |
|---|---|---|
| **Password Security** | 16-byte random salt + `crypto.scryptSync` (64-byte key) + `crypto.timingSafeEqual` | `src/config/crypto.js` |
| **Brute-Force Protection** | Account lockout for 15 minutes after 5 failed attempts + `/api/auth/*` rate limiting | `src/controllers/AuthController.js`, `src/middleware/securityMiddleware.js` |
| **Access Control (RBAC)** | Strict role-based authorization (`admin`, `editor`, `viewer`) on all API endpoints | `src/middleware/securityMiddleware.js` |
| **Secrets at Rest** | AI API keys, WhatsApp/Instagram Access Tokens & App Secrets encrypted with **AES-256-GCM** (random IV + Auth Tag); secrets are masked and never returned in plaintext | `src/config/crypto.js`, `src/models/AiSettingsModel.js`, `src/models/ChannelModel.js` |
| **Meta Webhook Integrity** | `GET` hub.verify_token challenge verification + timing-safe **`X-Hub-Signature-256` (HMAC-SHA256)** validation against exact `rawBody` bytes | `src/controllers/WebhookController.js`, `src/app.js` |
| **SQL Injection Defense** | 100% parameterized prepared statements (`?`) across every database query | `src/models/*.js` |
| **XSS & CSP Hardening** | Strict `Content-Security-Policy: script-src 'self'` (zero inline JS), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, and HTML escaping for all dynamic DOM output | `src/middleware/securityMiddleware.js`, `src/views/js/app.js` |
| **Safe PDF Uploads** | `.pdf` only, 15 MB max size, randomized stored filenames, **`%PDF-` magic-byte** inspection, and SHA-256 deduplication | `src/routes/index.js`, `src/services/PdfParserService.js` |
| **Electron Sandboxing** | `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, and external navigation blocking | `main.js`, `preload.js` |
| **Audit Logging** | Authentication attempts, rejected webhook signatures, and all `sss_table`/AI/channel/DB changes are recorded in `audit_logs` | `src/models/AuditModel.js` |

### Production Hardening Checklist

1. Copy `.env.example` to `.env` and replace `APP_ENCRYPTION_KEY` and `JWT_SECRET` with cryptographically strong 64-character hex strings.
2. Immediately change the demo credentials (`admin` / `Admin123!`) or initialize a clean production database via `npm run db:reset-empty`.
3. Configure your Meta **App Secret** in both WhatsApp and Instagram channel settings so forged webhook `POST` requests are automatically rejected with HTTP `401`.
4. Never commit `.env` or runtime `database/app.db` files to a public repository (excluded by default in `.gitignore`).

### Reporting a Vulnerability / Güvenlik Açığı Bildirimi

If you discover a security vulnerability, please do **not** open a public issue with exploit details. Contact the repository maintainer privately via GitHub Security Advisories so it can be patched responsibly.
