package com.skypath.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.stream.Collectors;

import com.skypath.model.Flight;
import com.skypath.model.Itinerary;

/**
 * A complete trip. {@code layovers[i]} is the wait between {@code segments[i]} and
 * {@code segments[i + 1]}.
 *
 * @param id flight numbers joined with "-"; unique within one search response
 * @param totalDurationMinutes first departure to last arrival, layovers included
 * @param totalPrice sum of the segment prices
 */
public record ItineraryResponse(
		String id,
		int stops,
		OffsetDateTime departureTime,
		OffsetDateTime arrivalTime,
		long totalDurationMinutes,
		BigDecimal totalPrice,
		List<SegmentResponse> segments,
		List<LayoverResponse> layovers) {

	public static ItineraryResponse from(Itinerary itinerary) {
		return new ItineraryResponse(
				itinerary.segments().stream().map(Flight::flightNumber).collect(Collectors.joining("-")),
				itinerary.stops(), itinerary.departure().toOffsetDateTime(), itinerary.arrival().toOffsetDateTime(),
				itinerary.totalDuration().toMinutes(), itinerary.totalPrice(),
				itinerary.segments().stream().map(SegmentResponse::from).toList(),
				itinerary.layovers().stream().map(LayoverResponse::from).toList());
	}
}
