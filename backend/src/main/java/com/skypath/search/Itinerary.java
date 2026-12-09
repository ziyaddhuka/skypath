package com.skypath.search;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.ZonedDateTime;
import java.util.List;

import com.skypath.model.Flight;

/**
 * One way of getting from origin to destination: one to three flights, with the layover between
 * each consecutive pair.
 */
public record Itinerary(List<Flight> segments, List<Layover> layovers) {

	public Itinerary {
		segments = List.copyOf(segments);
		layovers = List.copyOf(layovers);
		if (segments.isEmpty() || layovers.size() != segments.size() - 1) {
			throw new IllegalArgumentException("An itinerary needs one layover between each pair of flights");
		}
	}

	public ZonedDateTime departure() {
		return segments.getFirst().departure();
	}

	public ZonedDateTime arrival() {
		return segments.getLast().arrival();
	}

	public int stops() {
		return layovers.size();
	}

	/** Door to door: first departure to last arrival, so it includes time spent on layovers. */
	public Duration totalDuration() {
		return Duration.between(departure(), arrival());
	}

	public BigDecimal totalPrice() {
		return segments.stream().map(Flight::price).reduce(BigDecimal.ZERO, BigDecimal::add);
	}
}
