package com.dodem.security;

import java.net.URI;
import java.util.Arrays;
import java.util.List;

/** Parses and validates the configured CORS origins: explicit http(s) origins only, never wildcards or paths. */
public final class CorsOrigins {
    private CorsOrigins() {}

    public static List<String> parse(String csv) {
        if (csv == null || csv.isBlank()) throw new IllegalStateException("dodem.security.allowed-origins must list at least one origin");
        return Arrays.stream(csv.split(",")).map(String::trim).filter(s -> !s.isEmpty()).map(CorsOrigins::validate).distinct().toList();
    }

    private static String validate(String o) {
        if (o.contains("*")) throw new IllegalStateException("Wildcard CORS origins are not allowed: " + o);
        try {
            URI u = URI.create(o);
            boolean ok = ("http".equals(u.getScheme()) || "https".equals(u.getScheme())) && u.getHost() != null
                && (u.getPath() == null || u.getPath().isEmpty() || u.getPath().equals("/")) && u.getQuery() == null;
            if (!ok) throw new IllegalArgumentException();
            return o.endsWith("/") ? o.substring(0, o.length() - 1) : o;
        } catch (IllegalArgumentException e) {
            throw new IllegalStateException("Invalid CORS origin (expected scheme://host[:port]): " + o);
        }
    }
}
