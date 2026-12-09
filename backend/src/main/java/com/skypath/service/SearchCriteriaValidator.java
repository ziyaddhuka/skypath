package com.skypath.service;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

import com.skypath.exception.FieldViolation;
import com.skypath.exception.InvalidSearchException;
import com.skypath.model.Airport;
import com.skypath.model.SearchCriteria;
import com.skypath.repository.FlightRepository;

import org.springframework.stereotype.Component;

/**
 * Checks the raw search parameters and resolves them into a {@link SearchCriteria}.
 *
 * <p>All parameters are checked before failing, so a client learns about every problem in one
 * round trip. Airport codes are trimmed and matched case-insensitively.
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
		Airport originAirport = airport("origin", "Origin", origin, violations);
		Airport destinationAirport = airport("destination", "Destination", destination, violations);
		LocalDate departureDate = date(date, violations);

		if (originAirport != null && destinationAirport != null
				&& originAirport.code().equals(destinationAirport.code())) {
			violations.add(new FieldViolation("destination", "SAME_AIRPORT",
					"Origin and destination must be different airports."));
		}
		if (!violations.isEmpty()) {
			throw new InvalidSearchException(violations);
		}
		return new SearchCriteria(originAirport, destinationAirport, departureDate);
	}

	private Airport airport(String field, String label, String value, List<FieldViolation> violations) {
		if (value == null || value.isBlank()) {
			violations.add(new FieldViolation(field, "REQUIRED", label + " airport is required."));
			return null;
		}
		String code = value.trim().toUpperCase(Locale.ROOT);
		if (!IATA_CODE.matcher(code).matches()) {
			violations.add(new FieldViolation(field, "INVALID_FORMAT",
					label + " must be a 3-letter airport code, for example JFK."));
			return null;
		}
		Airport airport = flightRepository.findAirport(code).orElse(null);
		if (airport == null) {
			violations.add(new FieldViolation(field, "UNKNOWN_AIRPORT",
					"We don't have an airport with the code " + code + "."));
		}
		return airport;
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
