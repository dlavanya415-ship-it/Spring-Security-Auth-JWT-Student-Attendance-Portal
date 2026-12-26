package com.portal.attendance;

import com.portal.attendance.config.AppProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;

@SpringBootApplication
@EnableConfigurationProperties(AppProperties.class)
public class AttendancePortalApplication {

    public static void main(String[] args) {
        SpringApplication.run(AttendancePortalApplication.class, args);
    }
}
