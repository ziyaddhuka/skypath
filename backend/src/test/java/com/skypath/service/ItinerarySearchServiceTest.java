package com.skypath.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.LocalDate;
import java.util.List;

import com.skypath.model.ConnectionType;
import com.skypath.model.Flight;
import com.skypath.model.Itinerary;
import com.skypath.model.Layover;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

class ItinerarySearchServiceTest {

	private static final LocalDate MARCH_15 = LocalDate.of(2024, 3, 15);

	private final TestSchedule schedule = new TestSchedule();

	private List<Itinerary> search(String origin, String destination) {
		return search(origin, destination, MARCH_15);
	}

	private List<Itinerary> search(String origin, String destination, LocalDate date) {
		return schedule.searchService().search(schedule.airport(origin), schedule.airport(destination), date);
	}

	private static List<String> flightNumbers(Itinerary itinerary) {
		return itinerary.segments().stream().map(Flight::flightNumber).toList();
	}

	private static List<List<String>> routes(List<Itinerary> itineraries) {
		return itineraries.stream().map(ItinerarySearchServiceTest::flightNumbers).toList();
	}

	@Nested
	class DirectFlights {

		@Test
		void findsDirectFlightWithTimeZoneAwareDuration() {
			schedule.flight("D1", "JFK", "LAX", "2024-03-15T08:30:00", "2024-03-15T11:45:00", "299.00");

			List<Itinerary> result = search("JFK", "LAX");

			assertThat(result).singleElement().satisfies(itinerary -> {
				assertThat(itinerary.stops()).isZero();
				assertThat(itinerary.layovers()).isEmpty();
				// New York is three hours ahead of Los Angeles.
				assertThat(itinerary.totalDuration()).isEqualTo(Duration.ofMinutes(6 * 60 + 15));
				assertThat(itinerary.totalPrice()).isEqualByComparingTo("299.00");
			});
		}

		@Test
		void handlesArrivalThatIsEarlierThanDepartureOnLocalClocks() {
			schedule.flight("D1", "SYD", "LAX", "2024-03-15T09:00:00", "2024-03-15T06:00:00");

			assertThat(search("SYD", "LAX")).singleElement()
				.satisfies(itinerary -> assertThat(itinerary.totalDuration()).isEqualTo(Duration.ofHours(15)));
		}

		@Test
		void returnsNothingWhenOriginEqualsDestination() {
			schedule.flight("A", "JFK", "ORD", "2024-03-15T08:00:00", "2024-03-15T09:30:00")
				.flight("B", "ORD", "JFK", "2024-03-15T11:00:00", "2024-03-15T14:00:00");

			assertThat(search("JFK", "JFK")).isEmpty();
		}

		@Test
		void returnsNothingWhenNoRouteExists() {
			schedule.flight("A", "JFK", "ORD", "2024-03-15T08:00:00", "2024-03-15T09:30:00");

			assertThat(search("JFK", "SEA")).isEmpty();
			assertThat(search("SEA", "JFK")).isEmpty();
		}
	}

	@Nested
	class DepartureDate {

		@Test
		void matchesTheLocalDateOfTheFirstDepartureOnly() {
			schedule.flight("EVE", "JFK", "LAX", "2024-03-14T23:59:00", "2024-03-15T03:00:00")
				.flight("DAY", "JFK", "LAX", "2024-03-15T00:00:00", "2024-03-15T03:01:00")
				.flight("LATE", "JFK", "LAX", "2024-03-15T23:59:00", "2024-03-16T03:00:00")
				.flight("NEXT", "JFK", "LAX", "2024-03-16T00:00:00", "2024-03-16T03:01:00");

			assertThat(routes(search("JFK", "LAX"))).containsExactlyInAnyOrder(List.of("DAY"), List.of("LATE"));
		}

		@Test
		void usesTheOriginsCalendarNotUtc() {
			// 08:00 on the 15th in Sydney is still the 14th in UTC.
			schedule.flight("SYD1", "SYD", "LAX", "2024-03-15T08:00:00", "2024-03-15T05:00:00");

			assertThat(search("SYD", "LAX", MARCH_15)).hasSize(1);
			assertThat(search("SYD", "LAX", MARCH_15.minusDays(1))).isEmpty();
		}

