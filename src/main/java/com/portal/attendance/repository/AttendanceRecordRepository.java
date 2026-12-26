package com.portal.attendance.repository;

import com.portal.attendance.domain.AttendanceRecord;
import com.portal.attendance.domain.AttendanceStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;

/**
 * Strictly parameterized JPQL queries only. No dynamic SQL concatenation is permitted.
 */
public interface AttendanceRecordRepository extends JpaRepository<AttendanceRecord, Long> {

    Page<AttendanceRecord> findByStudentIdOrderBySessionDateDesc(String studentId, Pageable pageable);

    @Query("""
            SELECT a FROM AttendanceRecord a
            WHERE (:courseCode IS NULL OR a.courseCode = :courseCode)
              AND (:status IS NULL OR a.status = :status)
              AND (:fromDate IS NULL OR a.sessionDate >= :fromDate)
              AND (:toDate IS NULL OR a.sessionDate <= :toDate)
              AND (:queryPrefix IS NULL OR a.studentNameNormalized LIKE CONCAT(:queryPrefix, '%'))
            ORDER BY a.sessionDate DESC, a.id DESC
            """)
    Page<AttendanceRecord> searchParameterized(
            @Param("courseCode") String courseCode,
            @Param("status") AttendanceStatus status,
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate,
            @Param("queryPrefix") String queryPrefix,
            Pageable pageable
    );
}
