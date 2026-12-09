package com.skypath.service;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.skypath.model.Airport;
import com.skypath.model.Flight;
import com.skypath.repository.FlightRepository;

/** Builds small hand-written schedules for tests, using real airports and time zones. */
final class TestSchedule {

	static final ConnectionRules STANDARD_RULES = new ConnectionRules(Duration.ofMinutes(45), Duration.ofMinutes(90),
			Duration.ofHours(6), 2);

	private final Map<String, Airport> airports = new LinkedHashMap<>();

	private final List<Flight> flights = new ArrayList<>();

	TestSchedule() {
		airport("JFK", "US", "America/New_York");
		airport("LGA", "US", "America/New_York");
		airport("BOS", "US", "America/New_York");
		airport("ORD", "US", "America/Chicago");
		airport("DEN", "US", "America/Denver");
		airport("LAX", "US", "America/Los_Angeles");
		airport("SEA", "US", "America/Los_Angeles");
		airport("YYZ", "CA", "America/Toronto");
		airport("LHR", "GB", "Europe/London");
		airport("CDG", "FR", "Europe/Paris");
		airport("SYD", "AU", "Australia/Sydney");
	}

	private void airport(String code, String country, String zone) {
		airports.put(code, new Airport(code, code + " Airport", code + " City", country, ZoneId.of(zone)));
	}

	Airport airport(String code) {
		Airport airport = airports.get(code);
		if (airport == null) {
			throw new IllegalArgumentException("No test airport " + code);
		}
		return airport;
	}

	/** Adds a flight; times are local to each airport, as in the real dataset. */
	TestSchedule flight(String number, String origin, String destination, String localDeparture, String localArrival) {
		return flight(number, origin, destination, localDeparture, localArrival, "100.00");
	}

	TestSchedule flight(String number, String origin, String destination, String localDeparture, String localArrival,
			String price) {
		Airport from = airport(origin);
		Airport to = airport(destination);
		flights.add(new Flight(number, "Test Air", from, to, LocalDateTime.parse(localDeparture).atZone(from.timezone()),
				LocalDateTime.parse(localArrival).atZone(to.timezone()), new BigDecimal(price), "A320"));
		return this;
	}

	FlightRepository repository() {
		return new FlightRepository(airports.values(), flights);
	}

	ItinerarySearchService searchService() {
		return new ItinerarySearchService(repository(), STANDARD_RULES);
	}
}
