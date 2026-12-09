import { describe, expect, it } from 'vitest'
import { PLACES } from '../test/fixtures'
import { buildPlaces, filterPlaces, findPlace, placesOverlap } from './places'

const codes = (query: string) => filterPlaces(PLACES.options, query).map((place) => place.code)

describe('buildPlaces', () => {
  it('suggests a city only when it has more than one airport, but knows every city code', () => {
    expect(PLACES.options.map((place) => place.code)).toEqual(['NYC', 'JFK', 'LGA', 'ORD', 'LAX', 'SYD'])
    expect(PLACES.known.map((place) => place.code)).toEqual(['NYC', 'CHI', 'JFK', 'LGA', 'ORD', 'LAX', 'SYD'])
  })

  it('describes a city by the airports it covers', () => {
    expect(findPlace(PLACES.known, 'NYC')).toEqual({
      kind: 'city',
      code: 'NYC',
      city: 'New York',
      name: 'All airports (JFK, LGA)',
      airports: ['JFK', 'LGA'],
    })
  })

  it('works with no cities at all', () => {
    expect(buildPlaces([], []).options).toEqual([])
  })
})

describe('filterPlaces', () => {
  it('lists everything for an empty query', () => {
    expect(codes('  ')).toEqual(['NYC', 'JFK', 'LGA', 'ORD', 'LAX', 'SYD'])
  })

  it('matches code, city and airport name, case-insensitively', () => {
    // "ord" is also inside "Kingsford": the code match is listed first.
    expect(codes('ord')).toEqual(['ORD', 'SYD'])
    expect(codes('chicago')).toEqual(['ORD'])
    expect(codes('kennedy')).toEqual(['JFK'])
    expect(codes('zzz')).toEqual([])
  })

  it('offers the whole city ahead of its airports', () => {
    expect(codes('new york')).toEqual(['NYC', 'JFK', 'LGA'])
    expect(codes('nyc')).toEqual(['NYC'])
  })

  it('puts code matches before city matches before the rest', () => {
    // LGA and LAX start with "l"; the others only contain it somewhere in their name.
    expect(codes('l').slice(0, 2)).toEqual(['LGA', 'LAX'])
    expect(codes('s')[0]).toBe('SYD')
  })
})

describe('findPlace', () => {
  it('finds by code regardless of case and whitespace', () => {
    expect(findPlace(PLACES.known, ' lax ')?.city).toBe('Los Angeles')
    expect(findPlace(PLACES.known, 'chi')?.kind).toBe('city')
    expect(findPlace(PLACES.known, 'XXX')).toBeUndefined()
  })
})

describe('placesOverlap', () => {
  const place = (code: string) => findPlace(PLACES.known, code)!

  it('is true for a city and one of its own airports', () => {
    expect(placesOverlap(place('NYC'), place('JFK'))).toBe(true)
    expect(placesOverlap(place('LGA'), place('NYC'))).toBe(true)
  })

  it('is false for two airports of one city, and for unrelated places', () => {
    expect(placesOverlap(place('JFK'), place('LGA'))).toBe(false)
    expect(placesOverlap(place('NYC'), place('LAX'))).toBe(false)
  })
})