		@Test
		void allowsAConnectionThatLeavesAfterMidnight() {
			schedule.flight("A", "JFK", "ORD", "2024-03-15T21:00:00", "2024-03-15T22:30:00")
				.flight("B", "ORD", "LAX", "2024-03-16T00:30:00", "2024-03-16T02:45:00");

			assertThat(routes(search("JFK", "LAX"))).containsExactly(List.of("A", "B"));
			// B on its own departs on the 16th, so it is not a result for the 15th from ORD.
			assertThat(search("ORD", "LAX")).isEmpty();
		}

		@Test
		void returnsNothingForADateWithNoFlights() {
			schedule.flight("A", "JFK", "LAX", "2024-03-15T08:30:00", "2024-03-15T11:45:00");

			assertThat(search("JFK", "LAX", LocalDate.of(2024, 6, 1))).isEmpty();
		}
	}

	@Nested
	class Layovers {

		@Test
		void domesticConnectionNeedsAtLeast45Minutes() {
			// Both arrive at ORD at 09:30 local.
			schedule.flight("IN", "JFK", "ORD", "2024-03-15T08:00:00", "2024-03-15T09:30:00")
				.flight("TOO-SOON", "ORD", "LAX", "2024-03-15T10:14:00", "2024-03-15T12:30:00")
				.flight("JUST-OK", "ORD", "LAX", "2024-03-15T10:15:00", "2024-03-15T12:31:00");

			List<Itinerary> result = search("JFK", "LAX");

			assertThat(routes(result)).containsExactly(List.of("IN", "JUST-OK"));
			Layover layover = result.getFirst().layovers().getFirst();
			assertThat(layover.airport().code()).isEqualTo("ORD");
			assertThat(layover.duration()).isEqualTo(Duration.ofMinutes(45));
			assertThat(layover.type()).isEqualTo(ConnectionType.DOMESTIC);
			assertThat(layover.minimumRequired()).isEqualTo(Duration.ofMinutes(45));
		}

		@Test
		void connectionBetweenTwoInternationalFlightsNeedsAtLeast90Minutes() {
			schedule.flight("IN", "JFK", "LHR", "2024-03-15T08:00:00", "2024-03-15T20:00:00")
				.flight("TOO-SOON", "LHR", "CDG", "2024-03-15T21:29:00", "2024-03-15T23:40:00")
				.flight("JUST-OK", "LHR", "CDG", "2024-03-15T21:30:00", "2024-03-15T23:41:00");

			List<Itinerary> result = search("JFK", "CDG");

			assertThat(routes(result)).containsExactly(List.of("IN", "JUST-OK"));
			assertThat(result.getFirst().layovers().getFirst().type()).isEqualTo(ConnectionType.INTERNATIONAL);
			assertThat(result.getFirst().layovers().getFirst().duration()).isEqualTo(Duration.ofMinutes(90));
		}

		@Test
		void domesticFlightConnectingToInternationalFlightIsInternational() {
			// BOS -> JFK is domestic, JFK -> LHR is not: 60 minutes is not enough.
			schedule.flight("IN", "BOS", "JFK", "2024-03-15T08:00:00", "2024-03-15T09:00:00")
				.flight("TOO-SOON", "JFK", "LHR", "2024-03-15T10:00:00", "2024-03-15T22:00:00")
				.flight("OK", "JFK", "LHR", "2024-03-15T10:30:00", "2024-03-15T22:30:00");

			assertThat(routes(search("BOS", "LHR"))).containsExactly(List.of("IN", "OK"));
		}

		@Test
		void internationalFlightConnectingToDomesticFlightIsInternational() {
			// LHR -> JFK is international, JFK -> BOS is domestic: 60 minutes is not enough.
			schedule.flight("IN", "LHR", "JFK", "2024-03-15T08:00:00", "2024-03-15T11:00:00")
				.flight("TOO-SOON", "JFK", "BOS", "2024-03-15T12:00:00", "2024-03-15T13:00:00")
				.flight("OK", "JFK", "BOS", "2024-03-15T12:30:00", "2024-03-15T13:30:00");

			assertThat(routes(search("LHR", "BOS"))).containsExactly(List.of("IN", "OK"));
		}

