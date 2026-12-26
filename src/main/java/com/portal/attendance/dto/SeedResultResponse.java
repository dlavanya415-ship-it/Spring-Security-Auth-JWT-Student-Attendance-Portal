package com.portal.attendance.dto;

public record SeedResultResponse(
        long seededRecords,
        long totalRecords,
        int batchSize,
        double elapsedMs,
        long budgetMs,
        boolean withinBudget
) {}
