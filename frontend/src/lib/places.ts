import type { Airport, City } from '../api/types'

/**
 * Something the user can search from or to: one airport, or a city standing for all its airports.
 * Airports and cities are put in one shape so the form can list, match and validate them alike.
 */
export interface Place {
  kind: 'airport' | 'city'
  code: string
  city: string
  /** Airport name, or for a city a description of what it covers. */
  name: string
  /** Airport codes this place resolves to: itself for an airport, every member for a city. */
  airports: string[]
}

export interface Places {
  /** Every code the server accepts. Used to validate and to describe what was typed. */
  known: Place[]
  /**
   * What the suggestion list offers. A city with a single airport is left out: suggesting both
   * "London" and "London Heathrow" would be two ways of saying the same thing.
   */
  options: Place[]
}

export function buildPlaces(airports: Airport[], cities: City[]): Places {
  const cityPlaces: Place[] = cities.map((city) => ({
    kind: 'city',
    code: city.code,
    city: city.name,
    name: `All airports (${city.airports.join(', ')})`,
    airports: city.airports,
  }))
  const airportPlaces: Place[] = airports.map((airport) => ({
    kind: 'airport',
    code: airport.code,
    city: airport.city,
    name: airport.name,
    airports: [airport.code],
  }))
  // Cities first, so "New York" offers the whole city ahead of its individual airports.
  return {
    known: [...cityPlaces, ...airportPlaces],
    options: [...cityPlaces.filter((place) => place.airports.length > 1), ...airportPlaces],
  }
}

/**
 * Places matching what the user has typed, best matches first: code prefix, then city prefix,
 * then any mention in code, city or name. An empty query lists everything.
 */
export function filterPlaces(places: Place[], query: string): Place[] {
  const needle = query.trim().toLowerCase()
  if (needle === '') return places

  const rank = (place: Place): number => {
    const code = place.code.toLowerCase()
    const city = place.city.toLowerCase()
    if (code.startsWith(needle)) return 0
    if (city.startsWith(needle)) return 1
    if (code.includes(needle) || city.includes(needle) || place.name.toLowerCase().includes(needle)) return 2
    return -1
  }

  return places
    .map((place) => ({ place, rank: rank(place) }))
    .filter((entry) => entry.rank >= 0)
    .sort((a, b) => a.rank - b.rank)
    .map((entry) => entry.place)
}

export function findPlace(places: Place[], code: string): Place | undefined {
  const wanted = code.trim().toUpperCase()
  return places.find((place) => place.code === wanted)
}

/** True if the two places share an airport, so a trip between them makes no sense (NYC to JFK). */
export function placesOverlap(a: Place, b: Place): boolean {
  return a.airports.some((code) => b.airports.includes(code))
}
