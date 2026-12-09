import type { SearchParams } from '../api/types'

/** The search lives in the URL so results can be bookmarked, shared and reached with Back. */
export function readSearchFromUrl(search: string): SearchParams | null {
  const query = new URLSearchParams(search)
  const origin = query.get('origin')
  const destination = query.get('destination')
  const date = query.get('date')
  if (origin === null && destination === null && date === null) return null
  return { origin: origin ?? '', destination: destination ?? '', date: date ?? '' }
}

export function searchToUrl(params: SearchParams): string {
  return `?${new URLSearchParams({ origin: params.origin, destination: params.destination, date: params.date })}`
}
