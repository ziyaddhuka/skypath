package com.skypath.dto;

import com.skypath.model.Airport;

public record AirportResponse(String code, String name, String city, String country, String timezone) {

	public static AirportResponse from(Airport airport) {
		return new AirportResponse(airport.code(), airport.name(), airport.city(), airport.country(),
				airport.timezone().getId());
	}
}
