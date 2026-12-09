package com.skypath.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.time.Duration;

import com.skypath.exception.InvalidDatasetException;
import com.skypath.model.Flight;
import com.skypath.model.SkippedRecord;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

class FlightDataParserTest {

	private static final String AIRPORTS = """
			"airports": [
			  {"code": "JFK", "name": "John F. Kennedy", "city": "New York", "country": "US", "timezone": "America/New_York"},
			  {"code": "LAX", "name": "Los Angeles Intl", "city": "Los Angeles", "country": "US", "timezone": "America/Los_Angeles"},
			  {"code": "SYD", "name": "Sydney", "city": "Sydney", "country": "AU", "timezone": "Australia/Sydney"}
			]""";

	private final FlightDataParser parser = new FlightDataParser(JsonMapper.builder().build());

	@Test
	void attachesEachAirportsTimeZoneToLocalTimes() {
		FlightDataset dataset = parse(flight("SP1", "JFK", "LAX", "2024-03-15T08:30:00", "2024-03-15T11:45:00", "299.00"));

		Flight flight = dataset.flights().getFirst();
		assertThat(flight.departure().getZone().getId()).isEqualTo("America/New_York");
		assertThat(flight.arrival().getZone().getId()).isEqualTo("America/Los_Angeles");
		// 08:30 EDT -> 11:45 PDT is 6h15m in the air, not the 3h15m the wall clocks suggest.
		assertThat(flight.duration()).isEqualTo(Duration.ofMinutes(375));
		assertThat(dataset.skipped()).isEmpty();
	}

	@Test
	void keepsFlightThatLandsBeforeItDepartsOnLocalClocks() {
		// Sydney -> Los Angeles crosses the date line: leaves 09:00, lands 06:00 the same local day.
		FlightDataset dataset = parse(flight("SP540", "SYD", "LAX", "2024-03-15T09:00:00", "2024-03-15T06:00:00", "1099"));

		assertThat(dataset.skipped()).isEmpty();
		assertThat(dataset.flights().getFirst().duration()).isEqualTo(Duration.ofHours(15));
	}

	@Test
	void acceptsPriceAsNumberOrNumericString() {
		FlightDataset dataset = parse(
				flight("SP1", "JFK", "LAX", "2024-03-15T08:30:00", "2024-03-15T11:45:00", "299"),
				flight("SP2", "JFK", "LAX", "2024-03-15T09:30:00", "2024-03-15T12:45:00", "\"289.00\""),
				flight("SP3", "JFK", "LAX", "2024-03-15T10:30:00", "2024-03-15T13:45:00", "\" 99 \""));

		assertThat(dataset.flights()).extracting(flight -> flight.price().toPlainString())
			.containsExactly("299.00", "289.00", "99.00");
	}

	@Test
	void skipsFlightWithUnknownAirportInsteadOfGuessing() {
		FlightDataset dataset = parse(
				flight("SP995", "JKF", "LAX", "2024-03-15T10:00:00", "2024-03-15T13:15:00", "289"),
				flight("SP1", "JFK", "LAX", "2024-03-15T08:30:00", "2024-03-15T11:45:00", "299"));

		assertThat(dataset.flights()).extracting(Flight::flightNumber).containsExactly("SP1");
		assertThat(dataset.skipped()).singleElement().satisfies(skipped -> {
			assertThat(skipped.type()).isEqualTo("flight");
			assertThat(skipped.index()).isZero();
			assertThat(skipped.identifier()).isEqualTo("SP995");
			assertThat(skipped.reason()).contains("JKF").contains("not a known airport");
		});
	}

