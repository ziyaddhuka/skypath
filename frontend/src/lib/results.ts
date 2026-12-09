import type { Itinerary } from '../api/types'
import { localTime } from './format'

export type SortKey = 'duration' | 'price' | 'departure'
export type StopsFilter = 'any' | 0 | 1 | 2

/** A span of the day on an airport's local clock, in minutes after midnight. Both ends inclusive. */
export interface TimeWindow {
  from: number
  to: number
}

/**
 * Everything the user can narrow the results by. All of it is applied in the browser to the list
 * the API already returned, so changing a filter is instant and never refetches.
 */
export interface Filters {
  stops: StopsFilter
  /** Window for the local time at the origin airport when the trip starts. null = any time. */
  departure: TimeWindow | null
  /** Window for the local time at the destination airport when the trip ends. null = any time. */
  arrival: TimeWindow | null
  /** Longest acceptable trip, layovers included. null = no limit. */
  maxDurationMinutes: number | null
  /** Highest acceptable total price. null = no limit. */
  maxPrice: number | null
}

export const NO_FILTERS: Filters = { stops: 'any', departure: null, arrival: null, maxDurationMinutes: null, maxPrice: null }

const MINUTES_PER_HOUR = 60

/**
 * Minutes after midnight on the airport's own clock. Reads the local time straight from the
 * string, like every other time shown in the UI, so the window means "what the departure board
 * says" and not the browser's or UTC's idea of the time.
 */
export function minutesOfDay(isoWithOffset: string): number {
  const time = localTime(isoWithOffset)
  return Number(time.slice(0, 2)) * MINUTES_PER_HOUR + Number(time.slice(3, 5))
}

function inWindow(isoWithOffset: string, window: TimeWindow): boolean {
  const minutes = minutesOfDay(isoWithOffset)
  return minutes >= window.from && minutes <= window.to
}

export function matchesFilters(itinerary: Itinerary, filters: Filters): boolean {
  if (filters.stops !== 'any' && itinerary.stops !== filters.stops) return false
  if (filters.departure && !inWindow(itinerary.departureTime, filters.departure)) return false
  if (filters.arrival && !inWindow(itinerary.arrivalTime, filters.arrival)) return false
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

export interface SliderRange {
  min: number
  max: number
  step: number
}

/**
 * Range for a time-window slider: the whole hours that enclose every departure (or arrival) in the
 * results, so the slider covers the times that actually occur instead of a mostly empty 24 hours.
 * Returns null when every itinerary has the same time: a window could not narrow anything.
 */
export function timeWindowRange(itineraries: Itinerary[], end: 'departure' | 'arrival', step: number): SliderRange | null {
  if (itineraries.length === 0) return null
  const times = itineraries.map((itinerary) => minutesOfDay(end === 'departure' ? itinerary.departureTime : itinerary.arrivalTime))
  const earliest = Math.min(...times)
  const latest = Math.max(...times)
  if (earliest === latest) return null
  return {
    min: Math.floor(earliest / MINUTES_PER_HOUR) * MINUTES_PER_HOUR,
    max: Math.ceil(latest / MINUTES_PER_HOUR) * MINUTES_PER_HOUR,
    step,
  }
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
