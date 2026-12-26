package com.dodem.security;

import com.dodem.config.AppProperties;
import com.dodem.users.Role;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import javax.crypto.SecretKey;
import org.springframework.stereotype.Service;

@Service
public class JwtService {
    private final SecretKey key;
    private final long ttlMillis;

    public JwtService(AppProperties props) {
        byte[] secret = props.security().jwtSecret().getBytes(StandardCharsets.UTF_8);
        if (secret.length < 32) throw new IllegalStateException("dodem.security.jwt-secret must be at least 32 bytes");
        this.key = Keys.hmacShaKeyFor(secret);
        this.ttlMillis = props.security().accessTokenTtl().toMillis();
    }

    public long ttlSeconds() { return ttlMillis / 1000; }

    public String issue(AuthUser u) {
        long now = System.currentTimeMillis();
        return Jwts.builder().subject(String.valueOf(u.id())).claim("email", u.email()).claim("role", u.role().name())
            .claim("chg", u.mustChangePassword())
            .issuedAt(new Date(now)).expiration(new Date(now + ttlMillis)).signWith(key).compact();
    }

    /** @return the user, or null if the token is invalid/expired. */
    public AuthUser parse(String token) {
        try {
            Claims c = Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload();
            return new AuthUser(Long.valueOf(c.getSubject()), c.get("email", String.class), Role.valueOf(c.get("role", String.class)),
                Boolean.TRUE.equals(c.get("chg", Boolean.class)));
        } catch (JwtException | IllegalArgumentException e) {
            return null;
        }
    }
}
