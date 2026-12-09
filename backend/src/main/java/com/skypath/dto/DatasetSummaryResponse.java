package com.skypath.dto;

import java.time.LocalDate;
import java.util.List;

import com.skypath.model.SkippedRecord;

/**
 * What the service loaded at startup.
 *
 * @param firstDepartureDate earliest local departure date with a flight, or null if there are none
 * @param lastDepartureDate latest local departure date with a flight, or null if there are none
 * @param skippedRecords dataset records that failed validation and were left out
 */
public record DatasetSummaryResponse(int airportCount, int flightCount, LocalDate firstDepartureDate,
		LocalDate lastDepartureDate, List<SkippedRecord> skippedRecords) {
}
