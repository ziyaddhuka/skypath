import type { Airport, City, DatasetSummary, FieldError, SearchParams, SearchResponse } from './types'

/**
 * - validation: the server rejected the input; fieldErrors says which fields and why
 * - server: the server answered, but with a failure that is not the user's fault
 * - network: no usable answer at all (offline, service down, timed out)
 */
export type ApiErrorKind = 'validation' | 'server' | 'network'

export class ApiError extends Error {
  readonly kind: ApiErrorKind
  readonly status: number | null
  readonly fieldErrors: FieldError[]

  constructor(kind: ApiErrorKind, message: string, status: number | null = null, fieldErrors: FieldError[] = []) {
    super(message)
    this.name = 'ApiError'
    this.kind = kind
    this.status = status
    this.fieldErrors = fieldErrors
  }
}

const UNAVAILABLE = "We couldn't reach the flight service. Check your connection and try again."
const SERVER_FAILURE = 'The flight service ran into a problem. Please try again in a moment.'

interface ProblemBody {
  detail?: unknown
  errors?: unknown
}

async function request<T>(path: string, signal?: AbortSignal): Promise<T> {
  let response: Response
  try {
    response = await fetch(path, { signal, headers: { Accept: 'application/json' } })
  } catch (error) {
    // Cancelled on purpose (a newer search replaced this one): let the caller ignore it.
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError('network', UNAVAILABLE)
  }

  // The body may not be JSON at all, for instance a proxy's HTML 502 page while the API restarts.
  const body: unknown = await response.json().catch(() => null)

  if (response.ok) {
    if (body === null) throw new ApiError('server', SERVER_FAILURE, response.status)
    return body as T
  }
  throw toApiError(response.status, body)
}

function toApiError(status: number, body: unknown): ApiError {
  const problem: ProblemBody = typeof body === 'object' && body !== null ? body : {}
  if (status === 400) {
    const fieldErrors = Array.isArray(problem.errors) ? problem.errors.filter(isFieldError) : []
    const detail = typeof problem.detail === 'string' ? problem.detail : 'Please check your search and try again.'
    return new ApiError('validation', detail, status, fieldErrors)
  }
  if (status === 502 || status === 503 || status === 504) {
    return new ApiError('network', UNAVAILABLE, status)
  }
  return new ApiError('server', SERVER_FAILURE, status)
}

function isFieldError(value: unknown): value is FieldError {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Record<string, unknown>
  return typeof candidate.field === 'string' && typeof candidate.message === 'string'
}

export function searchItineraries(params: SearchParams, signal?: AbortSignal): Promise<SearchResponse> {
  const query = new URLSearchParams({ origin: params.origin, destination: params.destination, date: params.date })
  return request<SearchResponse>(`/api/search?${query}`, signal)
}

export function fetchAirports(signal?: AbortSignal): Promise<Airport[]> {
  return request<Airport[]>('/api/airports', signal)
}

export function fetchCities(signal?: AbortSignal): Promise<City[]> {
  return request<City[]>('/api/cities', signal)
}

export function fetchDatasetSummary(signal?: AbortSignal): Promise<DatasetSummary> {
  return request<DatasetSummary>('/api/dataset', signal)
}
