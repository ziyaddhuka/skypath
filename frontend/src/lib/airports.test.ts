import { describe, expect, it } from 'vitest'
import { AIRPORTS } from '../test/fixtures'
import { filterAirports, findAirport } from './airports'

const codes = (query: string) => filterAirports(AIRPORTS, query).map((airport) => airport.code)

describe('filterAirports', () => {
  it('lists everything for an empty query', () => {
    expect(codes('  ')).toEqual(['JFK', 'LGA', 'ORD', 'LAX', 'SYD'])
  })

  it('matches code, city and airport name, case-insensitively', () => {
    // "ord" is also inside "Kingsford": the code match is listed first.
    expect(codes('ord')).toEqual(['ORD', 'SYD'])
    expect(codes('chicago')).toEqual(['ORD'])
    expect(codes('kennedy')).toEqual(['JFK'])
    expect(codes('new york')).toEqual(['JFK', 'LGA'])
    expect(codes('zzz')).toEqual([])
  })

  it('puts code matches before city matches before the rest', () => {
    // LGA and LAX start with "l"; the others only contain it somewhere in their name.
    expect(codes('l').slice(0, 2)).toEqual(['LGA', 'LAX'])
    expect(codes('s')[0]).toBe('SYD')
  })
})

describe('findAirport', () => {
  it('finds by code regardless of case and whitespace', () => {
    expect(findAirport(AIRPORTS, ' lax ')?.city).toBe('Los Angeles')
    expect(findAirport(AIRPORTS, 'XXX')).toBeUndefined()
  })
})
