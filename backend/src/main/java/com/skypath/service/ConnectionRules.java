package com.skypath.service;

import java.time.Duration;
import java.util.Optional;

import com.skypath.config.SkypathProperties;
import com.skypath.model.ConnectionType;
import com.skypath.model.Flight;
import com.skypath.model.Layover;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * The rules that decide whether a passenger can connect from one flight to the next.
 *
 * <ul>
 * <li>The next flight must leave from the airport the previous one arrived at. Two airports in the
 * same city (JFK and LGA) are different airports.</li>
 * <li>The layover must be at least the minimum for its type and at most the maximum, both
 * inclusive.</li>
 * <li>A connection is domestic only when the arriving flight and the departing flight are each
 * within one country. Since they share the connecting airport, that means all three airports are
 * in the same country. Anything else is international: arriving from abroad or leaving for abroad
 * both involve border formalities, so both get the longer minimum.</li>
 * </ul>
 */
@Component
public class ConnectionRules {

	private final Duration minDomesticLayover;

	private final Duration minInternationalLayover;

	private final Duration maxLayover;

	private final int maxStops;

	/** Used by Spring: takes the limits from {@code skypath.connections.*}. */
	@Autowired
	public ConnectionRules(SkypathProperties properties) {
		this(properties.connections().minDomesticLayover(), properties.connections().minInternationalLayover(),
				properties.connections().maxLayover(), properties.connections().maxStops());
	}

	public ConnectionRules(Duration minDomesticLayover, Duration minInternationalLayover, Duration maxLayover,
			int maxStops) {
		if (minDomesticLayover.isNegative() || minInternationalLayover.isNegative()) {
			throw new IllegalArgumentException("Minimum layovers must not be negative");
		}
		if (maxLayover.compareTo(minDomesticLayover) < 0 || maxLayover.compareTo(minInternationalLayover) < 0) {
			throw new IllegalArgumentException("Maximum layover must not be shorter than a minimum layover");
		}
		if (maxStops < 0) {
			throw new IllegalArgumentException("Maximum stops must not be negative");
		}
		this.minDomesticLayover = minDomesticLayover;
		this.minInternationalLayover = minInternationalLayover;
		this.maxLayover = maxLayover;
		this.maxStops = maxStops;
	}

	public int maxStops() {
		return maxStops;
	}

	public Duration maxLayover() {
		return maxLayover;
	}

	/** The smallest layover any connection could have; a lower bound for narrowing a search. */
	public Duration shortestMinimumLayover() {
		return (minDomesticLayover.compareTo(minInternationalLayover) <= 0) ? minDomesticLayover
				: minInternationalLayover;
	}

	public ConnectionType typeOf(Flight arriving, Flight departing) {
		return (arriving.isDomestic() && departing.isDomestic()) ? ConnectionType.DOMESTIC
				: ConnectionType.INTERNATIONAL;
	}

	public Duration minimumLayover(ConnectionType type) {
		return (type == ConnectionType.DOMESTIC) ? minDomesticLayover : minInternationalLayover;
	}

	/** The layover between the two flights if the connection is allowed, otherwise empty. */
	public Optional<Layover> connect(Flight arriving, Flight departing) {
		if (!arriving.destination().code().equals(departing.origin().code())) {
			return Optional.empty();
		}
		Duration wait = Duration.between(arriving.arrival(), departing.departure());
		ConnectionType type = typeOf(arriving, departing);
		Duration minimum = minimumLayover(type);
		if (wait.compareTo(minimum) < 0 || wait.compareTo(maxLayover) > 0) {
			return Optional.empty();
		}
		return Optional.of(new Layover(arriving.destination(), wait, type, minimum));
	}
}
