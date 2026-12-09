# SkyPath: Flight Connection Search

Search direct, 1-stop and 2-stop flight itineraries between two airports for a given date.

- **Backend:** Java 21, Spring Boot 4 (Spring Web MVC), Maven
- **Frontend:** React 19, TypeScript, Vite, served by nginx
- **Data:** the provided `flights.json`, loaded into memory at startup

## Run it

Requires Docker.

```bash
git clone https://github.com/ziyaddhuka/skypath.git
cd skypath
docker-compose up
```

Then open **http://localhost:3000**.

| What | Where |
|---|---|
| Web app | http://localhost:3000 |
| API (also reachable through the web app at `/api`) | http://localhost:8080 |
| Health check | http://localhost:8080/actuator/health |

The first run builds both images, which takes a few minutes. If a port is taken:

```bash
FRONTEND_PORT=3001 BACKEND_PORT=8081 docker-compose up
```

### Run without Docker

Requires JDK 21+ and Node 22+.

```bash
# Terminal 1: API on :8080 (reads ../flights.json)
cd backend && ./mvnw spring-boot:run

# Terminal 2: web app on :5173, proxying /api to :8080
cd frontend && npm install && npm run dev
```

### Run the tests

```bash
cd backend && ./mvnw test        # 67 tests
cd frontend && npm test          # 94 tests
```

## The six scenarios from the brief

All dates are `2024-03-15`. Each is covered by an automated test in
`FlightSearchControllerTest`.

| # | Search | Result |
|---|---|---|
| 1 | JFK → LAX | 27 itineraries: 3 direct, 14 one-stop, 10 two-stop |
| 2 | SFO → NRT | 6 itineraries. Every international connection waits at least 90 minutes; `SP998 → SP500` via LAX is included at exactly 90 |
| 3 | BOS → SEA | 13 itineraries, none direct |
| 4 | JFK → JFK | `400` validation error: origin and destination must differ |
| 5 | XXX → LAX | `400` validation error: unknown airport `XXX` |
| 6 | SYD → LAX | 2 direct flights, each 15h. `SP540` leaves 09:00 and lands 06:00 the same local date |

## API

### `GET /api/search?origin=JFK&destination=LAX&date=2024-03-15`

```jsonc
{
  "origin": { "type": "AIRPORT", "code": "JFK", "name": "John F. Kennedy International", "city": "New York", "country": "US", "airports": ["JFK"] },
  "destination": { "type": "AIRPORT", "code": "LAX", "...": "..." },
  "date": "2024-03-15",
  "count": 27,
  "itineraries": [
    {
      "id": "SP110-SP120",
      "stops": 1,
      "departureTime": "2024-03-15T09:00:00-04:00",
      "arrivalTime": "2024-03-15T13:30:00-07:00",
      "totalDurationMinutes": 450,
      "totalPrice": 414.00,
      "segments": [
        {
          "flightNumber": "SP110", "airline": "SkyPath Airways", "aircraft": "A320",
          "origin": { "code": "JFK", "...": "..." },
          "destination": { "code": "ORD", "...": "..." },
          "departureTime": "2024-03-15T09:00:00-04:00",
          "arrivalTime": "2024-03-15T10:30:00-05:00",
          "durationMinutes": 150,
          "price": 189.00
        }
        // ... SP120
      ],
      "layovers": [
        { "airport": { "code": "ORD", "...": "..." }, "durationMinutes": 45, "type": "DOMESTIC", "minimumMinutes": 45 }
      ]
    }
  ]
}
```

- Itineraries are sorted by total travel time, shortest first. Ties go to the lower price, then
  the earlier departure.
- `layovers[i]` is the wait between `segments[i]` and `segments[i + 1]`.
- Times are ISO 8601 with the airport's UTC offset. The part before the offset is the local
  wall-clock time; the offset makes it an exact instant.
- A valid search with no matching flights returns `200` with an empty list.

Errors use RFC 9457 problem details, with every problem reported at once:

```json
{
  "status": 400,
  "title": "Invalid search request",
  "detail": "Unknown airport code XXX.",
  "code": "VALIDATION_ERROR",
  "errors": [
    { "field": "origin", "code": "UNKNOWN_LOCATION", "message": "Unknown airport or city code XXX." }
  ]
}
```

Field error codes: `REQUIRED`, `INVALID_FORMAT`, `UNKNOWN_LOCATION`, `SAME_LOCATION`.

#### Searching by city

`origin` and `destination` each take an airport code or a city code. A city stands for every
airport in it:

```
GET /api/search?origin=NYC&destination=LAX&date=2024-03-15
```

