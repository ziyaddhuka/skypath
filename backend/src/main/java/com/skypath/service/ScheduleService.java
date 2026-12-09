package com.skypath.service;

import java.util.List;

import com.skypath.dto.DatasetSummaryResponse;
import com.skypath.model.Airport;
import com.skypath.model.City;
import com.skypath.repository.FlightRepository;

import org.springframework.stereotype.Service;

/** Read-only reference information about the loaded schedule. */
@Service
public class ScheduleService {

	private final FlightRepository flightRepository;

	public ScheduleService(FlightRepository flightRepository) {
		this.flightRepository = flightRepository;
	}

	public List<Airport> airports() {
		return flightRepository.airports();
	}

	public List<City> cities() {
		return flightRepository.cities();
	}

	public DatasetSummaryResponse summary() {
		return new DatasetSummaryResponse(flightRepository.airports().size(), flightRepository.flightCount(),
				flightRepository.firstDepartureDate().orElse(null), flightRepository.lastDepartureDate().orElse(null),
				flightRepository.skippedRecords());
	}
}
