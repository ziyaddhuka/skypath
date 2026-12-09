import { describe, expect, it } from 'vitest'
import { DIRECT, ONE_STOP, OVERNIGHT } from '../test/fixtures'
import { arrangeItineraries, countActiveFilters, countByStops, findHighlights, minutesOfDay, NO_FILTERS, sliderRange, timeWindowRange } from './results'
import type { Filters } from './results'

// DIRECT:    08:30 -> 11:45, 6h 15m,  $299, direct
// ONE_STOP:  09:00 -> 13:30, 7h 30m,  $214, 1 stop
// OVERNIGHT: 06:00 -> 00:15 next day, 21h 15m, $450, direct
const ALL = [DIRECT, ONE_STOP, OVERNIGHT]
const ids = (list: { id: string }[]) => list.map((itinerary) => itinerary.id)
const filtered = (filters: Partial<Filters>) => ids(arrangeItineraries(ALL, 'duration', { ...NO_FILTERS, ...filters }))

describe('sorting', () => {
  it('sorts by duration, price or departure instant', () => {
    expect(ids(arrangeItineraries(ALL, 'duration', NO_FILTERS))).toEqual(['SP101', 'SP110-SP120', 'SP105'])
    expect(ids(arrangeItineraries(ALL, 'price', NO_FILTERS))).toEqual(['SP110-SP120', 'SP101', 'SP105'])
    expect(ids(arrangeItineraries(ALL, 'departure', NO_FILTERS))).toEqual(['SP105', 'SP101', 'SP110-SP120'])
  })

  it('does not mutate the list it was given', () => {
    const original = [...ALL]
    arrangeItineraries(ALL, 'price', NO_FILTERS)
    expect(ALL).toEqual(original)
  })
})

describe('minutesOfDay', () => {
  it('counts minutes after local midnight', () => {
    expect(minutesOfDay('2024-03-15T00:00:00-04:00')).toBe(0)
    expect(minutesOfDay('2024-03-15T08:30:00-04:00')).toBe(510)
    expect(minutesOfDay('2024-03-15T23:59:00-04:00')).toBe(1439)
  })

  it('uses the airport clock, not UTC or the browser clock', () => {
    // 09:00 in Sydney is 22:00 UTC the previous day; on the departure board it is 09:00.
    expect(minutesOfDay('2024-03-15T09:00:00+11:00')).toBe(540)
  })
})

describe('filtering', () => {
  it('keeps everything when no filter is set', () => {
    expect(filtered({})).toEqual(['SP101', 'SP110-SP120', 'SP105'])
  })

  it('filters by number of stops', () => {
    expect(filtered({ stops: 0 })).toEqual(['SP101', 'SP105'])
    expect(filtered({ stops: 1 })).toEqual(['SP110-SP120'])
    expect(filtered({ stops: 2 })).toEqual([])
  })

  it('filters by departure time window, both ends inclusive', () => {
    expect(filtered({ departure: { from: 8 * 60, to: 9 * 60 } })).toEqual(['SP101', 'SP110-SP120'])
    expect(filtered({ departure: { from: 510, to: 510 } })).toEqual(['SP101'])
    expect(filtered({ departure: { from: 6 * 60, to: 8 * 60 } })).toEqual(['SP105'])
    expect(filtered({ departure: { from: 18 * 60, to: 24 * 60 } })).toEqual([])
  })

  it('filters by arrival time window on the arrival airport clock', () => {
    expect(filtered({ arrival: { from: 11 * 60, to: 12 * 60 } })).toEqual(['SP101'])
    expect(filtered({ arrival: { from: 12 * 60, to: 14 * 60 } })).toEqual(['SP110-SP120'])
    // Lands at 00:15 the next day: the window is about the clock time, whatever the date.
    expect(filtered({ arrival: { from: 0, to: 60 } })).toEqual(['SP105'])
  })

  it('filters by maximum total duration, inclusive', () => {
    expect(filtered({ maxDurationMinutes: 450 })).toEqual(['SP101', 'SP110-SP120'])
    expect(filtered({ maxDurationMinutes: 449 })).toEqual(['SP101'])
  })

  it('filters by maximum price, inclusive', () => {
    expect(filtered({ maxPrice: 299 })).toEqual(['SP101', 'SP110-SP120'])
    expect(filtered({ maxPrice: 298.99 })).toEqual(['SP110-SP120'])
  })

  it('combines filters: an itinerary must pass all of them', () => {
    expect(filtered({ stops: 0, maxPrice: 300 })).toEqual(['SP101'])
    expect(filtered({ stops: 1, arrival: { from: 6 * 60, to: 12 * 60 } })).toEqual([])
    expect(filtered({ departure: { from: 8 * 60, to: 10 * 60 }, arrival: { from: 13 * 60, to: 14 * 60 } })).toEqual(['SP110-SP120'])
  })

  it('counts the filters in use', () => {
    expect(countActiveFilters(NO_FILTERS)).toBe(0)
    expect(countActiveFilters({ ...NO_FILTERS, stops: 0, maxPrice: 300 })).toBe(2)
    expect(countActiveFilters({ ...NO_FILTERS, departure: { from: 0, to: 60 } })).toBe(1)
  })
})

describe('what the filters can offer', () => {
  it('counts itineraries per number of stops', () => {
    expect(countByStops(ALL)).toEqual({ 0: 2, 1: 1 })
  })

  it('sizes a time window to the whole hours around the times that occur', () => {
    // Departures 06:00, 08:30, 09:00; arrivals 00:15, 11:45, 13:30.
    expect(timeWindowRange(ALL, 'departure', 30)).toEqual({ min: 6 * 60, max: 9 * 60, step: 30 })
    expect(timeWindowRange(ALL, 'arrival', 30)).toEqual({ min: 0, max: 14 * 60, step: 30 })
  })

  it('offers no time window when every itinerary has the same time', () => {
    expect(timeWindowRange([DIRECT], 'departure', 30)).toBeNull()
    expect(timeWindowRange([DIRECT, { ...ONE_STOP, departureTime: DIRECT.departureTime }], 'departure', 30)).toBeNull()
    expect(timeWindowRange([], 'departure', 30)).toBeNull()
  })

  it('builds a slider range that can keep the smallest value and release everything', () => {
    // 375, 450 and 1275 minutes on a 30-minute step.
    expect(sliderRange([375, 450, 1275], 30)).toEqual({ min: 390, max: 1290, step: 30 })
  })

  it('offers no slider when there is nothing to narrow', () => {
    expect(sliderRange([375, 380], 30)).toBeNull()
    expect(sliderRange([], 30)).toBeNull()
  })
})

describe('findHighlights', () => {
  it('finds the fastest and the cheapest', () => {
    expect(findHighlights(ALL)).toEqual({ fastestId: 'SP101', cheapestId: 'SP110-SP120' })
    expect(findHighlights([])).toEqual({ fastestId: null, cheapestId: null })
  })
})
