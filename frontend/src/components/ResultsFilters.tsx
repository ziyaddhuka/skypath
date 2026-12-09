import { useId, useMemo } from 'react'
import type { CSSProperties } from 'react'
import type { Itinerary } from '../api/types'
import { formatClock, formatDuration, formatPrice, stopsLabel } from '../lib/format'
import { countByStops, sliderRange, timeWindowRange } from '../lib/results'
import type { Filters, SliderRange, TimeWindow } from '../lib/results'

interface ResultsFiltersProps {
  /** The full, unfiltered result list: it decides which controls are worth showing. */
  itineraries: Itinerary[]
  filters: Filters
  onChange: (filters: Filters) => void
}

const STOP_OPTIONS: (0 | 1 | 2)[] = [0, 1, 2]
const TIME_STEP_MINUTES = 30
const DURATION_STEP_MINUTES = 30
const PRICE_STEP = 10

/**
 * Controls for narrowing the results. A control only appears if it could change something for
 * this particular result list: no stops filter when every itinerary is direct, no price slider
 * when everything costs the same, and so on.
 */
export function ResultsFilters({ itineraries, filters, onChange }: ResultsFiltersProps) {
  const stopCounts = useMemo(() => countByStops(itineraries), [itineraries])
  const departureRange = useMemo(() => timeWindowRange(itineraries, 'departure', TIME_STEP_MINUTES), [itineraries])
  const arrivalRange = useMemo(() => timeWindowRange(itineraries, 'arrival', TIME_STEP_MINUTES), [itineraries])
  const durationRange = useMemo(
    () => sliderRange(itineraries.map((itinerary) => itinerary.totalDurationMinutes), DURATION_STEP_MINUTES),
    [itineraries],
  )
  const priceRange = useMemo(() => sliderRange(itineraries.map((itinerary) => itinerary.totalPrice), PRICE_STEP), [itineraries])

  const stopChoices = STOP_OPTIONS.filter((option) => stopCounts[option])
  const showStops = stopChoices.length > 1
  const showSliders = departureRange || arrivalRange || durationRange || priceRange
  if (!showStops && !showSliders) return null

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

      {showSliders && (
        <div className="filters__grid">
          {departureRange && (
            <TimeWindowSlider label="Departure time" range={departureRange} value={filters.departure} onChange={(departure) => set({ departure })} />
          )}
          {arrivalRange && (
            <TimeWindowSlider label="Arrival time" range={arrivalRange} value={filters.arrival} onChange={(arrival) => set({ arrival })} />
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

/** How far along the slider a value sits, as a CSS percentage. */
function percentAlong(value: number, range: SliderRange): string {
  return `${((value - range.min) / (range.max - range.min)) * 100}%`
}

interface TimeWindowSliderProps {
  label: string
  range: SliderRange
  /** Current window, or null for any time (both handles then sit at the ends). */
  value: TimeWindow | null
  onChange: (value: TimeWindow | null) => void
}

/**
 * Two-handled slider for an earliest and a latest time. HTML has no such control, so this is two
 * native range inputs laid over one track. Each keeps its own label and full keyboard support.
 * The handles cannot cross.
 */
function TimeWindowSlider({ label, range, value, onChange }: TimeWindowSliderProps) {
  const from = value?.from ?? range.min
  const to = value?.to ?? range.max
  const description = value === null ? 'Any time' : `${formatClock(from)} – ${formatClock(to)}`
  const noun = label.toLowerCase()

  function update(nextFrom: number, nextTo: number) {
    // Both handles back at the ends means "no window", not a window that happens to span everything.
    onChange(nextFrom <= range.min && nextTo >= range.max ? null : { from: nextFrom, to: nextTo })
  }

  const fill: CSSProperties = { left: percentAlong(from, range), right: `calc(100% - ${percentAlong(to, range)})` }
  // When both handles are pushed to the right end, the lower one must be on top or neither can be
  // dragged back.
  const lowerOnTop = from - range.min > (range.max - range.min) / 2

  return (
    <div className="filter" role="group" aria-label={label}>
      <div className="filter__label">
        {label}
        <span className="filter__value">{description}</span>
      </div>
      <div className="slider">
        <div className="slider__track">
          <div className="slider__fill" style={fill} />
        </div>
        <input
          className="slider__input"
          style={{ zIndex: lowerOnTop ? 2 : 1 }}
          type="range"
          min={range.min}
          max={range.max}
          step={range.step}
          value={from}
          aria-label={`Earliest ${noun}`}
          aria-valuetext={formatClock(from)}
          onChange={(event) => update(Math.min(Number(event.target.value), to), to)}
        />
        <input
          className="slider__input"
          style={{ zIndex: lowerOnTop ? 1 : 2 }}
          type="range"
          min={range.min}
          max={range.max}
          step={range.step}
          value={to}
          aria-label={`Latest ${noun}`}
          aria-valuetext={formatClock(to)}
          onChange={(event) => update(from, Math.max(Number(event.target.value), from))}
        />
      </div>
    </div>
  )
}

interface LimitSliderProps {
  label: string
  range: SliderRange
  /** Current limit, or null for no limit (the handle then sits at the right end). */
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
      <div className="slider">
        <div className="slider__track">
          <div className="slider__fill" style={{ left: 0, right: `calc(100% - ${percentAlong(position, range)})` }} />
        </div>
        <input
          id={id}
          className="slider__input slider__input--single"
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
    </div>
  )
}
