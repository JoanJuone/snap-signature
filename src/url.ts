export interface UrlOptions {
  /**
   * Sort query parameters by name (then value) and percent-encode them
   * per RFC 3986, as BCA's SNAP documentation requires. Default `false`:
   * the query string is signed exactly as given.
   */
  canonicalQuery?: boolean
}

const ORIGIN = /^[a-z][a-z0-9+.-]*:\/\/[^/?#]*/i

function encode(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  )
}

/** Decode valid percent escapes and leave anything else, including `+`, as it is. */
function decode(value: string): string {
  return value.replace(/(?:%[0-9A-Fa-f]{2})+/g, (run) => {
    try {
      return decodeURIComponent(run)
    } catch {
      return run
    }
  })
}

const UNSAFE = /[^\x21-\x7E]/
const DOT_SEGMENT = /(?:^|\/)\.\.?(?:\/|$)/

function assertSendable(part: string, what: string): void {
  if (UNSAFE.test(part)) {
    throw new TypeError(
      `snap-signature: the ${what} contains a space or non-ASCII character. Percent-encode it so the signed URL matches the one sent.`,
    )
  }
}

function canonicalise(query: string): string {
  const pairs = query
    .split('&')
    .filter((part) => part !== '')
    .map((part) => {
      const eq = part.indexOf('=')
      const name = eq === -1 ? part : part.slice(0, eq)
      const value = eq === -1 ? '' : part.slice(eq + 1)
      return [decode(name), decode(value)] as const
    })
  pairs.sort((a, b) => {
    if (a[0] !== b[0]) return a[0] < b[0] ? -1 : 1
    return a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0
  })
  return pairs.map(([name, value]) => `${encode(name)}=${encode(value)}`).join('&')
}

/**
 * The part of a URL that SNAP signs: path plus query string, starting with
 * `/`. Scheme, host, port and fragment are dropped.
 *
 * Spaces, non-ASCII characters and dot segments are rejected, because an HTTP
 * client rewrites them and the bank would then see a different URL from the
 * one that was signed. With `canonicalQuery` the query string is encoded for you.
 */
export function relativeUrl(url: string, options?: UrlOptions): string {
  if (typeof url !== 'string') {
    throw new TypeError('snap-signature: url must be a string.')
  }
  let rest = url.replace(ORIGIN, '')
  const hadOrigin = rest.length !== url.length
  const hash = rest.indexOf('#')
  if (hash !== -1) rest = rest.slice(0, hash)
  if (hadOrigin && !rest.startsWith('/')) rest = `/${rest}`
  if (!rest.startsWith('/') || rest.startsWith('//')) {
    throw new TypeError('snap-signature: url must be a full URL or a path starting with a single "/".')
  }

  const mark = rest.indexOf('?')
  const path = mark === -1 ? rest : rest.slice(0, mark)
  assertSendable(path, 'URL path')
  if (DOT_SEGMENT.test(path)) {
    throw new TypeError('snap-signature: the URL path must not contain "." or ".." segments.')
  }
  if (mark === -1) return path

  if (!options?.canonicalQuery) {
    assertSendable(rest.slice(mark + 1), 'query string')
    return rest
  }
  const query = canonicalise(rest.slice(mark + 1))
  return query === '' ? path : `${path}?${query}`
}
