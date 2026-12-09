package com.skypath.repository;

import java.io.IOException;
import java.io.InputStream;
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
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalInt;

import com.skypath.config.SkypathProperties;
import com.skypath.exception.InvalidDatasetException;
import com.skypath.model.Airport;
import com.skypath.model.City;
import com.skypath.model.Flight;
import com.skypath.model.SkippedRecord;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Repository;

/**
 * Data access layer: an immutable, in-memory index over the flight schedule. The dataset is loaded
 * once, when Spring creates this bean at startup, and is then shared read-only by all requests, so
 * it needs no synchronisation.
 *
 * <p>If the dataset cannot be loaded the application refuses to start: a search service with no
 * schedule would answer every query with a misleading "no flights".
 *
 * <p>Two things are precomputed to keep searches cheap:
 * <ul>
 * <li>departures per airport, sorted by departure instant, so the flights leaving inside a layover
 * window are found by binary search instead of a scan;</li>
 * <li>the minimum number of flights between every pair of airports (ignoring times), which lets
 * the search abandon a branch that can no longer reach the destination within the stop limit.</li>
 * </ul>
 */
@Repository
public class FlightRepository {

	private static final Logger log = LoggerFactory.getLogger(FlightRepository.class);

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

	private final List<SkippedRecord> skippedRecords;

	private final Map<String, City> citiesByCode;

	/** Used by Spring: reads the dataset from the configured location. */
	@Autowired
	public FlightRepository(SkypathProperties properties, FlightDataParser parser) {
		this(load(properties.dataLocation(), parser), properties.cities());
	}

	/** Builds the index from already-validated data; used directly by unit tests. */
	public FlightRepository(Collection<Airport> airports, Collection<Flight> flights) {
		this(airports, flights, List.of());
	}

	/** As above, with cities that can be searched as a whole. */
	public FlightRepository(Collection<Airport> airports, Collection<Flight> flights,
			List<SkypathProperties.CityDefinition> cityDefinitions) {
		this(new FlightDataset(List.copyOf(airports), List.copyOf(flights), List.of()), cityDefinitions);
	}

	private FlightRepository(FlightDataset dataset, List<SkypathProperties.CityDefinition> cityDefinitions) {
		Collection<Airport> airports = dataset.airports();
		Collection<Flight> flights = dataset.flights();
		this.skippedRecords = dataset.skipped();
		Map<String, Airport> byCode = new LinkedHashMap<>();
		airports.forEach(airport -> byCode.put(airport.code(), airport));
		this.airportsByCode = Map.copyOf(byCode);
		this.orderedAirports = List.copyOf(byCode.values());
		this.citiesByCode = buildCities(cityDefinitions, this.orderedAirports);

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

	private static FlightDataset load(Resource location, FlightDataParser parser) {
		if (location == null || !location.exists()) {
			throw new InvalidDatasetException("Flight dataset not found at " + location
					+ " (set skypath.data-location or SKYPATH_DATA_LOCATION)");
		}
		FlightDataset dataset;
		try (InputStream input = location.getInputStream()) {
			dataset = parser.parse(input);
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

	/**
	 * Resolves each configured city to the airports the dataset places in it. A definition that
	 * cannot be used is logged and left out; the rest of the application is unaffected.
	 */
	private static Map<String, City> buildCities(List<SkypathProperties.CityDefinition> definitions,
			List<Airport> airports) {
		Map<String, City> cities = new LinkedHashMap<>();
		for (SkypathProperties.CityDefinition definition : definitions) {
			if (definition.code() == null || definition.name() == null || definition.country() == null) {
				log.warn("Ignoring city definition {}: code, name and country are all required", definition);
				continue;
			}
			String code = definition.code().trim().toUpperCase(Locale.ROOT);
			List<Airport> members = airports.stream()
				.filter(airport -> airport.city().equalsIgnoreCase(definition.name().trim())
						&& airport.country().equalsIgnoreCase(definition.country().trim()))
				.toList();
			boolean clashesWithAirport = airports.stream().anyMatch(airport -> airport.code().equals(code));
			if (members.isEmpty()) {
				log.warn("Ignoring city {} ({}): the dataset has no airports there", code, definition.name());
			}
			else if (clashesWithAirport || cities.containsKey(code)) {
				log.warn("Ignoring city {} ({}): the code is already in use", code, definition.name());
			}
			else {
				cities.put(code, new City(code, members.getFirst().city(), members.getFirst().country(), members));
			}
		}
		return Map.copyOf(cities);
	}

	public Optional<Airport> findAirport(String code) {
		return Optional.ofNullable(airportsByCode.get(code));
	}

	public Optional<City> findCity(String code) {
		return Optional.ofNullable(citiesByCode.get(code));
	}

	/** Cities that can be searched as a whole, ordered by name. */
	public List<City> cities() {
		return citiesByCode.values().stream().sorted(Comparator.comparing(City::name)).toList();
	}

	/** All airports, in dataset order. */
	public List<Airport> airports() {
		return orderedAirports;
	}

	/** Dataset records rejected at load time, for transparency about data quality. */
	public List<SkippedRecord> skippedRecords() {
		return skippedRecords;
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
