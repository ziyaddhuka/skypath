import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, searchItineraries } from '../api/client'
import type { SearchParams, SearchResponse } from '../api/types'

export type SearchState =
  | { status: 'idle' }
  | { status: 'loading'; params: SearchParams }
  | { status: 'success'; params: SearchParams; data: SearchResponse }
  | { status: 'error'; params: SearchParams; error: ApiError }

export interface ItinerarySearch {
  state: SearchState
  /** Resolves with the final state of this search, or null if a newer search replaced it. */
  search: (params: SearchParams) => Promise<SearchState | null>
  reset: () => void
}

/**
 * Runs searches and exposes them as one explicit state, so the UI cannot show a spinner and an
 * error at once. Starting a new search cancels the one in flight: a slow, stale response can
 * never overwrite the results of a newer search.
 */
export function useItinerarySearch(): ItinerarySearch {
  const [state, setState] = useState<SearchState>({ status: 'idle' })
  const inFlight = useRef<AbortController | null>(null)

  const search = useCallback((params: SearchParams) => {
    inFlight.current?.abort()
    const controller = new AbortController()
    inFlight.current = controller
    setState({ status: 'loading', params })

    const settle = (outcome: SearchState): SearchState | null => {
      if (controller.signal.aborted) return null
      setState(outcome)
      return outcome
    }

    return searchItineraries(params, controller.signal).then(
      (data) => settle({ status: 'success', params, data }),
      (error: unknown) => {
        const apiError =
          error instanceof ApiError ? error : new ApiError('server', 'Something unexpected went wrong. Please try again.')
        return settle({ status: 'error', params, error: apiError })
      },
    )
  }, [])

  const reset = useCallback(() => {
    inFlight.current?.abort()
    inFlight.current = null
    setState({ status: 'idle' })
  }, [])

  useEffect(() => () => inFlight.current?.abort(), [])

  return { state, search, reset }
}
