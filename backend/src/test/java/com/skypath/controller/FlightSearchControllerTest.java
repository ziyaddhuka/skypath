package com.skypath.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.InstanceOfAssertFactories.list;

import java.util.List;

import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

/**
 * End-to-end tests through the HTTP layer against the real {@code flights.json}, including the six
 * scenarios listed in the challenge brief.
 */
@SpringBootTest
@AutoConfigureMockMvc
class FlightSearchControllerTest {

	@Autowired
	private MockMvcTester mvc;

	private MvcTestResult search(String origin, String destination, String date) {
		return mvc.get()
			.uri("/api/search")
			.param("origin", origin)
			.param("destination", destination)
			.param("date", date)
			.exchange();
	}

	@Nested
	class BriefScenarios {

		@Test
		void case1_jfkToLaxReturnsDirectAndMultiStopOptions() {
			MvcTestResult result = search("JFK", "LAX", "2024-03-15");

			assertThat(result).hasStatusOk();
			assertThat(result).bodyJson()
				.extractingPath("$.itineraries[*].stops")
				.asInstanceOf(list(Integer.class))
				.contains(0, 1, 2)
				.allSatisfy(stops -> assertThat(stops).isBetween(0, 2));
			// The record with origin "JKF" is a typo in the data and must not appear as a JFK flight.
			assertThat(result).bodyJson()
				.extractingPath("$.itineraries[*].segments[*].flightNumber")
				.asInstanceOf(list(String.class))
				.doesNotContain("SP995");
		}

		@Test
		void case1_resultsAreSortedByTotalTravelTime() {
			assertThat(search("JFK", "LAX", "2024-03-15")).bodyJson()
				.extractingPath("$.itineraries[*].totalDurationMinutes")
				.asInstanceOf(list(Integer.class))
				.isNotEmpty()
				.isSorted();
		}

		@Test
		void case2_sfoToNrtAppliesNinetyMinuteMinimumToInternationalConnections() {
			MvcTestResult result = search("SFO", "NRT", "2024-03-15");

			assertThat(result).hasStatusOk();
			assertThat(result).bodyJson()
				.extractingPath("$.itineraries[*].layovers[?(@.type == 'INTERNATIONAL')].durationMinutes")
				.asInstanceOf(list(Integer.class))
				.isNotEmpty()
				.allSatisfy(minutes -> assertThat(minutes).isBetween(90, 360));
			// SP998 lands at LAX 09:30 and SP500 leaves for NRT at 11:00: exactly 90 minutes, allowed.
			assertThat(result).bodyJson().extractingPath("$.itineraries[*].id").asArray().contains("SP998-SP500");
			// SP999 lands at LAX 15:30, after the last NRT departure, so nothing may connect from it.
			assertThat(result).bodyJson()
				.extractingPath("$.itineraries[*].id")
				.asArray()
				.noneMatch(id -> id.toString().startsWith("SP999-"));
		}

		@Test
		void case3_bosToSeaHasNoDirectFlightButFindsConnections() {
			MvcTestResult result = search("BOS", "SEA", "2024-03-15");

			assertThat(result).hasStatusOk();
			assertThat(result).bodyJson()
				.extractingPath("$.itineraries[*].stops")
				.asInstanceOf(list(Integer.class))
				.isNotEmpty()
				.doesNotContain(0);
			assertThat(result).bodyJson()
				.extractingPath("$.itineraries[*].layovers[*].durationMinutes")
				.asInstanceOf(list(Integer.class))
				.allSatisfy(minutes -> assertThat(minutes).isBetween(45, 360));
		}

		@Test
		void case4_sameOriginAndDestinationIsAValidationError() {
			MvcTestResult result = search("JFK", "JFK", "2024-03-15");

			assertThat(result).hasStatus(HttpStatus.BAD_REQUEST);
			assertThat(result).bodyJson().extractingPath("$.code").isEqualTo("VALIDATION_ERROR");
			assertThat(result).bodyJson().extractingPath("$.errors[0].field").isEqualTo("destination");
			assertThat(result).bodyJson().extractingPath("$.errors[0].code").isEqualTo("SAME_LOCATION");
		}

		@Test
		void case5_unknownAirportCodeIsAValidationError() {
			MvcTestResult result = search("XXX", "LAX", "2024-03-15");

			assertThat(result).hasStatus(HttpStatus.BAD_REQUEST);
			assertThat(result).bodyJson().extractingPath("$.errors[0].field").isEqualTo("origin");
			assertThat(result).bodyJson().extractingPath("$.errors[0].code").isEqualTo("UNKNOWN_LOCATION");
			assertThat(result).bodyJson().extractingPath("$.errors[0].message").asString().contains("XXX");
		}

