package com.skypath.config;

import java.io.IOException;
import java.io.InputStream;

import com.skypath.data.FlightDataParser;
import com.skypath.data.FlightDataset;
import com.skypath.data.FlightNetwork;
import com.skypath.data.InvalidDatasetException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import tools.jackson.databind.ObjectMapper;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.Resource;

/**
 * Loads the dataset once, at startup. If it cannot be loaded the application refuses to start: a
 * search service with no schedule would answer every query with a misleading "no flights".
 */
@Configuration
@EnableConfigurationProperties(SkypathProperties.class)
public class FlightDataConfiguration {

	private static final Logger log = LoggerFactory.getLogger(FlightDataConfiguration.class);

	@Bean
	FlightDataset flightDataset(SkypathProperties properties, ObjectMapper objectMapper) {
		Resource location = properties.dataLocation();
		if (location == null || !location.exists()) {
			throw new InvalidDatasetException("Flight dataset not found at " + location
					+ " (set skypath.data-location or SKYPATH_DATA_LOCATION)");
		}
		FlightDataset dataset;
		try (InputStream input = location.getInputStream()) {
			dataset = new FlightDataParser(objectMapper).parse(input);
		}
		catch (IOException ex) {
			throw new InvalidDatasetException("Flight dataset could not be read from " + location, ex);
		}
		log.info("Loaded {} airports and {} flights from {}", dataset.airports().size(), dataset.flights().size(),
				location);
		dataset.skipped()
			.forEach(record -> log.warn("Skipped {} #{} [{}]: {}", record.type(), record.index(), record.identifier(),
					record.reason()));
		return dataset;
	}

	@Bean
	FlightNetwork flightNetwork(FlightDataset dataset) {
		return new FlightNetwork(dataset.airports(), dataset.flights());
	}
}
