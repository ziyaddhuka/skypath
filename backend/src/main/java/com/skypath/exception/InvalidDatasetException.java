package com.skypath.exception;

/** The dataset as a whole is unusable (unreadable, or structurally not what we expect). */
public class InvalidDatasetException extends RuntimeException {

	public InvalidDatasetException(String message) {
		super(message);
	}

	public InvalidDatasetException(String message, Throwable cause) {
		super(message, cause);
	}
}
