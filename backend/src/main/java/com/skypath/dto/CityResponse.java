package com.skypath.dto;

import java.util.List;

import com.skypath.model.Airport;
import com.skypath.model.City;

/** A city that can be searched as a whole, with the codes of the airports it stands for. */
public record CityResponse(String code, String name, String country, List<String> airports) {

	public static CityResponse from(City city) {
		return new CityResponse(city.code(), city.name(), city.country(),
				city.airports().stream().map(Airport::code).toList());
	}
}
