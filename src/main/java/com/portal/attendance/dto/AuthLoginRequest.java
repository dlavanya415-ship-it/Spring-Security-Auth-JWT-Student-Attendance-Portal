package com.portal.attendance.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record AuthLoginRequest(
        @NotBlank(message = "Username is required")
        @Size(max = 64, message = "Username exceeds maximum length")
        String username,

        @NotBlank(message = "Password is required")
        @Size(max = 128, message = "Password exceeds maximum length")
        String password
) {}
