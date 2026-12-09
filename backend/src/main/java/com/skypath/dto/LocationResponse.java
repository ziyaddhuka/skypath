package com.skypath.dto;

import java.util.List;

import com.skypath.model.Airport;
import com.skypath.model.SearchLocation;

/**
 * One end of the search as the server understood it: an airport, or a city standing for several.
 *
 * @param name airport name, or the city name for a city
 * @param airports codes of the airports searched: one for an airport, all of them for a city
 */
public record LocationResponse(SearchLocation.Type type, String code, String name, String city, String country,
		List<String> airports) {

	public static LocationResponse from(SearchLocation location) {
		return new LocationResponse(location.type(), location.code(), location.name(), location.city(),
				location.country(), location.airports().stream().map(Airport::code).toList());
	}
}
