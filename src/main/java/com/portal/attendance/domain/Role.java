package com.portal.attendance.domain;

public enum Role {
    ADMIN,
    TEACHER,
    STUDENT;

    public String asAuthority() {
        return "ROLE_" + name();
    }
}
