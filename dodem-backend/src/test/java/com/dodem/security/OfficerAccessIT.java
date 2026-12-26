package com.dodem.security;

import static org.assertj.core.api.Assertions.assertThat;

import com.dodem.users.*;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

/** The permission table of the team positions, checked over real HTTP. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(com.dodem.TestcontainersConfigurationHolder.class)
class OfficerAccessIT {
    @Value("${local.server.port}") int port;
    @Autowired JwtService jwt;
    @Autowired UserRepository users;

    private static final List<String> AREAS = List.of(
        "/api/events", "/api/calendar?from=2026-01-01T00:00:00Z&to=2026-02-01T00:00:00Z", "/api/bookings", "/api/invoices",
        "/api/payments", "/api/financials/summary", "/api/gallery", "/api/feedback", "/api/admin/clients", "/api/admin/users",
        "/api/checkin/events");

    private static final Map<Role, Set<String>> EXPECTED = Map.of(
        Role.ADMIN, Set.of("events", "calendar", "bookings", "invoices", "payments", "financials", "gallery", "feedback", "clients", "users", "checkin"),
        Role.OPERATIONS, Set.of("events", "calendar"),
        Role.FINANCE, Set.of("events", "bookings", "invoices", "payments", "financials"),
        Role.SUPPORT, Set.of("events", "bookings"),
        Role.CLIENT_RELATIONS, Set.of("clients"),
        Role.MARKETING, Set.of("events", "gallery", "feedback"),
        Role.STAFF, Set.of("checkin"),
        Role.ATTENDEE, Set.of());

    private int get(String path, String token) throws Exception {
        var req = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path)).header("Authorization", "Bearer " + token).build();
        return HttpClient.newHttpClient().send(req, HttpResponse.BodyHandlers.discarding()).statusCode();
    }

    @Test
    void aTemporaryPasswordOnlyAllowsOwnAccountCalls() throws Exception {
        User u = new User();
        u.setEmail(UUID.randomUUID() + "@t.test"); u.setFullName("Test"); u.setPasswordHash("x"); u.setRole(Role.ADMIN);
        users.save(u);
        String token = jwt.issue(new AuthUser(u.getId(), u.getEmail(), u.getRole(), true));
        assertThat(get("/api/events", token)).isEqualTo(403);
        assertThat(get("/api/admin/users", token)).isEqualTo(403);
        assertThat(get("/api/users/me", token)).isEqualTo(200);
    }

    @Test
    void everyPositionReachesExactlyItsOwnAreas() throws Exception {
        for (var entry : EXPECTED.entrySet()) {
            User u = new User();
            u.setEmail(UUID.randomUUID() + "@t.test"); u.setFullName("Test"); u.setPasswordHash("x"); u.setRole(entry.getKey());
            users.save(u);
            String token = jwt.issue(new AuthUser(u.getId(), u.getEmail(), u.getRole()));
            for (String path : AREAS) {
                String area = path.contains("/admin/") ? path.substring("/api/admin/".length()) : path.split("[/?]")[2];
                assertThat(get(path, token)).as("%s GET %s", entry.getKey(), path).isEqualTo(entry.getValue().contains(area) ? 200 : 403);
            }
        }
    }
}