		@Test
		void case6_sydToLaxCrossesTheDateLineWithAPositiveDuration() {
			MvcTestResult result = search("SYD", "LAX", "2024-03-15");

			assertThat(result).hasStatusOk();
			// Leaves Sydney 09:00 (+11:00) and lands in Los Angeles 06:00 (-07:00) the "same" day.
			assertThat(result).bodyJson()
				.extractingPath("$.itineraries[?(@.id == 'SP540')].departureTime")
				.asArray()
				.containsExactly("2024-03-15T09:00:00+11:00");
			assertThat(result).bodyJson()
				.extractingPath("$.itineraries[?(@.id == 'SP540')].arrivalTime")
				.asArray()
				.containsExactly("2024-03-15T06:00:00-07:00");
			assertThat(result).bodyJson()
				.extractingPath("$.itineraries[?(@.id == 'SP540')].totalDurationMinutes")
				.asArray()
				.containsExactly(900);
			assertThat(result).bodyJson()
				.extractingPath("$.itineraries[*].totalDurationMinutes")
				.asInstanceOf(list(Integer.class))
				.allSatisfy(minutes -> assertThat(minutes).isPositive());
		}
	}

	@Nested
	class ResponseShape {

		@Test
		void itineraryCarriesSegmentsLayoversDurationAndPrice() {
			MvcTestResult result = search("JFK", "LAX", "2024-03-15");

			// JFK 09:00 -> ORD 10:30, then ORD 11:15 -> LAX 13:30.
			String itinerary = "$.itineraries[?(@.id == 'SP110-SP120')]";
			assertThat(result).bodyJson().extractingPath(itinerary + ".stops").asArray().containsExactly(1);
			assertThat(result).bodyJson()
				.extractingPath(itinerary + ".segments[*].flightNumber")
				.asArray()
				.containsExactly("SP110", "SP120");
			assertThat(result).bodyJson()
				.extractingPath(itinerary + ".segments[*].origin.code")
				.asArray()
				.containsExactly("JFK", "ORD");
			assertThat(result).bodyJson()
				.extractingPath(itinerary + ".layovers[*].airport.code")
				.asArray()
				.containsExactly("ORD");
			assertThat(result).bodyJson()
				.extractingPath(itinerary + ".layovers[*].durationMinutes")
				.asArray()
				.containsExactly(45);
			assertThat(result).bodyJson()
				.extractingPath(itinerary + ".layovers[*].type")
				.asArray()
				.containsExactly("DOMESTIC");
			assertThat(result).bodyJson()
				.extractingPath(itinerary + ".totalDurationMinutes")
				.asArray()
				.containsExactly(450);
			assertThat(result).bodyJson().extractingPath(itinerary + ".totalPrice").asArray().containsExactly(414.0);
		}

		@Test
		void echoesTheResolvedSearchAndCount() {
			MvcTestResult result = search(" jfk ", "lax", "2024-03-15");

			assertThat(result).hasStatusOk();
			assertThat(result).bodyJson().extractingPath("$.origin.code").isEqualTo("JFK");
			assertThat(result).bodyJson().extractingPath("$.destination.city").isEqualTo("Los Angeles");
			assertThat(result).bodyJson().extractingPath("$.date").isEqualTo("2024-03-15");
			assertThat(result).bodyJson().extractingPath("$.count").isEqualTo(27);
		}

		@Test
		void priceGivenAsAStringInTheDataIsReturnedAsANumber() {
			// SP996 (LAX -> SFO) has price "99" in the dataset.
			assertThat(search("LAX", "SFO", "2024-03-15")).bodyJson()
				.extractingPath("$.itineraries[?(@.id == 'SP996')].totalPrice")
				.asArray()
				.containsExactly(99.0);
		}

		@Test
		void validSearchWithNoFlightsIsAnEmptyListNotAnError() {
			MvcTestResult result = search("JFK", "LAX", "2025-01-01");

			assertThat(result).hasStatusOk();
			assertThat(result).bodyJson().extractingPath("$.count").isEqualTo(0);
			assertThat(result).bodyJson().extractingPath("$.itineraries").asArray().isEmpty();
		}
	}

	@Nested
	class CitySearch {

		@Test
		void cityCodeSearchesEveryAirportInTheCity() {
			MvcTestResult result = search("NYC", "LAX", "2024-03-15");

			assertThat(result).hasStatusOk();
			assertThat(result).bodyJson().extractingPath("$.origin.type").isEqualTo("CITY");
			assertThat(result).bodyJson().extractingPath("$.origin.code").isEqualTo("NYC");
			assertThat(result).bodyJson().extractingPath("$.origin.city").isEqualTo("New York");
			assertThat(result).bodyJson().extractingPath("$.origin.airports").asArray().containsExactly("JFK", "LGA", "EWR");
			assertThat(result).bodyJson().extractingPath("$.destination.type").isEqualTo("AIRPORT");
			// Direct flights to LAX leave from both JFK and EWR.
			assertThat(result).bodyJson()
				.extractingPath("$.itineraries[?(@.stops == 0)].segments[0].origin.code")
				.asArray()
				.contains("JFK", "EWR");
			assertThat(result).bodyJson()
				.extractingPath("$.itineraries[*].segments[0].origin.code")
				.asArray()
				.isSubsetOf("JFK", "LGA", "EWR");
			assertThat(result).bodyJson()
				.extractingPath("$.itineraries[*].totalDurationMinutes")
				.asInstanceOf(list(Integer.class))
				.isSorted();
		}

