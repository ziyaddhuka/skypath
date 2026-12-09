package com.skypath.repository;

import java.util.List;

import com.skypath.model.Airport;
import com.skypath.model.Flight;
import com.skypath.model.SkippedRecord;

/** The validated contents of the dataset, plus the records that were rejected. */
public record FlightDataset(List<Airport> airports, List<Flight> flights, List<SkippedRecord> skipped) {

	public FlightDataset {
		airports = List.copyOf(airports);
		flights = List.copyOf(flights);
		skipped = List.copyOf(skipped);
	}
}
