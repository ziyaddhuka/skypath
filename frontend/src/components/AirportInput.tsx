import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, Ref } from 'react'
import type { Airport } from '../api/types'
import { filterAirports, findAirport } from '../lib/airports'

interface AirportInputProps {
  label: string
  name: string
  value: string
  onChange: (value: string) => void
  /** Empty while the list is loading or unavailable; the field then works as a plain text input. */
  airports: Airport[]
  error?: string
  placeholder?: string
  inputRef?: Ref<HTMLInputElement>
}

/**
 * Text input with airport suggestions, following the WAI-ARIA combobox pattern: arrow keys move
 * through the list, Enter picks, Escape closes. The value is always the 3-letter code; typing a
 * city name ("chicago") and picking a suggestion fills in the code.
 */
export function AirportInput({ label, name, value, onChange, airports, error, placeholder, inputRef }: AirportInputProps) {
  const id = useId()
  const listId = `${id}-list`
  const errorId = `${id}-error`
  const hintId = `${id}-hint`
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const listRef = useRef<HTMLUListElement>(null)

  const matches = useMemo(() => filterAirports(airports, value), [airports, value])
  const selected = findAirport(airports, value)
  const showList = open && matches.length > 0
  const active = Math.min(activeIndex, matches.length - 1)

  useEffect(() => {
    if (!showList) return
    const option = listRef.current?.children[active]
    if (option instanceof HTMLElement) option.scrollIntoView?.({ block: 'nearest' })
  }, [active, showList])

  function choose(airport: Airport) {
    onChange(airport.code)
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
    if (findAirport(airports, typed)) onChange(typed.toUpperCase())
    // "chicago" matches one airport only, so finish the job. "new york" matches three: leave it.
    else if (typed !== '' && matches.length === 1) onChange(matches[0].code)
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
        <ul ref={listRef} id={listId} className="combobox__list" role="listbox" aria-label={`${label} airports`} hidden={!showList}>
          {showList &&
            matches.map((airport, index) => (
              <li
                key={airport.code}
                id={`${id}-option-${index}`}
                role="option"
                aria-selected={index === active}
                className={`combobox__option${index === active ? ' combobox__option--active' : ''}`}
                // Keep focus in the input so choosing with the mouse does not blur it first.
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => choose(airport)}
              >
                <span className="combobox__code">{airport.code}</span>
                <span className="combobox__place">
                  {airport.city}
                  <span className="combobox__name">{airport.name}</span>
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
          {selected ? `${selected.city} · ${selected.name}` : '\u00a0'}
        </p>
      )}
    </div>
  )
}
