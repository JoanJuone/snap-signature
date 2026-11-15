import { createHash, createHmac, generateKeyPairSync } from 'node:crypto'
import { describe, expect, test } from 'vitest'
import {
  accessTokenHeaders,
  accessTokenStringToSign,
  asymmetricStringToSign,
  signAccessToken,
  signAsymmetric,
  signTransaction,
  transactionHeaders,
  transactionStringToSign,
  verifyAccessToken,
  verifyAsymmetric,
  verifyTransaction,
} from '../src/index'

const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
})
const other = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
})

const timestamp = '2020-01-01T00:00:00+07:00'
const clientKey = '962489e9-de5d-4eb7-92a4-b07d44d64bf4'
const clientSecret = 'xS3vNQQgJRemFF0SZfXkZOq3r7kQ9n5YJgK4Wg0tVCQ='
const accessToken = 'eyJhbGciOiJIUzI1NiJ9.e30.token'
const body = '{\n  "accountNo" : "2000200202",\n  "reqMsgId"  : "a"\n}'
const minified = '{"accountNo":"2000200202","reqMsgId":"a"}'
const bodyHash = createHash('sha256').update(minified).digest('hex')
const tx = { method: 'post', url: '/api/v1/balance-inquiry', accessToken, body, timestamp }

describe('access token signature', () => {
  test('string to sign is clientKey|timestamp', () => {
    expect(accessTokenStringToSign({ clientKey, timestamp })).toBe(`${clientKey}|${timestamp}`)
  })

  test('signs with SHA256withRSA and verifies with the public key', () => {
    const signature = signAccessToken({ clientKey, timestamp, privateKey })
    expect(signature).toMatch(/^[A-Za-z0-9+/]+=*$/)
    expect(verifyAccessToken({ clientKey, timestamp, signature, publicKey })).toBe(true)
  })

  test('fails for a changed timestamp, client key or key pair', () => {
    const signature = signAccessToken({ clientKey, timestamp, privateKey })
    expect(verifyAccessToken({ clientKey, timestamp: '2020-01-01T00:00:01+07:00', signature, publicKey })).toBe(false)
    expect(verifyAccessToken({ clientKey: 'x', timestamp, signature, publicKey })).toBe(false)
    expect(verifyAccessToken({ clientKey, timestamp, signature, publicKey: other.publicKey })).toBe(false)
    expect(verifyAccessToken({ clientKey, timestamp, signature: 'not base64 !!', publicKey })).toBe(false)
  })

  test('hex encoding round-trips', () => {
    const signature = signAccessToken({ clientKey, timestamp, privateKey, encoding: 'hex' })
    expect(signature).toMatch(/^[0-9a-f]+$/)
    expect(verifyAccessToken({ clientKey, timestamp, signature, publicKey, encoding: 'hex' })).toBe(true)
  })

  test('rejects a malformed timestamp before signing', () => {
    expect(() => signAccessToken({ clientKey, timestamp: '2020-01-01 00:00:00', privateKey })).toThrow(TypeError)
    expect(() => signAccessToken({ clientKey: '', timestamp, privateKey })).toThrow(TypeError)
  })
})

describe('transaction signature (symmetric)', () => {
  test('string to sign follows METHOD:URL:TOKEN:HASH:TIMESTAMP', () => {
    expect(transactionStringToSign(tx)).toBe(
      `POST:/api/v1/balance-inquiry:${accessToken}:${bodyHash}:${timestamp}`,
    )
  })

  test('an absent body hashes the empty string', () => {
    expect(transactionStringToSign({ ...tx, method: 'GET', body: undefined })).toBe(
      `GET:/api/v1/balance-inquiry:${accessToken}:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855:${timestamp}`,
    )
  })

  test('is HMAC-SHA512 with the client secret, base64 by default', () => {
    const stringToSign = `POST:/api/v1/balance-inquiry:${accessToken}:${bodyHash}:${timestamp}`
    const expected = createHmac('sha512', clientSecret).update(stringToSign).digest()
    expect(signTransaction({ ...tx, clientSecret })).toBe(expected.toString('base64'))
    expect(signTransaction({ ...tx, clientSecret, encoding: 'hex' })).toBe(expected.toString('hex'))
  })

  test('whitespace in the body does not change the signature', () => {
    expect(signTransaction({ ...tx, clientSecret })).toBe(signTransaction({ ...tx, body: minified, clientSecret }))
  })

  test('verifies, and fails on any change', () => {
    const signature = signTransaction({ ...tx, clientSecret })
    expect(verifyTransaction({ ...tx, clientSecret, signature })).toBe(true)
    expect(verifyTransaction({ ...tx, clientSecret: 'wrong', signature })).toBe(false)
    expect(verifyTransaction({ ...tx, body: '{"accountNo":"1"}', clientSecret, signature })).toBe(false)
    expect(verifyTransaction({ ...tx, url: '/api/v1/other', clientSecret, signature })).toBe(false)
    expect(verifyTransaction({ ...tx, clientSecret, signature: '' })).toBe(false)
    expect(verifyTransaction({ ...tx, clientSecret, signature: signature.slice(0, -4) })).toBe(false)
  })

  test('rejects missing pieces', () => {
    expect(() => signTransaction({ ...tx, clientSecret: '' })).toThrow(TypeError)
    expect(() => signTransaction({ ...tx, accessToken: '', clientSecret })).toThrow(TypeError)
    expect(() => signTransaction({ ...tx, method: 'FETCH', clientSecret })).toThrow(TypeError)
  })
})