		@Test
		void layoverMayBeExactlySixHoursButNoLonger() {
			schedule.flight("IN", "JFK", "ORD", "2024-03-15T08:00:00", "2024-03-15T09:30:00")
				.flight("AT-LIMIT", "ORD", "LAX", "2024-03-15T15:30:00", "2024-03-15T17:45:00")
				.flight("TOO-LATE", "ORD", "LAX", "2024-03-15T15:31:00", "2024-03-15T17:46:00");

			assertThat(routes(search("JFK", "LAX"))).containsExactly(List.of("IN", "AT-LIMIT"));
		}

		@Test
		void cannotConnectToAFlightThatLeavesBeforeArrival() {
			schedule.flight("IN", "JFK", "ORD", "2024-03-15T08:00:00", "2024-03-15T09:30:00")
				.flight("GONE", "ORD", "LAX", "2024-03-15T09:00:00", "2024-03-15T11:15:00");

			assertThat(search("JFK", "LAX")).isEmpty();
		}

		@Test
		void layoverIsMeasuredInRealTimeAcrossTimeZones() {
			// Lands in Sydney, and the wait is between two times on the same Sydney clock;
			// the first flight's departure zone must not leak into the calculation.
			schedule.flight("IN", "LAX", "SYD", "2024-03-15T10:00:00", "2024-03-16T19:00:00")
				.flight("OUT", "SYD", "LHR", "2024-03-16T21:00:00", "2024-03-17T05:00:00");

			assertThat(search("LAX", "LHR")).singleElement()
				.satisfies(itinerary -> assertThat(itinerary.layovers().getFirst().duration())
					.isEqualTo(Duration.ofHours(2)));
		}

		@Test
		void cannotChangeAirportsWithinACity() {
			// Arrives at JFK; the onward flight leaves from LGA, also in New York.
			schedule.flight("IN", "BOS", "JFK", "2024-03-15T08:00:00", "2024-03-15T09:00:00")
				.flight("OUT", "LGA", "ORD", "2024-03-15T11:00:00", "2024-03-15T12:30:00");

			assertThat(search("BOS", "ORD")).isEmpty();
		}
	}

	@Nested
	class MultiStop {

		@Test
		void findsTwoStopItineraryWithBothLayovers() {
			schedule.flight("A", "BOS", "JFK", "2024-03-15T07:00:00", "2024-03-15T08:00:00", "80.00")
				.flight("B", "JFK", "ORD", "2024-03-15T09:00:00", "2024-03-15T10:30:00", "120.50")
				.flight("C", "ORD", "SEA", "2024-03-15T12:00:00", "2024-03-15T14:30:00", "199.99");

			assertThat(search("BOS", "SEA")).singleElement().satisfies(itinerary -> {
				assertThat(flightNumbers(itinerary)).containsExactly("A", "B", "C");
				assertThat(itinerary.stops()).isEqualTo(2);
				assertThat(itinerary.layovers()).extracting(layover -> layover.airport().code())
					.containsExactly("JFK", "ORD");
				assertThat(itinerary.layovers()).extracting(Layover::duration)
					.containsExactly(Duration.ofMinutes(60), Duration.ofMinutes(90));
				// 07:00 EDT to 14:30 PDT.
				assertThat(itinerary.totalDuration()).isEqualTo(Duration.ofMinutes(10 * 60 + 30));
				assertThat(itinerary.totalPrice()).isEqualByComparingTo("400.49");
			});
		}

		@Test
		void neverReturnsMoreThanTwoStops() {
			schedule.flight("A", "BOS", "JFK", "2024-03-15T06:00:00", "2024-03-15T07:00:00")
				.flight("B", "JFK", "ORD", "2024-03-15T08:00:00", "2024-03-15T09:30:00")
				.flight("C", "ORD", "DEN", "2024-03-15T10:30:00", "2024-03-15T12:00:00")
				.flight("D", "DEN", "SEA", "2024-03-15T13:00:00", "2024-03-15T15:00:00");

			assertThat(search("BOS", "SEA")).isEmpty();
			assertThat(routes(search("BOS", "DEN"))).containsExactly(List.of("A", "B", "C"));
		}

