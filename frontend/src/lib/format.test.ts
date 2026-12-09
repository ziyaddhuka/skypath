import { describe, expect, it } from 'vitest'
import { aircraftName, calendarDaysBetween, dayOffsetLabel, formatClock, formatDate, formatDateRange, formatDuration, formatPrice, localDate, localTime, stopsLabel } from './format'

describe('formatDuration', () => {
  it.each([
    [45, '45m'],
    [60, '1h'],
    [375, '6h 15m'],
    [900, '15h'],
    [0, '0m'],
  ])('%i minutes -> %s', (minutes, expected) => {
    expect(formatDuration(minutes)).toBe(expected)
  })
})

describe('local time and date', () => {
  it('reads the airport wall-clock time, ignoring the browser time zone', () => {
    // 09:00 in Sydney. Converting through Date would give a different hour almost everywhere.
    expect(localTime('2024-03-15T09:00:00+11:00')).toBe('09:00')
    expect(localDate('2024-03-15T09:00:00+11:00')).toBe('2024-03-15')
    expect(localTime('2024-03-15T23:59:00-07:00')).toBe('23:59')
  })

  it('formats a date the same way whatever the browser time zone', () => {
    expect(formatDate('2024-03-15')).toBe('Fri, Mar 15, 2024')
    expect(formatDate('2024-03-15T23:30:00-07:00')).toBe('Fri, Mar 15, 2024')
    expect(formatDate('2024-03-16T00:30:00+11:00')).toBe('Sat, Mar 16, 2024')
  })
})

describe('aircraftName', () => {
  it.each([
    ['A320', 'Airbus A320'],
    ['A380', 'Airbus A380'],
    ['B737', 'Boeing 737'],
    ['B787', 'Boeing 787'],
    ['a319', 'Airbus A319'],
  ])('%s -> %s', (code, expected) => {
    expect(aircraftName(code)).toBe(expected)
  })

  it('leaves a code it does not recognise unchanged', () => {
    expect(aircraftName('E190')).toBe('E190')
    expect(aircraftName('Dash 8')).toBe('Dash 8')
  })
})

describe('formatClock', () => {
  it.each([
    [0, '00:00'],
    [390, '06:30'],
    [1439, '23:59'],
    [1440, '24:00'],
  ])('%i minutes after midnight -> %s', (minutes, expected) => {
    expect(formatClock(minutes)).toBe(expected)
  })
})

describe('formatDateRange', () => {
  it('shortens a range as far as it can without losing information', () => {
    expect(formatDateRange('2024-03-15', '2024-03-15')).toBe('Mar 15, 2024')
    expect(formatDateRange('2024-03-15', '2024-03-16')).toBe('Mar 15 \u2013 16, 2024')
    expect(formatDateRange('2024-03-30', '2024-04-02')).toBe('Mar 30 \u2013 Apr 2, 2024')
    expect(formatDateRange('2023-12-30', '2024-01-02')).toBe('Dec 30, 2023 \u2013 Jan 2, 2024')
  })
})

describe('calendarDaysBetween', () => {
  it('is zero for a date-line crossing that lands on the same local date', () => {
    // SYD 09:00 -> LAX 06:00, both "March 15" on the local calendars, 15 hours apart.
    expect(calendarDaysBetween('2024-03-15T09:00:00+11:00', '2024-03-15T06:00:00-07:00')).toBe(0)
  })

  it('counts local calendar days, not elapsed 24-hour periods', () => {
    // A 50-minute hop that crosses midnight is still "the next day".
    expect(calendarDaysBetween('2024-03-15T23:30:00-04:00', '2024-03-16T00:20:00-04:00')).toBe(1)
    // LAX -> SYD: about 15 hours in the air, two dates later on the wall.
    expect(calendarDaysBetween('2024-03-15T22:00:00-07:00', '2024-03-17T06:00:00+11:00')).toBe(2)
  })

  it('can be negative when flying east across the date line', () => {
    expect(calendarDaysBetween('2024-03-16T00:30:00+13:00', '2024-03-15T10:00:00-10:00')).toBe(-1)
  })

  it('handles month and leap-day boundaries', () => {
    expect(calendarDaysBetween('2024-02-28T22:00:00+00:00', '2024-03-01T01:00:00+00:00')).toBe(2)
  })
})

describe('labels', () => {
  it('formats day offsets', () => {
    expect(dayOffsetLabel(0)).toBe('')
    expect(dayOffsetLabel(1)).toBe('+1')
    expect(dayOffsetLabel(-1)).toBe('−1')
  })

  it('formats stops', () => {
    expect(stopsLabel(0)).toBe('Direct')
    expect(stopsLabel(1)).toBe('1 stop')
    expect(stopsLabel(2)).toBe('2 stops')
  })

  it('formats prices as US dollars with cents', () => {
    expect(formatPrice(299)).toBe('$299.00')
    expect(formatPrice(1049.5)).toBe('$1,049.50')
  })
})
