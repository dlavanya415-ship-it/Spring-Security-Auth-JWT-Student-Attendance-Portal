package com.portal.attendance.config;

import com.portal.attendance.domain.Role;
import com.portal.attendance.domain.UserAccount;
import com.portal.attendance.repository.UserAccountRepository;
import com.portal.attendance.service.AttendanceService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * Optional environment-driven bootstrapper.
 * Never seeds hardcoded passwords: accounts are only created when matching env vars
 * (DEMO_ADMIN_PASSWORD, DEMO_TEACHER_PASSWORD, DEMO_STUDENT_PASSWORD) are explicitly provided.
 */
@Component
public class DataSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);

    private final AppProperties properties;
    private final UserAccountRepository userAccountRepository;
    private final PasswordEncoder passwordEncoder;
    private final AttendanceService attendanceService;

    public DataSeeder(
            AppProperties properties,
            UserAccountRepository userAccountRepository,
            PasswordEncoder passwordEncoder,
            AttendanceService attendanceService
    ) {
        this.properties = properties;
        this.userAccountRepository = userAccountRepository;
        this.passwordEncoder = passwordEncoder;
        this.attendanceService = attendanceService;
    }

    @Override
    public void run(ApplicationArguments args) {
        var bootstrap = properties.bootstrap();
        seedUserIfConfigured("admin", bootstrap.adminPassword(), Role.ADMIN, null);
        seedUserIfConfigured("teacher", bootstrap.teacherPassword(), Role.TEACHER, null);
        seedUserIfConfigured("student", bootstrap.studentPassword(), Role.STUDENT, "STU-00001");

        if (properties.attendance().seedOnStartup()) {
            attendanceService.seedDatasetIfEmpty();
        }
    }

    private void seedUserIfConfigured(String username, String rawPassword, Role role, String studentId) {
        if (rawPassword == null || rawPassword.isBlank()) {
            return;
        }
        if (userAccountRepository.existsByUsername(username)) {
            return;
        }
        userAccountRepository.save(new UserAccount(username, passwordEncoder.encode(rawPassword), role, studentId));
        log.info("Bootstrapped user account username={} role={}", username, role);
    }
}
