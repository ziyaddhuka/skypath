import { useEffect, useState } from 'react'
import { fetchAirports, fetchDatasetSummary } from '../api/client'
import type { Airport, DatasetSummary } from '../api/types'

export interface ReferenceData {
  /** null until loaded, and stays null if loading failed */
  airports: Airport[] | null
  dataset: DatasetSummary | null
}

/**
 * Loads the airport list and the schedule's date range once. Both only improve the form
 * (suggestions, a sensible default date); if either fails the form still works and the server
 * validates the search, so failures here are deliberately not shown to the user.
 */
export function useReferenceData(): ReferenceData {
  const [airports, setAirports] = useState<Airport[] | null>(null)
  const [dataset, setDataset] = useState<DatasetSummary | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    fetchAirports(controller.signal).then(setAirports, () => undefined)
    fetchDatasetSummary(controller.signal).then(setDataset, () => undefined)
    return () => controller.abort()
  }, [])

  return { airports, dataset }
}
