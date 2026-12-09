import { useId, useMemo } from 'react'
import type { Itinerary } from '../api/types'
import { formatDuration, formatPrice, stopsLabel } from '../lib/format'
import { countByStops, sliderRange, TIMES_OF_DAY, timesOfDayPresent } from '../lib/results'
import type { Filters, SliderRange, TimeOfDay, TimeOfDayFilter } from '../lib/results'

interface ResultsFiltersProps {
  /** The full, unfiltered result list: it decides which controls and options are worth showing. */
  itineraries: Itinerary[]
  filters: Filters
  onChange: (filters: Filters) => void
}

const STOP_OPTIONS: (0 | 1 | 2)[] = [0, 1, 2]
const DURATION_STEP_MINUTES = 30
const PRICE_STEP = 10

/**
 * Controls for narrowing the results. A control only appears if it could change something for
 * this particular result list: no stops filter when every itinerary is direct, no price slider
 * when everything costs the same, and so on.
 */
export function ResultsFilters({ itineraries, filters, onChange }: ResultsFiltersProps) {
  const stopCounts = useMemo(() => countByStops(itineraries), [itineraries])
  const departures = useMemo(() => timesOfDayPresent(itineraries, 'departure'), [itineraries])
  const arrivals = useMemo(() => timesOfDayPresent(itineraries, 'arrival'), [itineraries])
  const durationRange = useMemo(
    () => sliderRange(itineraries.map((itinerary) => itinerary.totalDurationMinutes), DURATION_STEP_MINUTES),
    [itineraries],
  )
  const priceRange = useMemo(() => sliderRange(itineraries.map((itinerary) => itinerary.totalPrice), PRICE_STEP), [itineraries])

  const stopChoices = STOP_OPTIONS.filter((option) => stopCounts[option])
  const showStops = stopChoices.length > 1
  const showDeparture = departures.size > 1
  const showArrival = arrivals.size > 1
  if (!showStops && !showDeparture && !showArrival && !durationRange && !priceRange) return null

  const set = (change: Partial<Filters>) => onChange({ ...filters, ...change })

  return (
    <div className="filters">
      {showStops && (
        <div className="filters__stops" role="group" aria-label="Filter by number of stops">
          <button type="button" className="chip" aria-pressed={filters.stops === 'any'} onClick={() => set({ stops: 'any' })}>
            Any stops <span className="chip__count">{itineraries.length}</span>
          </button>
          {stopChoices.map((option) => (
            <button key={option} type="button" className="chip" aria-pressed={filters.stops === option} onClick={() => set({ stops: option })}>
              {stopsLabel(option)} <span className="chip__count">{stopCounts[option]}</span>
            </button>
          ))}
        </div>
      )}

      {(showDeparture || showArrival || durationRange || priceRange) && (
        <div className="filters__grid">
          {showDeparture && (
            <TimeOfDaySelect label="Departure time" value={filters.departure} available={departures} onChange={(departure) => set({ departure })} />
          )}
          {showArrival && (
            <TimeOfDaySelect label="Arrival time" value={filters.arrival} available={arrivals} onChange={(arrival) => set({ arrival })} />
          )}
          {durationRange && (
            <LimitSlider
              label="Total duration"
              range={durationRange}
              value={filters.maxDurationMinutes}
              format={formatDuration}
              onChange={(maxDurationMinutes) => set({ maxDurationMinutes })}
            />
          )}
          {priceRange && (
            <LimitSlider label="Total price" range={priceRange} value={filters.maxPrice} format={formatPrice} onChange={(maxPrice) => set({ maxPrice })} />
          )}
        </div>
      )}
    </div>
  )
}

interface TimeOfDaySelectProps {
  label: string
  value: TimeOfDayFilter
  /** Periods that have at least one itinerary; the others are shown disabled. */
  available: Set<TimeOfDay>
  onChange: (value: TimeOfDayFilter) => void
}

function TimeOfDaySelect({ label, value, available, onChange }: TimeOfDaySelectProps) {
  const id = useId()
  return (
    <div className="filter">
      <label className="filter__label" htmlFor={id}>
        {label}
      </label>
      <select id={id} className="filter__select" value={value} onChange={(event) => onChange(event.target.value as TimeOfDayFilter)}>
        <option value="any">Any time</option>
        {TIMES_OF_DAY.map((period) => (
          <option key={period.value} value={period.value} disabled={!available.has(period.value)}>
            {period.label} ({period.range})
          </option>
        ))}
      </select>
    </div>
  )
}

interface LimitSliderProps {
  label: string
  range: SliderRange
  /** Current limit, or null for no limit (the slider then sits at its maximum). */
  value: number | null
  format: (value: number) => string
  onChange: (value: number | null) => void
}

/** "No more than X" slider. Fully to the right means no limit. */
function LimitSlider({ label, range, value, format, onChange }: LimitSliderProps) {
  const id = useId()
  const position = value ?? range.max
  const description = value === null ? 'Any' : `Up to ${format(value)}`
  return (
    <div className="filter">
      <label className="filter__label" htmlFor={id}>
        {label}
        <span className="filter__value">{description}</span>
      </label>
      <input
        id={id}
        className="filter__range"
        type="range"
        min={range.min}
        max={range.max}
        step={range.step}
        value={position}
        aria-valuetext={description}
        onChange={(event) => {
          const next = Number(event.target.value)
          onChange(next >= range.max ? null : next)
        }}
      />
    </div>
  )
}
