# Changelog

## 0.2.1

Perbaikan panduan. Kode pustaka tidak berubah.

- Contoh kode di README memakai nama paket yang benar, `@joanjuone/snap-signature`.
- Lencana, tautan isu, dan alamat `git clone` mengarah ke `JoanJuone/snap-signature`.
- Tanda baca yang rusak di panduan, misalnya `…`, sudah benar.

## 0.2.0

- Paket diterbitkan sebagai `@joanjuone/snap-signature`. Fungsi dan hasilnya sama dengan 0.1.0.

## 0.1.0

Rilis pertama, berstatus percobaan.

- Tanda tangan token akses: `signAccessToken`, `verifyAccessToken`.
- Tanda tangan transaksi simetris: `signTransaction`, `verifyTransaction`.
- Tanda tangan asimetris: `signAsymmetric`, `verifyAsymmetric`.
- Penyusun header: `accessTokenHeaders`, `transactionHeaders`.
- Pembantu: `minifyBody`, `hashBody`, `relativeUrl`, `formatTimestamp`, `isValidTimestamp`, `generateExternalId`.
- Tanda tangan diperiksa dengan penulisan yang ketat; `verify…` tidak pernah melempar galat.
