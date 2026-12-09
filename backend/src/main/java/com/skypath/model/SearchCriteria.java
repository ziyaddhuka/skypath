package com.skypath.model;

import java.time.LocalDate;

/** A validated search: both ends exist and do not overlap, and the date is a real calendar date. */
public record SearchCriteria(SearchLocation origin, SearchLocation destination, LocalDate date) {
}
