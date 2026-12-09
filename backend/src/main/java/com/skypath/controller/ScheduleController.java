package com.skypath.controller;

import java.util.List;

import com.skypath.dto.AirportResponse;
import com.skypath.dto.DatasetSummaryResponse;
import com.skypath.service.ScheduleService;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Reference data the search form needs: which airports exist and which dates have flights. */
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

	@GetMapping("/dataset")
	public DatasetSummaryResponse dataset() {
		return scheduleService.summary();
	}
}
