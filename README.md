# Student Attendance Portal — Spring Security Auth JWT (Level 24)

Production-oriented **Java 21 + Spring Boot 3.4.2 + Spring Security 6 + Maven** backend implementing stateless Bearer JWT authentication, role-based access control (`ADMIN`, `TEACHER`, `STUDENT`), deterministic input hygiene, batched 60,000-record persistence, monotonic `System.nanoTime()` timing budgets, RFC 9457 `ProblemDetail` error handling, MockMvc security integration tests, and GitHub Actions CI.

---

## 1. Quick Start

```bash
# Generate a 256-bit Base64 secret (never commit this value)
export JWT_SECRET_BASE64="$(openssl rand -base64 32)"

# One-command test & package
chmod +x run.sh
./run.sh

# Run the packaged service (optional demo accounts are only created if env vars are supplied)
java -jar target/student-attendance-portal-jwt-1.0.0.jar
```

Environment variables (no secrets are stored in YAML or Git):

| Variable | Default | Description |
| --- | --- | --- |
| `JWT_SECRET_BASE64` | *(required, no default)* | Base64-encoded HMAC secret (must decode to `>= 32` bytes / 256 bits) |
| `JWT_ISSUER` | `student-attendance-portal` | Expected `iss` claim verified on every request |
| `JWT_TOKEN_TTL` | `15m` | Short access-token lifetime (`> 0s` and `<= 2h`) |
| `JWT_CLOCK_SKEW` | `30s` | Bounded clock skew tolerance during claim validation |
| `ATTENDANCE_DATASET_SIZE` | `60000` | Target row count for batched seeding benchmark |
| `ATTENDANCE_BATCH_SIZE` | `1000` | Hibernate JDBC batch size and flush/clear interval |
| `ATTENDANCE_MAX_QUERY_LENGTH` | `80` | Max sanitized length for search query prefix `q` |
| `BUDGET_SEED_MAX_MILLIS` | `15000` | Timing budget ceiling for 60,000-record batched seed |
| `BUDGET_QUERY_MAX_MILLIS` | `250` | Timing budget ceiling for indexed prefix query |
| `DEMO_ADMIN_PASSWORD` | *(empty — account skipped)* | Optional local bootstrap password for `admin` |
| `DEMO_TEACHER_PASSWORD` | *(empty — account skipped)* | Optional local bootstrap password for `teacher` |
| `DEMO_STUDENT_PASSWORD` | *(empty — account skipped)* | Optional local bootstrap password for `student` |

---

## 2. Architecture & Design Notes

1. **Fail-fast configuration (`AppProperties.java`)**: Bound from `app.*` via `@ConfigurationProperties` and `@Validated`. Rejects missing, malformed, or short (`< 32` bytes) Base64 JWT keys, excessive TTLs (`> 2h`), and invalid batch/page ratios before the HTTP server binds a port.
2. **Stateless JWT pipeline (`JwtService.java`, `JwtAuthenticationFilter.java`)**:
   - Issues HS256-signed compact JWS tokens with `jti`, `iss`, `sub`, `iat`, `exp`, `roles`, and optional `studentId` claim.
   - `OncePerRequestFilter` strictly enforces the `Bearer ` prefix, clears `SecurityContextHolder` on any failure, never logs raw token strings, and writes RFC 9457 `ProblemDetail` (`401 Unauthorized`) directly.
