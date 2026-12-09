package com.skypath.exception;

/**
 * One problem with one request field.
 *
 * @param field the request parameter at fault
 * @param code stable, machine-readable reason
 * @param message sentence that can be shown to the user as is
 */
public record FieldViolation(String field, String code, String message) {
}
