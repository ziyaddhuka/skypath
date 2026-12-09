package com.skypath.controller;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

@SpringBootTest
@AutoConfigureMockMvc
class ScheduleControllerTest {

	@Autowired
	private MockMvcTester mvc;

	@Test
	void listsAllAirports() {
		MvcTestResult result = mvc.get().uri("/api/airports").exchange();

		assertThat(result).hasStatusOk();
		assertThat(result).bodyJson().extractingPath("$.length()").isEqualTo(25);
		assertThat(result).bodyJson().extractingPath("$[0].code").isEqualTo("JFK");
		assertThat(result).bodyJson().extractingPath("$[0].timezone").isEqualTo("America/New_York");
	}

	@Test
	void listsSearchableCitiesWithTheirAirports() {
		MvcTestResult result = mvc.get().uri("/api/cities").exchange();

		assertThat(result).hasStatusOk();
		assertThat(result).bodyJson()
			.extractingPath("$[*].code")
			.asArray()
			.containsExactly("CHI", "LON", "NYC", "PAR", "TYO", "YTO");
		assertThat(result).bodyJson()
			.extractingPath("$[?(@.code == 'NYC')].airports[*]")
			.asArray()
			.containsExactly("JFK", "LGA", "EWR");
		assertThat(result).bodyJson().extractingPath("$[?(@.code == 'TYO')].name").asArray().containsExactly("Tokyo");
	}

	@Test
	void summarisesTheLoadedDatasetIncludingSkippedRecords() {
		MvcTestResult result = mvc.get().uri("/api/dataset").exchange();

		assertThat(result).hasStatusOk();
		assertThat(result).bodyJson().extractingPath("$.airportCount").isEqualTo(25);
		// 303 records in the file, one of which has an unknown origin airport ("JKF").
		assertThat(result).bodyJson().extractingPath("$.flightCount").isEqualTo(302);
		assertThat(result).bodyJson().extractingPath("$.firstDepartureDate").isEqualTo("2024-03-15");
		assertThat(result).bodyJson().extractingPath("$.lastDepartureDate").isEqualTo("2024-03-16");
		assertThat(result).bodyJson()
			.extractingPath("$.skippedRecords[*].identifier")
			.asArray()
			.containsExactly("SP995");
	}
}