returns 45 itineraries leaving from JFK, LGA or EWR, in one list sorted by duration. The
response's `origin` is then `{ "type": "CITY", "code": "NYC", "airports": ["JFK", "LGA", "EWR"], ... }`.
Each itinerary's segments still say exactly which airport it uses.

| City code | Airports |
|---|---|
| `NYC` | JFK, LGA, EWR |
| `TYO` | NRT, HND |
| `LON`, `PAR`, `CHI`, `YTO` | LHR, CDG, ORD, YYZ (one airport each, so the same as searching the airport) |

### `GET /api/cities`

The cities that can be searched as a whole, each with its airports.

### `GET /api/airports`

All airports, for the search form's suggestions.

### `GET /api/dataset`

What was loaded at startup: counts, the range of departure dates, and any records that were
skipped and why.

## Architecture

```
backend/src/main/java/com/skypath
├── controller/   HTTP only: FlightSearchController, ScheduleController
├── service/      Business logic: ItinerarySearchService, ConnectionRules, SearchCriteriaValidator
├── repository/   Data access: FlightRepository (in-memory index), FlightDataParser
├── model/        Domain records: Airport, Flight, Itinerary, Layover
├── dto/          API response shapes
├── exception/    Domain exceptions and the global error handler
└── config/       Typed configuration (layover limits, dataset location)

frontend/src
├── api/          Typed client and response types
├── hooks/        useItinerarySearch (search state), useReferenceData
├── components/   SearchForm, AirportInput, Results, ItineraryCard, Feedback
└── lib/          Pure functions: formatting, validation, sorting, URL handling
```

A request flows `controller → service → repository`. Controllers know about HTTP and nothing
else; services know the rules and nothing about HTTP; the repository owns the data.

### How the search works

1. **At startup** `FlightRepository` loads the dataset and builds two indexes:
   - departures per airport, sorted by departure instant;
   - the minimum number of flights between every pair of airports on the route map (a
     breadth-first search from each airport, ignoring schedules).
2. **Per search** `ItinerarySearchService` runs a depth-first search, at most three flights deep:
   - start from the origin's flights departing on the requested local date;
   - from each arrival, take only the flights leaving that airport inside the layover window
     (arrival + 45 min to arrival + 6 h), found by binary search on the sorted departures;
   - apply `ConnectionRules` to each candidate to get the exact minimum for that connection;
   - skip any airport already visited;
   - abandon a branch as soon as the route map says the destination cannot be reached with the
     flights remaining.
3. Results are sorted by total duration.

Against the Docker stack, a JFK → LAX search (27 itineraries) returns in about 10 ms once the
JVM is warm.

### Time zones

The dataset gives local wall-clock times. At load, each time is combined with its airport's
IANA zone into a `ZonedDateTime`. From then on **every duration is computed between instants**,
never between local times. That one decision handles:

- flights across zones (JFK 08:30 → LAX 11:45 is 6h15m, not 3h15m);
- the date line (SYD 09:00 → LAX 06:00 the same local date is 15h);
- daylight saving, including Phoenix, which does not observe it.

The API returns times with their UTC offset. The frontend displays the local part of the string
as is. It deliberately does not pass times through JavaScript's `Date`, which would convert
them to the browser's zone. Arrivals on a different local date from the trip's start are marked
`+1`, `+2`.

## Data quirks found and how they are handled

I scanned the dataset before writing any search code. The loader validates each record
individually, so one bad record cannot break the rest.

| Quirk | Where | Handling |
|---|---|---|
| Origin `JKF`, which is not an airport in the dataset | `SP995` | **Skipped**, logged at startup, and listed in `GET /api/dataset`. Not auto-corrected to `JFK`: a search engine should not sell a flight it had to guess at |
| Price stored as a string (`"289.00"`, `"99"`, `"95.00"`) | `SP995`, `SP996`, `SP998` | Parsed as a number. Non-numeric or negative prices are rejected |
| Price stored as an integer (`109`) | `SP997` | Handled the same as any number; all prices are normalised to two decimals |
| Arrival earlier than departure on local clocks | 7 trans-Pacific flights | Valid once time zones are applied. Only a flight that arrives before it departs *as instants* is rejected |
| Flights departing on `2024-03-16` | `SP503`, `SP513` | Returned for a search on the 16th; also usable as the onward leg of a trip that starts on the 15th |
| 303 flight records, not the "~260" in the brief | | No action needed; 302 load |

The loader also rejects records with missing fields, unparseable times, the same origin and
destination, or an exact duplicate (same flight number and departure). None of these occur in
the provided file, but they are covered by tests.

## Assumptions

Where the brief left room, I chose as follows.

1. **The date is the local departure date of the first flight**, on the origin airport's
   calendar. Later flights of a connection may depart the next day.
