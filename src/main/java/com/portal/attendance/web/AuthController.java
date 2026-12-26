package com.portal.attendance.web;

import com.portal.attendance.domain.UserAccount;
import com.portal.attendance.dto.AuthLoginRequest;
import com.portal.attendance.dto.AuthTokenResponse;
import com.portal.attendance.repository.UserAccountRepository;
import com.portal.attendance.security.JwtService;
import com.portal.attendance.service.InputHygiene;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private static final Logger log = LoggerFactory.getLogger(AuthController.class);

    private final AuthenticationManager authenticationManager;
    private final UserAccountRepository userAccountRepository;
    private final JwtService jwtService;

    public AuthController(
            AuthenticationManager authenticationManager,
            UserAccountRepository userAccountRepository,
            JwtService jwtService
    ) {
        this.authenticationManager = authenticationManager;
        this.userAccountRepository = userAccountRepository;
        this.jwtService = jwtService;
    }

    @PostMapping("/login")
    public ResponseEntity<AuthTokenResponse> login(@Valid @RequestBody AuthLoginRequest request) {
        String cleanUsername = InputHygiene.cleanText(request.username(), 64);
        if (cleanUsername == null) {
            throw new BadCredentialsException("Invalid credentials");
        }

        authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(cleanUsername, request.password())
        );

        UserAccount account = userAccountRepository.findByUsername(cleanUsername)
                .orElseThrow(() -> new BadCredentialsException("Invalid credentials"));

        JwtService.IssuedToken issued = jwtService.issueToken(
                account.getUsername(),
                List.of(account.getRole()),
                account.getStudentId()
        );

        log.info("auth.login.success role={}", account.getRole());
        return ResponseEntity.ok(new AuthTokenResponse(
                issued.token(),
                "Bearer",
                issued.expiresAt(),
                issued.roles()
        ));
    }
}
