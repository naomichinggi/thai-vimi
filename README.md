# Thai Vimi Tea Website

Website publik untuk **Thai Vimi Tea** (menu, cara pesan, lokasi, dan jadwal bazaar) dengan fitur **Login pemilik** yang menyimpan jadwal ke backend sehingga otomatis tampil untuk semua pengunjung.

## Menjalankan Secara Lokal (Node.js)

```bash
npm start
```

Buka `http://localhost:3000`.

- Klik **Login pemilik** di bagian bawah website.
- Password owner default: `ThaiVimi2026`.
- Perubahan tersimpan di `data/state.json` saat dijalankan lokal.

## Deploy ke Vercel

Repository ini sudah dikonfigurasi untuk **Vercel** lewat `vercel.json`, `public/index.html`, dan serverless handler `api/index.js`.

1. Di Vercel Dashboard, hubungkan repository GitHub `thai-vimi` (Framework Preset: **Other**).
2. Untuk penyimpanan jadwal permanen di Vercel, buka tab **Storage** di project Vercel Anda → tambahkan **Upstash Redis** (Marketplace integration) sehingga environment variable `KV_REST_API_URL` & `KV_REST_API_TOKEN` (atau `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN`) terpasang otomatis.
3. *(Opsional)* Set environment variable `OWNER_HASH` (SHA-256 hex password baru) dan `AUTH_SECRET` di **Settings → Environment Variables**.
