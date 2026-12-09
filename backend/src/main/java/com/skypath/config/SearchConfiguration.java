package com.skypath.config;

import com.skypath.data.FlightNetwork;
import com.skypath.search.ConnectionRules;
import com.skypath.search.ItinerarySearchService;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Wires the search. The search classes themselves are plain Java with no framework annotations,
 * so they can be constructed directly in unit tests.
 */
@Configuration
public class SearchConfiguration {

	@Bean
	ConnectionRules connectionRules(SkypathProperties properties) {
		SkypathProperties.Connections connections = properties.connections();
		return new ConnectionRules(connections.minDomesticLayover(), connections.minInternationalLayover(),
				connections.maxLayover(), connections.maxStops());
	}

	@Bean
	ItinerarySearchService itinerarySearchService(FlightNetwork network, ConnectionRules rules) {
		return new ItinerarySearchService(network, rules);
	}
}
