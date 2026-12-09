import { describe, expect, it } from 'vitest'
import { PLACES } from '../test/fixtures'
import { validateSearch } from './validation'

const KNOWN = PLACES.known

describe('validateSearch', () => {
  it('accepts a valid search and normalises the codes', () => {
    expect(validateSearch({ origin: ' jfk ', destination: 'lax', date: '2024-03-15' }, KNOWN)).toEqual({
      ok: true,
      params: { origin: 'JFK', destination: 'LAX', date: '2024-03-15' },
    })
  })

  it('reports every empty field at once', () => {
    const result = validateSearch({ origin: '', destination: '  ', date: '' }, KNOWN)
    expect(result).toEqual({
      ok: false,
      errors: {
        origin: 'Enter an origin airport or city.',
        destination: 'Enter a destination airport or city.',
        date: 'Choose a departure date.',
      },
    })
  })

  it.each(['JF', 'JFKK', 'J1K', 'New York'])('rejects malformed code %s', (code) => {
    const result = validateSearch({ origin: code, destination: 'LAX', date: '2024-03-15' }, KNOWN)
    expect(result).toMatchObject({ ok: false, errors: { origin: expect.stringContaining('3-letter') } })
  })

  it('rejects a code that is not in the airport list', () => {
    const result = validateSearch({ origin: 'XXX', destination: 'LAX', date: '2024-03-15' }, KNOWN)
    expect(result).toMatchObject({ ok: false, errors: { origin: expect.stringContaining('XXX') } })
  })

  it('leaves unknown codes to the server when the airport list is unavailable', () => {
    expect(validateSearch({ origin: 'XXX', destination: 'LAX', date: '2024-03-15' }, null).ok).toBe(true)
  })

  it('rejects the same airport for origin and destination', () => {
    const result = validateSearch({ origin: 'JFK', destination: 'jfk', date: '2024-03-15' }, KNOWN)
    expect(result).toEqual({ ok: false, errors: { destination: 'Origin and destination must be different places.' } })
  })

  it('accepts city codes, including a city that is not offered as a suggestion', () => {
    expect(validateSearch({ origin: 'nyc', destination: 'LAX', date: '2024-03-15' }, KNOWN)).toMatchObject({
      ok: true,
      params: { origin: 'NYC' },
    })
    expect(validateSearch({ origin: 'CHI', destination: 'LAX', date: '2024-03-15' }, KNOWN).ok).toBe(true)
  })

  it.each([
    ['NYC', 'JFK'],
    ['LGA', 'NYC'],
    ['CHI', 'ORD'],
  ])('rejects %s to %s: a city and one of its own airports', (origin, destination) => {
    const result = validateSearch({ origin, destination, date: '2024-03-15' }, KNOWN)
    expect(result).toEqual({ ok: false, errors: { destination: 'Origin and destination must be different places.' } })
  })

  it('allows two different airports of the same city', () => {
    expect(validateSearch({ origin: 'JFK', destination: 'LGA', date: '2024-03-15' }, KNOWN).ok).toBe(true)
  })

  it.each(['2024-02-30', '2024-13-01', '15/03/2024', '2024-3-15', 'tomorrow'])('rejects %s as a date', (date) => {
    const result = validateSearch({ origin: 'JFK', destination: 'LAX', date }, KNOWN)
    expect(result).toMatchObject({ ok: false, errors: { date: expect.any(String) } })
  })

  it('accepts a leap day', () => {
    expect(validateSearch({ origin: 'JFK', destination: 'LAX', date: '2024-02-29' }, KNOWN).ok).toBe(true)
  })
})
