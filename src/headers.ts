import type { KeyLike } from 'node:crypto'
import { signAccessToken, signTransaction } from './signature'
import type { SignatureEncoding, TransactionInput } from './signature'
import { formatTimestamp, generateExternalId } from './timestamp'

export interface AccessTokenHeadersInput {
  clientKey: string
  privateKey: KeyLike
  /** Defaults to the current time in WIB. */
  timestamp?: string
  encoding?: SignatureEncoding
}

// A type alias, not an interface, so it can be passed where `Record<string, string>` is expected.
export type AccessTokenHeaders = {
  'Content-Type': string
  'X-TIMESTAMP': string
  'X-CLIENT-KEY': string
  'X-SIGNATURE': string
}

const MANAGED = [
  'content-type',
  'authorization',
  'x-timestamp',
  'x-signature',
  'x-partner-id',
  'x-external-id',
  'channel-id',
]

function checkedExtra(extra: Record<string, string> | undefined): Record<string, string> {
  const result: Record<string, string> = {}
  for (const [name, value] of Object.entries(extra ?? {})) {
    if (MANAGED.includes(name.toLowerCase())) {
      throw new TypeError(`snap-signature: "${name}" is set by transactionHeaders and cannot be passed in extra.`)
    }
    if (value === undefined || value === null) continue
    if (typeof value !== 'string') {
      throw new TypeError(`snap-signature: extra header "${name}" must be a string.`)
    }
    result[name] = value
  }
  return result
}

/** Headers for `POST /access-token/b2b`. Send `{"grantType":"client_credentials"}` as the body. */
export function accessTokenHeaders(input: AccessTokenHeadersInput): AccessTokenHeaders {
  const timestamp = input.timestamp ?? formatTimestamp()
  return {
    'Content-Type': 'application/json',
    'X-TIMESTAMP': timestamp,
    'X-CLIENT-KEY': input.clientKey,
    'X-SIGNATURE': signAccessToken({
      clientKey: input.clientKey,
      timestamp,
      privateKey: input.privateKey,
      encoding: input.encoding,
    }),
  }
}

export interface TransactionHeadersInput extends Omit<TransactionInput, 'timestamp'> {
  clientSecret: string
  /** `X-PARTNER-ID`, at most 36 characters. */
  partnerId: string
  /** `CHANNEL-ID`, as issued by the bank. */
  channelId: string
  /** `X-EXTERNAL-ID`: digits only, at most 36, unique within the day. Generated if omitted. */
  externalId?: string
  /** Defaults to the current time in WIB. */
  timestamp?: string
  encoding?: SignatureEncoding
  /** Extra headers such as `ORIGIN`, `X-DEVICE-ID` or `Authorization-Customer`. */
  extra?: Record<string, string>
}

/** Headers for a signed transaction request. */
export function transactionHeaders(input: TransactionHeadersInput): Record<string, string> {
  if (typeof input.partnerId !== 'string' || input.partnerId === '' || input.partnerId.length > 36) {
    throw new TypeError('snap-signature: partnerId must be 1 to 36 characters.')
  }
  if (typeof input.channelId !== 'string' || input.channelId === '') {
    throw new TypeError('snap-signature: channelId must be a non-empty string.')
  }
  const externalId = input.externalId ?? generateExternalId()
  if (typeof externalId !== 'string' || !/^\d{1,36}$/.test(externalId)) {
    throw new TypeError('snap-signature: externalId must be 1 to 36 digits.')
  }
  const timestamp = input.timestamp ?? formatTimestamp()
  return {
    ...checkedExtra(input.extra),
    'Content-Type': 'application/json',
    Authorization: `Bearer ${input.accessToken}`,
    'X-TIMESTAMP': timestamp,
    'X-SIGNATURE': signTransaction({ ...input, timestamp }),
    'X-PARTNER-ID': input.partnerId,
    'X-EXTERNAL-ID': externalId,
    'CHANNEL-ID': input.channelId,
  }
}
