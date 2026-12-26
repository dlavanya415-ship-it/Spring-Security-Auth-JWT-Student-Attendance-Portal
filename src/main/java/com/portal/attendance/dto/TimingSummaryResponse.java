package com.portal.attendance.dto;

public record TimingSummaryResponse(
        long totalRecords,
        int configuredDatasetSize,
        int configuredBatchSize,
        long seedBudgetMs,
        long queryBudgetMs,
        double lastSeedMs,
        double lastQueryMs,
        long recordedQueries
) {}
