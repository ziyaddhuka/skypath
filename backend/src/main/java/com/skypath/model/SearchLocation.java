package com.skypath.model;

import java.util.List;

/**
 * One end of a search: either a single airport or a whole city. Either way it resolves to the set
 * of airports a trip may start from (or end at), so the search does not care which it was.
 *
 * @param name the airport's name, or the city's name for a city
 * @param city the city name in both cases
 */
public record SearchLocation(Type type, String code, String name, String city, String country,
		List<Airport> airports) {

	public enum Type {

		AIRPORT, CITY

	}

	public SearchLocation {
		airports = List.copyOf(airports);
	}

	public static SearchLocation of(Airport airport) {
		return new SearchLocation(Type.AIRPORT, airport.code(), airport.name(), airport.city(), airport.country(),
				List.of(airport));
	}

	public static SearchLocation of(City city) {
		return new SearchLocation(Type.CITY, city.code(), city.name(), city.name(), city.country(), city.airports());
	}

	/** True if the two locations have an airport in common, so a trip between them makes no sense. */
	public boolean overlaps(SearchLocation other) {
		return airports.stream().anyMatch(other.airports::contains);
	}
}
