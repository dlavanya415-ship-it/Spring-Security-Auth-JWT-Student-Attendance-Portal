package com.portal.attendance;

import com.portal.attendance.config.AppProperties;
import com.portal.attendance.domain.AttendanceStatus;
import com.portal.attendance.domain.Role;
import com.portal.attendance.dto.AttendancePageResponse;
import com.portal.attendance.dto.SeedResultResponse;
import com.portal.attendance.repository.AttendanceRecordRepository;
import com.portal.attendance.security.JwtService;
import com.portal.attendance.service.AttendanceService;
import com.portal.attendance.service.InputHygiene;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.security.SecureRandom;
import java.time.LocalDate;
import java.util.Base64;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AttendanceTimingAndEdgeCaseTest {

    private static final String RUNTIME_SECRET_B64 = generateSecret();

    @DynamicPropertySource
    static void registerDynamicJwtSecret(DynamicPropertyRegistry registry) {
        registry.add("app.jwt.secret-base64", () -> RUNTIME_SECRET_B64);
    }

    @Autowired
    private AttendanceService attendanceService;

    @Autowired
    private AttendanceRecordRepository repository;

    @Autowired
    private AppProperties properties;

    @Autowired
    private JwtService jwtService;

    @Autowired
    private MockMvc mockMvc;

    @BeforeEach
    void cleanDatabase() {
        repository.deleteAll();
    }

    @Test
    void inputHygieneStripsControlCharsTrimsClampsAndNeutralizesLikeMetachars() {
        String dirty = "  \u0000\u0007Aarav\t\r\n   Patel\u001F  ";
        assertThat(InputHygiene.cleanText(dirty, 80)).isEqualTo("Aarav Patel");

        String oversized = "A".repeat(200);
        assertThat(InputHygiene.cleanText(oversized, properties.attendance().maxQueryLength()))
                .hasSize(properties.attendance().maxQueryLength());

        String sqlLike = "  ' OR 1=1;-- %_Aarav  ";
        assertThat(InputHygiene.cleanSearchPrefix(sqlLike, 80))
                .isEqualTo("or 1=1-- aarav");

        assertThat(InputHygiene.cleanText("\u0000\t  \n", 80)).isNull();
    }

    @Test
    void rejectsReversedDateRangeWithBadRequest() {
        assertThatThrownBy(() -> attendanceService.search(
                null,
                null,
                null,
                LocalDate.of(2026, 12, 20),
                LocalDate.of(2026, 12, 1),
                0,
                25
        )).isInstanceOf(IllegalArgumentException.class)
          .hasMessageContaining("fromDate");
    }

    @Test
    void seedsSixtyThousandRecordsInBatchesAndQueriesWithinBudgets() throws Exception {
        int datasetSize = properties.attendance().datasetSize();
        assertThat(datasetSize).isEqualTo(60_000);
        assertThat(properties.attendance().batchSize()).isEqualTo(1_000);

        SeedResultResponse seed = attendanceService.seedExactCount(datasetSize);
        assertThat(seed.totalRecords()).isEqualTo(60_000L);
        assertThat(seed.batchSize()).isEqualTo(1_000);
        assertThat(seed.elapsedMs())
                .as("60,000-record batched seed exceeded configured budget (%d ms)", properties.budgets().seedMaxMillis())
                .isLessThanOrEqualTo(properties.budgets().seedMaxMillis());

        // Warm-up query then timed indexed prefix query
        attendanceService.search("aa", "CS101", AttendanceStatus.PRESENT, null, null, 0, 25);

        AttendancePageResponse timed = attendanceService.search(
                "aa", "CS101", AttendanceStatus.PRESENT, null, null, 0, 25
        );
        assertThat(timed.queryDurationMs())
                .as("Indexed prefix query over 60,000 rows exceeded budget (%d ms)", properties.budgets().queryMaxMillis())
                .isLessThanOrEqualTo(properties.budgets().queryMaxMillis());
        assertThat(timed.size()).isEqualTo(25);

        // Verify parameterized SQL injection attempt via HTTP does not error or leak rows
        String teacherToken = jwtService.issueToken("teacher-bench", List.of(Role.TEACHER), null).token();
        mockMvc.perform(get("/api/v1/attendance")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + teacherToken)
                        .param("q", "' OR 1=1;--\u0000" + "x".repeat(150))
                        .param("size", "999"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.size").value(properties.attendance().maxPageSize()))
                .andExpect(jsonPath("$.totalElements").value(0));
    }

    private static String generateSecret() {
        byte[] bytes = new byte[32];
        new SecureRandom().nextBytes(bytes);
        return Base64.getEncoder().encodeToString(bytes);
    }
}
