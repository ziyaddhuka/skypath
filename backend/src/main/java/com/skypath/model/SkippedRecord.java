package com.skypath.model;

/** A dataset record that was rejected at load time, and why. */
public record SkippedRecord(String type, int index, String identifier, String reason) {
}
