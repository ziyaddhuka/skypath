package com.skypath.search;

import java.time.Duration;

import com.skypath.model.Airport;

/**
 * The wait between two consecutive flights of an itinerary.
 *
 * @param airport where the passenger waits
 * @param duration time between arriving and departing
 * @param type which minimum applied
 * @param minimumRequired the minimum this connection had to meet
 */
public record Layover(Airport airport, Duration duration, ConnectionType type, Duration minimumRequired) {
}
