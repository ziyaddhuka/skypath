package com.skypath.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Collectors;

import com.skypath.model.Airport;
import com.skypath.model.Flight;
import com.skypath.model.Itinerary;
import com.skypath.repository.FlightDataParser;
import com.skypath.repository.FlightDataset;
import com.skypath.repository.FlightRepository;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

/**
 * Cross-checks the search against a deliberately naive re-implementation of the rules, for every
 * pair of airports in the real dataset. The reference below shares no code with the service: it
 * tries every combination of one, two and three flights and applies the rules from the brief using
 * epoch minutes. If the optimised search ever drops or invents an itinerary, this fails.
 */
class RealDatasetSearchTest {

	private static FlightDataset dataset;

	private static ItinerarySearchService service;

	@BeforeAll
	static void loadDataset() throws Exception {
		try (InputStream input = Files.newInputStream(Path.of("..", "flights.json"))) {
			dataset = new FlightDataParser(JsonMapper.builder().build()).parse(input);
		}
		service = new ItinerarySearchService(new FlightRepository(dataset.airports(), dataset.flights()),
				TestSchedule.STANDARD_RULES);
	}

	@Test
	void matchesBruteForceEnumerationForEveryAirportPair() {
		int itinerariesChecked = 0;
		for (LocalDate date : List.of(LocalDate.of(2024, 3, 14), LocalDate.of(2024, 3, 15), LocalDate.of(2024, 3, 16))) {
			for (Airport origin : dataset.airports()) {
				for (Airport destination : dataset.airports()) {
					if (origin.equals(destination)) {
						continue;
					}
					Set<String> expected = bruteForce(origin, destination, date);
					List<Itinerary> actual = service.search(origin, destination, date);

					Set<String> actualIds = new TreeSet<>(actual.stream().map(RealDatasetSearchTest::id).toList());
					assertThat(actualIds).as("%s -> %s on %s", origin.code(), destination.code(), date)
						.isEqualTo(expected);
					assertThat(actual).as("no duplicates").hasSameSizeAs(expected);
					assertThat(actual).extracting(Itinerary::totalDuration).isSorted();
					itinerariesChecked += actual.size();
				}
			}
		}
		// Guards against the comparison passing vacuously.
		assertThat(itinerariesChecked).isGreaterThan(1000);
	}

	private static Set<String> bruteForce(Airport origin, Airport destination, LocalDate date) {
		Set<String> found = new TreeSet<>();
		List<Flight> all = dataset.flights();
		for (Flight a : all) {
			if (!a.origin().equals(origin) || !a.departure().toLocalDate().equals(date)) {
				continue;
			}
			if (a.destination().equals(destination)) {
				found.add(a.flightNumber());
				continue;
			}
			for (Flight b : all) {
				if (!connects(a, b) || b.destination().equals(origin)) {
					continue;
				}
				if (b.destination().equals(destination)) {
					found.add(a.flightNumber() + "-" + b.flightNumber());
					continue;
				}
				for (Flight c : all) {
					if (connects(b, c) && c.destination().equals(destination)) {
						found.add(a.flightNumber() + "-" + b.flightNumber() + "-" + c.flightNumber());
					}
				}
			}
		}
		return found;
	}

	private static boolean connects(Flight arriving, Flight departing) {
		if (!arriving.destination().code().equals(departing.origin().code())) {
			return false;
		}
		long waitMinutes = (departing.departure().toEpochSecond() - arriving.arrival().toEpochSecond()) / 60;
		boolean domestic = arriving.origin().country().equals(arriving.destination().country())
				&& departing.origin().country().equals(departing.destination().country());
		return waitMinutes >= (domestic ? 45 : 90) && waitMinutes <= 360;
	}

	private static String id(Itinerary itinerary) {
		return itinerary.segments().stream().map(Flight::flightNumber).collect(Collectors.joining("-"));
	}
}
