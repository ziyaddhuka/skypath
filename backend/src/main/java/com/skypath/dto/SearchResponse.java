package com.skypath.dto;

import java.time.LocalDate;
import java.util.List;

import com.skypath.model.Itinerary;
import com.skypath.model.SearchCriteria;

/** Search result: the search as the server understood it, and the itineraries, shortest first. */
public record SearchResponse(AirportResponse origin, AirportResponse destination, LocalDate date, int count,
		List<ItineraryResponse> itineraries) {

	public static SearchResponse from(SearchCriteria criteria, List<Itinerary> itineraries) {
		return new SearchResponse(AirportResponse.from(criteria.origin()), AirportResponse.from(criteria.destination()),
				criteria.date(), itineraries.size(), itineraries.stream().map(ItineraryResponse::from).toList());
	}
}
