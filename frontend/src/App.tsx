import { useCallback, useEffect, useRef, useState } from 'react'
import type { SearchField, SearchParams } from './api/types'
import { Message, ResultsSkeleton } from './components/Feedback'
import { Results } from './components/Results'
import { SearchForm } from './components/SearchForm'
import { useItinerarySearch } from './hooks/useItinerarySearch'
import { useReferenceData } from './hooks/useReferenceData'
import { formatDate } from './lib/format'
import { readSearchFromUrl, searchToUrl } from './lib/url'
import { validateSearch } from './lib/validation'
import type { FieldErrors } from './lib/validation'

const EMPTY_SEARCH: SearchParams = { origin: '', destination: '', date: '' }
const SEARCH_FIELDS: SearchField[] = ['origin', 'destination', 'date']
const EXAMPLE_ROUTES: [string, string][] = [
  ['NYC', 'LON'],
  ['JFK', 'LAX'],
  ['BOS', 'SEA'],
  ['SFO', 'NRT'],
  ['SYD', 'LAX'],
]

function isSearchField(field: string): field is SearchField {
  return (SEARCH_FIELDS as string[]).includes(field)
}

export default function App() {
  const { places, dataset } = useReferenceData()
  const { state, search, reset } = useItinerarySearch()
  const [values, setValues] = useState<SearchParams>(() => readSearchFromUrl(window.location.search) ?? EMPTY_SEARCH)
  const [errors, setErrors] = useState<FieldErrors>({})
  // Once the user (or the URL) has set a date, the schedule's default must not replace it.
  const dateChosen = useRef(values.date !== '')

  const firstDate = dataset?.firstDepartureDate ?? null
  const lastDate = dataset?.lastDepartureDate ?? null

  /**
   * Searches, and if the server rejects the input, shows its per-field verdicts in the same place
   * as our own validation messages. The server is the final judge.
   */
  const runSearch = useCallback(
    (params: SearchParams) => {
      void search(params).then((outcome) => {
        if (outcome?.status !== 'error' || outcome.error.kind !== 'validation') return
        const fromServer: FieldErrors = {}
        for (const fieldError of outcome.error.fieldErrors) {
          if (isSearchField(fieldError.field) && !fromServer[fieldError.field]) {
            fromServer[fieldError.field] = fieldError.message
          }
        }
        setErrors(fromServer)
      })
    },
    [search],
  )

  /** Validates, then searches. Returns the invalid fields (empty when the search started). */
  const submit = useCallback(
    (input: SearchParams, updateUrl: boolean): SearchField[] => {
      const result = validateSearch(input, places?.known ?? null)
      if (!result.ok) {
        setErrors(result.errors)
        return SEARCH_FIELDS.filter((field) => result.errors[field])
      }
      setErrors({})
      setValues(result.params)
      dateChosen.current = true
      const url = searchToUrl(result.params)
      if (updateUrl && url !== window.location.search) window.history.pushState(null, '', url)
      runSearch(result.params)
      return []
    },
    [places, runSearch],
  )

  // Run the search described by the URL on first load, and again when Back/Forward changes it.
  useEffect(() => {
    function syncFromUrl() {
      const fromUrl = readSearchFromUrl(window.location.search)
      if (fromUrl) {
        setValues(fromUrl)
        submit(fromUrl, false)
      } else {
        setErrors({})
        reset()
      }
    }
    if (readSearchFromUrl(window.location.search)) syncFromUrl()
    window.addEventListener('popstate', syncFromUrl)
    return () => window.removeEventListener('popstate', syncFromUrl)
    // Deliberately once: `submit` changes identity when the place lists load, and that must not
    // re-run the search. Validating without the list is fine here: the server checks the codes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Start the date picker on a day that actually has flights.
  useEffect(() => {
    if (firstDate && !dateChosen.current) {
      setValues((current) => (current.date === '' ? { ...current, date: firstDate } : current))
    }
  }, [firstDate])

  function handleChange(field: SearchField, value: string) {
    if (field === 'date') dateChosen.current = true
    setValues((current) => ({ ...current, [field]: value }))
    setErrors((current) => (current[field] ? { ...current, [field]: undefined } : current))
  }

  function handleSwap() {
    setValues((current) => ({ ...current, origin: current.destination, destination: current.origin }))
    setErrors((current) => ({ date: current.date }))
  }

  return (
    <div className="page">
      <header className="masthead">
        <a className="masthead__brand" href={window.location.pathname}>
          <span className="masthead__logo" aria-hidden="true">
            ✈
          </span>
          SkyPath
        </a>
        <p className="masthead__tagline">Direct flights and connections, up to two stops.</p>
      </header>

      <main className="content">
        <SearchForm
          values={values}
          errors={errors}
          places={places}
          scheduleDates={firstDate && lastDate ? { first: firstDate, last: lastDate } : null}
          searching={state.status === 'loading'}
          onChange={handleChange}
          onSwap={handleSwap}
          onSubmit={() => submit(values, true)}
        />

        <div className="outcome">{renderOutcome()}</div>
      </main>
    </div>
  )

  function renderOutcome() {
    switch (state.status) {
      case 'idle':
        return (
          <Message tone="neutral" title="Where would you like to go?">
            <p>Enter two airports or cities and a date to see every valid itinerary, shortest first.</p>
            <div className="examples">
              <span className="examples__label">Try:</span>
              {EXAMPLE_ROUTES.map(([origin, destination]) => (
                <button
                  key={`${origin}-${destination}`}
                  type="button"
                  className="chip"
                  onClick={() => submit({ origin, destination, date: values.date || (firstDate ?? '') }, true)}
                >
                  {origin} → {destination}
                </button>
              ))}
            </div>
          </Message>
        )

      case 'loading':
        return <ResultsSkeleton />

      case 'success': {
        const { data, params } = state
        if (data.count > 0) {
          return (
            <>
              <p className="visually-hidden" role="status">
                {data.count} {data.count === 1 ? 'itinerary' : 'itineraries'} found
              </p>
              <Results key={`${params.origin}-${params.destination}-${params.date}`} data={data} />
            </>
          )
        }
        const outsideSchedule = firstDate !== null && lastDate !== null && (params.date < firstDate || params.date > lastDate)
        return (
          <div role="status">
            <Message
              tone="neutral"
              title="No itineraries found"
              action={
                outsideSchedule && firstDate
                  ? { label: `Search ${formatDate(firstDate)} instead`, onClick: () => submit({ ...params, date: firstDate }, true) }
                  : undefined
              }
            >
              <p>
                There are no direct flights or connections of up to two stops from {data.origin.city} ({data.origin.code}) to{' '}
                {data.destination.city} ({data.destination.code}) departing {formatDate(data.date)}.
              </p>
              {outsideSchedule && firstDate && lastDate && (
                <p>
                  Our schedule only covers {formatDate(firstDate)}
                  {firstDate !== lastDate && ` to ${formatDate(lastDate)}`}.
                </p>
              )}
            </Message>
          </div>
        )
      }

      case 'error': {
        const { error, params } = state
        if (error.kind === 'validation') {
          // Normally each problem is already shown next to its field, and repeating it here would
          // only add noise. This message is for a rejection we cannot attach to a field.
          const shownOnFields = error.fieldErrors.some((fieldError) => isSearchField(fieldError.field))
          if (shownOnFields) return null
          return (
            <Message tone="neutral" title="Check your search">
              <p>{error.message}</p>
            </Message>
          )
        }
        return (
          <Message
            tone="error"
            title={error.kind === 'network' ? "Can't reach the flight service" : 'Something went wrong'}
            action={{ label: 'Try again', onClick: () => runSearch(params) }}
          >
            <p>{error.message}</p>
          </Message>
        )
      }
    }
  }
}
