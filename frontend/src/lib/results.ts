import type { Itinerary } from '../api/types'

export type SortKey = 'duration' | 'price' | 'departure'
export type StopsFilter = 'any' | 0 | 1 | 2

const comparators: Record<SortKey, (a: Itinerary, b: Itinerary) => number> = {
  duration: (a, b) => a.totalDurationMinutes - b.totalDurationMinutes,
  price: (a, b) => a.totalPrice - b.totalPrice,
  // Compared as instants, so departures from different time zones order correctly.
  departure: (a, b) => Date.parse(a.departureTime) - Date.parse(b.departureTime),
}

/**
 * Filters and re-orders for display. The API's order (shortest first) is the default; Array.sort
 * is stable, so itineraries that tie on the chosen key keep that order.
 */
export function arrangeItineraries(itineraries: Itinerary[], sort: SortKey, stops: StopsFilter): Itinerary[] {
  const visible = stops === 'any' ? itineraries : itineraries.filter((itinerary) => itinerary.stops === stops)
  return [...visible].sort(comparators[sort])
}

export function countByStops(itineraries: Itinerary[]): Record<number, number> {
  const counts: Record<number, number> = {}
  for (const itinerary of itineraries) counts[itinerary.stops] = (counts[itinerary.stops] ?? 0) + 1
  return counts
}

export interface Highlights {
  fastestId: string | null
  cheapestId: string | null
}

/** The single fastest and single cheapest itinerary, for badges. First one wins a tie. */
export function findHighlights(itineraries: Itinerary[]): Highlights {
  let fastest: Itinerary | null = null
  let cheapest: Itinerary | null = null
  for (const itinerary of itineraries) {
    if (!fastest || itinerary.totalDurationMinutes < fastest.totalDurationMinutes) fastest = itinerary
    if (!cheapest || itinerary.totalPrice < cheapest.totalPrice) cheapest = itinerary
  }
  return { fastestId: fastest?.id ?? null, cheapestId: cheapest?.id ?? null }
}
