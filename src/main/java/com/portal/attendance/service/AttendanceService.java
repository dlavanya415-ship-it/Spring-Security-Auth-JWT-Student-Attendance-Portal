package com.portal.attendance.service;

import com.portal.attendance.config.AppProperties;
import com.portal.attendance.domain.AttendanceRecord;
import com.portal.attendance.domain.AttendanceStatus;
import com.portal.attendance.dto.AttendancePageResponse;
import com.portal.attendance.dto.AttendanceResponse;
import com.portal.attendance.dto.CreateAttendanceRequest;
import com.portal.attendance.dto.SeedResultResponse;
import com.portal.attendance.dto.TimingSummaryResponse;
import com.portal.attendance.repository.AttendanceRecordRepository;
import jakarta.persistence.EntityManager;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Attendance business service implementing:
 * - Deterministic input hygiene (control-char stripping, trimming, length clamping)
 * - Batched persistence via {@link EntityManager#flush()} / {@link EntityManager#clear()}
 * - Monotonic {@link System#nanoTime()} timing measurements against configured budgets
 * - Parameterized repository lookups only
 */
@Service
public class AttendanceService {

    private static final Logger log = LoggerFactory.getLogger(AttendanceService.class);

    private static final String[] COURSES = {"CS101", "CS204", "MATH210", "PHYS115", "ENG102", "HIST140"};
    private static final String[] FIRST_NAMES = {
            "Aarav", "Elena", "Marcus", "Priya", "Lucas", "Nadia", "Hannah", "David",
            "Mei", "Omar", "Sofia", "Daniel", "Ananya", "Noah", "Chloe", "Rohan"
    };
    private static final String[] LAST_NAMES = {
            "Patel", "Martinez", "Chen", "Okonkwo", "Novak", "Haddad", "Kim", "Brooks",
            "Singh", "Silva", "Kowalski", "Nguyen", "Sharma", "Fischer", "Reyes", "Iyer"
    };
    private static final AttendanceStatus[] STATUSES = AttendanceStatus.values();

    private final AttendanceRecordRepository repository;
    private final EntityManager entityManager;
    private final AppProperties properties;

    private final AtomicReference<Double> lastSeedMs = new AtomicReference<>(0.0);
    private final AtomicReference<Double> lastQueryMs = new AtomicReference<>(0.0);
    private final AtomicLong recordedQueries = new AtomicLong(0);

    public AttendanceService(
            AttendanceRecordRepository repository,
            EntityManager entityManager,
            AppProperties properties
    ) {
        this.repository = repository;
        this.entityManager = entityManager;
        this.properties = properties;
    }

    @Transactional(readOnly = true)
    public AttendancePageResponse search(
            String rawQuery,
            String rawCourseCode,
            AttendanceStatus status,
            LocalDate fromDate,
            LocalDate toDate,
            int page,
            int size
    ) {
        if (fromDate != null && toDate != null && fromDate.isAfter(toDate)) {
            throw new IllegalArgumentException("fromDate must not be after toDate");
        }

        int maxQueryLen = properties.attendance().maxQueryLength();
        String queryPrefix = InputHygiene.cleanSearchPrefix(rawQuery, maxQueryLen);
        String courseCode = InputHygiene.cleanCode(rawCourseCode, 24);
        int safePage = Math.max(0, page);
        int safeSize = clampPageSize(size);

        long startNanos = System.nanoTime();
        Page<AttendanceRecord> result = repository.searchParameterized(
                courseCode,
                status,
                fromDate,
                toDate,
                queryPrefix,
                PageRequest.of(safePage, safeSize)
        );
        double elapsedMs = nanosToMillis(System.nanoTime() - startNanos);
        long budgetMs = properties.budgets().queryMaxMillis();
        boolean withinBudget = elapsedMs <= budgetMs;

        lastQueryMs.set(elapsedMs);
        recordedQueries.incrementAndGet();

        log.info(
                "timing.query op=search rows={} total={} page={} size={} elapsedMs={} budgetMs={} withinBudget={}",
                result.getNumberOfElements(),
                result.getTotalElements(),
                safePage,
                safeSize,
                formatMs(elapsedMs),
                budgetMs,
                withinBudget
        );

        List<AttendanceResponse> items = result.getContent().stream()
                .map(AttendanceResponse::fromEntity)
                .toList();

        return new AttendancePageResponse(
                items,
                result.getNumber(),
                result.getSize(),
                result.getTotalElements(),
                result.getTotalPages(),
                roundMs(elapsedMs),
                budgetMs,
                withinBudget
        );
    }

    @Transactional(readOnly = true)
    public AttendancePageResponse findForStudent(String rawStudentId, int page, int size) {
        String studentId = InputHygiene.cleanCode(rawStudentId, 32);
        if (studentId == null) {
            throw new IllegalArgumentException("Authenticated principal is missing a student identifier");
        }
        int safePage = Math.max(0, page);
        int safeSize = clampPageSize(size);

        long startNanos = System.nanoTime();
        Page<AttendanceRecord> result = repository.findByStudentIdOrderBySessionDateDesc(
                studentId,
                PageRequest.of(safePage, safeSize)
        );
        double elapsedMs = nanosToMillis(System.nanoTime() - startNanos);
        long budgetMs = properties.budgets().queryMaxMillis();
        boolean withinBudget = elapsedMs <= budgetMs;

        lastQueryMs.set(elapsedMs);
        recordedQueries.incrementAndGet();

        log.info(
                "timing.query op=student_self rows={} total={} elapsedMs={} budgetMs={} withinBudget={}",
                result.getNumberOfElements(),
                result.getTotalElements(),
                formatMs(elapsedMs),
                budgetMs,
                withinBudget
        );

        List<AttendanceResponse> items = result.getContent().stream()
                .map(AttendanceResponse::fromEntity)
                .toList();

        return new AttendancePageResponse(
                items,
                result.getNumber(),
                result.getSize(),
                result.getTotalElements(),
                result.getTotalPages(),
                roundMs(elapsedMs),
                budgetMs,
                withinBudget
        );
    }

    @Transactional
    public AttendanceResponse recordAttendance(CreateAttendanceRequest request, String actorUsername) {
        String studentId = InputHygiene.cleanCode(request.studentId(), 32);
        String studentName = InputHygiene.cleanText(request.studentName(), 120);
        String courseCode = InputHygiene.cleanCode(request.courseCode(), 24);
        String remarks = InputHygiene.cleanText(request.remarks(), 240);
        String recordedBy = InputHygiene.cleanText(actorUsername, 64);

        if (studentId == null || studentName == null || courseCode == null || recordedBy == null) {
            throw new IllegalArgumentException("Required attendance fields cannot be blank after sanitization");
        }

        AttendanceRecord entity = new AttendanceRecord(
                studentId,
                studentName,
                InputHygiene.normalizeForIndex(studentName),
                courseCode,
                request.sessionDate(),
                request.status(),
                remarks,
                recordedBy,
                Instant.now()
        );

        AttendanceRecord saved = repository.save(entity);
        log.info("attendance.created id={} course={} status={}", saved.getId(), saved.getCourseCode(), saved.getStatus());
        return AttendanceResponse.fromEntity(saved);
    }

    @Transactional
    public void deleteRecord(Long id) {
        if (!repository.existsById(id)) {
            throw new NoSuchElementException("Attendance record not found");
        }
        repository.deleteById(id);
        log.info("attendance.deleted id={}", id);
    }

    @Transactional
    public SeedResultResponse seedDatasetIfEmpty() {
        long existing = repository.count();
        int targetSize = properties.attendance().datasetSize();
        int batchSize = properties.attendance().batchSize();
        long budgetMs = properties.budgets().seedMaxMillis();

        if (existing >= targetSize) {
            return new SeedResultResponse(0, existing, batchSize, 0.0, budgetMs, true);
        }
        return seedRecordsBatch(targetSize - (int) existing, existing);
    }

    @Transactional
    public SeedResultResponse seedExactCount(int recordCount) {
        long existing = repository.count();
        return seedRecordsBatch(recordCount, existing);
    }

    private SeedResultResponse seedRecordsBatch(int toInsert, long initialOffset) {
        int batchSize = properties.attendance().batchSize();
        long budgetMs = properties.budgets().seedMaxMillis();
        LocalDate baseDate = LocalDate.now().minusDays(120);
        Instant now = Instant.now();

        long startNanos = System.nanoTime();
        for (int i = 0; i < toInsert; i++) {
            long seq = initialOffset + i + 1;
            int studentNum = (int) ((seq - 1) % 2000) + 1;
            String studentId = String.format("STU-%05d", studentNum);
            String first = FIRST_NAMES[(studentNum * 7) % FIRST_NAMES.length];
            String last = LAST_NAMES[(studentNum * 13) % LAST_NAMES.length];
            String studentName = first + " " + last;
            String courseCode = COURSES[(int) (seq % COURSES.length)];
            LocalDate sessionDate = baseDate.plusDays(seq % 120);
            AttendanceStatus status = STATUSES[(int) ((seq * 3 + studentNum) % STATUSES.length)];

            AttendanceRecord record = new AttendanceRecord(
                    studentId,
                    studentName,
                    InputHygiene.normalizeForIndex(studentName),
                    courseCode,
                    sessionDate,
                    status,
                    status == AttendanceStatus.EXCUSED ? "Verified notice" : null,
                    "system-seed",
                    now
            );

            entityManager.persist(record);

            if ((i + 1) % batchSize == 0) {
                entityManager.flush();
                entityManager.clear();
            }
        }
        entityManager.flush();
        entityManager.clear();

        double elapsedMs = nanosToMillis(System.nanoTime() - startNanos);
        boolean withinBudget = elapsedMs <= budgetMs;
        lastSeedMs.set(elapsedMs);
        long total = repository.count();

        log.info(
                "timing.seed seeded={} total={} batchSize={} elapsedMs={} budgetMs={} withinBudget={}",
                toInsert,
                total,
                batchSize,
                formatMs(elapsedMs),
                budgetMs,
                withinBudget
        );

        return new SeedResultResponse(toInsert, total, batchSize, roundMs(elapsedMs), budgetMs, withinBudget);
    }

    @Transactional(readOnly = true)
    public TimingSummaryResponse getTimingSummary() {
        return new TimingSummaryResponse(
                repository.count(),
                properties.attendance().datasetSize(),
                properties.attendance().batchSize(),
                properties.budgets().seedMaxMillis(),
                properties.budgets().queryMaxMillis(),
                roundMs(lastSeedMs.get()),
                roundMs(lastQueryMs.get()),
                recordedQueries.get()
        );
    }

    private int clampPageSize(int requested) {
        if (requested <= 0) {
            return properties.attendance().defaultPageSize();
        }
        return Math.min(requested, properties.attendance().maxPageSize());
    }

    private static double nanosToMillis(long nanos) {
        return nanos / 1_000_000.0;
    }

    private static double roundMs(double ms) {
        return Math.round(ms * 100.0) / 100.0;
    }

    private static String formatMs(double ms) {
        return String.format("%.2f", ms);
    }
}
