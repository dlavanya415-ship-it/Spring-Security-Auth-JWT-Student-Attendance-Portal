package com.portal.attendance.dto;

import com.portal.attendance.domain.AttendanceRecord;
import com.portal.attendance.domain.AttendanceStatus;

import java.time.Instant;
import java.time.LocalDate;

public record AttendanceResponse(
        Long id,
        String studentId,
        String studentName,
        String courseCode,
        LocalDate sessionDate,
        AttendanceStatus status,
        String remarks,
        String recordedBy,
        Instant recordedAt
) {
    public static AttendanceResponse fromEntity(AttendanceRecord record) {
        return new AttendanceResponse(
                record.getId(),
                record.getStudentId(),
                record.getStudentName(),
                record.getCourseCode(),
                record.getSessionDate(),
                record.getStatus(),
                record.getRemarks(),
                record.getRecordedBy(),
                record.getRecordedAt()
        );
    }
}