		@Test
		void cityToCitySearchEndsAtAnyAirportOfTheDestinationCity() {
			MvcTestResult result = search("NYC", "TYO", "2024-03-15");

			assertThat(result).hasStatusOk();
			assertThat(result).bodyJson().extractingPath("$.destination.airports").asArray().containsExactly("NRT", "HND");
			assertThat(result).bodyJson().extractingPath("$.count").asNumber().isNotEqualTo(0);
		}

		@Test
		void connectionsNeverChangeAirportsEvenWithinTheSearchedCity() {
			MvcTestResult result = search("LAX", "TYO", "2024-03-15");

			assertThat(result).hasStatusOk();
			// The trip ends at the first Tokyo airport reached: no NRT -> HND hop tacked on.
			assertThat(result).bodyJson()
				.extractingPath("$.itineraries[*].layovers[*].airport.code")
				.asArray()
				.doesNotContain("NRT", "HND");
		}

		@Test
		void cityCodeForASingleAirportCityGivesTheSameItinerariesAsTheAirport() {
			MvcTestResult byCity = search("JFK", "LON", "2024-03-15");
			MvcTestResult byAirport = search("JFK", "LHR", "2024-03-15");

			assertThat(byCity).hasStatusOk();
			assertThat(byCity).bodyJson().extractingPath("$.destination.type").isEqualTo("CITY");
			String[] expected = { "SP401", "SP400", "SP702-SP721", "SP701-SP720" };
			assertThat(byAirport).bodyJson().extractingPath("$.itineraries[*].id").asArray().containsExactly(expected);
			assertThat(byCity).bodyJson().extractingPath("$.itineraries[*].id").asArray().containsExactly(expected);
		}

		@Test
		void aCityAndOneOfItsOwnAirportsIsAValidationError() {
			for (String[] pair : new String[][] { { "NYC", "JFK" }, { "LGA", "NYC" }, { "NYC", "NYC" } }) {
				MvcTestResult result = search(pair[0], pair[1], "2024-03-15");

				assertThat(result).hasStatus(HttpStatus.BAD_REQUEST);
				assertThat(result).bodyJson().extractingPath("$.errors[0].code").isEqualTo("SAME_LOCATION");
			}
		}

		@Test
		void twoDifferentAirportsInOneCityAreStillAValidSearch() {
			// Asking for NRT to HND by airport is explicit, so it is allowed.
			MvcTestResult result = search("NRT", "HND", "2024-03-15");

			assertThat(result).hasStatusOk();
			assertThat(result).bodyJson().extractingPath("$.itineraries[*].id").asArray().contains("SP530");
		}
	}

	@Nested
	class Validation {

		@Test
		void reportsEveryMissingParameterAtOnce() {
			MvcTestResult result = mvc.get().uri("/api/search").exchange();

			assertThat(result).hasStatus(HttpStatus.BAD_REQUEST);
			assertThat(result).bodyJson()
				.extractingPath("$.errors[*].field")
				.asArray()
				.containsExactly("origin", "destination", "date");
			assertThat(result).bodyJson()
				.extractingPath("$.errors[*].code")
				.asArray()
				.containsOnly("REQUIRED");
		}

		@Test
		void rejectsMalformedAirportCodes() {
			for (String code : List.of("JF", "JFKK", "J1K", "New York")) {
				MvcTestResult result = search(code, "LAX", "2024-03-15");

				assertThat(result).hasStatus(HttpStatus.BAD_REQUEST);
				assertThat(result).bodyJson().extractingPath("$.errors[0].code").isEqualTo("INVALID_FORMAT");
			}
		}

		@Test
		void rejectsDatesThatAreNotRealIsoDates() {
			for (String date : List.of("15-03-2024", "2024-3-15", "2024-02-30", "2024-03-15T10:00:00", "tomorrow")) {
				MvcTestResult result = search("JFK", "LAX", date);

				assertThat(result).hasStatus(HttpStatus.BAD_REQUEST);
				assertThat(result).bodyJson().extractingPath("$.errors[0].field").isEqualTo("date");
				assertThat(result).bodyJson().extractingPath("$.errors[0].code").isEqualTo("INVALID_FORMAT");
			}
		}

		@Test
		void errorsUseProblemDetailsFormat() {
			MvcTestResult result = search("XXX", "LAX", "2024-03-15");

			assertThat(result).hasContentTypeCompatibleWith("application/problem+json");
			assertThat(result).bodyJson().extractingPath("$.status").isEqualTo(400);
			assertThat(result).bodyJson().extractingPath("$.title").isEqualTo("Invalid search request");
			assertThat(result).bodyJson().extractingPath("$.detail").asString().isNotBlank();
		}

		@Test
		void unknownPathIsAJsonNotFound() {
			MvcTestResult result = mvc.get().uri("/api/does-not-exist").exchange();

			assertThat(result).hasStatus(HttpStatus.NOT_FOUND);
			assertThat(result).hasContentTypeCompatibleWith("application/problem+json");
		}
	}
}
