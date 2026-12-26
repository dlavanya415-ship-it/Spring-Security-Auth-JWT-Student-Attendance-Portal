package com.portal.attendance.config;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import java.time.Duration;
import java.util.Base64;
import java.util.List;

/**
 * Strongly-typed, fail-fast configuration properties bound from {@code app.*}.
 * Validates JWT key strength (>= 256 bits Base64-decoded), TTL bounds, batch sizing,
 * query clamping limits, and seed/query timing budgets at startup.
 */
@Validated
@ConfigurationProperties(prefix = "app")
public record AppProperties(
        @Valid @NotNull Jwt jwt,
        @Valid @NotNull Attendance attendance,
        @Valid @NotNull Budgets budgets,
        @Valid @NotNull Bootstrap bootstrap,
        @Valid @NotNull Cors cors
) {
    public static final int MIN_HMAC_KEY_BYTES = 32;

    public record Jwt(
            @NotBlank(message = "app.jwt.secret-base64 (JWT_SECRET_BASE64) must be set")
            String secretBase64,
            @NotBlank @Size(max = 128)
            String issuer,
            @NotNull
            Duration tokenTtl,
            @NotNull
            Duration clockSkew
    ) {
        public Jwt {
            if (secretBase64 != null && !secretBase64.isBlank()) {
                byte[] decoded;
                try {
                    decoded = Base64.getDecoder().decode(secretBase64);
                } catch (IllegalArgumentException ex) {
                    throw new IllegalStateException("JWT_SECRET_BASE64 is not valid Base64", ex);
                }
                if (decoded.length < MIN_HMAC_KEY_BYTES) {
                    throw new IllegalStateException(
                            "JWT_SECRET_BASE64 must decode to at least " + MIN_HMAC_KEY_BYTES
                                    + " bytes (256 bits) for HS256; received " + decoded.length + " bytes");
                }
            }
            if (tokenTtl != null && (tokenTtl.isZero() || tokenTtl.isNegative() || tokenTtl.compareTo(Duration.ofHours(2)) > 0)) {
                throw new IllegalStateException("app.jwt.token-ttl must be > 0s and <= 2h");
            }
            if (clockSkew != null && (clockSkew.isNegative() || clockSkew.compareTo(Duration.ofMinutes(2)) > 0)) {
                throw new IllegalStateException("app.jwt.clock-skew must be between 0s and 2m");
            }
        }

        public byte[] decodedSecretBytes() {
            return Base64.getDecoder().decode(secretBase64);
        }
    }

    public record Attendance(
            @Min(1) @Max(500_000)
            int datasetSize,
            @Min(10) @Max(10_000)
            int batchSize,
            @Min(4) @Max(256)
            int maxQueryLength,
            @Min(1) @Max(250)
            int maxPageSize,
            @Min(1) @Max(100)
            int defaultPageSize,
            boolean seedOnStartup
    ) {
        public Attendance {
            if (defaultPageSize > maxPageSize) {
                throw new IllegalStateException("app.attendance.default-page-size must be <= max-page-size");
            }
        }
    }

    public record Budgets(
            @Min(100) @Max(120_000)
            long seedMaxMillis,
            @Min(10) @Max(10_000)
            long queryMaxMillis
    ) {}

    public record Bootstrap(
            String adminPassword,
            String teacherPassword,
            String studentPassword
    ) {
        public boolean hasAnyConfiguredPassword() {
            return isNonBlank(adminPassword) || isNonBlank(teacherPassword) || isNonBlank(studentPassword);
        }

        private static boolean isNonBlank(String value) {
            return value != null && !value.isBlank();
        }
    }

    public record Cors(
            @NotNull List<@NotBlank String> allowedOrigins
    ) {}
}
