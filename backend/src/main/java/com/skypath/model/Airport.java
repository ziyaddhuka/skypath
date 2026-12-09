package com.skypath.model;

import java.time.ZoneId;

/** An airport, with the time zone that every local time at this airport is expressed in. */
public record Airport(String code, String name, String city, String country, ZoneId timezone) {
}
