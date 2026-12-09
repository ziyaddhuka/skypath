/** Shapes returned by the SkyPath API. Kept in one place so the UI never guesses at field names. */

export interface Airport {
  code: string
  name: string
  city: string
  country: string
  timezone: string
}

export interface Segment {
  flightNumber: string
  airline: string | null
  aircraft: string | null
  origin: Airport
  destination: Airport
  /** ISO 8601 with the airport's UTC offset, e.g. 2024-03-15T08:30:00-04:00 */
  departureTime: string
  arrivalTime: string
  durationMinutes: number
  price: number
}

export type ConnectionType = 'DOMESTIC' | 'INTERNATIONAL'

export interface Layover {
  airport: Airport
  durationMinutes: number
  type: ConnectionType
  minimumMinutes: number
}

export interface Itinerary {
  id: string
  stops: number
  departureTime: string
  arrivalTime: string
  totalDurationMinutes: number
  totalPrice: number
  segments: Segment[]
  /** layovers[i] is the wait between segments[i] and segments[i + 1] */
  layovers: Layover[]
}

export interface SearchResponse {
  origin: Airport
  destination: Airport
  date: string
  count: number
  itineraries: Itinerary[]
}

export interface DatasetSummary {
  airportCount: number
  flightCount: number
  firstDepartureDate: string | null
  lastDepartureDate: string | null
}

export type SearchField = 'origin' | 'destination' | 'date'

export interface FieldError {
  field: string
  code: string
  message: string
}

export interface SearchParams {
  origin: string
  destination: string
  date: string
}
