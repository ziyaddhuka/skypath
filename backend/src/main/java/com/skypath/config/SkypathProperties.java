package com.skypath.config;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.core.io.Resource;

/**
 * Application settings, bound from {@code skypath.*}.
 *
 * @param dataLocation where the flight dataset is read from (any Spring resource location)
 * @param connections the rules a connection must satisfy
 */
@ConfigurationProperties("skypath")
public record SkypathProperties(Resource dataLocation, @DefaultValue Connections connections) {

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
}
