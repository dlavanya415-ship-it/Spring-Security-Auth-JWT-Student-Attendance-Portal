package com.portal.attendance.web;

import com.portal.attendance.domain.AttendanceStatus;
import com.portal.attendance.dto.AttendancePageResponse;
import com.portal.attendance.dto.AttendanceResponse;
import com.portal.attendance.dto.CreateAttendanceRequest;
import com.portal.attendance.dto.SeedResultResponse;
import com.portal.attendance.dto.TimingSummaryResponse;
import com.portal.attendance.security.JwtAuthenticationFilter.PortalPrincipal;
import com.portal.attendance.service.AttendanceService;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/v1")
public class AttendanceController {

    private final AttendanceService attendanceService;

    public AttendanceController(AttendanceService attendanceService) {
        this.attendanceService = attendanceService;
    }

    @GetMapping("/attendance/me")
    @PreAuthorize("hasAnyRole('STUDENT', 'TEACHER', 'ADMIN')")
    public ResponseEntity<AttendancePageResponse> myAttendance(
            @AuthenticationPrincipal PortalPrincipal principal,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "25") int size
    ) {
        return ResponseEntity.ok(attendanceService.findForStudent(principal.studentId(), page, size));
    }

    @GetMapping("/attendance")
    @PreAuthorize("hasAnyRole('TEACHER', 'ADMIN')")
    public ResponseEntity<AttendancePageResponse> searchAttendance(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String courseCode,
            @RequestParam(required = false) AttendanceStatus status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "25") int size
    ) {
        return ResponseEntity.ok(attendanceService.search(q, courseCode, status, fromDate, toDate, page, size));
    }

    @PostMapping("/attendance")
    @PreAuthorize("hasAnyRole('TEACHER', 'ADMIN')")
    public ResponseEntity<AttendanceResponse> createAttendance(
            @Valid @RequestBody CreateAttendanceRequest request,
            @AuthenticationPrincipal PortalPrincipal principal
    ) {
        AttendanceResponse created = attendanceService.recordAttendance(request, principal.username());
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @DeleteMapping("/attendance/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> deleteAttendance(@PathVariable Long id) {
        attendanceService.deleteRecord(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/admin/seed")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<SeedResultResponse> seedDataset() {
        return ResponseEntity.ok(attendanceService.seedDatasetIfEmpty());
    }

    @GetMapping("/admin/timings")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<TimingSummaryResponse> getTimings() {
        return ResponseEntity.ok(attendanceService.getTimingSummary());
    }
}
