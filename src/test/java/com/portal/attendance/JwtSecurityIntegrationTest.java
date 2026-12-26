package com.portal.attendance;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.portal.attendance.config.AppProperties;
import com.portal.attendance.domain.AttendanceRecord;
import com.portal.attendance.domain.AttendanceStatus;
import com.portal.attendance.domain.Role;
import com.portal.attendance.domain.UserAccount;
import com.portal.attendance.dto.AuthLoginRequest;
import com.portal.attendance.dto.CreateAttendanceRequest;
import com.portal.attendance.repository.AttendanceRecordRepository;
import com.portal.attendance.repository.UserAccountRepository;
import com.portal.attendance.security.JwtService;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import javax.crypto.SecretKey;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Base64;
import java.util.Date;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class JwtSecurityIntegrationTest {

    private static final byte[] RUNTIME_SECRET_BYTES = generateSecretBytes();
    private static final String RUNTIME_SECRET_B64 = Base64.getEncoder().encodeToString(RUNTIME_SECRET_BYTES);
    private static final String TEST_ISSUER = "student-attendance-portal-test";

    @DynamicPropertySource
    static void registerDynamicJwtSecret(DynamicPropertyRegistry registry) {
        registry.add("app.jwt.secret-base64", () -> RUNTIME_SECRET_B64);
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JwtService jwtService;

    @Autowired
    private UserAccountRepository userAccountRepository;

    @Autowired
    private AttendanceRecordRepository attendanceRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    private String adminPassword;
    private Long sampleRecordId;

    @BeforeEach
    void setUp() {
        attendanceRepository.deleteAll();
        userAccountRepository.deleteAll();

        adminPassword = "adm-" + UUID.randomUUID();
        userAccountRepository.save(new UserAccount("admin-test", passwordEncoder.encode(adminPassword), Role.ADMIN, null));
        userAccountRepository.save(new UserAccount("teacher-test", passwordEncoder.encode("t-" + UUID.randomUUID()), Role.TEACHER, null));
        userAccountRepository.save(new UserAccount("student-test", passwordEncoder.encode("s-" + UUID.randomUUID()), Role.STUDENT, "STU-00001"));

        AttendanceRecord saved = attendanceRepository.save(new AttendanceRecord(
                "STU-00001", "Elena Martinez", "elena martinez", "CS101",
                LocalDate.now(), AttendanceStatus.PRESENT, null, "seed", Instant.now()
        ));
        sampleRecordId = saved.getId();

        attendanceRepository.save(new AttendanceRecord(
                "STU-00002", "Marcus Chen", "marcus chen", "CS101",
                LocalDate.now(), AttendanceStatus.ABSENT, null, "seed", Instant.now()
        ));
    }

    @Test
    void rejectsWeakHmacSecretAtConfigurationConstruction() {
        String shortKey = Base64.getEncoder().encodeToString(new byte[16]);
        assertThatThrownBy(() -> new AppProperties.Jwt(
                shortKey,
                TEST_ISSUER,
                Duration.ofMinutes(15),
                Duration.ofSeconds(30)
        )).isInstanceOf(IllegalStateException.class)
          .hasMessageContaining("32 bytes");
    }

    @Test
    void loginIssuesValidJwtAndRejectsBadPasswordWithoutLeak() throws Exception {
        AuthLoginRequest okRequest = new AuthLoginRequest("admin-test", adminPassword);
        String body = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(okRequest)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tokenType").value("Bearer"))
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.roles[0]").value("ADMIN"))
                .andReturn().getResponse().getContentAsString();

        String token = objectMapper.readTree(body).get("accessToken").asText();
        assertThat(jwtService.parseAndValidate(token).roles()).containsExactly(Role.ADMIN);

        AuthLoginRequest badRequest = new AuthLoginRequest("admin-test", "wrong-value");
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(badRequest)))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.detail").value("Invalid username or password"));
    }

    @Test
    void rejectsMissingNonBearerMalformedTamperedExpiredAndWrongIssuerTokens() throws Exception {
        // Missing token
        mockMvc.perform(get("/api/v1/attendance"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.title").value("Unauthorized"));

        // Non-Bearer scheme
        mockMvc.perform(get("/api/v1/attendance")
                        .header(HttpHeaders.AUTHORIZATION, "Basic dXNlcjpwYXNz"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.detail").value("Unsupported authorization scheme"));

        // Malformed compact JWS
        mockMvc.perform(get("/api/v1/attendance")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer not-a-valid-jwt"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.detail").value("Invalid or expired authentication token"));

        // Tampered signature
        String validToken = jwtService.issueToken("admin-test", List.of(Role.ADMIN), null).token();
        String tampered = validToken.substring(0, validToken.length() - 4) + "AAAA";
        mockMvc.perform(get("/api/v1/attendance")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tampered))
                .andExpect(status().isUnauthorized());

        // Expired token
        SecretKey key = Keys.hmacShaKeyFor(RUNTIME_SECRET_BYTES);
        String expired = Jwts.builder()
                .subject("admin-test")
                .issuer(TEST_ISSUER)
                .claim("roles", List.of("ADMIN"))
                .issuedAt(Date.from(Instant.now().minus(Duration.ofMinutes(20))))
                .expiration(Date.from(Instant.now().minus(Duration.ofMinutes(5))))
                .signWith(key, Jwts.SIG.HS256)
                .compact();
        mockMvc.perform(get("/api/v1/attendance")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + expired))
                .andExpect(status().isUnauthorized());

        // Wrong issuer
        String wrongIssuer = Jwts.builder()
                .subject("admin-test")
                .issuer("untrusted-issuer")
                .claim("roles", List.of("ADMIN"))
                .issuedAt(Date.from(Instant.now()))
                .expiration(Date.from(Instant.now().plus(Duration.ofMinutes(5))))
                .signWith(key, Jwts.SIG.HS256)
                .compact();
        mockMvc.perform(get("/api/v1/attendance")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + wrongIssuer))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void enforcesRbacAcrossStudentTeacherAndAdminRoles() throws Exception {
        String studentToken = jwtService.issueToken("student-test", List.of(Role.STUDENT), "STU-00001").token();
        String teacherToken = jwtService.issueToken("teacher-test", List.of(Role.TEACHER), null).token();
        String adminToken = jwtService.issueToken("admin-test", List.of(Role.ADMIN), null).token();

        // STUDENT: own records only
        mockMvc.perform(get("/api/v1/attendance/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].studentId").value("STU-00001"));

        // STUDENT denied on staff/admin routes
        mockMvc.perform(get("/api/v1/attendance")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + studentToken))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        mockMvc.perform(post("/api/v1/attendance")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + studentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateAttendanceRequest(
                                "STU-00009", "Lucas Novak", "CS101", LocalDate.now(), AttendanceStatus.PRESENT, null
                        ))))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/v1/attendance/" + sampleRecordId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + studentToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/admin/seed")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + studentToken))
                .andExpect(status().isForbidden());

        // TEACHER allowed to read & create, denied on delete & admin
        mockMvc.perform(get("/api/v1/attendance")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + teacherToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2));

        mockMvc.perform(post("/api/v1/attendance")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + teacherToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateAttendanceRequest(
                                "stu-00010", "  Nadia\u0007 Haddad  ", "cs204",
                                LocalDate.now(), AttendanceStatus.LATE, "Arrived\r\n5m late\u0000"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.studentId").value("STU-00010"))
                .andExpect(jsonPath("$.studentName").value("Nadia Haddad"))
                .andExpect(jsonPath("$.courseCode").value("CS204"))
                .andExpect(jsonPath("$.remarks").value("Arrived 5m late"));

        mockMvc.perform(delete("/api/v1/attendance/" + sampleRecordId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + teacherToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/admin/timings")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + teacherToken))
                .andExpect(status().isForbidden());

        // ADMIN allowed on delete & admin timings
        mockMvc.perform(get("/api/v1/admin/timings")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.configuredDatasetSize").value(60000))
                .andExpect(jsonPath("$.configuredBatchSize").value(1000));

        mockMvc.perform(delete("/api/v1/attendance/" + sampleRecordId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isNoContent());

        // Deny-by-default unmapped endpoint
        mockMvc.perform(get("/api/v1/unknown-debug")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void returnsNonLeakingProblemDetailForMalformedPayloadsAndValidationErrors() throws Exception {
        String teacherToken = jwtService.issueToken("teacher-test", List.of(Role.TEACHER), null).token();

        mockMvc.perform(post("/api/v1/attendance")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + teacherToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{invalid-json"))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.detail").value("Malformed JSON request payload"));

        mockMvc.perform(post("/api/v1/attendance")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + teacherToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "studentId": "BAD ID WITH SPACES!",
                                  "studentName": "",
                                  "courseCode": "CS101",
                                  "sessionDate": "2026-12-01",
                                  "status": "PRESENT"
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.title").value("Validation Failed"))
                .andExpect(jsonPath("$.errors.studentId").exists())
                .andExpect(jsonPath("$.errors.studentName").exists());
    }

    private static byte[] generateSecretBytes() {
        byte[] bytes = new byte[32];
        new SecureRandom().nextBytes(bytes);
        return bytes;
    }
}
