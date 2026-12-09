import { Fragment } from 'react'
import type { Itinerary, Layover, Segment } from '../api/types'
import { aircraftName, calendarDaysBetween, dayOffsetLabel, formatDate, formatDuration, formatPrice, localTime, stopsLabel } from '../lib/format'

interface ItineraryCardProps {
  itinerary: Itinerary
  fastest: boolean
  cheapest: boolean
}

export function ItineraryCard({ itinerary, fastest, cheapest }: ItineraryCardProps) {
  const first = itinerary.segments[0]
  const last = itinerary.segments[itinerary.segments.length - 1]
  const via = itinerary.layovers.map((layover) => layover.airport.code).join(', ')
  const summary = `${first.origin.code} to ${last.destination.code}, ${stopsLabel(itinerary.stops).toLowerCase()}, ${formatDuration(itinerary.totalDurationMinutes)}, ${formatPrice(itinerary.totalPrice)}`

  return (
    <li className="card">
      <article aria-label={summary}>
        <header className="card__summary">
          <div className="card__endpoint">
            <ClockTime iso={itinerary.departureTime} referenceIso={itinerary.departureTime} large />
            <span className="card__code">{first.origin.code}</span>
          </div>
          <div className="card__journey">
            <span className="card__duration">{formatDuration(itinerary.totalDurationMinutes)}</span>
            <span className="card__track" aria-hidden="true">
              {itinerary.layovers.map((layover) => (
                <span key={layover.airport.code} className="card__stop-dot" />
              ))}
            </span>
            <span className="card__stops">
              {stopsLabel(itinerary.stops)}
              {via && ` · ${via}`}
            </span>
          </div>
          <div className="card__endpoint card__endpoint--end">
            <ClockTime iso={itinerary.arrivalTime} referenceIso={itinerary.departureTime} large />
            <span className="card__code">{last.destination.code}</span>
          </div>
          <div className="card__price">
            <span className="card__amount">{formatPrice(itinerary.totalPrice)}</span>
            <span className="card__badges">
              {fastest && <span className="badge badge--fastest">Fastest</span>}
              {cheapest && <span className="badge badge--cheapest">Cheapest</span>}
            </span>
          </div>
        </header>

        <ol className="legs">
          {itinerary.segments.map((segment, index) => (
            <Fragment key={segment.flightNumber}>
              <SegmentRow segment={segment} tripStartIso={itinerary.departureTime} onlySegment={itinerary.segments.length === 1} />
              {index < itinerary.layovers.length && <LayoverRow layover={itinerary.layovers[index]} />}
            </Fragment>
          ))}
        </ol>
      </article>
    </li>
  )
}

/**
 * A local clock time. When the calendar date differs from the day the trip started, a "+1" marker
 * is added, because "06:00" alone does not say which day.
 */
function ClockTime({ iso, referenceIso, large = false }: { iso: string; referenceIso: string; large?: boolean }) {
  const days = calendarDaysBetween(referenceIso, iso)
  return (
    <time className={large ? 'clock clock--large' : 'clock'} dateTime={iso} title={`${formatDate(iso)}, local time`}>
      {localTime(iso)}
      {days !== 0 && (
        <sup className="clock__day">
          {dayOffsetLabel(days)}
          <span className="visually-hidden"> {Math.abs(days) === 1 ? 'day' : 'days'}</span>
        </sup>
      )}
    </time>
  )
}

/**
 * One flight. On a direct itinerary the card's summary already shows this flight's times, duration
 * and price, so the row only adds what is new: which flight it is. On a connection the flight is
 * drawn as a stretch of a vertical timeline: departure, the flight itself, arrival. Read top to
 * bottom, the timeline is the journey in the order the traveller lives it.
 */
function SegmentRow({ segment, tripStartIso, onlySegment }: { segment: Segment; tripStartIso: string; onlySegment: boolean }) {
  const flight = [segment.flightNumber, segment.airline, segment.aircraft && aircraftName(segment.aircraft)]
  if (onlySegment) {
    return (
      <li className="leg leg--only">
        <div className="leg__route">
          <Place airport={segment.origin} />
          <span aria-hidden="true"> → </span>
          <span className="visually-hidden"> to </span>
          <Place airport={segment.destination} />
        </div>
        <FlightDetails details={flight} />
      </li>
    )
  }
  return (
    <li className="leg">
      <div className="timeline">
        <ClockTime iso={segment.departureTime} referenceIso={tripStartIso} />
        <span className="timeline__rail timeline__rail--departure" aria-hidden="true" />
        <span className="timeline__place">
          <span className="visually-hidden">Depart </span>
          <Place airport={segment.origin} />
        </span>
      </div>
      <div className="timeline">
        <span />
        <span className="timeline__rail" aria-hidden="true" />
        <FlightDetails details={[...flight, formatDuration(segment.durationMinutes), formatPrice(segment.price)]} />
      </div>
      <div className="timeline">
        <ClockTime iso={segment.arrivalTime} referenceIso={tripStartIso} />
        <span className="timeline__rail timeline__rail--arrival" aria-hidden="true" />
        <span className="timeline__place">
          <span className="visually-hidden">Arrive </span>
          <Place airport={segment.destination} />
        </span>
      </div>
    </li>
  )
}

function Place({ airport }: { airport: Segment['origin'] }) {
  return (
    <span className="place">
      {airport.city} <abbr title={airport.name}>{airport.code}</abbr>
    </span>
  )
}

function FlightDetails({ details }: { details: (string | null | undefined | false)[] }) {
  return (
    <div className="leg__meta">
      {details.filter(Boolean).map((detail, index, shown) => (
        // Each item keeps its separator, so a wrapped line never starts with a stray dot.
        <span key={index} className="leg__detail">
          {detail}
          {index < shown.length - 1 && ' · '}
        </span>
      ))}
    </div>
  )
}

function LayoverRow({ layover }: { layover: Layover }) {
  // Tight means exactly at the shortest layover the connection rules allow: 45m domestic, 90m international.
  const tight = layover.durationMinutes <= layover.minimumMinutes
  const tightLabel = `Tight connection (${formatDuration(layover.durationMinutes)})`
  return (
    <li className={`timeline layover${tight ? ' layover--tight' : ''}`}>
      <span />
      <span className="timeline__rail timeline__rail--layover" aria-hidden="true" />
      <div className="layover__body">
        <span className="layover__duration">{formatDuration(layover.durationMinutes)} layover</span>
        <span>
          in {layover.airport.city} ({layover.airport.code})
        </span>
        <span className="layover__type">{layover.type === 'DOMESTIC' ? 'Domestic' : 'International'} connection</span>
        {tight && (
          <span className="badge badge--warning" title={`The shortest connection allowed here is ${formatDuration(layover.minimumMinutes)}.`}>
            {tightLabel}
          </span>
        )}
      </div>
    </li>
  )
}
