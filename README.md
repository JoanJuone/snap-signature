# snap-signature

[![CI](https://github.com/JoanJuone/snap-signature/actions/workflows/ci.yml/badge.svg)](https://github.com/JoanJuone/snap-signature/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@joanjuone/snap-signature.svg)](https://www.npmjs.com/package/@joanjuone/snap-signature)
[![license](https://img.shields.io/npm/l/@joanjuone/snap-signature.svg)](LICENSE)

Tanda tangan dan header untuk **SNAP BI** (Standar Nasional Open API Pembayaran) di Node.js. Tanpa dependensi, tidak terikat pada satu bank.

[English below](#english).

> **Status: percobaan (0.x).** Rumusnya mengikuti halaman keamanan ASPI dan dokumentasi SNAP BCA, dan diuji dengan perhitungan ulang mandiri. Pustaka ini belum diuji terhadap sandbox bank. Cocokkan dulu dengan sandbox bank Anda sebelum dipakai di produksi, dan [laporkan hasilnya](https://github.com/JoanJuone/snap-signature/issues).

## Kenapa

Setiap integrasi SNAP harus membuat dua macam tanda tangan dengan aturan yang mudah salah: urutan bagian, isi yang harus dirapatkan dulu, cap waktu tanpa milidetik, dan nomor referensi yang hanya boleh angka. Pustaka ini mengerjakan bagian itu saja, sehingga bisa dipakai dengan klien HTTP apa pun dan bank mana pun.

## Pasang

```bash
npm install @joanjuone/snap-signature
```

Butuh Node.js 18 atau lebih baru.

## Pakai

### 1. Minta token akses

```ts
import { readFileSync } from 'node:fs'
import { accessTokenHeaders } from '@joanjuone/snap-signature'

const clientKey = process.env.SNAP_CLIENT_ID ?? ''

const headers = accessTokenHeaders({
  clientKey,
  privateKey: readFileSync('private-key.pem'),
})

const response = await fetch('https://api.bank.example/openapi/v1.0/access-token/b2b', {
  method: 'POST',
  headers,
  body: JSON.stringify({ grantType: 'client_credentials' }),
})
const { accessToken } = await response.json()
```

### 2. Kirim transaksi

```ts
import { transactionHeaders } from '@joanjuone/snap-signature'

const url = 'https://api.bank.example/openapi/v1.0/balance-inquiry'
const body = JSON.stringify({ partnerReferenceNo: '2020102900000000000001', accountNo: '2000200202' })

const headers = transactionHeaders({
  method: 'POST',
  url,
  body,
  accessToken,
  clientSecret: process.env.SNAP_CLIENT_SECRET ?? '',
  partnerId: process.env.SNAP_PARTNER_ID ?? '',
  channelId: '95221',
})

await fetch(url, { method: 'POST', headers, body })
```

Kirim `body` yang sama persis dengan yang ditandatangani. Jangan menyusun ulang JSON di antara keduanya.

### 3. Periksa notifikasi dari bank

```ts
import { verifyAsymmetric } from '@joanjuone/snap-signature'

const sah = verifyAsymmetric({
  method: 'POST',
  url: '/v1.0/transfer-va/payment',
  body: rawBody, // teks atau Buffer mentah, sebelum JSON.parse
  timestamp: request.headers['x-timestamp'],
  signature: request.headers['x-signature'],
  publicKey: bankPublicKey,
})
```

Cara bank menandatangani notifikasi tidak dijelaskan di halaman ASPI yang menjadi acuan pustaka ini. Sebagian bank memakai tanda tangan asimetris, sebagian simetris (`verifyTransaction`). Lihat dokumentasi bank Anda.

## Rumus

| Tanda tangan | Yang ditandatangani | Algoritma |
| --- | --- | --- |
| Token akses | `clientKey + "\|" + timestamp` | SHA256withRSA, kunci privat |
| Transaksi (simetris) | `METHOD:URL:ACCESS_TOKEN:HASH:TIMESTAMP` | HMAC-SHA512, client secret |
| Transaksi (asimetris) | `METHOD:URL:HASH:TIMESTAMP` | SHA256withRSA, kunci privat |

- `HASH` adalah SHA-256 dari isi yang sudah dirapatkan, ditulis heksadesimal huruf kecil. Tanpa isi, yang di-hash adalah string kosong.
- `URL` adalah jalur beserta query string, diawali `/`, tanpa nama host.
- `TIMESTAMP` berformat `2020-12-17T10:55:00+07:00`, 25 karakter, tanpa milidetik.

## API

### Tanda tangan

| Fungsi | Hasil |
| --- | --- |
| `signAccessToken({ clientKey, timestamp, privateKey })` | Tanda tangan permintaan token |
| `verifyAccessToken({ clientKey, timestamp, signature, publicKey })` | `boolean` |
| `signTransaction({ method, url, accessToken, body, timestamp, clientSecret })` | Tanda tangan transaksi |
| `verifyTransaction({ ..., clientSecret, signature })` | `boolean`, dibandingkan dalam waktu tetap |
| `signAsymmetric({ method, url, body, timestamp, privateKey })` | Tanda tangan asimetris |
| `verifyAsymmetric({ ..., signature, publicKey })` | `boolean` |

Fungsi `verify…` mengembalikan `false` untuk masukan yang rusak, tidak melempar galat.

`accessTokenStringToSign`, `transactionStringToSign`, dan `asymmetricStringToSign` mengembalikan string yang ditandatangani. Gunakan untuk mencari tahu kenapa bank menolak tanda tangan Anda.

### Header

| Fungsi | Hasil |
| --- | --- |
| `accessTokenHeaders({ clientKey, privateKey, timestamp? })` | `Content-Type`, `X-TIMESTAMP`, `X-CLIENT-KEY`, `X-SIGNATURE` |
| `transactionHeaders({ ..., partnerId, channelId, externalId?, timestamp?, extra? })` | Ditambah `Authorization`, `X-PARTNER-ID`, `X-EXTERNAL-ID`, `CHANNEL-ID` |

`timestamp` diisi waktu sekarang (WIB) dan `externalId` dibuat otomatis bila tidak diberikan. Header lain seperti `ORIGIN`, `X-DEVICE-ID`, atau `Authorization-Customer` dimasukkan lewat `extra`.

### Pembantu

| Fungsi | Hasil |
| --- | --- |
| `minifyBody(body)` | JSON tanpa spasi di luar string |
| `hashBody(body)` | SHA-256 heksadesimal dari isi yang dirapatkan |
| `relativeUrl(url, { canonicalQuery? })` | Jalur dan query string |
| `formatTimestamp(date?, offsetMinutes?)` | Cap waktu SNAP; bawaan WIB (420) |
| `isValidTimestamp(value)` | `boolean` |
| `generateExternalId()` | 31 angka: waktu dalam milidetik ditambah 18 angka acak |

### Pilihan

| Pilihan | Bawaan | Arti |
| --- | --- | --- |
| `encoding` | `'base64'` | Bentuk tulisan tanda tangan. `'hex'` untuk bank yang memintanya. |
| `canonicalQuery` | `false` | Urutkan parameter query menurut nama lalu nilai, dan tulis ulang dengan percent-encoding, seperti aturan BCA. Bawaannya query ditandatangani apa adanya. |

## Hal yang perlu diketahui

- **Isi tidak disusun ulang.** `minifyBody` hanya membuang spasi di luar string. Angka seperti `10000.00`, bilangan besar, dan urutan kunci tetap seperti aslinya. `Buffer` dibaca sebagai teks UTF-8. Kalau Anda memberi objek, hasilnya `JSON.stringify(objek)`.
- **URL harus sudah di-encode.** Spasi, huruf non-ASCII, dan segmen `.` atau `..` ditolak dengan `TypeError`, karena klien HTTP akan menulis ulang URL seperti itu sehingga bank menerima alamat yang berbeda dari yang ditandatangani. Dengan `canonicalQuery: true`, query string di-encode untuk Anda.
- **Tanda `+` di query dianggap huruf biasa,** bukan spasi, dan ditulis `%2B` oleh `canonicalQuery`. Ini mengikuti RFC 3986; dokumentasi BCA tidak tegas soal ini, jadi cocokkan dengan sandbox bila query Anda memuat `+`.
- **`accessToken` tanpa awalan `Bearer `.** Awalan itu ditambahkan sendiri di header `Authorization`.
- **`extra` tidak boleh memuat header yang dikelola pustaka** (`Authorization`, `X-SIGNATURE`, dan lainnya), dalam huruf besar maupun kecil.
- **Base64 atau heksadesimal.** BCA menyatakan base64. Halaman ASPI tidak menyebut bentuknya dan contohnya tampak heksadesimal. Bawaan pustaka ini base64.
- **Contoh di halaman ASPI tidak bisa direproduksi.** Contoh "Signature Service" di sana tidak menghasilkan nilai yang tertulis bila dihitung dengan rumus di halaman yang sama, jadi tidak dipakai sebagai tes.
- **Tanda tangan asimetris untuk transaksi.** Halaman ASPI menulis `SHA256withRSA(clientSecret, …)`. Pustaka ini memakai kunci privat, karena tanda tangan RSA tidak bisa dibuat dengan client secret.
- **Kunci** boleh berupa teks PEM, `Buffer`, atau `KeyObject` dari `node:crypto`.
- **Hanya Node.js.** Pustaka ini memakai `node:crypto`, jadi tidak berjalan di peramban. Client secret dan kunci privat memang tidak boleh berada di peramban. Pemakai TypeScript perlu memasang `@types/node`.

## Acuan

- [Standar Teknis dan Keamanan SNAP, ASPI](https://apidevportal.aspi-indonesia.or.id/api-services/keamanan)
- [Dokumentasi SNAP, BCA Developer](https://developer.bca.co.id/id/Dokumentasi)

## Ikut mengembangkan

Lihat [CONTRIBUTING.md](CONTRIBUTING.md). Laporan hasil uji terhadap sandbox bank sangat membantu.

## Lisensi

[MIT](LICENSE)

---

## English

Signatures and request headers for **SNAP**, Indonesia's national open API payment standard (Bank Indonesia / ASPI), for Node.js. Zero dependencies and not tied to any one bank.

> **Status: experimental (0.x).** The formulas follow ASPI's security page and BCA's SNAP documentation and are tested by independent recomputation. The library has not been run against a bank sandbox yet. Check it against yours before production use.

```bash
npm install @joanjuone/snap-signature
```

```ts
import { accessTokenHeaders, transactionHeaders, verifyAsymmetric } from '@joanjuone/snap-signature'

// 1. Access token request
const tokenHeaders = accessTokenHeaders({ clientKey, privateKey })

// 2. Transaction request
const headers = transactionHeaders({
  method: 'POST',
  url: 'https://api.bank.example/openapi/v1.0/balance-inquiry',
  body,
  accessToken,
  clientSecret,
  partnerId,
  channelId: '95221',
})
```

| Signature | String to sign | Algorithm |
| --- | --- | --- |
| Access token | `clientKey + "\|" + timestamp` | SHA256withRSA, private key |
| Transaction (symmetric) | `METHOD:URL:ACCESS_TOKEN:HASH:TIMESTAMP` | HMAC-SHA512, client secret |
| Transaction (asymmetric) | `METHOD:URL:HASH:TIMESTAMP` | SHA256withRSA, private key |

`HASH` is the lowercase hex SHA-256 of the minified body (the empty string when there is no body). `URL` is the path with its query string. `TIMESTAMP` looks like `2020-12-17T10:55:00+07:00`.

Things to know:

- The body is minified by removing whitespace outside strings. It is never re-serialised, so number text and key order are kept. A `Buffer` is read as UTF-8 text. Send exactly the body you signed.
- URLs must already be percent-encoded. Spaces, non-ASCII characters and dot segments throw, because an HTTP client would rewrite them and the bank would see a different URL from the one signed.
- A `+` in the query is a literal plus, written `%2B` by `canonicalQuery`.
- Pass `accessToken` without the `Bearer ` prefix.
- Signatures are base64 by default; pass `encoding: 'hex'` if your bank wants hex.
- `canonicalQuery: true` sorts and percent-encodes query parameters, as BCA requires. By default the query string is signed as given.
- `verify…` functions return `false` on malformed input instead of throwing.
- Node.js only (`node:crypto`). TypeScript users need `@types/node`.

## License

[MIT](LICENSE)
