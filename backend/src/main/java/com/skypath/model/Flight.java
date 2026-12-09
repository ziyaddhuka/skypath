package com.skypath.model;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.ZonedDateTime;

/**
 * A single scheduled flight.
 *
 * <p>Departure and arrival are zoned: the dataset gives them as local wall-clock times, and the
 * loader attaches each airport's time zone. Every duration in the application is therefore
 * computed between real instants, never between local times.
 */
public record Flight(
		String flightNumber,
		String airline,
		Airport origin,
		Airport destination,
		ZonedDateTime departure,
		ZonedDateTime arrival,
		BigDecimal price,
		String aircraft) {

	public Duration duration() {
		return Duration.between(departure, arrival);
	}

	/** True when the flight starts and ends in the same country. */
	public boolean isDomestic() {
		return origin.country().equals(destination.country());
	}
}
