import type { Airport } from '../api/types'

/**
 * Airports matching what the user has typed, best matches first: code prefix, then city prefix,
 * then any mention in code, city or name. An empty query lists everything.
 */
export function filterAirports(airports: Airport[], query: string): Airport[] {
  const needle = query.trim().toLowerCase()
  if (needle === '') return airports

  const rank = (airport: Airport): number => {
    const code = airport.code.toLowerCase()
    const city = airport.city.toLowerCase()
    if (code.startsWith(needle)) return 0
    if (city.startsWith(needle)) return 1
    if (code.includes(needle) || city.includes(needle) || airport.name.toLowerCase().includes(needle)) return 2
    return -1
  }

  return airports
    .map((airport) => ({ airport, rank: rank(airport) }))
    .filter((entry) => entry.rank >= 0)
    .sort((a, b) => a.rank - b.rank)
    .map((entry) => entry.airport)
}

export function findAirport(airports: Airport[], code: string): Airport | undefined {
  const wanted = code.trim().toUpperCase()
  return airports.find((airport) => airport.code === wanted)
}
