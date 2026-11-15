import { randomInt } from 'node:crypto'

const PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(Z|[+-](\d{2}):(\d{2}))$/

function pad(value: number, width = 2): string {
  return String(value).padStart(width, '0')
}

/**
 * Format a moment as a SNAP `X-TIMESTAMP`: `yyyy-MM-ddTHH:mm:ss+07:00`,
 * 25 characters, no milliseconds.
 *
 * @param date Defaults to now.
 * @param offsetMinutes UTC offset of the result. Default 420 (WIB).
 */
export function formatTimestamp(date: Date = new Date(), offsetMinutes = 420): string {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new TypeError('snap-signature: invalid Date.')
  }
  if (!Number.isInteger(offsetMinutes) || Math.abs(offsetMinutes) > 14 * 60) {
    throw new TypeError('snap-signature: offsetMinutes must be an integer between -840 and 840.')
  }
  const shifted = new Date(date.getTime() + offsetMinutes * 60_000)
  const abs = Math.abs(offsetMinutes)
  const zone = `${offsetMinutes < 0 ? '-' : '+'}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
  const year = shifted.getUTCFullYear()
  if (Number.isNaN(year) || year < 1000 || year > 9999) {
    throw new RangeError('snap-signature: the date must fall in years 1000 to 9999.')
  }
  return `${shifted.toISOString().slice(0, 19)}${zone}`
}

/** Whether a string is a well-formed SNAP timestamp naming a real date and time. */
export function isValidTimestamp(value: string): boolean {
  if (typeof value !== 'string') return false
  const match = PATTERN.exec(value)
  if (!match) return false
  const [year, month, day, hour, minute, second] = match.slice(1, 7).map(Number) as [
    number, number, number, number, number, number,
  ]
  if (hour > 23 || minute > 59 || second > 59) return false
  if (match[8] !== undefined) {
    if (Number(match[9]) > 59 || Number(match[8]) * 60 + Number(match[9]) > 14 * 60) return false
  }
  if (year < 1000) return false
  const probe = new Date(Date.UTC(year, month - 1, day))
  return (
    probe.getUTCFullYear() === year && probe.getUTCMonth() === month - 1 && probe.getUTCDate() === day
  )
}

/**
 * A value for `X-EXTERNAL-ID`: 31 digits made of the current time in
 * milliseconds plus eighteen random digits. The standard asks for a numeric
 * string of at most 36 characters that is unique within the day.
 */
export function generateExternalId(): string {
  return `${Date.now()}${pad(randomInt(1_000_000_000), 9)}${pad(randomInt(1_000_000_000), 9)}`
}
