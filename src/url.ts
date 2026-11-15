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

function decode(value: string): string {
  const spaced = value.replace(/\+/g, ' ')
  try {
    return decodeURIComponent(spaced)
  } catch {
    return spaced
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
  if (!rest.startsWith('/')) {
    throw new TypeError('snap-signature: url must be a full URL or a path starting with "/".')
  }
  if (!options?.canonicalQuery) return rest

  const mark = rest.indexOf('?')
  if (mark === -1) return rest
  const query = canonicalise(rest.slice(mark + 1))
  return query === '' ? rest.slice(0, mark) : `${rest.slice(0, mark)}?${query}`
}
