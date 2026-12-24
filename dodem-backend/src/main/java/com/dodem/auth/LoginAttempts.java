package com.dodem.auth;

import com.dodem.common.ApiException;
import java.time.Duration;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/**
 * Locks an email address out after repeated failed sign-ins, whether or not the account exists (so the lock reveals nothing).
 * Counters live in Redis and expire on their own; if Redis is down the lock is skipped rather than blocking everyone.
 */
@Slf4j
@Component
public class LoginAttempts {
    private final StringRedisTemplate redis;
    private final int maxAttempts;
    private final Duration window;

    public LoginAttempts(StringRedisTemplate redis,
                         @Value("${dodem.security.lockout.max-attempts:5}") int maxAttempts,
                         @Value("${dodem.security.lockout.minutes:15}") int minutes) {
        this.redis = redis; this.maxAttempts = maxAttempts; this.window = Duration.ofMinutes(minutes);
    }

    /** Throws 429 while the address is locked. Call before checking the password. */
    public void checkNotLocked(String email) {
        try {
            String v = redis.opsForValue().get(key(email));
            if (v != null && Long.parseLong(v) >= maxAttempts) {
                Long ttl = redis.getExpire(key(email));
                long mins = Math.max(1, (ttl == null ? window.toSeconds() : ttl) / 60 + 1);
                throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Too many failed sign-in attempts. Try again in about " + mins + " minute" + (mins == 1 ? "" : "s") + ".");
            }
        } catch (ApiException e) { throw e; }
        catch (RuntimeException e) { log.warn("Login lockout unavailable: {}", e.getMessage()); }
    }

    public void recordFailure(String email) {
        try {
            Long n = redis.opsForValue().increment(key(email));
            if (n != null && n == 1L) redis.expire(key(email), window);
            // once locked, keep the lock for a full window from the last attempt
            else if (n != null && n == maxAttempts) redis.expire(key(email), window);
        } catch (RuntimeException e) { log.warn("Login lockout unavailable: {}", e.getMessage()); }
    }

    public void clear(String email) {
        try { redis.delete(key(email)); } catch (RuntimeException e) { log.warn("Login lockout unavailable: {}", e.getMessage()); }
    }

    private static String key(String email) { return "login-fail:" + email.trim().toLowerCase(); }
}
