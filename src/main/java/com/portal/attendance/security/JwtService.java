package com.portal.attendance.security;

import com.portal.attendance.config.AppProperties;
import com.portal.attendance.domain.Role;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.time.Instant;
import java.util.Collection;
import java.util.Date;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Stateless HS256 JWT issuance and strict claims verification service.
 * Enforces algorithm pinning (HS256 via HMAC key), issuer match, expiry with bounded clock skew,
 * and a minimum 256-bit Base64-decoded secret injected via {@link AppProperties}.
 */
@Service
public class JwtService {

    public static final String CLAIM_ROLES = "roles";
    public static final String CLAIM_STUDENT_ID = "studentId";

    private final AppProperties.Jwt jwtProps;
    private final SecretKey signingKey;

    public JwtService(AppProperties properties) {
        this.jwtProps = properties.jwt();
        this.signingKey = Keys.hmacShaKeyFor(this.jwtProps.decodedSecretBytes());
    }

    public IssuedToken issueToken(String username, Collection<Role> roles, String studentId) {
        Instant now = Instant.now();
        Instant expiresAt = now.plus(jwtProps.tokenTtl());
        List<String> roleNames = roles.stream().map(Role::name).toList();

        var builder = Jwts.builder()
                .id(UUID.randomUUID().toString())
                .issuer(jwtProps.issuer())
                .subject(username)
                .issuedAt(Date.from(now))
                .expiration(Date.from(expiresAt))
                .claim(CLAIM_ROLES, roleNames);

        if (studentId != null && !studentId.isBlank()) {
            builder.claim(CLAIM_STUDENT_ID, studentId);
        }

        String token = builder.signWith(signingKey, Jwts.SIG.HS256).compact();
        return new IssuedToken(token, expiresAt, roleNames);
    }

    /**
     * Parses and validates a compact JWS string.
     * Rejects unsigned tokens, wrong algorithms, tampered signatures, expired tokens,
     * mismatched issuers, and malformed inputs with {@link JwtValidationException}.
     */
    public AuthenticatedClaims parseAndValidate(String token) {
        if (token == null || token.isBlank() || token.length() > 4096) {
            throw new JwtValidationException("Malformed authentication token");
        }
        try {
            Claims claims = Jwts.parser()
                    .verifyWith(signingKey)
                    .requireIssuer(jwtProps.issuer())
                    .clockSkewSeconds(jwtProps.clockSkew().toSeconds())
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();

            String subject = claims.getSubject();
            if (subject == null || subject.isBlank()) {
                throw new JwtValidationException("Missing token subject");
            }

            List<?> rawRoles = claims.get(CLAIM_ROLES, List.class);
            List<Role> parsedRoles = (rawRoles == null) ? List.of() : rawRoles.stream()
                    .filter(String.class::isInstance)
                    .map(String.class::cast)
                    .map(JwtService::safeParseRole)
                    .flatMap(Optional::stream)
                    .toList();

            if (parsedRoles.isEmpty()) {
                throw new JwtValidationException("Missing valid role claim");
            }

            String studentId = claims.get(CLAIM_STUDENT_ID, String.class);
            Instant expiresAt = claims.getExpiration().toInstant();
            return new AuthenticatedClaims(subject, parsedRoles, studentId, claims.getId(), expiresAt);
        } catch (JwtValidationException ex) {
            throw ex;
        } catch (JwtException | IllegalArgumentException ex) {
            // Do not include underlying parser reason or token value in the thrown message
            throw new JwtValidationException("Invalid or expired authentication token");
        }
    }

    private static Optional<Role> safeParseRole(String value) {
        try {
            return Optional.of(Role.valueOf(value));
        } catch (IllegalArgumentException ignored) {
            return Optional.empty();
        }
    }

    public record IssuedToken(String token, Instant expiresAt, List<String> roles) {}

    public record AuthenticatedClaims(
            String username,
            List<Role> roles,
            String studentId,
            String tokenId,
            Instant expiresAt
    ) {}

    public static class JwtValidationException extends RuntimeException {
        public JwtValidationException(String message) {
            super(message);
        }
    }
}
