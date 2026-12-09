import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import type { SearchResponse } from './api/types'
import { AIRPORTS, CITIES, DIRECT, NYC_LOCATION, ONE_STOP, OVERNIGHT, airportLocation, LAX, searchResponse } from './test/fixtures'

type SearchHandler = (query: URLSearchParams) => Response | Promise<Response>

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

const DATASET = { airportCount: 5, flightCount: 10, firstDepartureDate: '2024-03-15', lastDepartureDate: '2024-03-16' }

/** Replaces fetch with a tiny fake API. Returns the mock so tests can inspect the calls made. */
function mockApi(onSearch: SearchHandler = () => json(searchResponse([DIRECT, ONE_STOP, OVERNIGHT]))) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input), 'http://localhost')
    if (url.pathname === '/api/airports') return json(AIRPORTS)
    if (url.pathname === '/api/cities') return json(CITIES)
    if (url.pathname === '/api/dataset') return json(DATASET)
    if (url.pathname === '/api/search') return onSearch(url.searchParams)
    return json({ title: 'Not Found' }, 404)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function searchCalls(fetchMock: ReturnType<typeof mockApi>): string[] {
  return fetchMock.mock.calls.map(([input]) => String(input)).filter((url) => url.startsWith('/api/search'))
}

async function fillAndSubmit(origin: string, destination: string) {
  const user = userEvent.setup()
  // Wait for the default date so the form is complete.
  await waitFor(() => expect(screen.getByLabelText('Departure date')).toHaveValue('2024-03-15'))
  if (origin) await user.type(screen.getByLabelText('From'), origin)
  if (destination) await user.type(screen.getByLabelText('To'), destination)
  await user.click(screen.getByRole('button', { name: 'Search flights' }))
  return user
}