describe('transaction signature (asymmetric)', () => {
  const input = { method: 'POST', url: '/v1.0/transfer-va/payment', body, timestamp }

  test('string to sign has no access token', () => {
    expect(asymmetricStringToSign(input)).toBe(`POST:/v1.0/transfer-va/payment:${bodyHash}:${timestamp}`)
  })

  test('signs and verifies', () => {
    const signature = signAsymmetric({ ...input, privateKey })
    expect(verifyAsymmetric({ ...input, signature, publicKey })).toBe(true)
    expect(verifyAsymmetric({ ...input, body: '{}', signature, publicKey })).toBe(false)
    expect(verifyAsymmetric({ ...input, signature, publicKey: other.publicKey })).toBe(false)
  })
})

describe('headers', () => {
  test('access token headers', () => {
    const headers = accessTokenHeaders({ clientKey, privateKey, timestamp })
    expect(headers['Content-Type']).toBe('application/json')
    expect(headers['X-TIMESTAMP']).toBe(timestamp)
    expect(headers['X-CLIENT-KEY']).toBe(clientKey)
    expect(verifyAccessToken({ clientKey, timestamp, signature: headers['X-SIGNATURE'], publicKey })).toBe(true)
  })

  test('access token headers default to the current time', () => {
    const headers = accessTokenHeaders({ clientKey, privateKey })
    expect(headers['X-TIMESTAMP']).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+07:00$/)
  })

  test('transaction headers', () => {
    const headers = transactionHeaders({
      ...tx,
      clientSecret,
      partnerId: 'PARTNER01',
      channelId: '95221',
      externalId: '41807553358950093184162180797837',
    })
    expect(headers).toEqual({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
      'X-TIMESTAMP': timestamp,
      'X-SIGNATURE': signTransaction({ ...tx, clientSecret }),
      'X-PARTNER-ID': 'PARTNER01',
      'X-EXTERNAL-ID': '41807553358950093184162180797837',
      'CHANNEL-ID': '95221',
    })
  })

  test('transaction headers generate an external id and merge extras', () => {
    const headers = transactionHeaders({
      ...tx,
      clientSecret,
      partnerId: 'PARTNER01',
      channelId: '95221',
      extra: { ORIGIN: 'www.example.com', 'X-DEVICE-ID': 'device-1' },
    })
    expect(headers['X-EXTERNAL-ID']).toMatch(/^\d{1,36}$/)
    expect(headers.ORIGIN).toBe('www.example.com')
    expect(headers['X-DEVICE-ID']).toBe('device-1')
  })

  test('rejects an external id that breaks the standard', () => {
    const base = { ...tx, clientSecret, partnerId: 'P', channelId: '95221' }
    expect(() => transactionHeaders({ ...base, externalId: 'abc' })).toThrow(TypeError)
    expect(() => transactionHeaders({ ...base, externalId: '1'.repeat(37) })).toThrow(TypeError)
    expect(() => transactionHeaders({ ...base, partnerId: '' })).toThrow(TypeError)
  })
})

describe('review fixes', () => {
  const signatureHex = signTransaction({ ...tx, clientSecret, encoding: 'hex' })

  test('hex signatures verify in either letter case', () => {
    expect(verifyTransaction({ ...tx, clientSecret, signature: signatureHex.toUpperCase(), encoding: 'hex' })).toBe(true)
  })

  test('verify functions never throw on a missing input', () => {
    expect(verifyTransaction(null as never)).toBe(false)
    expect(verifyAccessToken(null as never)).toBe(false)
    expect(verifyAsymmetric(undefined as never)).toBe(false)
  })

  test('RSA verification rejects loosely written signature text', () => {
    const signature = signAccessToken({ clientKey, timestamp, privateKey })
    const base = { clientKey, timestamp, publicKey }
    expect(verifyAccessToken({ ...base, signature: signature.replace(/=+$/, '') + '!!' })).toBe(false)
    expect(verifyAccessToken({ ...base, signature: ` ${signature}` })).toBe(false)
    expect(verifyAccessToken({ ...base, signature: signature.replace(/\+/g, '-').replace(/\//g, '_') })).toBe(
      !/[+/]/.test(signature),
    )
    const hex = signAccessToken({ clientKey, timestamp, privateKey, encoding: 'hex' })
    expect(verifyAccessToken({ ...base, signature: `${hex}zz`, encoding: 'hex' })).toBe(false)
    expect(verifyAccessToken({ ...base, signature: hex.toUpperCase(), encoding: 'hex' })).toBe(true)
  })

  test('extra headers cannot shadow a managed header in another letter case', () => {
    const base = { ...tx, clientSecret, partnerId: 'P', channelId: '95221' }
    expect(() => transactionHeaders({ ...base, extra: { 'x-signature': 'evil' } })).toThrow(TypeError)
    expect(() => transactionHeaders({ ...base, extra: { authorization: 'Bearer other' } })).toThrow(TypeError)
    expect(() => transactionHeaders({ ...base, extra: { ORIGIN: 1 as unknown as string } })).toThrow(TypeError)
    const headers = transactionHeaders({ ...base, extra: { ORIGIN: undefined as unknown as string, 'X-DEVICE-ID': 'd' } })
    expect('ORIGIN' in headers).toBe(false)
    expect(headers['X-DEVICE-ID']).toBe('d')
  })

  test('an access token that already carries the Bearer prefix is rejected', () => {
    expect(() => signTransaction({ ...tx, accessToken: 'Bearer abc', clientSecret })).toThrow(TypeError)
  })

  test('access token headers can be passed where a string record is expected', () => {
    const record: Record<string, string> = accessTokenHeaders({ clientKey, privateKey, timestamp })
    expect(Object.keys(record)).toHaveLength(4)
  })
})
