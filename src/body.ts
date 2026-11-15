import { createHash } from 'node:crypto'

/** A request body: raw JSON text (or its UTF-8 bytes), a value to serialise, or nothing. */
export type Body = string | object | null | undefined

/**
 * Minify a JSON body the way SNAP expects before hashing: whitespace outside
 * string literals is removed and nothing else changes.
 *
 * A JSON string is not re-serialised, so number text (`10000.00`), large
 * integers and key order survive exactly as sent. No body gives `''`.
 */
export function minifyBody(body: Body): string {
  if (body === undefined || body === null) return ''
  // Raw request bodies usually arrive as bytes; read them as the JSON text they are.
  if (ArrayBuffer.isView(body)) {
    body = Buffer.from(body.buffer, body.byteOffset, body.byteLength).toString('utf8')
  } else if (body instanceof ArrayBuffer) {
    body = Buffer.from(body).toString('utf8')
  }
  if (typeof body === 'object') {
    const text: unknown = JSON.stringify(body)
    if (typeof text !== 'string') {
      throw new TypeError('snap-signature: body cannot be serialised to JSON.')
    }
    return text
  }
  if (typeof body !== 'string') {
    throw new TypeError('snap-signature: body must be a JSON string, an object, or empty.')
  }
  if (/^[ \t\r\n]*$/.test(body)) return ''
  try {
    JSON.parse(body)
  } catch {
    throw new TypeError('snap-signature: body is not valid JSON.')
  }

  let out = ''
  let inString = false
  for (let i = 0; i < body.length; i++) {
    const ch = body[i] as string
    if (inString) {
      out += ch
      if (ch === '\\') {
        out += body[++i] ?? ''
      } else if (ch === '"') {
        inString = false
      }
    } else if (ch === '"') {
      inString = true
      out += ch
    } else if (ch !== ' ' && ch !== '\n' && ch !== '\r' && ch !== '\t') {
      out += ch
    }
  }
  return out
}

/** Lowercase hex SHA-256 of the minified body. */
export function hashBody(body: Body): string {
  return createHash('sha256').update(minifyBody(body), 'utf8').digest('hex')
}