3. **Defense-in-depth RBAC (`SecurityConfig.java`, `AttendanceController.java`)**:
   - `SessionCreationPolicy.STATELESS`, form login / HTTP Basic / logout disabled.
   - Route-level matchers + `@PreAuthorize` method security + `.anyRequest().denyAll()` fallback.
   - `STUDENT`: `GET /api/v1/attendance/me` only (scoped strictly to principal's `studentId` claim).
   - `TEACHER`: `GET /api/v1/attendance/**`, `POST /api/v1/attendance`.
   - `ADMIN`: full access including `DELETE /api/v1/attendance/{id}`, `POST /api/v1/admin/seed`, and `GET /api/v1/admin/timings`.
4. **Batched 60,000-record persistence (`AttendanceRecord.java`, `AttendanceService.java`)**:
   - Uses `GenerationType.SEQUENCE` with `allocationSize = 1000` (because `GenerationType.IDENTITY` disables Hibernate JDBC batch inserts).
   - Flushes and clears the JPA `EntityManager` every `batchSize` (1,000) rows to bound heap growth.
   - Aligns composite indexes (`idx_att_student_date`, `idx_att_course_date`, `idx_att_status`, `idx_att_student_name`) with the parameterized JPQL prefix query.
5. **Input hygiene (`InputHygiene.java`)**:
   - Strips ASCII/Unicode control and format characters (`[\p{Cntrl}\p{Cf}]`).
   - Collapses internal whitespace, trims edges, and clamps strings to configured bounds (`maxQueryLength = 80`).
   - Strips wildcard/SQL metacharacters (`%`, `_`, `'`, `"`, `\`, `;`) prior to parameterized `LIKE CONCAT(:prefix, '%')` binding.
6. **Non-leaking error contract (`GlobalExceptionHandler.java`)**:
   - Returns `application/problem+json` (`ProblemDetail`) for `400`, `401`, `403`, `404`, and `500`.
   - `server.error.include-stacktrace`, `include-message`, `include-binding-errors`, and `include-exception` are all disabled.

---

## 3. Timing Budgets & Measured Timings

> **Measurement transparency**: This repository was generated in a container without `java` or `mvn` installed, so live JVM benchmark numbers could not be captured here. Run `./run.sh` locally (or push to trigger `.github/workflows/ci.yml`) and replace the *Measured* column with the `timing.seed` and `timing.query` log lines printed by `AttendanceTimingAndEdgeCaseTest`.

| Operation | Dataset / Scope | Batch Size | Configured Budget | Measured (`System.nanoTime()`) | Log Key |
| --- | --- | --- | --- | --- | --- |
| Batched Seed | 60,000 rows (`AttendanceRecord`) | 1,000 | `<= 15,000 ms` | *Pending local `./run.sh`* | `timing.seed` |
| Indexed Prefix Search | 60,000 rows (`q=aa`, `courseCode=CS101`, page 0, size 25) | — | `<= 250 ms` | *Pending local `./run.sh`* | `timing.query op=search` |
| Student Self Lookup | Scoped `studentId` (indexed) | — | `<= 250 ms` | *Pending local `./run.sh`* | `timing.query op=student_self` |

Both timing budgets are asserted as hard failures inside `AttendanceTimingAndEdgeCaseTest.java` on every push in GitHub Actions.

---

## 4. Security Check

| Control | Implementation | Verification |
| --- | --- | --- |
| **HMAC Algorithm & Key Strength** | Pins `Jwts.SIG.HS256` with `Keys.hmacShaKeyFor(...)`; `AppProperties.Jwt` rejects Base64 values decoding to `< 32` bytes (256 bits) at boot. | `rejectsWeakHmacSecretAtConfigurationConstruction()` |
| **No Secrets in YAML / Git** | `application.yml` binds `${JWT_SECRET_BASE64}` with no literal default; `application-test.yml` omits secrets entirely; tests generate ephemeral `SecureRandom` keys via `@DynamicPropertySource`; `.env.example` holds empty placeholders only; `DataSeeder` skips users unless env vars are provided. | Manual inspection + secret-free repo |
| **Short Token TTL & Skew** | Default `15m` TTL (validated `> 0s` and `<= 2h`) with `30s` bounded clock skew and mandatory `iss` claim verification. | `JwtService` + expired / wrong-issuer tests |
| **Parameterized Queries** | All queries use Spring Data derived methods or JPQL named parameters (`:courseCode`, `:status`, `:fromDate`, `:toDate`, `:queryPrefix`). Zero string concatenation into SQL. | `AttendanceRecordRepository` + SQL-like payload test |
| **Safe Error Handling** | `GlobalExceptionHandler`, `RestAuthenticationEntryPoint`, and `RestAccessDeniedHandler` return RFC 9457 `ProblemDetail` JSON with generic `500` copy, sanitized instance paths, and zero stack traces or raw tokens in logs. | MockMvc error tests |
| **Password Hashing** | `BCryptPasswordEncoder(12)` for all user accounts loaded by `CustomUserDetailsService`. | `SecurityConfig.passwordEncoder()` |
| **Stateless Headers & CORS** | `SessionCreationPolicy.STATELESS`, `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, explicit origin allowlist, `allowCredentials = false`. | `SecurityConfig.securityFilterChain()` |
| **CSRF Justification** | Disabled explicitly because the API exposes zero cookie-based authentication and accepts `Authorization: Bearer <token>` only. | Documented inline in `SecurityConfig` |

---

## 5. Trade-offs Report

| Decision | Benefit | Trade-off | Production Mitigation |
| --- | --- | --- | --- |
| **Stateless HS256 JWT (no server session store)** | Horizontal scaling with zero shared Redis lookup per request; simple rotation via env var. | Immediate revocation before expiry (`15m`) is not automatic; shared symmetric key requires strict secret management across services. | Keep TTL short (`5–15m`), add a `jti` denylist in Redis for forced logout, or upgrade to asymmetric RS256/ES256 JWKS for multi-service consumers. |
| **Prefix `LIKE CONCAT(:prefix, '%')` instead of `%term%`** | Preserves B-tree index usage on `student_name_norm` across 60,000+ rows. | Does not match substrings in the middle of a student's name. | Add PostgreSQL `pg_trgm` GIN index or a dedicated search index if infix/fuzzy search becomes a requirement. |
| **Embedded H2 (`MODE=PostgreSQL`) default** | Zero external infra required for local `./run.sh` and GitHub Actions CI. | H2 timings differ from networked PostgreSQL with WAL/fsync overhead. | Re-run timing tests against PostgreSQL via Testcontainers before committing production SLA budgets. |
| **Manual `EntityManager.flush()` / `clear()` batching** | Predictable memory usage and genuine JDBC batch inserts with sequence allocation. | Slightly more verbose service code than `saveAll()`, and bypasses optimistic lock merging on detached rows. | Reserve batched `EntityManager` loop for bulk ingestion/seeding only; keep standard repository methods for single-record writes. |
| **`ddl-auto: validate` in default profile** | Prevents silent schema drift in production. | Requires schema migrations (Flyway/Liquibase) to run before the service boots against a fresh DB. | Pair with versioned Flyway SQL migrations for `portal_users`, `attendance_records`, and sequences. |

---

## 6. Interactive Workbench (Optional Browser Preview)

This repository also includes a standalone React/Vite developer workbench at the root (`npm run dev` on port `3000`) to browse every Maven file, download the complete Java project as a `.zip`, and simulate HS256 JWT signing/tampering, RBAC decisions, and `InputHygiene` sanitization locally in the browser using Web Crypto API.
