package com.skypath.model;

import java.util.List;

/**
 * A city that can be searched as a whole, standing for every airport in it: NYC means JFK, LGA
 * and EWR. The code is the standard 3-letter metropolitan area code.
 */
public record City(String code, String name, String country, List<Airport> airports) {

	public City {
		airports = List.copyOf(airports);
	}
}
