import { describe, expect, it } from 'vitest'
import { DIRECT, ONE_STOP, OVERNIGHT } from '../test/fixtures'
import { arrangeItineraries, countByStops, findHighlights } from './results'

const ALL = [DIRECT, ONE_STOP, OVERNIGHT]
const ids = (list: { id: string }[]) => list.map((itinerary) => itinerary.id)

describe('arrangeItineraries', () => {
  it('sorts by duration, price or departure instant', () => {
    expect(ids(arrangeItineraries(ALL, 'duration', 'any'))).toEqual(['SP101', 'SP110-SP120', 'SP105'])
    expect(ids(arrangeItineraries(ALL, 'price', 'any'))).toEqual(['SP110-SP120', 'SP101', 'SP105'])
    expect(ids(arrangeItineraries(ALL, 'departure', 'any'))).toEqual(['SP105', 'SP101', 'SP110-SP120'])
  })

  it('filters by number of stops', () => {
    expect(ids(arrangeItineraries(ALL, 'duration', 0))).toEqual(['SP101', 'SP105'])
    expect(ids(arrangeItineraries(ALL, 'duration', 1))).toEqual(['SP110-SP120'])
    expect(arrangeItineraries(ALL, 'duration', 2)).toEqual([])
  })

  it('does not mutate the list it was given', () => {
    const original = [...ALL]
    arrangeItineraries(ALL, 'price', 'any')
    expect(ALL).toEqual(original)
  })
})

describe('summaries', () => {
  it('counts itineraries per number of stops', () => {
    expect(countByStops(ALL)).toEqual({ 0: 2, 1: 1 })
  })

  it('finds the fastest and the cheapest', () => {
    expect(findHighlights(ALL)).toEqual({ fastestId: 'SP101', cheapestId: 'SP110-SP120' })
    expect(findHighlights([])).toEqual({ fastestId: null, cheapestId: null })
  })
})