2. **A connection is domestic only if both flights are domestic**, meaning the previous
   airport, the connecting airport and the next airport are all in one country. A domestic
   flight connecting to an international one (BOS → JFK → LHR), or the reverse, needs 90
   minutes. This follows the brief's wording, "both the arriving and departing flights are
   within the same country".
3. **Layover limits are inclusive.** Exactly 45 (or 90) minutes is allowed, and so is exactly
   6 hours.
4. **An itinerary never visits an airport twice.** No routing back through the origin, and no
   continuing past the destination. Without this, JFK → ORD → JFK → LAX would be "valid".
5. **Same origin and destination is a validation error** (`400`), not an empty list. The user
   made a mistake and should be told so.
6. **Unknown or malformed airport codes are `400`**, with a field-level error code.
7. **Total price is the sum of the segment prices.** The dataset has no currency; the UI shows
   US dollars.
8. **Total travel time is first departure to last arrival**, layovers included.
9. **All valid itineraries are returned**, with no cap or pagination. The largest result in
   this dataset is a few dozen.
10. **Airport codes are case-insensitive** on input (`jfk` works).
11. **City search (an addition, not in the brief).** The rules I chose:
    - A trip starts at one airport of the origin city and ends at the **first** airport of the
      destination city it reaches. It never passes through another airport of either city, so
      it cannot take JFK → EWR to "leave" New York, or land at NRT and continue to HND.
    - **Connections still never change airports**, even inside the searched city. Arriving at
      JFK and leaving from LGA is not a connection.
    - A city together with one of its own airports (NYC → JFK) is a validation error. Two
      airports of one city named explicitly (NRT → HND) is a valid search.
    - The date is each origin airport's own local date.
    - City codes are standard metropolitan codes listed in `application.yml`, because the
      dataset has city names but no city codes. Which airports belong to a city is read from
      the dataset, not configured. Only cities whose code I was sure of are listed; the other
      single-airport cities are searched by airport code.

## Decisions and tradeoffs

**In-memory index, no database.** The dataset is about 300 flights, read-only, and must be
loaded at startup. A database would add a container and a failure mode for no benefit here.
`FlightRepository` is the single seam where a real store would go.

**Depth-first search rather than a general graph algorithm.** With a hard limit of two stops,
the search is three nested steps. The requirement is *all* valid itineraries sorted by duration,
not the single best one, so shortest-path algorithms such as Dijkstra do not fit: they discard
the alternatives. The cost is that this approach would not scale to a much higher stop limit
without stronger pruning.

**Lenient loading, strict serving.** The loader skips bad records and carries on, but a
missing or unparseable file stops the application from starting. Serving "no flights found"
for every query because the data failed to load would be worse than not starting.

**Skip the `JKF` record rather than fix it.** It is very probably a typo for `JFK`. But
"probably" is my inference, and the fix would put a flight on sale. The record is reported, so
whoever owns the data can correct the source.

**Validation in both places.** The frontend validates for immediate feedback; the backend
validates because it must never trust a client. The rules are duplicated across two languages,
which is a maintenance cost. I accepted it: the rules are small, and the frontend also displays
whatever field errors the server returns, so the server stays the source of truth.

**Offset timestamps in the API** rather than separate local and UTC fields. One value carries
both the wall-clock time and the instant. The cost is that a client must know not to reformat
it into its own zone, which is documented above.

**nginx proxies `/api`** so the browser uses one origin. That removes CORS configuration
entirely, in exchange for the frontend container depending on the backend's hostname.

**Sorting and filtering in the browser.** The API returns the complete, duration-sorted list.
Re-sorting (duration, price, departure) and filtering (stops, departure and arrival time
windows, maximum duration, maximum price) happen on that list and are instant. A filter is only
offered when it could narrow the current results. This works because result sets are small;
with pagination, sorting and filtering would have to move to the server.

**Plain CSS, no component library, no router, no data-fetching library.** One screen with one
request did not justify them. The cost is hand-written code for the combobox and for request
cancellation.

**Connection rules are configuration** (`skypath.connections.*` in `application.yml`), since
minimum connection times are exactly the kind of value that changes without a code change.

## Testing

**Backend (67 tests)**

- `ItinerarySearchServiceTest`: each connection rule on a small hand-built schedule, at its
  boundaries: 44 vs 45 minutes, 89 vs 90, 6h00 vs 6h01, airport changes, stop limit, loops,
  date filtering across zones.
- `RealDatasetSearchTest`: for every pair of airports in the real dataset, and for city
  searches such as New York to Tokyo, compares the search against an independent brute-force
  enumeration of the rules. This guards the optimisations
  (binary search, pruning): if either ever dropped or invented an itinerary, the test fails.
