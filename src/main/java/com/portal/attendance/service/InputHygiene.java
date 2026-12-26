package com.portal.attendance.service;

import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Deterministic input hygiene helper applied before persistence or query binding.
 * Strips ASCII/Unicode control characters (C0, DEL, C1), collapses internal whitespace,
 * trims leading/trailing whitespace, and clamps length to configured bounds.
 */
public final class InputHygiene {

    private static final Pattern CONTROL_CHARS = Pattern.compile("[\\p{Cntrl}\\p{Cf}]");
    private static final Pattern MULTI_WHITESPACE = Pattern.compile("\\s+");
    private static final Pattern SAFE_LIKE_PREFIX = Pattern.compile("[%_'\"\\\\;]");

    private InputHygiene() {
    }

    /**
     * Strips control characters, collapses whitespace, trims, and clamps to {@code maxLength}.
     * Returns {@code null} if the sanitized value is empty.
     */
    public static String cleanText(String raw, int maxLength) {
        if (raw == null || maxLength <= 0) {
            return null;
        }
        String withoutControls = CONTROL_CHARS.matcher(raw).replaceAll("");
        String normalizedWhitespace = MULTI_WHITESPACE.matcher(withoutControls).replaceAll(" ").trim();
        if (normalizedWhitespace.isEmpty()) {
            return null;
        }
        return normalizedWhitespace.length() > maxLength
                ? normalizedWhitespace.substring(0, maxLength).trim()
                : normalizedWhitespace;
    }

    /**
     * Cleans search prefix input and removes wildcard/SQL-metacharacters before binding
     * into a parameterized {@code LIKE CONCAT(:prefix, '%')} query.
     */
    public static String cleanSearchPrefix(String raw, int maxLength) {
        String cleaned = cleanText(raw, maxLength);
        if (cleaned == null) {
            return null;
        }
        String stripped = SAFE_LIKE_PREFIX.matcher(cleaned).replaceAll("").trim();
        if (stripped.isEmpty()) {
            return null;
        }
        return stripped.toLowerCase(Locale.ROOT);
    }

    /**
     * Cleans and uppercases identifier tokens (courseCode, studentId).
     */
    public static String cleanCode(String raw, int maxLength) {
        String cleaned = cleanText(raw, maxLength);
        if (cleaned == null) {
            return null;
        }
        return cleaned.toUpperCase(Locale.ROOT);
    }

    /**
     * Normalizes student name for case-insensitive indexed prefix lookups.
     */
    public static String normalizeForIndex(String cleanName) {
        return cleanName == null ? "" : cleanName.toLowerCase(Locale.ROOT);
    }
}
