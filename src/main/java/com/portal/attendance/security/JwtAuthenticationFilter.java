package com.portal.attendance.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

/**
 * Stateless Bearer JWT filter executed once per request.
 * Never logs raw tokens, never falls back to HTTP sessions, and clears SecurityContext on error
 * so downstream entry points produce clean 401 ProblemDetail responses.
 */
@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(JwtAuthenticationFilter.class);
    private static final String BEARER_PREFIX = "Bearer ";

    private final JwtService jwtService;
    private final RestAuthenticationEntryPoint authenticationEntryPoint;

    public JwtAuthenticationFilter(
            JwtService jwtService,
            RestAuthenticationEntryPoint authenticationEntryPoint
    ) {
        this.jwtService = jwtService;
        this.authenticationEntryPoint = authenticationEntryPoint;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        String authHeader = request.getHeader(HttpHeaders.AUTHORIZATION);

        if (authHeader == null || authHeader.isBlank()) {
            filterChain.doFilter(request, response);
            return;
        }

        if (!authHeader.startsWith(BEARER_PREFIX)) {
            SecurityContextHolder.clearContext();
            log.warn("Rejected non-Bearer Authorization header on path={}", request.getRequestURI());
            authenticationEntryPoint.writeUnauthorized(response, "Unsupported authorization scheme", request.getRequestURI());
            return;
        }

        String token = authHeader.substring(BEARER_PREFIX.length()).trim();
        try {
            JwtService.AuthenticatedClaims claims = jwtService.parseAndValidate(token);
            List<SimpleGrantedAuthority> authorities = claims.roles().stream()
                    .map(role -> new SimpleGrantedAuthority(role.asAuthority()))
                    .toList();

            PortalPrincipal principal = new PortalPrincipal(claims.username(), claims.studentId(), claims.roles());
            UsernamePasswordAuthenticationToken authentication =
                    new UsernamePasswordAuthenticationToken(principal, null, authorities);
            authentication.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));

            var context = SecurityContextHolder.createEmptyContext();
            context.setAuthentication(authentication);
            SecurityContextHolder.setContext(context);

            filterChain.doFilter(request, response);
        } catch (JwtService.JwtValidationException ex) {
            SecurityContextHolder.clearContext();
            log.warn("Rejected invalid JWT on path={}", request.getRequestURI());
            authenticationEntryPoint.writeUnauthorized(response, ex.getMessage(), request.getRequestURI());
        }
    }

    public record PortalPrincipal(String username, String studentId, List<com.portal.attendance.domain.Role> roles) {}
}
