package com.skypath.service;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.Set;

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
 * <li>Either end may be a set of airports (a city). Connections still never change airports:
 * arriving at JFK and leaving from LGA is not a connection, even in a New York search.</li>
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

	/** Search between two single airports. */
	public List<Itinerary> search(Airport origin, Airport destination, LocalDate departureDate) {
		return search(List.of(origin), List.of(destination), departureDate);
	}

	/**
	 * Search from any of the origin airports to any of the destination airports, which is how a
	 * city is searched: New York to Tokyo is {JFK, LGA, EWR} to {NRT, HND}.
	 *
	 * <p>A trip starts at one origin airport and ends at the first destination airport it reaches.
	 * It never passes through another origin or destination airport on the way, so it cannot use a
	 * JFK to EWR hop to "leave" New York, nor land at NRT and continue to HND.
	 */
	public List<Itinerary> search(Collection<Airport> origins, Collection<Airport> destinations,
			LocalDate departureDate) {
		Set<String> originCodes = codes(origins);
		Set<String> destinationCodes = codes(destinations);
		if (originCodes.stream().anyMatch(destinationCodes::contains)) {
			return List.of();
		}
		Route route = new Route(originCodes, destinationCodes, List.copyOf(destinations));
		List<Itinerary> found = new ArrayList<>();
		List<Flight> segments = new ArrayList<>();
		List<Layover> layovers = new ArrayList<>();
		for (Airport origin : origins) {
			// The date is each origin airport's own local date.
			for (Flight first : flightRepository.departuresOn(origin, departureDate)) {
				if (!originCodes.contains(first.destination().code())
						&& canStillReach(first.destination(), route, rules.maxStops())) {
					segments.add(first);
					extend(segments, layovers, route, found);
					segments.removeLast();
				}
			}
		}
		found.sort(SHORTEST_FIRST);
		return found;
	}

	/** The two ends of the search, in the forms the search needs them. */
	private record Route(Set<String> originCodes, Set<String> destinationCodes, List<Airport> destinations) {
	}

	private static Set<String> codes(Collection<Airport> airports) {
		Set<String> codes = new HashSet<>();
		airports.forEach(airport -> codes.add(airport.code()));
		return codes;
	}

	/**
	 * Grows the partial itinerary held in {@code segments}/{@code layovers} (which are mutated and
	 * restored, to avoid copying on every step) and records each one that reaches a destination.
	 */
	private void extend(List<Flight> segments, List<Layover> layovers, Route route, List<Itinerary> found) {
		Flight last = segments.getLast();
		if (route.destinationCodes().contains(last.destination().code())) {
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
			if (visits(segments, route, next.destination())
					|| !canStillReach(next.destination(), route, stopsLeft - 1)) {
				continue;
			}
			Optional<Layover> layover = rules.connect(last, next);
			if (layover.isEmpty()) {
				continue;
			}
			segments.add(next);
			layovers.add(layover.get());
			extend(segments, layovers, route, found);
			segments.removeLast();
			layovers.removeLast();
		}
	}

	/** True if some destination is reachable from the airport using at most this many more stops. */
	private boolean canStillReach(Airport from, Route route, int stopsAvailable) {
		for (Airport destination : route.destinations()) {
			OptionalInt flightsNeeded = flightRepository.minFlightsBetween(from, destination);
			if (flightsNeeded.isPresent() && flightsNeeded.getAsInt() <= stopsAvailable) {
				return true;
			}
		}
		return false;
	}

	/** True if the airport is an origin, or is already on the itinerary. */
	private static boolean visits(List<Flight> segments, Route route, Airport airport) {
		if (route.originCodes().contains(airport.code())) {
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
