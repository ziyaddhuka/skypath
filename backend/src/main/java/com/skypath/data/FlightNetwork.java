package com.skypath.data;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.Deque;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalInt;

import com.skypath.model.Airport;
import com.skypath.model.Flight;

/**
 * Immutable, in-memory index over the flight schedule. Built once at startup and shared by all
 * requests, so it needs no synchronisation.
 *
 * <p>Two things are precomputed to keep searches cheap:
 * <ul>
 * <li>departures per airport, sorted by departure instant, so the flights leaving inside a layover
 * window are found by binary search instead of a scan;</li>
 * <li>the minimum number of flights between every pair of airports (ignoring times), which lets
 * the search abandon a branch that can no longer reach the destination within the stop limit.</li>
 * </ul>
 */
public class FlightNetwork {

	private static final Comparator<Flight> BY_DEPARTURE = Comparator
		.comparing((Flight flight) -> flight.departure().toInstant())
		.thenComparing(Flight::flightNumber);

	private final Map<String, Airport> airportsByCode;

	private final List<Airport> orderedAirports;

	private final Map<String, List<Flight>> departuresByOrigin;

	/** origin code -> destination code -> fewest flights needed. Absent means unreachable. */
	private final Map<String, Map<String, Integer>> minFlights;

	private final int flightCount;

	private final LocalDate firstDepartureDate;

	private final LocalDate lastDepartureDate;

	public FlightNetwork(Collection<Airport> airports, Collection<Flight> flights) {
		Map<String, Airport> byCode = new LinkedHashMap<>();
		airports.forEach(airport -> byCode.put(airport.code(), airport));
		this.airportsByCode = Map.copyOf(byCode);
		this.orderedAirports = List.copyOf(byCode.values());

		Map<String, List<Flight>> departures = new HashMap<>();
		for (Flight flight : flights) {
			departures.computeIfAbsent(flight.origin().code(), code -> new ArrayList<>()).add(flight);
		}
		departures.values().forEach(list -> list.sort(BY_DEPARTURE));
		Map<String, List<Flight>> frozen = new HashMap<>();
		departures.forEach((code, list) -> frozen.put(code, List.copyOf(list)));
		this.departuresByOrigin = Map.copyOf(frozen);

		this.minFlights = computeMinFlights(this.departuresByOrigin);
		this.flightCount = flights.size();
		this.firstDepartureDate = flights.stream()
			.map(flight -> flight.departure().toLocalDate())
			.min(Comparator.naturalOrder())
			.orElse(null);
		this.lastDepartureDate = flights.stream()
			.map(flight -> flight.departure().toLocalDate())
			.max(Comparator.naturalOrder())
			.orElse(null);
	}

	public Optional<Airport> findAirport(String code) {
		return Optional.ofNullable(airportsByCode.get(code));
	}

	/** All airports, in dataset order. */
	public List<Airport> airports() {
		return orderedAirports;
	}

	public int flightCount() {
		return flightCount;
	}

	/** Earliest local departure date in the schedule, if there are any flights. */
	public Optional<LocalDate> firstDepartureDate() {
		return Optional.ofNullable(firstDepartureDate);
	}

	/** Latest local departure date in the schedule, if there are any flights. */
	public Optional<LocalDate> lastDepartureDate() {
		return Optional.ofNullable(lastDepartureDate);
	}

	/** Flights leaving the airport whose departure, on the airport's own calendar, is on the date. */
	public List<Flight> departuresOn(Airport origin, LocalDate localDate) {
		Instant dayStart = localDate.atStartOfDay(origin.timezone()).toInstant();
		Instant nextDayStart = localDate.plusDays(1).atStartOfDay(origin.timezone()).toInstant();
		List<Flight> departures = departuresByOrigin.getOrDefault(origin.code(), List.of());
		return departures.subList(firstDepartingAtOrAfter(departures, dayStart),
				firstDepartingAtOrAfter(departures, nextDayStart));
	}

	/** Flights leaving the airport with {@code notBefore <= departure <= notAfter}. */
	public List<Flight> departuresBetween(Airport origin, Instant notBefore, Instant notAfter) {
		List<Flight> departures = departuresByOrigin.getOrDefault(origin.code(), List.of());
		int from = firstDepartingAtOrAfter(departures, notBefore);
		int to = from;
		while (to < departures.size() && !departures.get(to).departure().toInstant().isAfter(notAfter)) {
			to++;
		}
		return departures.subList(from, to);
	}

	/**
	 * Fewest flights needed to get from one airport to another on the route map, ignoring
	 * schedules. Empty when there is no route at all. Because it ignores times it never
	 * over-estimates, which makes it safe to prune with.
	 */
	public OptionalInt minFlightsBetween(Airport from, Airport to) {
		if (from.code().equals(to.code())) {
			return OptionalInt.of(0);
		}
		Integer hops = minFlights.getOrDefault(from.code(), Map.of()).get(to.code());
		return (hops != null) ? OptionalInt.of(hops) : OptionalInt.empty();
	}

	/** Index of the first flight departing at or after the instant (binary search). */
	private static int firstDepartingAtOrAfter(List<Flight> sortedDepartures, Instant instant) {
		int low = 0;
		int high = sortedDepartures.size();
		while (low < high) {
			int mid = (low + high) >>> 1;
			if (sortedDepartures.get(mid).departure().toInstant().isBefore(instant)) {
				low = mid + 1;
			}
			else {
				high = mid;
			}
		}
		return low;
	}

	/** Breadth-first search from every airport over the route map. */
	private static Map<String, Map<String, Integer>> computeMinFlights(Map<String, List<Flight>> departuresByOrigin) {
		Map<String, Map<String, Integer>> result = new HashMap<>();
		for (String start : departuresByOrigin.keySet()) {
			Map<String, Integer> distance = new HashMap<>();
			distance.put(start, 0);
			Deque<String> queue = new ArrayDeque<>(List.of(start));
			while (!queue.isEmpty()) {
				String current = queue.removeFirst();
				int next = distance.get(current) + 1;
				for (Flight flight : departuresByOrigin.getOrDefault(current, List.of())) {
					if (distance.putIfAbsent(flight.destination().code(), next) == null) {
						queue.addLast(flight.destination().code());
					}
				}
			}
			result.put(start, Map.copyOf(distance));
		}
		return Map.copyOf(result);
	}
}
