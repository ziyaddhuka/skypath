import { useMemo, useState } from 'react'
import type { SearchResponse } from '../api/types'
import { formatDate, stopsLabel } from '../lib/format'
import { arrangeItineraries, countByStops, findHighlights } from '../lib/results'
import type { SortKey, StopsFilter } from '../lib/results'
import { ItineraryCard } from './ItineraryCard'

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'duration', label: 'Shortest trip' },
  { value: 'price', label: 'Lowest price' },
  { value: 'departure', label: 'Earliest departure' },
]

const STOP_OPTIONS: (0 | 1 | 2)[] = [0, 1, 2]

/** Non-empty results, with client-side sorting and filtering. Sorting never refetches. */
export function Results({ data }: { data: SearchResponse }) {
  const [sort, setSort] = useState<SortKey>('duration')
  const [stops, setStops] = useState<StopsFilter>('any')

  const counts = useMemo(() => countByStops(data.itineraries), [data.itineraries])
  const highlights = useMemo(() => findHighlights(data.itineraries), [data.itineraries])
  const visible = useMemo(() => arrangeItineraries(data.itineraries, sort, stops), [data.itineraries, sort, stops])
  // Only offer choices that change something: a stop count nobody has, or sorting one result, is noise.
  const stopChoices = STOP_OPTIONS.filter((option) => counts[option])
  const canFilter = stopChoices.length > 1
  const canSort = data.count > 1

  return (
    <section className="results" aria-labelledby="results-heading">
      <div className="results__header">
        <div>
          <h2 id="results-heading" className="results__title">
            {data.origin.city} ({data.origin.code}) to {data.destination.city} ({data.destination.code})
          </h2>
          <p className="results__subtitle">
            {formatDate(data.date)} · {data.count} {data.count === 1 ? 'itinerary' : 'itineraries'} · times are local to each airport
          </p>
        </div>
        {canSort && (
          <label className="sort">
            <span className="sort__label">Sort by</span>
            <select className="sort__select" value={sort} onChange={(event) => setSort(event.target.value as SortKey)}>
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {canFilter && (
        <div className="filters" role="group" aria-label="Filter by number of stops">
          <button type="button" className="chip" aria-pressed={stops === 'any'} onClick={() => setStops('any')}>
            All <span className="chip__count">{data.count}</span>
          </button>
          {stopChoices.map((option) => (
            <button key={option} type="button" className="chip" aria-pressed={stops === option} onClick={() => setStops(option)}>
              {stopsLabel(option)} <span className="chip__count">{counts[option]}</span>
            </button>
          ))}
        </div>
      )}

      <ol className="cards">
        {visible.map((itinerary) => (
          <ItineraryCard
            key={itinerary.id}
            itinerary={itinerary}
            // "Fastest of one" says nothing, so badges need something to compare against.
            fastest={canSort && itinerary.id === highlights.fastestId}
            cheapest={canSort && itinerary.id === highlights.cheapestId}
          />
        ))}
      </ol>
    </section>
  )
}
