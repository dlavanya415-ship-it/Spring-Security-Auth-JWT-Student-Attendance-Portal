package com.portal.attendance.dto;

import com.portal.attendance.domain.AttendanceStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record CreateAttendanceRequest(
        @NotBlank(message = "studentId is required")
        @Pattern(regexp = "^[A-Za-z0-9-]{3,32}$", message = "studentId must be 3-32 alphanumeric or hyphen characters")
        String studentId,

        @NotBlank(message = "studentName is required")
        @Size(max = 120, message = "studentName exceeds maximum length")
        String studentName,

        @NotBlank(message = "courseCode is required")
        @Pattern(regexp = "^[A-Za-z0-9-]{2,24}$", message = "courseCode must be 2-24 alphanumeric or hyphen characters")
        String courseCode,

        @NotNull(message = "sessionDate is required")
        LocalDate sessionDate,

        @NotNull(message = "status is required")
        AttendanceStatus status,

        @Size(max = 240, message = "remarks exceeds maximum length")
        String remarks
) {}