- `FlightDataParserTest`: each data quirk and each kind of invalid record.
- `FlightSearchControllerTest`, `ScheduleControllerTest`: the HTTP contract, end to end against
  the real dataset, including the six scenarios from the brief.

**Frontend (94 tests)**

- Unit tests for formatting (local times, calendar-day offsets across the date line),
  validation, sorting, filtering and airport and city matching.
- `App.test.tsx`: user-level tests with a faked API covering search, validation, loading,
  empty, server-error, network-error and retry states, plus the airport picker, result filters
  and URL handling.

## How this would change in production

This prototype loads one day of schedules from a file into memory, because that is what the
brief asks for. A real flight search does not work that way, and it is worth being clear about
which parts of this design would survive and which would not.

### Where the data would come from

Flight content comes from external suppliers: global distribution systems and airlines' own
booking APIs. Prices and seat availability change by the minute, so they cannot be loaded once
and kept.

```
Browser → Search API → Supplier gateway → Supplier A
                                        → Supplier B
                                        → Supplier C
```

The search API would call a gateway, and the gateway would query several suppliers in parallel,
translate each response into one common shape, then merge and de-duplicate the results.

### What would stay

- **The layering.** Only `FlightRepository` knows the data comes from a file. The controller,
  validation, response shapes and error format would not change.
- **The API contract and the frontend.** They describe itineraries, segments and layovers, not
  where those came from.
- **The connection rules as a concept**, although real minimum connection times vary by airport,
  terminal and airline, and come from industry data rather than two constants.
- **Statelessness.** The API keeps no per-user state, so it can already run as many instances
  behind a load balancer.

### What would not

- **The search algorithm, in its current form.** It asks "which flights leave this airport in
  this time window?" once for every flight it considers. That is free against an in-memory index and
  far too many calls against a remote supplier. Suppliers generally return complete, priced
  itineraries, so connection building would move to them, or to a dedicated schedule service
  fed by a bulk schedule feed.
- **Loading at startup.** Each instance holds its own copy of the data and needs a restart to
  change it. That is fine for 300 flights and wrong for live inventory.
- **Returning every result.** A real route can have thousands of options, so sorting and
  filtering would move to the server, with pagination.
- **Summing segment prices.** Real fares are priced for the whole journey, not per flight.

### What would have to be added

- **Timeouts and partial results.** Suppliers are slow and sometimes fail. One slow supplier
  must not hold up the others, and the user should see what did come back.
- **A shared cache for shop results, such as Redis.** The same routes are searched repeatedly,
  and supplier calls are slow and often billed per request. Storing each search's results in
  Redis under a key built from origin, destination and date, with a short expiry, lets every
  API instance serve repeat searches from the cache. It also gives pagination, sorting and
  filtering something to work from without calling the suppliers again. The expiry has to be
  short, because a cached price or seat can be gone by the time the user tries to book; the
  price must be confirmed with the supplier before booking.
- **Rate limiting and circuit breakers** towards each supplier.
- **Asynchronous search**, where results stream to the browser as each supplier answers,
  instead of one request that waits for the slowest.
- **Monitoring** of latency, error rate and result counts per supplier.

### The honest summary

The structure scales; the data strategy does not, and was never meant to. I did not build a
mock gateway or fake suppliers, because the brief does not ask for them and simulated
infrastructure would add code without adding correctness.

## What I would improve with more time

- **Pagination or a result cap** on the API, before the dataset grows.
- **Per-airport minimum connection times.** Real minimums vary by airport and terminal; the
  rules class is the place to add that.
- **Fares.** Summing segment prices is a simplification; real through-fares are not additive.
- **A price calendar.** A month view of the cheapest fare for each departure day on the chosen
  route, shaded from cheap to expensive, as Google Flights and Kayak show. It would also replace
  the plain "try another date" hint when a day has no flights. I left it out because this
  dataset covers two days, so the calendar would be one filled cell and a month of blanks. The
  backend side is small (the cheapest itinerary per date for a route), but it means one search
  per day, so in production it would be served from cached results, not computed on request.
- **A flexible-date search** ("cheapest within ±3 days"), which the same per-day data would
  support.
- **Generate frontend types from an OpenAPI spec** so the two sides cannot drift.
- **CI** running both test suites and the Docker build on every push.
- **Browser-level end-to-end tests** (Playwright) against the composed stack.
- **Observability:** request metrics and search timing through Actuator and Micrometer.
- **Reloading the dataset without a restart**, if the schedule ever changes while running.
- **A full accessibility audit.** The form and combobox follow ARIA patterns and are keyboard
  operable, but I have not tested with a screen reader.

## A note on AI tools

I used Claude Code while building this, as the brief permits. The test suites, in particular
the brute-force cross-check, are how I verified the generated code rather than trusting it.
