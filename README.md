# Thai Vimi Tea Website

Website publik untuk **Thai Vimi Tea** (menu, cara pesan, lokasi, dan jadwal bazaar) dengan fitur **Login pemilik** yang langsung menyimpan jadwal ke backend sehingga otomatis tampil untuk semua pengunjung.

## Menjalankan Secara Lokal (Node.js)

```bash
npm start
```

Buka `http://localhost:3000`.

- Klik **Login pemilik** di bagian bawah website.
- Masukkan password owner default: `ThaiVimi2026`.
- Tambahkan atau hapus jadwal bazaar, atau ubah status buka/tutup toko — perubahan langsung tersimpan di `data/state.json` dan otomatis terlihat oleh semua pengunjung.

> **Penting:** Untuk mengubah password owner di production, set environment variable `OWNER_HASH` (SHA-256 hex dari password baru) dan `AUTH_SECRET`.

## Deploy ke Cloudflare Workers (Link Website Publik Gratis)

1. Login ke Cloudflare dan buat KV namespace:
   ```bash
   npx wrangler login
   npx wrangler kv namespace create VIMI_KV
   ```
2. Masukkan `id` KV namespace hasil langkah 1 ke `wrangler.jsonc` menggantikan `REPLACE_WITH_YOUR_KV_NAMESPACE_ID`.
3. (Opsional) Set secret password hash & signing key:
   ```bash
   npx wrangler secret put OWNER_HASH
   npx wrangler secret put AUTH_SECRET
   ```
4. Deploy:
   ```bash
   npx wrangler deploy
   ```
   Cloudflare akan memberikan URL publik `https://thai-vimi-tea.<subdomain>.workers.dev` yang bisa dibuka semua orang.