	@Test
	void skipsInvalidRecordsAndReportsWhy() {
		FlightDataset dataset = parse(
				flight("BAD1", "JFK", "LAX", "2024-03-15T08:30:00", "2024-03-15T11:45:00", "\"cheap\""),
				flight("BAD2", "JFK", "LAX", "2024-03-15T08:30:00", "2024-03-15T11:45:00", "-5"),
				flight("BAD3", "JFK", "LAX", "15/03/2024 08:30", "2024-03-15T11:45:00", "100"),
				flight("BAD4", "JFK", "JFK", "2024-03-15T08:30:00", "2024-03-15T11:45:00", "100"),
				// Lands at 08:00 PDT = 11:00 EDT, which is before the 12:00 EDT departure.
				flight("BAD5", "JFK", "LAX", "2024-03-15T12:00:00", "2024-03-15T08:00:00", "100"),
				"{\"flightNumber\": \"BAD6\", \"origin\": \"JFK\"}",
				"\"not even an object\"");

		assertThat(dataset.flights()).isEmpty();
		assertThat(dataset.skipped()).extracting(SkippedRecord::identifier)
			.containsExactly("BAD1", "BAD2", "BAD3", "BAD4", "BAD5", "BAD6", "(unidentified)");
		assertThat(dataset.skipped()).extracting(SkippedRecord::reason)
			.allSatisfy(reason -> assertThat(reason).isNotBlank());
	}

	@Test
	void skipsExactDuplicateFlights() {
		String sp1 = flight("SP1", "JFK", "LAX", "2024-03-15T08:30:00", "2024-03-15T11:45:00", "299");

		FlightDataset dataset = parse(sp1, sp1);

		assertThat(dataset.flights()).hasSize(1);
		assertThat(dataset.skipped()).singleElement()
			.satisfies(skipped -> assertThat(skipped.reason()).contains("duplicate"));
	}

	@Test
	void normalisesAirportCodeCaseAndWhitespace() {
		FlightDataset dataset = parse(flight("SP1", " jfk ", "lax", "2024-03-15T08:30:00", "2024-03-15T11:45:00", "299"));

		Flight flight = dataset.flights().getFirst();
		assertThat(flight.origin().code()).isEqualTo("JFK");
		assertThat(flight.destination().code()).isEqualTo("LAX");
	}

	@Test
	void skipsAirportWithUnknownTimeZoneAndTheFlightsThatUseIt() {
		String json = """
				{"airports": [
				   {"code": "JFK", "name": "JFK", "city": "New York", "country": "US", "timezone": "America/New_York"},
				   {"code": "ZZZ", "name": "Nowhere", "city": "Nowhere", "country": "US", "timezone": "Mars/Olympus"}
				 ],
				 "flights": [%s]}"""
			.formatted(flight("SP1", "JFK", "ZZZ", "2024-03-15T08:30:00", "2024-03-15T11:45:00", "299"));

		FlightDataset dataset = parser.parse(stream(json));

		assertThat(dataset.airports()).extracting(airport -> airport.code()).containsExactly("JFK");
		assertThat(dataset.flights()).isEmpty();
		assertThat(dataset.skipped()).extracting(SkippedRecord::type).containsExactly("airport", "flight");
	}

	@Test
	void rejectsFileThatIsNotJson() {
		assertThatThrownBy(() -> parser.parse(stream("this is not json")))
			.isInstanceOf(InvalidDatasetException.class);
	}

	@Test
	void rejectsFileWithoutTheExpectedArrays() {
		assertThatThrownBy(() -> parser.parse(stream("{\"airports\": []}")))
			.isInstanceOf(InvalidDatasetException.class)
			.hasMessageContaining("flights");
	}

	private FlightDataset parse(String... flights) {
		return parser.parse(stream("{" + AIRPORTS + ", \"flights\": [" + String.join(",", flights) + "]}"));
	}

	private static String flight(String number, String origin, String destination, String departure, String arrival,
			String priceJson) {
		return """
				{"flightNumber": "%s", "airline": "SkyPath Airways", "origin": "%s", "destination": "%s",
				 "departureTime": "%s", "arrivalTime": "%s", "price": %s, "aircraft": "A320"}"""
			.formatted(number, origin, destination, departure, arrival, priceJson);
	}

	private static ByteArrayInputStream stream(String json) {
		return new ByteArrayInputStream(json.getBytes(StandardCharsets.UTF_8));
	}
}
