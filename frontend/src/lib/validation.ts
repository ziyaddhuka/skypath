import type { Airport, SearchField, SearchParams } from '../api/types'

export type FieldErrors = Partial<Record<SearchField, string>>

export type ValidationResult = { ok: true; params: SearchParams } | { ok: false; errors: FieldErrors }

const IATA_CODE = /^[A-Z]{3}$/
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

export function normalizeCode(value: string): string {
  return value.trim().toUpperCase()
}

function isRealDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  // Date rolls 2024-02-30 over to March; a real date survives the round trip unchanged.
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

function airportError(label: string, code: string, airports: Airport[] | null): string | undefined {
  if (code === '') return `Enter ${label === 'Origin' ? 'an origin' : 'a destination'} airport.`
  if (!IATA_CODE.test(code)) return `${label} must be a 3-letter airport code, for example JFK.`
  // Only checked when the airport list has loaded; otherwise the server is the judge.
  if (airports && !airports.some((airport) => airport.code === code)) {
    return `We don't have an airport with the code ${code}.`
  }
  return undefined
}

/**
 * Mirrors the server's rules so most mistakes are caught without a round trip. The server still
 * validates everything; its field errors are shown through the same UI.
 */
export function validateSearch(input: SearchParams, airports: Airport[] | null): ValidationResult {
  const origin = normalizeCode(input.origin)
  const destination = normalizeCode(input.destination)
  const date = input.date.trim()
  const errors: FieldErrors = {}

  const originError = airportError('Origin', origin, airports)
  if (originError) errors.origin = originError

  const destinationError = airportError('Destination', destination, airports)
  if (destinationError) errors.destination = destinationError
  else if (!originError && origin === destination) {
    errors.destination = 'Origin and destination must be different airports.'
  }

  if (date === '') errors.date = 'Choose a departure date.'
  else if (!isRealDate(date)) errors.date = 'Enter a real date in YYYY-MM-DD format.'

  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return { ok: true, params: { origin, destination, date } }
}
