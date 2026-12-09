package com.skypath.service;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

import com.skypath.exception.FieldViolation;
import com.skypath.exception.InvalidSearchException;
import com.skypath.model.SearchCriteria;
import com.skypath.model.SearchLocation;
import com.skypath.repository.FlightRepository;

import org.springframework.stereotype.Component;

/**
 * Checks the raw search parameters and resolves them into a {@link SearchCriteria}.
 *
 * <p>All parameters are checked before failing, so a client learns about every problem in one
 * round trip. Codes are trimmed and matched case-insensitively. Each end may be an airport code
 * (JFK) or a city code (NYC, meaning every airport in New York).
 */
@Component
public class SearchCriteriaValidator {

	private static final Pattern IATA_CODE = Pattern.compile("[A-Z]{3}");

	private final FlightRepository flightRepository;

	public SearchCriteriaValidator(FlightRepository flightRepository) {
		this.flightRepository = flightRepository;
	}

	public SearchCriteria validate(String origin, String destination, String date) {
		List<FieldViolation> violations = new ArrayList<>();
		SearchLocation from = location("origin", "Origin", origin, violations);
		SearchLocation to = location("destination", "Destination", destination, violations);
		LocalDate departureDate = date(date, violations);

		// Also catches a city against one of its own airports: NYC to JFK is not a trip.
		if (from != null && to != null && from.overlaps(to)) {
			violations.add(new FieldViolation("destination", "SAME_LOCATION",
					"Origin and destination must be different places."));
		}
		if (!violations.isEmpty()) {
			throw new InvalidSearchException(violations);
		}
		return new SearchCriteria(from, to, departureDate);
	}

	private SearchLocation location(String field, String label, String value, List<FieldViolation> violations) {
		if (value == null || value.isBlank()) {
			violations.add(new FieldViolation(field, "REQUIRED", label + " is required."));
			return null;
		}
		String code = value.trim().toUpperCase(Locale.ROOT);
		if (!IATA_CODE.matcher(code).matches()) {
			violations.add(new FieldViolation(field, "INVALID_FORMAT",
					label + " must be a 3-letter airport or city code, for example JFK or NYC."));
			return null;
		}
		// An airport code wins over a city code; the repository guarantees they never collide.
		SearchLocation location = flightRepository.findAirport(code)
			.map(SearchLocation::of)
			.or(() -> flightRepository.findCity(code).map(SearchLocation::of))
			.orElse(null);
		if (location == null) {
			violations.add(new FieldViolation(field, "UNKNOWN_LOCATION",
					"Unknown airport or city code " + code + "."));
		}
		return location;
	}

	private static LocalDate date(String value, List<FieldViolation> violations) {
		if (value == null || value.isBlank()) {
			violations.add(new FieldViolation("date", "REQUIRED", "Departure date is required."));
			return null;
		}
		try {
			// ISO_LOCAL_DATE, strict about real dates: 2024-02-30 is rejected.
			return LocalDate.parse(value.trim());
		}
		catch (DateTimeParseException ex) {
			violations.add(new FieldViolation("date", "INVALID_FORMAT",
					"Departure date must be a real date in YYYY-MM-DD format, for example 2024-03-15."));
			return null;
		}
	}
}
