package com.skypath.controller;

import java.util.List;

import com.skypath.dto.SearchResponse;
import com.skypath.model.Itinerary;
import com.skypath.model.SearchCriteria;
import com.skypath.service.ItinerarySearchService;
import com.skypath.service.SearchCriteriaValidator;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Web layer for itinerary search. Translates HTTP to and from the service layer, nothing more. */
@RestController
@RequestMapping("/api")
public class FlightSearchController {

	private final SearchCriteriaValidator validator;

	private final ItinerarySearchService searchService;

	public FlightSearchController(SearchCriteriaValidator validator, ItinerarySearchService searchService) {
		this.validator = validator;
		this.searchService = searchService;
	}

	/**
	 * {@code GET /api/search?origin=JFK&destination=LAX&date=2024-03-15}
	 *
	 * <p>{@code origin} and {@code destination} each take an airport code or a city code
	 * ({@code NYC} for every New York airport).
	 *
	 * <p>The parameters are declared optional so that a missing one is reported by our validator,
	 * in the same format and alongside any other problems, rather than by the framework.
	 */
	@GetMapping("/search")
	public SearchResponse search(@RequestParam(required = false) String origin,
			@RequestParam(required = false) String destination, @RequestParam(required = false) String date) {
		SearchCriteria criteria = validator.validate(origin, destination, date);
		List<Itinerary> itineraries = searchService.search(criteria.origin().airports(),
				criteria.destination().airports(), criteria.date());
		return SearchResponse.from(criteria, itineraries);
	}
}
