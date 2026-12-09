package com.skypath.service;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.OptionalInt;

import com.skypath.model.Airport;
import com.skypath.model.Flight;
import com.skypath.model.Itinerary;
import com.skypath.model.Layover;
import com.skypath.repository.FlightRepository;

import org.springframework.stereotype.Service;

/**
 * Business logic layer: finds every valid itinerary between two airports for a departure date.
 *
 * <p>This is a depth-first search over flights, bounded to {@code maxStops + 1} flights. It stays
 * small because each step only looks at the flights that leave the connecting airport inside the
 * allowed layover window (a binary search on the sorted departures), and because a branch is
 * dropped as soon as the route map says the destination is out of reach with the flights that
 * remain.
 *
 * <p>Assumptions, where the brief leaves room:
 * <ul>
 * <li>The date is the local calendar date of the first departure at the origin. Later flights may
 * leave on the following day.</li>
 * <li>An itinerary never visits the same airport twice, so it cannot pass through the origin or
 * continue beyond the destination.</li>
 * </ul>
 */
@Service
public class ItinerarySearchService {

	/** Shortest trip first; ties go to the cheaper, then the earlier, then a stable order. */
	private static final Comparator<Itinerary> SHORTEST_FIRST = Comparator.comparing(Itinerary::totalDuration)
		.thenComparing(Itinerary::totalPrice)
		.thenComparing(itinerary -> itinerary.departure().toInstant())
		.thenComparing(ItinerarySearchService::flightNumbers);

	private final FlightRepository flightRepository;

	private final ConnectionRules rules;

	public ItinerarySearchService(FlightRepository flightRepository, ConnectionRules rules) {
		this.flightRepository = flightRepository;
		this.rules = rules;
	}

	public List<Itinerary> search(Airport origin, Airport destination, LocalDate departureDate) {
		if (origin.code().equals(destination.code())) {
			return List.of();
		}
		List<Itinerary> found = new ArrayList<>();
		List<Flight> segments = new ArrayList<>();
		List<Layover> layovers = new ArrayList<>();
		for (Flight first : flightRepository.departuresOn(origin, departureDate)) {
			if (canStillReach(first.destination(), destination, rules.maxStops())) {
				segments.add(first);
				extend(segments, layovers, origin, destination, found);
				segments.removeLast();
			}
		}
		found.sort(SHORTEST_FIRST);
		return found;
	}

	/**
	 * Grows the partial itinerary held in {@code segments}/{@code layovers} (which are mutated and
	 * restored, to avoid copying on every step) and records each one that reaches the destination.
	 */
	private void extend(List<Flight> segments, List<Layover> layovers, Airport origin, Airport destination,
			List<Itinerary> found) {
		Flight last = segments.getLast();
		if (last.destination().code().equals(destination.code())) {
			found.add(new Itinerary(segments, layovers));
			return;
		}
		int stopsLeft = rules.maxStops() - layovers.size();
		if (stopsLeft == 0) {
			return;
		}
		Instant arrival = last.arrival().toInstant();
		List<Flight> candidates = flightRepository.departuresBetween(last.destination(),
				arrival.plus(rules.shortestMinimumLayover()), arrival.plus(rules.maxLayover()));
		for (Flight next : candidates) {
			if (visits(segments, origin, next.destination())
					|| !canStillReach(next.destination(), destination, stopsLeft - 1)) {
				continue;
			}
			Optional<Layover> layover = rules.connect(last, next);
			if (layover.isEmpty()) {
				continue;
			}
			segments.add(next);
			layovers.add(layover.get());
			extend(segments, layovers, origin, destination, found);
			segments.removeLast();
			layovers.removeLast();
		}
	}

	/** True if the destination is reachable from the airport using at most this many more stops. */
	private boolean canStillReach(Airport from, Airport destination, int stopsAvailable) {
		OptionalInt flightsNeeded = flightRepository.minFlightsBetween(from, destination);
		return flightsNeeded.isPresent() && flightsNeeded.getAsInt() <= stopsAvailable;
	}

	private static boolean visits(List<Flight> segments, Airport origin, Airport airport) {
		if (origin.code().equals(airport.code())) {
			return true;
		}
		for (Flight segment : segments) {
			if (segment.destination().code().equals(airport.code())) {
				return true;
			}
		}
		return false;
	}

	private static String flightNumbers(Itinerary itinerary) {
		StringBuilder numbers = new StringBuilder();
		itinerary.segments().forEach(segment -> numbers.append(segment.flightNumber()).append('+'));
		return numbers.toString();
	}
}
