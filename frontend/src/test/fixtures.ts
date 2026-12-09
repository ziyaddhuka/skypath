import type { Airport, City, Itinerary, SearchLocation, SearchResponse, Segment } from '../api/types'
import { buildPlaces } from '../lib/places'

export const JFK: Airport = { code: 'JFK', name: 'John F. Kennedy International', city: 'New York', country: 'US', timezone: 'America/New_York' }
export const LGA: Airport = { code: 'LGA', name: 'LaGuardia Airport', city: 'New York', country: 'US', timezone: 'America/New_York' }
export const ORD: Airport = { code: 'ORD', name: "O'Hare International", city: 'Chicago', country: 'US', timezone: 'America/Chicago' }
export const LAX: Airport = { code: 'LAX', name: 'Los Angeles International', city: 'Los Angeles', country: 'US', timezone: 'America/Los_Angeles' }
export const SYD: Airport = { code: 'SYD', name: 'Sydney Kingsford Smith', city: 'Sydney', country: 'AU', timezone: 'Australia/Sydney' }

export const AIRPORTS: Airport[] = [JFK, LGA, ORD, LAX, SYD]

export const CITIES: City[] = [
  { code: 'NYC', name: 'New York', country: 'US', airports: ['JFK', 'LGA'] },
  { code: 'CHI', name: 'Chicago', country: 'US', airports: ['ORD'] },
]

export const PLACES = buildPlaces(AIRPORTS, CITIES)

export function airportLocation(airport: Airport): SearchLocation {
  return { type: 'AIRPORT', code: airport.code, name: airport.name, city: airport.city, country: airport.country, airports: [airport.code] }
}

export const NYC_LOCATION: SearchLocation = { type: 'CITY', code: 'NYC', name: 'New York', city: 'New York', country: 'US', airports: ['JFK', 'LGA'] }

function segment(flightNumber: string, origin: Airport, destination: Airport, departureTime: string, arrivalTime: string, durationMinutes: number, price: number): Segment {
  return { flightNumber, airline: 'SkyPath Airways', aircraft: 'A320', origin, destination, departureTime, arrivalTime, durationMinutes, price }
}

export const DIRECT: Itinerary = {
  id: 'SP101',
  stops: 0,
  departureTime: '2024-03-15T08:30:00-04:00',
  arrivalTime: '2024-03-15T11:45:00-07:00',
  totalDurationMinutes: 375,
  totalPrice: 299,
  segments: [segment('SP101', JFK, LAX, '2024-03-15T08:30:00-04:00', '2024-03-15T11:45:00-07:00', 375, 299)],
  layovers: [],
}

export const ONE_STOP: Itinerary = {
  id: 'SP110-SP120',
  stops: 1,
  departureTime: '2024-03-15T09:00:00-04:00',
  arrivalTime: '2024-03-15T13:30:00-07:00',
  totalDurationMinutes: 450,
  totalPrice: 214,
  segments: [
    segment('SP110', JFK, ORD, '2024-03-15T09:00:00-04:00', '2024-03-15T10:30:00-05:00', 150, 99),
    segment('SP120', ORD, LAX, '2024-03-15T11:15:00-05:00', '2024-03-15T13:30:00-07:00', 255, 115),
  ],
  layovers: [{ airport: ORD, durationMinutes: 45, type: 'DOMESTIC', minimumMinutes: 45 }],
}

/** Leaves late, lands the next local day. */
export const OVERNIGHT: Itinerary = {
  id: 'SP105',
  stops: 0,
  departureTime: '2024-03-15T06:00:00-04:00',
  arrivalTime: '2024-03-16T00:15:00-07:00',
  totalDurationMinutes: 1275,
  totalPrice: 450,
  segments: [segment('SP105', JFK, LAX, '2024-03-15T06:00:00-04:00', '2024-03-16T00:15:00-07:00', 1275, 450)],
  layovers: [],
}

export function searchResponse(itineraries: Itinerary[], date = '2024-03-15'): SearchResponse {
  return { origin: airportLocation(JFK), destination: airportLocation(LAX), date, count: itineraries.length, itineraries }
}
