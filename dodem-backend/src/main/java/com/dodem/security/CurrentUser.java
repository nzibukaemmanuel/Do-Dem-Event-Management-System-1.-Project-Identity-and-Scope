package com.dodem.security;

import com.dodem.common.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

public final class CurrentUser {
    private CurrentUser() {}

    /** Authenticated user, or null for anonymous callers. */
    public static AuthUser orNull() {
        Authentication a = SecurityContextHolder.getContext().getAuthentication();
        return a != null && a.getPrincipal() instanceof AuthUser u ? u : null;
    }

    public static AuthUser require() {
        AuthUser u = orNull();
        if (u == null) throw new ApiException(HttpStatus.UNAUTHORIZED, "Authentication required");
        return u;
    }
}
