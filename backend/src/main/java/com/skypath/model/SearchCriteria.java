package com.skypath.model;

import java.time.LocalDate;

/** A validated search: both airports exist and differ, and the date is a real calendar date. */
public record SearchCriteria(Airport origin, Airport destination, LocalDate date) {
}
