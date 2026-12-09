import { useRef } from 'react'
import type { FormEvent } from 'react'
import type { SearchField, SearchParams } from '../api/types'
import type { Places } from '../lib/places'
import { formatDateRange } from '../lib/format'
import type { FieldErrors } from '../lib/validation'
import { AirportInput } from './AirportInput'

interface SearchFormProps {
  values: SearchParams
  errors: FieldErrors
  /** Airports and cities to suggest and describe; null while loading or unavailable. */
  places: Places | null
  /** First and last dates the schedule has flights for, when known. */
  scheduleDates: { first: string; last: string } | null
  searching: boolean
  onChange: (field: SearchField, value: string) => void
  onSwap: () => void
  /** Returns the fields that failed validation, so focus can move to the first of them. */
  onSubmit: () => SearchField[]
}

const FIELD_ORDER: SearchField[] = ['origin', 'destination', 'date']

export function SearchForm({ values, errors, places, scheduleDates, searching, onChange, onSwap, onSubmit }: SearchFormProps) {
  const originRef = useRef<HTMLInputElement>(null)
  const destinationRef = useRef<HTMLInputElement>(null)
  const dateRef = useRef<HTMLInputElement>(null)
  const refs = { origin: originRef, destination: destinationRef, date: dateRef }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const invalid = onSubmit()
    const first = FIELD_ORDER.find((field) => invalid.includes(field))
    if (first) refs[first].current?.focus()
  }

  const dateHint = scheduleDates ? `Flights on ${formatDateRange(scheduleDates.first, scheduleDates.last)}` : '\u00a0'

  return (
    // noValidate: validation messages come from our own rules, shown consistently next to each field.
    <form className="search-form" onSubmit={handleSubmit} noValidate aria-label="Flight search">
      <AirportInput
        label="From"
        name="origin"
        placeholder="City or airport"
        value={values.origin}
        onChange={(value) => onChange('origin', value)}
        options={places?.options ?? []}
        known={places?.known ?? []}
        error={errors.origin}
        inputRef={originRef}
      />
      <button type="button" className="swap-button" onClick={onSwap} aria-label="Swap origin and destination" title="Swap origin and destination">
        <span aria-hidden="true">⇄</span>
      </button>
      <AirportInput
        label="To"
        name="destination"
        placeholder="City or airport"
        value={values.destination}
        onChange={(value) => onChange('destination', value)}
        options={places?.options ?? []}
        known={places?.known ?? []}
        error={errors.destination}
        inputRef={destinationRef}
      />
      <div className={`field field--date${errors.date ? ' field--invalid' : ''}`}>
        <label className="field__label" htmlFor="departure-date">
          Departure date
        </label>
        <input
          ref={dateRef}
          id="departure-date"
          name="date"
          className="field__input"
          type="date"
          value={values.date}
          aria-invalid={errors.date ? true : undefined}
          aria-describedby={errors.date ? 'departure-date-error' : 'departure-date-hint'}
          onChange={(event) => onChange('date', event.target.value)}
        />
        {errors.date ? (
          <p id="departure-date-error" className="field__error" role="alert">
            {errors.date}
          </p>
        ) : (
          <p id="departure-date-hint" className="field__hint">
            {dateHint}
          </p>
        )}
      </div>
      <button type="submit" className="search-button" disabled={searching}>
        {searching ? 'Searching…' : 'Search flights'}
      </button>
    </form>
  )
}
