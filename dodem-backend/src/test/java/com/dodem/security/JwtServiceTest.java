package com.dodem.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.dodem.config.AppProperties;
import com.dodem.users.Role;
import java.math.BigDecimal;
import java.time.Duration;
import org.junit.jupiter.api.Test;

class JwtServiceTest {
    private static AppProperties props(String secret, Duration ttl) {
        return new AppProperties(new AppProperties.Security(secret, ttl, Duration.ofDays(7), "http://localhost", new AppProperties.RateLimit(false, 20, 30)),
            new AppProperties.Booking(Duration.ofMinutes(15), BigDecimal.ZERO, BigDecimal.ZERO, Duration.ofHours(24), "USD"),
            new AppProperties.Storage("./uploads", "local", null), new AppProperties.Payments("sandbox", "", true), new AppProperties.Seed(false));
    }
    private static final String SECRET = "0123456789-0123456789-0123456789-0123";

    @Test void roundTripsClaims() {
        JwtService jwt = new JwtService(props(SECRET, Duration.ofMinutes(5)));
        AuthUser u = jwt.parse(jwt.issue(new AuthUser(42L, "a@b.test", Role.ORGANIZER)));
        assertThat(u).isEqualTo(new AuthUser(42L, "a@b.test", Role.ORGANIZER));
    }

    @Test void rejectsTamperedToken() {
        JwtService jwt = new JwtService(props(SECRET, Duration.ofMinutes(5)));
        String t = jwt.issue(new AuthUser(1L, "a@b.test", Role.ATTENDEE));
        assertThat(jwt.parse(t.substring(0, t.length() - 3) + "abc")).isNull();
        assertThat(jwt.parse("not.a.jwt")).isNull();
    }

    @Test void rejectsTokenSignedWithAnotherKey() {
        JwtService a = new JwtService(props(SECRET, Duration.ofMinutes(5)));
        JwtService b = new JwtService(props("another-secret-another-secret-another-secret", Duration.ofMinutes(5)));
        assertThat(b.parse(a.issue(new AuthUser(1L, "a@b.test", Role.ADMIN)))).isNull();
    }

    @Test void rejectsExpiredToken() {
        JwtService jwt = new JwtService(props(SECRET, Duration.ofMillis(-1000)));
        assertThat(jwt.parse(jwt.issue(new AuthUser(1L, "a@b.test", Role.ADMIN)))).isNull();
    }

    @Test void refusesWeakSecret() {
        assertThatThrownBy(() -> new JwtService(props("short", Duration.ofMinutes(1)))).isInstanceOf(IllegalStateException.class);
    }
}
