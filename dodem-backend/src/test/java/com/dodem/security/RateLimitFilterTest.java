package com.dodem.security;

import static org.assertj.core.api.Assertions.assertThat;

import com.dodem.config.AppProperties;
import java.time.Duration;
import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class RateLimitFilterTest {
    /** In-memory limiter so the filter can be tested without Redis. */
    static class MemoryLimiter implements RateLimiter {
        final Map<String, Integer> counts = new HashMap<>();
        public boolean tryAcquire(String key, int limit, Duration w) { return counts.merge(key, 1, Integer::sum) <= limit; }
    }

    private RateLimitFilter filter(boolean enabled, int auth, int booking) {
        var sec = new AppProperties.Security("s", Duration.ofMinutes(15), Duration.ofDays(7), "http://x", new AppProperties.RateLimit(enabled, auth, booking));
        return new RateLimitFilter(new MemoryLimiter(), new AppProperties(sec, null, null, null, null));
    }

    private int post(RateLimitFilter f, String uri, String ip) throws Exception {
        var req = new MockHttpServletRequest("POST", uri); req.setRemoteAddr(ip);
        var res = new MockHttpServletResponse();
        f.doFilter(req, res, new MockFilterChain());
        return res.getStatus();
    }

    @Test
    void blocksAfterLimitPerIp() throws Exception {
        var f = filter(true, 3, 10);
        for (int i = 0; i < 3; i++) assertThat(post(f, "/api/auth/login", "1.1.1.1")).isEqualTo(200);
        assertThat(post(f, "/api/auth/login", "1.1.1.1")).isEqualTo(429);
        assertThat(post(f, "/api/auth/login", "2.2.2.2")).as("other clients are unaffected").isEqualTo(200);
    }

    @Test
    void bookingBucketIsSeparateFromAuth() throws Exception {
        var f = filter(true, 1, 2);
        assertThat(post(f, "/api/auth/login", "3.3.3.3")).isEqualTo(200);
        assertThat(post(f, "/api/auth/login", "3.3.3.3")).isEqualTo(429);
        assertThat(post(f, "/api/public/bookings", "3.3.3.3")).isEqualTo(200);
        assertThat(post(f, "/api/public/bookings", "3.3.3.3")).isEqualTo(200);
        assertThat(post(f, "/api/public/bookings", "3.3.3.3")).isEqualTo(429);
    }

    @Test
    void otherEndpointsAndMethodsAreNotThrottled() throws Exception {
        var f = filter(true, 1, 1);
        for (int i = 0; i < 5; i++) assertThat(post(f, "/api/payments/webhook/sandbox", "4.4.4.4")).isEqualTo(200);
        for (int i = 0; i < 5; i++) {
            var res = new MockHttpServletResponse();
            f.doFilter(new MockHttpServletRequest("GET", "/api/auth/login"), res, new MockFilterChain());
            assertThat(res.getStatus()).isEqualTo(200);
        }
    }

    @Test
    void canBeDisabled() throws Exception {
        var f = filter(false, 1, 1);
        for (int i = 0; i < 5; i++) assertThat(post(f, "/api/auth/login", "5.5.5.5")).isEqualTo(200);
    }

    @Test
    void sendsRetryAfterWhenLimited() throws Exception {
        var f = filter(true, 1, 1);
        post(f, "/api/auth/register", "6.6.6.6");
        var req = new MockHttpServletRequest("POST", "/api/auth/register"); req.setRemoteAddr("6.6.6.6");
        var res = new MockHttpServletResponse();
        f.doFilter(req, res, new MockFilterChain());
        assertThat(res.getHeader("Retry-After")).isEqualTo("60");
        assertThat(res.getContentAsString()).contains("Too many requests");
    }
}