beforeEach(() => {
  window.history.replaceState(null, '', '/')
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('App', () => {
  it('starts with a prompt and defaults the date to the first day with flights', async () => {
    mockApi()
    render(<App />)

    expect(screen.getByRole('heading', { name: 'Where would you like to go?' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText('Departure date')).toHaveValue('2024-03-15'))
  })

  it('searches and shows segments, layovers, total duration and price', async () => {
    const fetchMock = mockApi()
    render(<App />)
    await fillAndSubmit('JFK', 'LAX')

    const connection = await screen.findByRole('article', { name: /1 stop/ })
    expect(searchCalls(fetchMock)).toEqual(['/api/search?origin=JFK&destination=LAX&date=2024-03-15'])
    expect(screen.getByRole('heading', { name: 'New York (JFK) to Los Angeles (LAX)' })).toBeInTheDocument()
    expect(screen.getAllByRole('article')).toHaveLength(3)

    const card = within(connection)
    expect(card.getByText('7h 30m')).toBeInTheDocument()
    expect(card.getByText('$214.00')).toBeInTheDocument()
    expect(connection).toHaveTextContent('SP110 · SkyPath Airways · Airbus A320 · 2h 30m · $99.00')
    expect(connection).toHaveTextContent('SP120 · SkyPath Airways · Airbus A320 · 4h 15m · $115.00')
    expect(card.getByText('45m layover')).toBeInTheDocument()
    expect(card.getByText('in Chicago (ORD)')).toBeInTheDocument()
    expect(card.getByText('Domestic connection')).toBeInTheDocument()
    expect(card.getByText('Tight · minimum is 45m')).toBeInTheDocument()
    expect(card.getByText('Cheapest')).toBeInTheDocument()
  })

  it('searches a whole city and says which airports that covered', async () => {
    const fromJfk = DIRECT
    const fromLga = {
      ...ONE_STOP,
      segments: [{ ...ONE_STOP.segments[0], origin: AIRPORTS[1] }, ONE_STOP.segments[1]],
    }
    const response = { ...searchResponse([fromJfk, fromLga]), origin: NYC_LOCATION, destination: airportLocation(LAX) }
    const fetchMock = mockApi(() => json(response))
    render(<App />)
    await fillAndSubmit('NYC', 'LAX')

    expect(await screen.findByRole('heading', { name: 'New York (NYC) to Los Angeles (LAX)' })).toBeInTheDocument()
    expect(searchCalls(fetchMock)).toEqual(['/api/search?origin=NYC&destination=LAX&date=2024-03-15'])
    expect(screen.getByText('NYC covers JFK, LGA')).toBeInTheDocument()
    expect(screen.getAllByRole('article')).toHaveLength(2)
  })

  it('turns a typed city name into the city code, and offers the city first', async () => {
    mockApi()
    render(<App />)
    const user = userEvent.setup()
    const from = screen.getByLabelText('From')
    await waitFor(() => expect(screen.getByLabelText('Departure date')).toHaveValue('2024-03-15'))

    await user.type(from, 'new york')
    const options = within(screen.getByRole('listbox', { name: 'From suggestions' })).getAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual([
      'NYCNew YorkAll airports (JFK, LGA)',
      'JFKNew YorkJohn F. Kennedy International',
      'LGANew YorkLaGuardia Airport',
    ])

    await user.tab()
    expect(from).toHaveValue('NYC')
    expect(screen.getByText('New York · All airports (JFK, LGA)')).toBeInTheDocument()
  })

  it('rejects a city together with one of its own airports', async () => {
    const fetchMock = mockApi()
    render(<App />)
    await fillAndSubmit('NYC', 'JFK')

    expect(screen.getByText('Origin and destination must be different places.')).toBeInTheDocument()
    expect(searchCalls(fetchMock)).toEqual([])
  })

  it('shows airport-local times and marks next-day arrivals', async () => {
    mockApi()
    render(<App />)
    await fillAndSubmit('JFK', 'LAX')

    const overnight = within(await screen.findByRole('article', { name: /21h 15m/ }))
    expect(overnight.getByText('00:15', { exact: false })).toBeInTheDocument()
    expect(overnight.getByText('+1')).toBeInTheDocument()

    const direct = within(screen.getByRole('article', { name: /6h 15m/ }))
    expect(direct.getByText('08:30')).toBeInTheDocument()
    expect(direct.queryByText('+1')).not.toBeInTheDocument()
  })

  it('does not repeat times, duration or price on a direct flight', async () => {
    mockApi()
    render(<App />)
    await fillAndSubmit('JFK', 'LAX')

    // Direct: each figure appears once, in the summary; the row below only names the flight.
    const directCard = await screen.findByRole('article', { name: /6h 15m/ })
    const direct = within(directCard)
    expect(direct.getAllByText('08:30')).toHaveLength(1)
    expect(direct.getAllByText('11:45')).toHaveLength(1)
    expect(direct.getAllByText(/6h 15m/)).toHaveLength(1)
    expect(direct.getAllByText(/\$299\.00/)).toHaveLength(1)
    expect(directCard).toHaveTextContent('New York JFK')
    expect(directCard).toHaveTextContent('Los Angeles LAX')
    expect(directCard).toHaveTextContent(/SP101 · SkyPath Airways · Airbus A320$/)

    // Connection: every leg keeps its own times, duration and price.
    const connection = within(screen.getByRole('article', { name: /1 stop/ }))
    expect(connection.getByText('10:30')).toBeInTheDocument()
    expect(connection.getByText('11:15')).toBeInTheDocument()
  })

  it('validates the form before calling the API', async () => {
    const fetchMock = mockApi()
    render(<App />)
    const user = await fillAndSubmit('', '')

    expect(screen.getByText('Enter an origin airport or city.')).toBeInTheDocument()
    expect(screen.getByText('Enter a destination airport or city.')).toBeInTheDocument()
    expect(screen.getByLabelText('From')).toHaveFocus()
    expect(screen.getByLabelText('From')).toBeInvalid()
    expect(searchCalls(fetchMock)).toEqual([])

    // Typing clears that field's error straight away.
    await user.type(screen.getByLabelText('From'), 'J')
    expect(screen.queryByText('Enter an origin airport or city.')).not.toBeInTheDocument()
  })

  it('rejects an unknown airport and the same airport twice', async () => {
    const fetchMock = mockApi()
    render(<App />)
    const user = await fillAndSubmit('XXX', 'LAX')

    expect(screen.getByText('Unknown airport or city code XXX.')).toBeInTheDocument()

    await user.clear(screen.getByLabelText('From'))
    await user.type(screen.getByLabelText('From'), 'LAX')
    await user.click(screen.getByRole('button', { name: 'Search flights' }))

    expect(screen.getByText('Origin and destination must be different places.')).toBeInTheDocument()
    expect(searchCalls(fetchMock)).toEqual([])
  })

  it('shows a loading state while the search is in flight', async () => {
    let finish: (response: Response) => void = () => undefined
    mockApi(() => new Promise<Response>((resolve) => (finish = resolve)))
    render(<App />)
    await fillAndSubmit('JFK', 'LAX')

    expect(await screen.findByText('Searching for flights…')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Searching…' })).toBeDisabled()

    finish(json(searchResponse([DIRECT])))
    expect(await screen.findByRole('article')).toBeInTheDocument()
    expect(screen.queryByText('Searching for flights…')).not.toBeInTheDocument()
  })

  it('shows an empty state, and offers a date that has flights when the date is outside the schedule', async () => {
    const empty: SearchResponse = searchResponse([], '2025-01-01')
    const fetchMock = mockApi((query) => json(query.get('date') === '2025-01-01' ? empty : searchResponse([DIRECT])))
    window.history.replaceState(null, '', '/?origin=JFK&destination=LAX&date=2025-01-01')
    render(<App />)

    expect(await screen.findByRole('heading', { name: 'No itineraries found' })).toBeInTheDocument()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Search Fri, Mar 15, 2024 instead' }))

    expect(await screen.findByRole('article')).toBeInTheDocument()
    expect(searchCalls(fetchMock).at(-1)).toBe('/api/search?origin=JFK&destination=LAX&date=2024-03-15')
    expect(screen.getByLabelText('Departure date')).toHaveValue('2024-03-15')
  })

  it('shows field errors returned by the server', async () => {
    // The airport list fails to load, so the unknown code is only caught by the server.
    const problem = {
      status: 400,
      title: 'Invalid search request',
      detail: 'Unknown airport or city code XXX.',
      code: 'VALIDATION_ERROR',
      errors: [{ field: 'origin', code: 'UNKNOWN_LOCATION', message: 'Unknown airport or city code XXX.' }],
    }
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), 'http://localhost')
      if (url.pathname === '/api/dataset') return json(DATASET)
      if (url.pathname === '/api/search') return json(problem, 400)
      return json({}, 500)
    })
    vi.stubGlobal('fetch', fetchMock)
    render(<App />)
    await fillAndSubmit('XXX', 'LAX')

    expect(await screen.findByText('Unknown airport or city code XXX.')).toBeInTheDocument()
    expect(screen.getByLabelText('From')).toBeInvalid()
    // The problem is shown once, on the field; it is not repeated in the results area.
    expect(screen.getAllByText('Unknown airport or city code XXX.')).toHaveLength(1)
    expect(screen.queryByRole('heading', { name: 'Check your search' })).not.toBeInTheDocument()
  })

  it('shows a server failure with a retry that works', async () => {
    let attempts = 0
    mockApi(() => (++attempts === 1 ? json({ status: 500, title: 'Internal server error' }, 500) : json(searchResponse([DIRECT]))))
    render(<App />)
    const user = await fillAndSubmit('JFK', 'LAX')

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong')
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('article')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('explains when the service cannot be reached', async () => {
    mockApi(() => Promise.reject(new TypeError('Failed to fetch')))
    render(<App />)
    await fillAndSubmit('JFK', 'LAX')

    expect(await screen.findByRole('alert')).toHaveTextContent("Can't reach the flight service")
  })

  it('treats a non-JSON gateway error as the service being unreachable', async () => {
    mockApi(() => new Response('<html>502 Bad Gateway</html>', { status: 502, headers: { 'Content-Type': 'text/html' } }))
    render(<App />)
    await fillAndSubmit('JFK', 'LAX')

    expect(await screen.findByRole('alert')).toHaveTextContent("Can't reach the flight service")
  })

  it('filters by stops and re-sorts without another request', async () => {
    const fetchMock = mockApi()
    render(<App />)
    const user = await fillAndSubmit('JFK', 'LAX')
    await screen.findAllByRole('article')

    await user.click(screen.getByRole('button', { name: /^Direct/ }))
    expect(screen.getAllByRole('article')).toHaveLength(2)

    await user.click(screen.getByRole('button', { name: /^Any stops/ }))
    await user.selectOptions(screen.getByLabelText('Sort by'), 'Lowest price')
    expect(screen.getAllByRole('article')[0]).toHaveAccessibleName(/\$214\.00/)
    expect(searchCalls(fetchMock)).toHaveLength(1)
  })

  it('filters by departure and arrival time windows, total duration and price, and can clear them', async () => {
    const fetchMock = mockApi()
    render(<App />)
    const user = await fillAndSubmit('JFK', 'LAX')
    await screen.findAllByRole('article')

    // Departure window 08:00 to 09:00 drops the 06:00 departure.
    expect(within(screen.getByRole('group', { name: 'Departure time' })).getByText('Any time')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Earliest departure time'), { target: { value: '480' } })
    expect(screen.getAllByRole('article')).toHaveLength(2)
    expect(screen.getByText('08:00 \u2013 09:00')).toBeInTheDocument()
    expect(screen.getByText('Showing 2 of 3 itineraries')).toBeInTheDocument()

    // The earliest handle cannot be dragged past the latest one.
    fireEvent.change(screen.getByLabelText('Earliest departure time'), { target: { value: '540' } })
    fireEvent.change(screen.getByLabelText('Latest departure time'), { target: { value: '480' } })
    expect(screen.getByText('09:00 \u2013 09:00')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Clear filter' }))
    expect(screen.getAllByRole('article')).toHaveLength(3)

    // Arrival window 12:00 to 14:00: only the connection lands then (13:30).
    fireEvent.change(screen.getByLabelText('Earliest arrival time'), { target: { value: '720' } })
    expect(screen.getAllByRole('article')).toHaveLength(1)
    expect(screen.getByRole('article')).toHaveAccessibleName(/1 stop/)
    expect(screen.getByText('12:00 \u2013 14:00')).toBeInTheDocument()

    // Moving the handle back to the end removes the window again.
    fireEvent.change(screen.getByLabelText('Earliest arrival time'), { target: { value: '0' } })
    expect(screen.getAllByRole('article')).toHaveLength(3)
    expect(screen.queryByText(/^Showing/)).not.toBeInTheDocument()

    // Duration: up to 7h 30m drops the 21h 15m itinerary.
    fireEvent.change(screen.getByLabelText(/Total duration/), { target: { value: '450' } })
    expect(screen.getAllByRole('article')).toHaveLength(2)
    expect(screen.getByText('Up to 7h 30m')).toBeInTheDocument()

    // Price on top of that: up to $220 leaves only the $214 connection.
    fireEvent.change(screen.getByLabelText(/Total price/), { target: { value: '220' } })
    expect(screen.getAllByRole('article')).toHaveLength(1)
    expect(screen.getByText('Showing 1 of 3 itineraries')).toBeInTheDocument()

    // Filters that exclude everything explain themselves and offer a way out.
    fireEvent.change(screen.getByLabelText('Latest arrival time'), { target: { value: '720' } })
    expect(screen.queryByRole('article')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'No itineraries match these filters' })).toBeInTheDocument()

    await user.click(screen.getAllByRole('button', { name: 'Clear filters' })[0])
    expect(screen.getAllByRole('article')).toHaveLength(3)
    expect(screen.queryByText(/^Showing/)).not.toBeInTheDocument()
    expect(searchCalls(fetchMock)).toHaveLength(1)
  })

  it('sizes each time window to the times that occur in the results', async () => {
    mockApi()
    render(<App />)
    await fillAndSubmit('JFK', 'LAX')
    await screen.findAllByRole('article')

    // Departures run 06:00 to 09:00; arrivals 00:15 to 13:30.
    expect(screen.getByLabelText('Earliest departure time')).toHaveAttribute('min', '360')
    expect(screen.getByLabelText('Latest departure time')).toHaveAttribute('max', '540')
    expect(screen.getByLabelText('Earliest arrival time')).toHaveAttribute('min', '0')
    expect(screen.getByLabelText('Latest arrival time')).toHaveAttribute('max', '840')
  })

  it('only offers filters and sorting that would change something', async () => {
    // Every result is direct: a stops filter has nothing to narrow.
    mockApi(() => json(searchResponse([DIRECT, OVERNIGHT])))
    const { unmount } = render(<App />)
    await fillAndSubmit('JFK', 'LAX')
    await screen.findAllByRole('article')

    expect(screen.queryByRole('group', { name: 'Filter by number of stops' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Sort by')).toBeInTheDocument()
    unmount()

    // A single result: nothing to sort, and "Fastest"/"Cheapest" would be meaningless.
    window.history.replaceState(null, '', '/')
    mockApi(() => json(searchResponse([DIRECT])))
    render(<App />)
    await fillAndSubmit('JFK', 'LAX')
    await screen.findByRole('article')

    expect(screen.queryByLabelText('Sort by')).not.toBeInTheDocument()
    expect(screen.queryByText('Fastest')).not.toBeInTheDocument()
    expect(screen.queryByText('Cheapest')).not.toBeInTheDocument()
  })

  it('puts the search in the URL and runs a search found in the URL', async () => {
    const fetchMock = mockApi()
    const { unmount } = render(<App />)
    await fillAndSubmit('JFK', 'LAX')
    await screen.findAllByRole('article')
    expect(window.location.search).toBe('?origin=JFK&destination=LAX&date=2024-03-15')
    unmount()

    fetchMock.mockClear()
    render(<App />)
    expect(await screen.findAllByRole('article')).toHaveLength(3)
    expect(screen.getByLabelText('From')).toHaveValue('JFK')
    expect(screen.getByLabelText('To')).toHaveValue('LAX')
  })

  it('suggests airports by city and fills in the code', async () => {
    mockApi()
    render(<App />)
    const user = userEvent.setup()
    await waitFor(() => expect(screen.getByLabelText('Departure date')).toHaveValue('2024-03-15'))

    await user.type(screen.getByLabelText('From'), 'chic')
    const option = await screen.findByRole('option', { name: /ORD/ })
    await user.click(option)
    expect(screen.getByLabelText('From')).toHaveValue('ORD')

    await user.type(screen.getByLabelText('To'), 'los')
    await user.keyboard('{Enter}')
    expect(screen.getByLabelText('To')).toHaveValue('LAX')

    await user.click(screen.getByRole('button', { name: 'Swap origin and destination' }))
    expect(screen.getByLabelText('From')).toHaveValue('LAX')
    expect(screen.getByLabelText('To')).toHaveValue('ORD')
  })
})
