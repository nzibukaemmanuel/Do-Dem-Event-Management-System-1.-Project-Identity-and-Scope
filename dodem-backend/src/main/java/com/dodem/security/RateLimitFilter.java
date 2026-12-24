package com.dodem.security;

import com.dodem.config.AppProperties;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Duration;
import lombok.RequiredArgsConstructor;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** Throttles brute-force-prone endpoints (sign-in, registration, token refresh, booking creation) per client IP. */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
@RequiredArgsConstructor
public class RateLimitFilter extends OncePerRequestFilter {
    private final RateLimiter limiter;
    private final AppProperties props;

    @Override
    protected boolean shouldNotFilter(HttpServletRequest r) {
        return !props.security().rateLimit().enabled() || bucket(r) == null;
    }

    /** @return bucket name for throttled requests, null for everything else */
    static String bucket(HttpServletRequest r) {
        if (!"POST".equals(r.getMethod())) return null;
        String p = r.getRequestURI();
        if (p.equals("/api/auth/login") || p.equals("/api/auth/register") || p.equals("/api/auth/refresh")) return "auth";
        if (p.equals("/api/public/bookings")) return "booking";
        return null;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain) throws ServletException, IOException {
        String bucket = bucket(req);
        var cfg = props.security().rateLimit();
        int limit = "auth".equals(bucket) ? cfg.authPerMinute() : cfg.bookingPerMinute();
        if (!limiter.tryAcquire(bucket + ":" + req.getRemoteAddr(), limit, Duration.ofMinutes(1))) {
            res.setStatus(429);
            res.setHeader("Retry-After", "60");
            res.setContentType("application/json");
            res.getWriter().write("{\"status\":429,\"error\":\"Too Many Requests\",\"message\":\"Too many requests. Please wait a minute and try again.\"}");
            return;
        }
        chain.doFilter(req, res);
    }
}
