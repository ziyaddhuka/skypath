import { useMemo, useState } from 'react'
import type { SearchResponse } from '../api/types'
import { formatDate } from '../lib/format'
import { arrangeItineraries, countActiveFilters, findHighlights, NO_FILTERS } from '../lib/results'
import type { Filters, SortKey } from '../lib/results'
import { Message } from './Feedback'
import { ItineraryCard } from './ItineraryCard'
import { ResultsFilters } from './ResultsFilters'

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'duration', label: 'Shortest trip' },
  { value: 'price', label: 'Lowest price' },
  { value: 'departure', label: 'Earliest departure' },
]

/** Non-empty results, with client-side sorting and filtering. Neither ever refetches. */
export function Results({ data }: { data: SearchResponse }) {
  const [sort, setSort] = useState<SortKey>('duration')
  const [filters, setFilters] = useState<Filters>(NO_FILTERS)

  const highlights = useMemo(() => findHighlights(data.itineraries), [data.itineraries])
  const visible = useMemo(() => arrangeItineraries(data.itineraries, sort, filters), [data.itineraries, sort, filters])
  const activeFilters = countActiveFilters(filters)
  // Sorting one result, or calling it "fastest", says nothing.
  const canCompare = data.count > 1
  const itineraryWord = data.count === 1 ? 'itinerary' : 'itineraries'
  // Spell out what a city code stood for, so "NYC" is never a mystery: "NYC covers JFK, LGA, EWR".
  const cityNotes = [data.origin, data.destination]
    .filter((place) => place.type === 'CITY' && place.airports.length > 1)
    .map((place) => `${place.code} covers ${place.airports.join(', ')}`)

  return (
    <section className="results" aria-labelledby="results-heading">
      <div className="results__header">
        <div>
          <h2 id="results-heading" className="results__title">
            {data.origin.city} ({data.origin.code}) to {data.destination.city} ({data.destination.code})
          </h2>
          <p className="results__subtitle">
            {formatDate(data.date)} · {data.count} {itineraryWord} · times are local to each airport
          </p>
          {cityNotes.length > 0 && <p className="results__subtitle">{cityNotes.join(' · ')}</p>}
        </div>
        {canCompare && (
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

      {canCompare && <ResultsFilters itineraries={data.itineraries} filters={filters} onChange={setFilters} />}

      {activeFilters > 0 && (
        <p className="results__filtered" role="status">
          Showing {visible.length} of {data.count} {itineraryWord}
          <button type="button" className="link-button" onClick={() => setFilters(NO_FILTERS)}>
            Clear {activeFilters === 1 ? 'filter' : 'filters'}
          </button>
        </p>
      )}

      {visible.length === 0 ? (
        <Message tone="neutral" title="No itineraries match these filters" action={{ label: 'Clear filters', onClick: () => setFilters(NO_FILTERS) }}>
          <p>Try widening the times, duration or price.</p>
        </Message>
      ) : (
        <ol className="cards">
          {visible.map((itinerary) => (
            <ItineraryCard
              key={itinerary.id}
              itinerary={itinerary}
              fastest={canCompare && itinerary.id === highlights.fastestId}
              cheapest={canCompare && itinerary.id === highlights.cheapestId}
            />
          ))}
        </ol>
      )}
    </section>
  )
}
