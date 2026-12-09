package com.skypath.repository;

import java.io.InputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.DateTimeException;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

import com.skypath.exception.InvalidDatasetException;
import com.skypath.model.Airport;
import com.skypath.model.Flight;
import com.skypath.model.SkippedRecord;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import org.springframework.stereotype.Component;

/**
 * Reads the raw dataset and turns it into validated domain objects.
 *
 * <p>The file is read as a JSON tree rather than bound straight to classes, so that each record is
 * validated on its own: a single malformed flight is skipped and reported, and the rest of the
 * schedule still loads. Only a structurally broken file (unreadable, or missing the two top-level
 * arrays) fails the load outright.
 *
 * <p>Deliberate leniency: surrounding whitespace is trimmed, airport codes are upper-cased, and a
 * price written as a numeric string ({@code "289.00"}) is accepted. Nothing is guessed: a flight
 * that references an unknown airport code is dropped, not "corrected" to a similar-looking one.
 */
@Component
public class FlightDataParser {

	private static final Pattern IATA_CODE = Pattern.compile("[A-Z]{3}");

	private final ObjectMapper objectMapper;

	public FlightDataParser(ObjectMapper objectMapper) {
		this.objectMapper = objectMapper;
	}

	public FlightDataset parse(InputStream input) {
		JsonNode root;
		try {
			root = objectMapper.readTree(input);
		}
		catch (JacksonException ex) {
			throw new InvalidDatasetException("Flight dataset is not readable JSON: " + ex.getOriginalMessage(), ex);
		}
		JsonNode airportNodes = requireArray(root, "airports");
		JsonNode flightNodes = requireArray(root, "flights");

		List<SkippedRecord> skipped = new ArrayList<>();
		Map<String, Airport> airports = parseAirports(airportNodes, skipped);
		List<Flight> flights = parseFlights(flightNodes, airports, skipped);
		return new FlightDataset(List.copyOf(airports.values()), flights, skipped);
	}

	private static JsonNode requireArray(JsonNode root, String field) {
		JsonNode node = (root == null) ? null : root.get(field);
		if (node == null || !node.isArray()) {
			throw new InvalidDatasetException("Flight dataset must contain a '" + field + "' array");
		}
		return node;
	}

	private Map<String, Airport> parseAirports(JsonNode nodes, List<SkippedRecord> skipped) {
		Map<String, Airport> airports = new LinkedHashMap<>();
		int index = 0;
		for (JsonNode node : nodes) {
			String identifier = describe(node, "code");
			try {
				Airport airport = toAirport(node);
				if (airports.putIfAbsent(airport.code(), airport) != null) {
					throw new RecordException("duplicate airport code " + airport.code());
				}
			}
			catch (RecordException ex) {
				skipped.add(new SkippedRecord("airport", index, identifier, ex.getMessage()));
			}
			index++;
		}
		return airports;
	}

	private Airport toAirport(JsonNode node) {
		String code = airportCode(node, "code");
		String timezone = requiredText(node, "timezone");
		ZoneId zone;
		try {
			zone = ZoneId.of(timezone);
		}
		catch (DateTimeException ex) {
			throw new RecordException("unknown timezone '" + timezone + "'");
		}
		return new Airport(code, requiredText(node, "name"), requiredText(node, "city"),
				requiredText(node, "country").toUpperCase(Locale.ROOT), zone);
	}

	private List<Flight> parseFlights(JsonNode nodes, Map<String, Airport> airports, List<SkippedRecord> skipped) {
		List<Flight> flights = new ArrayList<>();
		Set<String> seen = new HashSet<>();
		int index = 0;
		for (JsonNode node : nodes) {
			String identifier = describe(node, "flightNumber");
			try {
				Flight flight = toFlight(node, airports);
				if (!seen.add(flight.flightNumber() + "@" + flight.departure().toInstant())) {
					throw new RecordException("duplicate of an earlier flight with the same number and departure");
				}
				flights.add(flight);
			}
			catch (RecordException ex) {
				skipped.add(new SkippedRecord("flight", index, identifier, ex.getMessage()));
			}
			index++;
		}
		return flights;
	}

	private Flight toFlight(JsonNode node, Map<String, Airport> airports) {
		String flightNumber = requiredText(node, "flightNumber");
		Airport origin = knownAirport(node, "origin", airports);
		Airport destination = knownAirport(node, "destination", airports);
		if (origin.code().equals(destination.code())) {
			throw new RecordException("origin and destination are the same airport");
		}
		ZonedDateTime departure = localTime(node, "departureTime").atZone(origin.timezone());
		ZonedDateTime arrival = localTime(node, "arrivalTime").atZone(destination.timezone());
		// Compared as instants: across the date line a valid flight "lands before it takes off"
		// on the local clocks, so local times must not be compared directly.
		if (!arrival.toInstant().isAfter(departure.toInstant())) {
			throw new RecordException("arrival is not after departure once time zones are applied");
		}
		return new Flight(flightNumber, optionalText(node, "airline"), origin, destination, departure, arrival,
				price(node), optionalText(node, "aircraft"));
	}

	private static Airport knownAirport(JsonNode node, String field, Map<String, Airport> airports) {
		String code = airportCode(node, field);
		Airport airport = airports.get(code);
		if (airport == null) {
			throw new RecordException(field + " '" + code + "' is not a known airport");
		}
		return airport;
	}

	private static String airportCode(JsonNode node, String field) {
		String code = requiredText(node, field).toUpperCase(Locale.ROOT);
		if (!IATA_CODE.matcher(code).matches()) {
			throw new RecordException(field + " '" + code + "' is not a 3-letter airport code");
		}
		return code;
	}

	private static LocalDateTime localTime(JsonNode node, String field) {
		String text = requiredText(node, field);
		try {
			return LocalDateTime.parse(text);
		}
		catch (DateTimeParseException ex) {
			throw new RecordException(field + " '" + text + "' is not a local date-time (yyyy-MM-ddTHH:mm:ss)");
		}
	}

	/** Accepts a JSON number or a numeric string; rejects anything else, and negative amounts. */
	private static BigDecimal price(JsonNode node) {
		JsonNode value = node.get("price");
		BigDecimal price;
		if (value != null && value.isNumber()) {
			price = value.decimalValue();
		}
		else if (value != null && value.isString()) {
			try {
				price = new BigDecimal(value.stringValue().trim());
			}
			catch (NumberFormatException ex) {
				throw new RecordException("price '" + value.stringValue() + "' is not a number");
			}
		}
		else {
			throw new RecordException("price is missing or not a number");
		}
		if (price.signum() < 0) {
			throw new RecordException("price " + price + " is negative");
		}
		return price.setScale(2, RoundingMode.HALF_UP);
	}

	private static String requiredText(JsonNode node, String field) {
		String text = optionalText(node, field);
		if (text == null) {
			throw new RecordException(field + " is missing");
		}
		return text;
	}

	private static String optionalText(JsonNode node, String field) {
		JsonNode value = node.get(field);
		if (value == null || !value.isString()) {
			return null;
		}
		String text = value.stringValue().trim();
		return text.isEmpty() ? null : text;
	}

	/** Best-effort label for a record in the skip report; must never throw. */
	private static String describe(JsonNode node, String field) {
		String text = node.isObject() ? optionalText(node, field) : null;
		return (text != null) ? text : "(unidentified)";
	}

	/** A single record failed validation; carries the human-readable reason. */
	private static final class RecordException extends RuntimeException {

		RecordException(String message) {
			super(message, null, false, false);
		}
	}
}
