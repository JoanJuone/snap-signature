import { describe, expect, test } from 'vitest'
import { hashBody, minifyBody } from '../src/body'
import { formatTimestamp, generateExternalId, isValidTimestamp } from '../src/timestamp'
import { relativeUrl } from '../src/url'

const EMPTY_SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'

describe('minifyBody', () => {
  test('removes whitespace outside strings only', () => {
    const raw = '{\n    "accountNo" : "2000 200202",\n    "note"  : "a \\" b",\n "list": [ 1 , 2 ]\n}'
    expect(minifyBody(raw)).toBe('{"accountNo":"2000 200202","note":"a \\" b","list":[1,2]}')
  })

  test('keeps number text and key order exactly', () => {
    expect(minifyBody('{ "b": 10000.00, "a": 12345678901234567890 }')).toBe(
      '{"b":10000.00,"a":12345678901234567890}',
    )
  })

  test('handles a backslash right before the closing quote', () => {
    expect(minifyBody('{ "path": "C:\\\\" , "x": 1 }')).toBe('{"path":"C:\\\\","x":1}')
  })

  test('serialises objects', () => {
    expect(minifyBody({ amount: { value: '10000.00', currency: 'IDR' } })).toBe(
      '{"amount":{"value":"10000.00","currency":"IDR"}}',
    )
  })

  test('no body means an empty string', () => {
    expect(minifyBody(undefined)).toBe('')
    expect(minifyBody(null)).toBe('')
    expect(minifyBody('')).toBe('')
    expect(minifyBody('   \n')).toBe('')
  })

  test('rejects a string that is not JSON', () => {
    expect(() => minifyBody('{"a": }')).toThrow(TypeError)
    expect(() => minifyBody('hello')).toThrow(TypeError)
  })

  test('rejects values that are not a body', () => {
    expect(() => minifyBody(42 as unknown as string)).toThrow(TypeError)
  })
})

describe('hashBody', () => {
  test('is the lowercase hex SHA-256 of the minified body', () => {
    expect(hashBody(undefined)).toBe(EMPTY_SHA256)
    expect(hashBody('{ "a" : 1 }')).toBe(hashBody('{"a":1}'))
    expect(hashBody({ a: 1 })).toMatch(/^[0-9a-f]{64}$/)
  })
})

describe('relativeUrl', () => {
  test('keeps a relative path with its query as given', () => {
    expect(relativeUrl('/v1.0/balance-inquiry')).toBe('/v1.0/balance-inquiry')
    expect(relativeUrl('/v1.0/x?b=2&a=1')).toBe('/v1.0/x?b=2&a=1')
  })

  test('strips scheme, host and port from a full URL', () => {
    expect(relativeUrl('https://api.bank.co.id:8443/openapi/v1.0/transfer?x=1')).toBe(
      '/openapi/v1.0/transfer?x=1',
    )
    expect(relativeUrl('https://api.bank.co.id')).toBe('/')
  })

  test('drops the fragment', () => {
    expect(relativeUrl('/v1.0/x?a=1#top')).toBe('/v1.0/x?a=1')
  })

  test('can sort and encode the query', () => {
    expect(relativeUrl('/v1.0/x?b=2&a=hello world&a=1,2', { canonicalQuery: true })).toBe(
      '/v1.0/x?a=1%2C2&a=hello%20world&b=2',
    )
    expect(relativeUrl('/v1.0/x?q=a%20b+c&z', { canonicalQuery: true })).toBe('/v1.0/x?q=a%20b%20c&z=')
  })

  test('must start with a slash', () => {
    expect(() => relativeUrl('v1.0/x')).toThrow(TypeError)
    expect(() => relativeUrl('')).toThrow(TypeError)
  })
})

describe('timestamp', () => {
  test('formats in WIB by default, 25 characters, no milliseconds', () => {
    const ts = formatTimestamp(new Date('2020-12-17T03:55:00.789Z'))
    expect(ts).toBe('2020-12-17T10:55:00+07:00')
    expect(ts).toHaveLength(25)
  })

  test('supports other offsets', () => {
    const date = new Date('2023-12-25T05:59:21Z')
    expect(formatTimestamp(date, 480)).toBe('2023-12-25T13:59:21+08:00')
    expect(formatTimestamp(date, 0)).toBe('2023-12-25T05:59:21+00:00')
    expect(formatTimestamp(date, -150)).toBe('2023-12-25T03:29:21-02:30')
  })

  test('rejects an invalid date or offset', () => {
    expect(() => formatTimestamp(new Date(NaN))).toThrow(TypeError)
    expect(() => formatTimestamp(new Date(), 7.5)).toThrow(TypeError)
  })

  test('validates the SNAP format', () => {
    expect(isValidTimestamp('2020-12-17T10:55:00+07:00')).toBe(true)
    expect(isValidTimestamp('2020-12-17T10:55:00Z')).toBe(true)
    expect(isValidTimestamp('2020-12-17T10:55:00.000+07:00')).toBe(false)
    expect(isValidTimestamp('2020-12-17 10:55:00+07:00')).toBe(false)
    expect(isValidTimestamp('2020-13-17T10:55:00+07:00')).toBe(false)
    expect(isValidTimestamp('2020-02-30T10:55:00+07:00')).toBe(false)
    expect(isValidTimestamp(undefined as unknown as string)).toBe(false)
  })
})

describe('generateExternalId', () => {
  test('is numeric, at most 36 characters, and not repeated', () => {
    const ids = new Set(Array.from({ length: 500 }, () => generateExternalId()))
    expect(ids.size).toBe(500)
    for (const id of ids) {
      expect(id).toMatch(/^\d+$/)
      expect(id.length).toBeLessThanOrEqual(36)
    }
  })
})