		@Test
		void doesNotRouteBackThroughTheOriginOrRevisitAnAirport() {
			schedule.flight("OUT", "JFK", "ORD", "2024-03-15T06:00:00", "2024-03-15T07:30:00")
				.flight("BACK", "ORD", "JFK", "2024-03-15T08:30:00", "2024-03-15T11:30:00")
				.flight("AGAIN", "JFK", "LAX", "2024-03-15T12:30:00", "2024-03-15T15:45:00");

			// OUT + BACK + AGAIN would be a valid chain of connections, but it is a loop.
			assertThat(routes(search("JFK", "LAX"))).containsExactly(List.of("AGAIN"));
		}

		@Test
		void doesNotContinuePastTheDestination() {
			schedule.flight("A", "JFK", "ORD", "2024-03-15T06:00:00", "2024-03-15T07:30:00")
				.flight("B", "ORD", "DEN", "2024-03-15T08:30:00", "2024-03-15T10:00:00")
				.flight("C", "DEN", "ORD", "2024-03-15T11:00:00", "2024-03-15T14:00:00");

			assertThat(routes(search("JFK", "ORD"))).containsExactly(List.of("A"));
		}

		@Test
		void returnsEveryCombinationOfConnectingFlights() {
			schedule.flight("A1", "JFK", "ORD", "2024-03-15T06:00:00", "2024-03-15T07:30:00")
				.flight("A2", "JFK", "ORD", "2024-03-15T07:00:00", "2024-03-15T08:30:00")
				.flight("B1", "ORD", "LAX", "2024-03-15T09:30:00", "2024-03-15T11:45:00")
				.flight("B2", "ORD", "LAX", "2024-03-15T12:00:00", "2024-03-15T14:15:00");

			assertThat(routes(search("JFK", "LAX"))).containsExactlyInAnyOrder(List.of("A1", "B1"),
					List.of("A1", "B2"), List.of("A2", "B1"), List.of("A2", "B2"));
		}
	}

	@Nested
	class CitySearch {

		private List<Itinerary> search(List<String> origins, List<String> destinations) {
			return schedule.searchService()
				.search(origins.stream().map(schedule::airport).toList(),
						destinations.stream().map(schedule::airport).toList(), MARCH_15);
		}

		@Test
		void startsFromAnyOriginAirportAndEndsAtAnyDestinationAirport() {
			schedule.flight("FROM-JFK", "JFK", "LAX", "2024-03-15T08:00:00", "2024-03-15T11:00:00")
				.flight("FROM-LGA", "LGA", "SEA", "2024-03-15T09:00:00", "2024-03-15T12:30:00")
				.flight("ELSEWHERE", "BOS", "LAX", "2024-03-15T08:00:00", "2024-03-15T11:30:00");

			assertThat(routes(search(List.of("JFK", "LGA"), List.of("LAX", "SEA"))))
				.containsExactlyInAnyOrder(List.of("FROM-JFK"), List.of("FROM-LGA"));
		}

		@Test
		void sortsItinerariesFromDifferentAirportsTogetherByDuration() {
			schedule.flight("SLOW", "JFK", "LAX", "2024-03-15T08:00:00", "2024-03-15T13:00:00")
				.flight("FAST", "LGA", "LAX", "2024-03-15T10:00:00", "2024-03-15T13:00:00");

			assertThat(routes(search(List.of("JFK", "LGA"), List.of("LAX")))).containsExactly(List.of("FAST"),
					List.of("SLOW"));
		}

