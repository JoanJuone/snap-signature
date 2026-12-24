# Ikut mengembangkan

Terima kasih sudah mau membantu.

## Yang paling dibutuhkan

**Hasil uji terhadap sandbox bank.** Kalau Anda sudah mencoba pustaka ini dengan sandbox suatu bank atau penyedia pembayaran, buka isu dan sebutkan:

- nama bank atau penyedia,
- berhasil atau ditolak,
- pilihan yang dipakai (`encoding`, `canonicalQuery`),
- bila ditolak, string yang ditandatangani menurut dokumentasi bank itu.

Jangan pernah menempelkan client secret, kunci privat, atau token akses yang masih berlaku.

## Menyiapkan

```bash
git clone https://github.com/JoanJuone/snap-signature.git
cd snap-signature
npm install
npm test
```

Perintah lain: `npm run typecheck` dan `npm run build`.

## Mengubah kode

- Tulis tesnya dulu, lalu kodenya.
- Perubahan rumus harus menyertakan tautan ke dokumen standar atau dokumentasi bank.
- Jangan menambah dependensi runtime.
- Perilaku khusus satu bank masuk sebagai pilihan, bukan sebagai bawaan.

## Pesan commit

Pakai awalan `feat:`, `fix:`, `docs:`, atau `chore:`.

---

**English:** sandbox reports are the most useful contribution. Never paste live secrets, private keys or tokens. Write the test first, cite the standard or the bank's documentation for any formula change, and add no runtime dependencies.
