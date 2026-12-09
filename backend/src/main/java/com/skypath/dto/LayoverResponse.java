package com.skypath.dto;

import com.skypath.model.ConnectionType;
import com.skypath.model.Layover;

/**
 * The wait between two consecutive segments.
 *
 * @param minimumMinutes the minimum this connection had to meet (it depends on {@code type})
 */
public record LayoverResponse(AirportResponse airport, long durationMinutes, ConnectionType type,
		long minimumMinutes) {

	public static LayoverResponse from(Layover layover) {
		return new LayoverResponse(AirportResponse.from(layover.airport()), layover.duration().toMinutes(),
				layover.type(), layover.minimumRequired().toMinutes());
	}
}
