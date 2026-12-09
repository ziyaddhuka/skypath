import type { Itinerary } from '../api/types'
import { localTime } from './format'

export type SortKey = 'duration' | 'price' | 'departure'
export type StopsFilter = 'any' | 0 | 1 | 2
export type TimeOfDay = 'early' | 'morning' | 'afternoon' | 'evening'
export type TimeOfDayFilter = 'any' | TimeOfDay

/**
 * Everything the user can narrow the results by. All of it is applied in the browser to the list
 * the API already returned, so changing a filter is instant and never refetches.
 */
export interface Filters {
  stops: StopsFilter
  /** Local time at the origin airport when the trip starts. */
  departure: TimeOfDayFilter
  /** Local time at the destination airport when the trip ends. */
  arrival: TimeOfDayFilter
  /** Longest acceptable trip, layovers included. null = no limit. */
  maxDurationMinutes: number | null
  /** Highest acceptable total price. null = no limit. */
  maxPrice: number | null
}

export const NO_FILTERS: Filters = { stops: 'any', departure: 'any', arrival: 'any', maxDurationMinutes: null, maxPrice: null }

export const TIMES_OF_DAY: { value: TimeOfDay; label: string; range: string; fromHour: number }[] = [
  { value: 'early', label: 'Early morning', range: '00:00 – 05:59', fromHour: 0 },
  { value: 'morning', label: 'Morning', range: '06:00 – 11:59', fromHour: 6 },
  { value: 'afternoon', label: 'Afternoon', range: '12:00 – 17:59', fromHour: 12 },
  { value: 'evening', label: 'Evening', range: '18:00 – 23:59', fromHour: 18 },
]

/**
 * Which part of the day an API timestamp falls in, on the airport's own clock. Reads the local
 * hour straight from the string, like every other time shown in the UI.
 */
export function timeOfDay(isoWithOffset: string): TimeOfDay {
  const hour = Number(localTime(isoWithOffset).slice(0, 2))
  // Last period that has started by this hour.
  return TIMES_OF_DAY.reduce((current, period) => (hour >= period.fromHour ? period.value : current), TIMES_OF_DAY[0].value)
}

export function matchesFilters(itinerary: Itinerary, filters: Filters): boolean {
  if (filters.stops !== 'any' && itinerary.stops !== filters.stops) return false
  if (filters.departure !== 'any' && timeOfDay(itinerary.departureTime) !== filters.departure) return false
  if (filters.arrival !== 'any' && timeOfDay(itinerary.arrivalTime) !== filters.arrival) return false
  if (filters.maxDurationMinutes !== null && itinerary.totalDurationMinutes > filters.maxDurationMinutes) return false
  if (filters.maxPrice !== null && itinerary.totalPrice > filters.maxPrice) return false
  return true
}

export function countActiveFilters(filters: Filters): number {
  return (Object.keys(NO_FILTERS) as (keyof Filters)[]).filter((key) => filters[key] !== NO_FILTERS[key]).length
}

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
export function arrangeItineraries(itineraries: Itinerary[], sort: SortKey, filters: Filters): Itinerary[] {
  return itineraries.filter((itinerary) => matchesFilters(itinerary, filters)).sort(comparators[sort])
}

export function countByStops(itineraries: Itinerary[]): Record<number, number> {
  const counts: Record<number, number> = {}
  for (const itinerary of itineraries) counts[itinerary.stops] = (counts[itinerary.stops] ?? 0) + 1
  return counts
}

/** The parts of the day that at least one itinerary departs (or arrives) in. */
export function timesOfDayPresent(itineraries: Itinerary[], end: 'departure' | 'arrival'): Set<TimeOfDay> {
  return new Set(itineraries.map((itinerary) => timeOfDay(end === 'departure' ? itinerary.departureTime : itinerary.arrivalTime)))
}

export interface SliderRange {
  min: number
  max: number
  step: number
}

/**
 * Range for a "no more than" slider over the given values, on a round step. Both ends are rounded
 * up, so the lowest position still keeps the smallest value and the highest keeps everything.
 * Returns null when every value lands on the same step: there would be nothing to narrow.
 */
export function sliderRange(values: number[], step: number): SliderRange | null {
  if (values.length === 0) return null
  const roundUp = (value: number) => Math.ceil(value / step) * step
  const min = roundUp(Math.min(...values))
  const max = roundUp(Math.max(...values))
  return min === max ? null : { min, max, step }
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
