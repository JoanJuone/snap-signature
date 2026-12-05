# Changelog

## 0.1.0

Rilis pertama, berstatus percobaan.

- Tanda tangan token akses: `signAccessToken`, `verifyAccessToken`.
- Tanda tangan transaksi simetris: `signTransaction`, `verifyTransaction`.
- Tanda tangan asimetris: `signAsymmetric`, `verifyAsymmetric`.
- Penyusun header: `accessTokenHeaders`, `transactionHeaders`.
- Pembantu: `minifyBody`, `hashBody`, `relativeUrl`, `formatTimestamp`, `isValidTimestamp`, `generateExternalId`.
- Tanda tangan diperiksa dengan penulisan yang ketat; `verifyâ€¦` tidak pernah melempar galat.