		@Test
		void doesNotHopBetweenOriginAirports() {
			// JFK -> LGA would only move the passenger around their own city.
			schedule.flight("HOP", "JFK", "LGA", "2024-03-15T06:00:00", "2024-03-15T06:40:00")
				.flight("OUT", "LGA", "LAX", "2024-03-15T08:00:00", "2024-03-15T11:00:00")
				.flight("VIA", "JFK", "ORD", "2024-03-15T06:00:00", "2024-03-15T07:30:00")
				.flight("BACK", "ORD", "LGA", "2024-03-15T08:30:00", "2024-03-15T11:30:00");

			assertThat(routes(search(List.of("JFK", "LGA"), List.of("LAX")))).containsExactly(List.of("OUT"));
		}

		@Test
		void stopsAtTheFirstDestinationAirportReached() {
			schedule.flight("IN", "BOS", "JFK", "2024-03-15T06:00:00", "2024-03-15T07:00:00")
				.flight("ON", "JFK", "LGA", "2024-03-15T08:00:00", "2024-03-15T08:40:00");

			assertThat(routes(search(List.of("BOS"), List.of("JFK", "LGA")))).containsExactly(List.of("IN"));
		}

		@Test
		void stillRefusesToChangeAirportsWithinTheCity() {
			// Arrives at JFK, onward flight leaves from LGA: both are "New York", but not a connection.
			schedule.flight("IN", "BOS", "JFK", "2024-03-15T06:00:00", "2024-03-15T07:00:00")
				.flight("OUT", "LGA", "LAX", "2024-03-15T09:00:00", "2024-03-15T12:00:00");

			assertThat(search(List.of("BOS"), List.of("LAX"))).isEmpty();
		}

		@Test
		void returnsNothingWhenTheTwoEndsShareAnAirport() {
			schedule.flight("A", "JFK", "LAX", "2024-03-15T08:00:00", "2024-03-15T11:00:00");

			assertThat(search(List.of("JFK", "LGA"), List.of("LGA", "LAX"))).isEmpty();
		}

		@Test
		void matchesEachOriginAirportsOwnLocalDate() {
			// Same instant, different calendars: 23:30 on the 15th in Chicago is 00:30 on the 16th in New York.
			schedule.flight("ORD-15TH", "ORD", "LAX", "2024-03-15T23:30:00", "2024-03-16T01:45:00")
				.flight("JFK-16TH", "JFK", "LAX", "2024-03-16T00:30:00", "2024-03-16T03:45:00");

			assertThat(routes(search(List.of("ORD", "JFK"), List.of("LAX")))).containsExactly(List.of("ORD-15TH"));
		}
	}

	@Nested
	class Ordering {

		@Test
		void sortsByTotalTravelTimeShortestFirst() {
			schedule.flight("SLOW-DIRECT", "JFK", "LAX", "2024-03-15T06:00:00", "2024-03-15T15:00:00")
				.flight("FAST-DIRECT", "JFK", "LAX", "2024-03-15T10:00:00", "2024-03-15T13:00:00")
				.flight("A", "JFK", "ORD", "2024-03-15T08:00:00", "2024-03-15T09:30:00")
				.flight("B", "ORD", "LAX", "2024-03-15T10:30:00", "2024-03-15T12:45:00");

			List<Itinerary> result = search("JFK", "LAX");

			// 6h direct, then the 7h45m connection, then the 12h direct: stops do not matter.
			assertThat(routes(result)).containsExactly(List.of("FAST-DIRECT"), List.of("A", "B"),
					List.of("SLOW-DIRECT"));
			assertThat(result).extracting(Itinerary::totalDuration).isSorted();
		}

		@Test
		void breaksTiesOnPriceThenDepartureTime() {
			schedule.flight("PRICEY", "JFK", "LAX", "2024-03-15T08:00:00", "2024-03-15T11:00:00", "400.00")
				.flight("CHEAP-LATE", "JFK", "LAX", "2024-03-15T12:00:00", "2024-03-15T15:00:00", "200.00")
				.flight("CHEAP-EARLY", "JFK", "LAX", "2024-03-15T09:00:00", "2024-03-15T12:00:00", "200.00");

			assertThat(routes(search("JFK", "LAX"))).containsExactly(List.of("CHEAP-EARLY"), List.of("CHEAP-LATE"),
					List.of("PRICEY"));
		}
	}
}
