# AI Usage Dashboard (100% Free Self-Hosted)

Web dashboard ringan untuk memantau pemakaian & jadwal reset **OpenAI Codex**, **Gemini (AGY / Pro)**, **GitHub Copilot**, **OpenRouter**, dan provider custom lainnya — dengan pengingat otomatis ke **Telegram Bot** dan **Discord Webhook**.

Dirancang khusus agar berjalan **100% gratis (no cost)** di **HP Android second (Termux 24/7)** atau **Docker**, tanpa perlu edit file `.env` (semua konfigurasi langsung lewat halaman **Settings** di Web UI).

---

## Fitur Utama
* **Zero `.env` Setup:** Telegram Bot Token, Chat ID, Discord Webhook URL, dan API key provider diatur 100% dari halaman **Settings** di Web UI.
* **Codex Tracker:** Membaca log lokal `~/.codex/sessions/*.jsonl` atau menerima **Push Sync ringan (~500 byte)** dari laptopmu ke HP second di rumah.
* **Gemini (AGY / Pro) Smart Timer:** Hitung mundur rolling window 5 jam (bisa dimulai dari UI atau Telegram `/start gemini`) + jadwal reset harian (00:00 Pacific Time).
* **GitHub Copilot & Multi-Provider:** Reset bulanan otomatis untuk Copilot, polling API resmi untuk OpenRouter (`/api/v1/auth/key`), dan tombol **`+ Add Provider`** untuk menambah provider custom lainnya.
* **Telegram Bot Interaktif + Discord Webhook:**
  * Notifikasi otomatis saat kuota mencapai **80%**, **95%**, dan saat **Reset**.
  * Perintah Telegram: `/status`, `/start gemini`, `/reset gemini`, `/chatid`.

---

## Menjalankan via Docker

```bash
docker compose up -d --build
```
Buka `http://localhost:3000` di browser.

---

## Menjalankan 24/7 di HP Android (Termux)

1. Install **Termux** (dari F-Droid / GitHub) di HP Android second, lalu install Node.js LTS & Git:
   ```bash
   pkg update && pkg upgrade -y
   pkg install nodejs-lts git -y
   ```
2. Clone repo, install dependencies, dan build:
   ```bash
   git clone git@github.com:Fabb-Sy/ai-dashboard.git
   cd ai-dashboard
   npm install
   npm run build
   ```
3. Jalankan 24/7 dengan PM2 + wake-lock agar tidak dimatikan Android:
   ```bash
   termux-wake-lock
   npm install -g pm2
   pm2 start dist/server/index.js --name ai-dashboard
   pm2 save
   ```
4. Untuk akses dari laptop di luar rumah, install **Tailscale** (gratis) di HP second & laptop, lalu buka `http://<IP-TAILSCALE-HP>:3000`.

---

## Sinkronisasi Codex dari Laptop ke HP Second

Di halaman **Settings** Web UI, salin command **Laptop Codex Push Sync** yang sudah terisi URL & Sync Secret otomatis, lalu jalankan di laptopmu:

```bash
node scripts/codex-sync.mjs --url "http://<IP-TAILSCALE-HP>:3000/api/sync/codex" --secret "<SYNC_SECRET>" --watch
```
