package com.skypath.exception;

import java.util.List;
import java.util.stream.Collectors;

/** The search request is not valid. Carries every problem found, not just the first. */
public class InvalidSearchException extends RuntimeException {

	private final List<FieldViolation> violations;

	public InvalidSearchException(List<FieldViolation> violations) {
		super(violations.stream().map(FieldViolation::message).collect(Collectors.joining(" ")));
		this.violations = List.copyOf(violations);
	}

	public List<FieldViolation> violations() {
		return violations;
	}
}
