import { useEffect, useState } from 'react'
import { fetchAirports, fetchCities, fetchDatasetSummary } from '../api/client'
import type { DatasetSummary } from '../api/types'
import { buildPlaces } from '../lib/places'
import type { Places } from '../lib/places'

export interface ReferenceData {
  /** Airports and cities; null until loaded, and stays null if loading failed. */
  places: Places | null
  dataset: DatasetSummary | null
}

/**
 * Loads the airports, the searchable cities and the schedule's date range once. They only improve
 * the form (suggestions, early validation, a sensible default date); if any fails the form still
 * works and the server validates the search, so failures here are deliberately not shown.
 */
export function useReferenceData(): ReferenceData {
  const [places, setPlaces] = useState<Places | null>(null)
  const [dataset, setDataset] = useState<DatasetSummary | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    // Both lists or neither: with only the airports, a valid city code would be rejected as unknown.
    Promise.all([fetchAirports(controller.signal), fetchCities(controller.signal)]).then(
      ([airports, cities]) => setPlaces(buildPlaces(airports, cities)),
      () => undefined,
    )
    fetchDatasetSummary(controller.signal).then(setDataset, () => undefined)
    return () => controller.abort()
  }, [])

  return { places, dataset }
}
