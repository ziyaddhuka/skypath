package com.skypath.config;

import java.time.Duration;
import java.util.List;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.core.io.Resource;

/**
 * Application settings, bound from {@code skypath.*}.
 *
 * @param dataLocation where the flight dataset is read from (any Spring resource location)
 * @param connections the rules a connection must satisfy
 * @param cities cities that can be searched as a whole
 */
@ConfigurationProperties("skypath")
public record SkypathProperties(Resource dataLocation, @DefaultValue Connections connections,
		List<CityDefinition> cities) {

	public SkypathProperties {
		cities = (cities != null) ? List.copyOf(cities) : List.of();
	}

	/**
	 * @param minDomesticLayover shortest allowed layover when both flights are domestic
	 * @param minInternationalLayover shortest allowed layover otherwise
	 * @param maxLayover longest allowed layover
	 * @param maxStops most connections allowed in one itinerary
	 */
	public record Connections(
			@DefaultValue("45m") Duration minDomesticLayover,
			@DefaultValue("90m") Duration minInternationalLayover,
			@DefaultValue("6h") Duration maxLayover,
			@DefaultValue("2") int maxStops) {
	}

	/**
	 * Gives a city a searchable code. The dataset names each airport's city but has no city codes,
	 * so the standard metropolitan codes are supplied here. Which airports belong to the city is
	 * not configured: it is every airport in the dataset with this city name and country.
	 *
	 * @param code 3-letter metropolitan area code, for example NYC
	 * @param name city name exactly as it appears in the dataset
	 * @param country country code exactly as it appears in the dataset
	 */
	public record CityDefinition(String code, String name, String country) {
	}
}
