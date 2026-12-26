package com.portal.attendance.dto;

import java.util.List;

public record AttendancePageResponse(
        List<AttendanceResponse> items,
        int page,
        int size,
        long totalElements,
        int totalPages,
        double queryDurationMs,
        long queryBudgetMs,
        boolean withinBudget
) {}
