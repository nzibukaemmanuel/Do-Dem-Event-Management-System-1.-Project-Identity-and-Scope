package com.dodem.security;

import java.time.Duration;

/** Fixed-window request limiter. Implementations must be safe for concurrent use. */
public interface RateLimiter {
    /** @return true if the call is within the limit for {@code key} in the current window. */
    boolean tryAcquire(String key, int limit, Duration window);
}
