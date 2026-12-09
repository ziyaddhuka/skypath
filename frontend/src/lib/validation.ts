import type { SearchField, SearchParams } from '../api/types'
import { findPlace, placesOverlap } from './places'
import type { Place } from './places'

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

function placeError(label: string, code: string, known: Place[] | null): string | undefined {
  if (code === '') return `Enter ${label === 'Origin' ? 'an origin' : 'a destination'} airport or city.`
  if (!IATA_CODE.test(code)) return `${label} must be a 3-letter airport or city code, for example JFK or NYC.`
  // Only checked when the lists have loaded; otherwise the server is the judge.
  if (known && !findPlace(known, code)) return `Unknown airport or city code ${code}.`
  return undefined
}

/** Same place twice, including a city against one of its own airports (NYC and JFK). */
function sameLocation(origin: string, destination: string, known: Place[] | null): boolean {
  if (origin === destination) return true
  const from = known && findPlace(known, origin)
  const to = known && findPlace(known, destination)
  return Boolean(from && to && placesOverlap(from, to))
}

/**
 * Mirrors the server's rules so most mistakes are caught without a round trip. The server still
 * validates everything; its field errors are shown through the same UI.
 */
export function validateSearch(input: SearchParams, known: Place[] | null): ValidationResult {
  const origin = normalizeCode(input.origin)
  const destination = normalizeCode(input.destination)
  const date = input.date.trim()
  const errors: FieldErrors = {}

  const originError = placeError('Origin', origin, known)
  if (originError) errors.origin = originError

  const destinationError = placeError('Destination', destination, known)
  if (destinationError) errors.destination = destinationError
  else if (!originError && sameLocation(origin, destination, known)) {
    errors.destination = 'Origin and destination must be different places.'
  }

  if (date === '') errors.date = 'Choose a departure date.'
  else if (!isRealDate(date)) errors.date = 'Enter a real date in YYYY-MM-DD format.'

  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return { ok: true, params: { origin, destination, date } }
}
