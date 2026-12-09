package com.skypath.controller;

import java.util.List;

import com.skypath.dto.AirportResponse;
import com.skypath.dto.CityResponse;
import com.skypath.dto.DatasetSummaryResponse;
import com.skypath.service.ScheduleService;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Reference data the search form needs: airports, searchable cities, and the dates with flights. */
@RestController
@RequestMapping("/api")
public class ScheduleController {

	private final ScheduleService scheduleService;

	public ScheduleController(ScheduleService scheduleService) {
		this.scheduleService = scheduleService;
	}

	@GetMapping("/airports")
	public List<AirportResponse> airports() {
		return scheduleService.airports().stream().map(AirportResponse::from).toList();
	}

	/** Cities that can be searched as a whole, each with the airports it stands for. */
	@GetMapping("/cities")
	public List<CityResponse> cities() {
		return scheduleService.cities().stream().map(CityResponse::from).toList();
	}

	@GetMapping("/dataset")
	public DatasetSummaryResponse dataset() {
		return scheduleService.summary();
	}
}
