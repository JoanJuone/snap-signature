import { createHmac, createSign, createVerify, timingSafeEqual } from 'node:crypto'
import type { KeyLike } from 'node:crypto'
import { hashBody } from './body'
import type { Body } from './body'
import { isValidTimestamp } from './timestamp'
import { relativeUrl } from './url'
import type { UrlOptions } from './url'

/** How a signature is written out. Banks use `base64`; ASPI's samples show `hex`. */
export type SignatureEncoding = 'base64' | 'hex'

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']

export interface AccessTokenInput {
  /** The `X-CLIENT-KEY` value (client ID). */
  clientKey: string
  /** The `X-TIMESTAMP` value, sent unchanged in the header. */
  timestamp: string
}

export interface RequestInput extends UrlOptions {
  /** HTTP method, any letter case. */
  method: string
  /** Full URL, or path with query string starting with `/`. */
  url: string
  /** JSON text, an object, or nothing for requests without a body. */
  body?: Body
  /** The `X-TIMESTAMP` value, sent unchanged in the header. */
  timestamp: string
}

export interface TransactionInput extends RequestInput {
  /** The B2B access token, without the `Bearer ` prefix. */
  accessToken: string
}

function requireText(value: unknown, name: string): string {
  if (typeof value !== 'string' || value === '') {
    throw new TypeError(`snap-signature: ${name} must be a non-empty string.`)
  }
  return value
}

function requireTimestamp(value: unknown): string {
  const timestamp = requireText(value, 'timestamp')
  if (!isValidTimestamp(timestamp)) {
    throw new TypeError(
      'snap-signature: timestamp must look like 2020-12-17T10:55:00+07:00 (no milliseconds).',
    )
  }
  return timestamp
}

function requireMethod(value: unknown): string {
  const method = requireText(value, 'method').toUpperCase()
  if (!METHODS.includes(method)) {
    throw new TypeError(`snap-signature: method must be one of ${METHODS.join(', ')}.`)
  }
  return method
}

function requireEncoding(value: SignatureEncoding | undefined): SignatureEncoding {
  if (value === undefined) return 'base64'
  if (value !== 'base64' && value !== 'hex') {
    throw new TypeError('snap-signature: encoding must be "base64" or "hex".')
  }
  return value
}

function rsaSign(data: string, privateKey: KeyLike, encoding: SignatureEncoding | undefined): string {
  return createSign('RSA-SHA256').update(data, 'utf8').sign(privateKey, requireEncoding(encoding))
}

/**
 * Decode signature text strictly. `Buffer.from` skips characters it cannot
 * decode, which would let one signature be written in many ways.
 */
function decodeSignature(signature: unknown, encoding: SignatureEncoding): Buffer | null {
  if (typeof signature !== 'string' || signature === '') return null
  if (encoding === 'hex') {
    return /^(?:[0-9a-fA-F]{2})+$/.test(signature) ? Buffer.from(signature, 'hex') : null
  }
  if (signature.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(signature)) return null
  const bytes = Buffer.from(signature, 'base64')
  return bytes.toString('base64') === signature ? bytes : null
}

function rsaVerify(
  data: string,
  signature: unknown,
  publicKey: KeyLike,
  encoding: SignatureEncoding | undefined,
): boolean {
  try {
    const bytes = decodeSignature(signature, requireEncoding(encoding))
    if (!bytes) return false
    return createVerify('RSA-SHA256').update(data, 'utf8').verify(publicKey, bytes)
  } catch {
    return false
  }
}

/** `clientKey + "|" + timestamp`, the string signed for an access token request. */
export function accessTokenStringToSign(input: AccessTokenInput): string {
  return `${requireText(input.clientKey, 'clientKey')}|${requireTimestamp(input.timestamp)}`
}

/** `X-SIGNATURE` for `POST /access-token/b2b`: SHA256withRSA with your private key. */
export function signAccessToken(
  input: AccessTokenInput & { privateKey: KeyLike; encoding?: SignatureEncoding },
): string {
  return rsaSign(accessTokenStringToSign(input), input.privateKey, input.encoding)
}

/** Check an access token request signature against the sender's public key. */
export function verifyAccessToken(
  input: AccessTokenInput & { signature: string; publicKey: KeyLike; encoding?: SignatureEncoding },
): boolean {
  try {
    return rsaVerify(accessTokenStringToSign(input), input.signature, input.publicKey, input.encoding)
  } catch {
    return false
  }
}

/**
 * `METHOD:URL:ACCESS_TOKEN:sha256hex(minified body):TIMESTAMP`, the string
 * signed for a transaction request (symmetric signature).
 */
export function transactionStringToSign(input: TransactionInput): string {
  const accessToken = requireText(input.accessToken, 'accessToken')
  if (/^bearer\s/i.test(accessToken)) {
    throw new TypeError('snap-signature: pass accessToken without the "Bearer " prefix.')
  }
  return [
    requireMethod(input.method),
    relativeUrl(input.url, input),
    accessToken,
    hashBody(input.body),
    requireTimestamp(input.timestamp),
  ].join(':')
}

function hmac(input: TransactionInput & { clientSecret: string }): Buffer {
  const secret = requireText(input.clientSecret, 'clientSecret')
  return createHmac('sha512', secret).update(transactionStringToSign(input), 'utf8').digest()
}

/** `X-SIGNATURE` for a transaction request: HMAC-SHA512 with the client secret. */
export function signTransaction(
  input: TransactionInput & { clientSecret: string; encoding?: SignatureEncoding },
): string {
  return hmac(input).toString(requireEncoding(input.encoding))
}

/** Check a transaction signature in constant time. Returns `false` rather than throwing. */
export function verifyTransaction(
  input: TransactionInput & { clientSecret: string; signature: string; encoding?: SignatureEncoding },
): boolean {
  try {
    const given = decodeSignature(input.signature, requireEncoding(input.encoding))
    if (!given) return false
    const expected = hmac(input)
    return given.length === expected.length && timingSafeEqual(given, expected)
  } catch {
    return false
  }
}

/**
 * `METHOD:URL:sha256hex(minified body):TIMESTAMP`, the string signed when no
 * access token is involved (asymmetric signature), as used for notifications.
 */
export function asymmetricStringToSign(input: RequestInput): string {
  return [
    requireMethod(input.method),
    relativeUrl(input.url, input),
    hashBody(input.body),
    requireTimestamp(input.timestamp),
  ].join(':')
}

/** Asymmetric transaction signature: SHA256withRSA with your private key. */
export function signAsymmetric(
  input: RequestInput & { privateKey: KeyLike; encoding?: SignatureEncoding },
): string {
  return rsaSign(asymmetricStringToSign(input), input.privateKey, input.encoding)
}

/** Check an asymmetric signature, for example on a notification from a bank. */
export function verifyAsymmetric(
  input: RequestInput & { signature: string; publicKey: KeyLike; encoding?: SignatureEncoding },
): boolean {
  try {
    return rsaVerify(asymmetricStringToSign(input), input.signature, input.publicKey, input.encoding)
  } catch {
    return false
  }
}
