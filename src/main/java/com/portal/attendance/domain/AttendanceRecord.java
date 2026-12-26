package com.portal.attendance.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.SequenceGenerator;
import jakarta.persistence.Table;

import java.time.Instant;
import java.time.LocalDate;

/**
 * Attendance entity using {@link GenerationType#SEQUENCE} with allocationSize = 1000
 * so Hibernate can issue genuine JDBC batch inserts across 60,000+ rows.
 * (IDENTITY disables batching in Hibernate.)
 */
@Entity
@Table(
        name = "attendance_records",
        indexes = {
                @Index(name = "idx_att_student_date", columnList = "student_id, session_date"),
                @Index(name = "idx_att_course_date", columnList = "course_code, session_date"),
                @Index(name = "idx_att_status", columnList = "status"),
                @Index(name = "idx_att_student_name", columnList = "student_name_norm")
        }
)
public class AttendanceRecord {

    @Id
    @GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "attendance_seq")
    @SequenceGenerator(name = "attendance_seq", sequenceName = "attendance_seq", allocationSize = 1000)
    private Long id;

    @Column(name = "student_id", nullable = false, length = 32)
    private String studentId;

    @Column(name = "student_name", nullable = false, length = 120)
    private String studentName;

    @Column(name = "student_name_norm", nullable = false, length = 120)
    private String studentNameNormalized;

    @Column(name = "course_code", nullable = false, length = 24)
    private String courseCode;

    @Column(name = "session_date", nullable = false)
    private LocalDate sessionDate;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 16)
    private AttendanceStatus status;

    @Column(name = "remarks", length = 240)
    private String remarks;

    @Column(name = "recorded_by", nullable = false, length = 64)
    private String recordedBy;

    @Column(name = "recorded_at", nullable = false)
    private Instant recordedAt;

    protected AttendanceRecord() {
    }

    public AttendanceRecord(
            String studentId,
            String studentName,
            String studentNameNormalized,
            String courseCode,
            LocalDate sessionDate,
            AttendanceStatus status,
            String remarks,
            String recordedBy,
            Instant recordedAt
    ) {
        this.studentId = studentId;
        this.studentName = studentName;
        this.studentNameNormalized = studentNameNormalized;
        this.courseCode = courseCode;
        this.sessionDate = sessionDate;
        this.status = status;
        this.remarks = remarks;
        this.recordedBy = recordedBy;
        this.recordedAt = recordedAt;
    }

    public Long getId() {
        return id;
    }

    public String getStudentId() {
        return studentId;
    }

    public String getStudentName() {
        return studentName;
    }

    public String getStudentNameNormalized() {
        return studentNameNormalized;
    }

    public String getCourseCode() {
        return courseCode;
    }

    public LocalDate getSessionDate() {
        return sessionDate;
    }

    public AttendanceStatus getStatus() {
        return status;
    }

    public String getRemarks() {
        return remarks;
    }

    public String getRecordedBy() {
        return recordedBy;
    }

    public Instant getRecordedAt() {
        return recordedAt;
    }
}
