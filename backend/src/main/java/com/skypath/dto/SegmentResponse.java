package com.skypath.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

import com.skypath.model.Flight;

/**
 * One flight of an itinerary.
 *
 * <p>Times are ISO 8601 with the airport's UTC offset, for example
 * {@code 2024-03-15T08:30:00-04:00}. The part before the offset is the local wall-clock time to
 * display; the offset makes the value an exact instant for anyone who needs to do arithmetic.
 */
public record SegmentResponse(
		String flightNumber,
		String airline,
		String aircraft,
		AirportResponse origin,
		AirportResponse destination,
		OffsetDateTime departureTime,
		OffsetDateTime arrivalTime,
		long durationMinutes,
		BigDecimal price) {

	public static SegmentResponse from(Flight flight) {
		return new SegmentResponse(flight.flightNumber(), flight.airline(), flight.aircraft(),
				AirportResponse.from(flight.origin()), AirportResponse.from(flight.destination()),
				flight.departure().toOffsetDateTime(), flight.arrival().toOffsetDateTime(),
				flight.duration().toMinutes(), flight.price());
	}
}
