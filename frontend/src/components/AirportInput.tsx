import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, Ref } from 'react'
import { filterPlaces, findPlace } from '../lib/places'
import type { Place } from '../lib/places'

interface AirportInputProps {
  label: string
  name: string
  value: string
  onChange: (value: string) => void
  /** Suggestions. Empty while loading or unavailable; the field then works as a plain text input. */
  options: Place[]
  /** Every valid place, including ones not suggested; used to describe what has been entered. */
  known: Place[]
  error?: string
  placeholder?: string
  inputRef?: Ref<HTMLInputElement>
}

/**
 * Text input with airport and city suggestions, following the WAI-ARIA combobox pattern: arrow
 * keys move through the list, Enter picks, Escape closes. The value is always a 3-letter code:
 * an airport (JFK) or a whole city (NYC). Typing a name and picking a suggestion fills in the code.
 */
export function AirportInput({ label, name, value, onChange, options, known, error, placeholder, inputRef }: AirportInputProps) {
  const id = useId()
  const listId = `${id}-list`
  const errorId = `${id}-error`
  const hintId = `${id}-hint`
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const listRef = useRef<HTMLUListElement>(null)

  const matches = useMemo(() => filterPlaces(options, value), [options, value])
  const selected = findPlace(known, value)
  const showList = open && matches.length > 0
  const active = Math.min(activeIndex, matches.length - 1)

  useEffect(() => {
    if (!showList) return
    const option = listRef.current?.children[active]
    if (option instanceof HTMLElement) option.scrollIntoView?.({ block: 'nearest' })
  }, [active, showList])

  function choose(place: Place) {
    onChange(place.code)
    setOpen(false)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!showList) {
        setOpen(true)
        return
      }
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActiveIndex((active + step + matches.length) % matches.length)
    } else if (event.key === 'Enter') {
      // Pick the highlighted suggestion; if there is nothing to pick, Enter submits the form.
      if (showList && matches[active].code !== value) {
        event.preventDefault()
        choose(matches[active])
      }
    } else if (event.key === 'Escape' && showList) {
      event.preventDefault()
      setOpen(false)
    }
  }

  function handleBlur() {
    setOpen(false)
    const typed = value.trim()
    // A full city name means the city: "new york" becomes NYC, not one of its three airports.
    // Cities are listed before their airports, so the first exact match is the city when there is one.
    const namedCity = matches.find((place) => place.city.toLowerCase() === typed.toLowerCase())
    if (findPlace(known, typed)) onChange(typed.toUpperCase())
    // "chic" matches one place only, so finish the job.
    else if (typed !== '' && matches.length === 1) onChange(matches[0].code)
    else if (namedCity) onChange(namedCity.code)
    else if (typed !== value) onChange(typed)
  }

  const describedBy = error ? errorId : selected ? hintId : undefined

  return (
    <div className={`field${error ? ' field--invalid' : ''}`}>
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      <div className="combobox">
        <input
          ref={inputRef}
          id={id}
          name={name}
          className="field__input"
          type="text"
          role="combobox"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder={placeholder}
          value={value}
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList ? `${id}-option-${active}` : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          onChange={(event) => {
            onChange(event.target.value)
            setOpen(true)
            setActiveIndex(0)
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
        />
        <ul ref={listRef} id={listId} className="combobox__list" role="listbox" aria-label={`${label} suggestions`} hidden={!showList}>
          {showList &&
            matches.map((place, index) => (
              <li
                key={place.code}
                id={`${id}-option-${index}`}
                role="option"
                aria-selected={index === active}
                className={`combobox__option${index === active ? ' combobox__option--active' : ''}`}
                // Keep focus in the input so choosing with the mouse does not blur it first.
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => choose(place)}
              >
                <span className="combobox__code">{place.code}</span>
                <span className="combobox__place">
                  {place.city}
                  <span className="combobox__name">{place.name}</span>
                </span>
              </li>
            ))}
        </ul>
      </div>
      {error ? (
        <p id={errorId} className="field__error" role="alert">
          {error}
        </p>
      ) : (
        <p id={hintId} className="field__hint">
          {selected ? (selected.kind === 'city' ? `${selected.city} · ${selected.name}` : selected.name) : '\u00a0'}
        </p>
      )}
    </div>
  )
}
