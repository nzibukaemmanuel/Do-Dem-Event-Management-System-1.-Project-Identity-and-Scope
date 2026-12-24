package com.dodem.auth;

import com.dodem.auth.AuthDtos.*;
import com.dodem.common.ApiException;
import com.dodem.common.AuditService;
import com.dodem.config.AppProperties;
import com.dodem.security.AuthUser;
import com.dodem.security.JwtService;
import com.dodem.users.*;
import com.dodem.users.UserDtos.UserDto;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional
public class AuthService {
    private static final SecureRandom RANDOM = new SecureRandom();
    private final UserRepository users;
    private final RefreshTokenRepository refreshTokens;
    private final PasswordEncoder encoder;
    private final JwtService jwt;
    private final AppProperties props;
    private final AuditService audit;

    public AuthResponse register(RegisterRequest r) {
        Role role = r.role() == null ? Role.ATTENDEE : r.role();
        if (role != Role.ATTENDEE && role != Role.ORGANIZER) throw ApiException.badRequest("Self-registration is limited to attendee or organizer accounts");
        if (users.existsByEmailIgnoreCase(r.email())) throw ApiException.conflict("An account with this email already exists");
        User u = new User();
        u.setEmail(r.email().trim().toLowerCase());
        u.setFullName(r.fullName().trim());
        u.setPhone(r.phone());
        u.setPasswordHash(encoder.encode(r.password()));
        u.setRole(role);
        users.save(u);
        audit.log(u.getId(), "USER_REGISTERED", "User", u.getId(), role.name());
        return issue(u);
    }

    public AuthResponse login(LoginRequest r) {
        User u = users.findByEmailIgnoreCase(r.email().trim()).orElse(null);
        // identical error for unknown user / wrong password avoids account enumeration
        if (u == null || !u.isEnabled() || !encoder.matches(r.password(), u.getPasswordHash()))
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid email or password");
        audit.log(u.getId(), "LOGIN", "User", u.getId(), null);
        return issue(u);
    }

    public AuthResponse refresh(String token) {
        RefreshToken t = refreshTokens.findByTokenHash(hash(token))
            .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Invalid refresh token"));
        if (t.isRevoked() || t.getExpiresAt().isBefore(Instant.now()))
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Refresh token expired");
        t.setRevoked(true); // rotation: each refresh token is single-use
        User u = users.findById(t.getUserId()).filter(User::isEnabled)
            .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Account unavailable"));
        return issue(u);
    }

    public void logout(String token) {
        refreshTokens.findByTokenHash(hash(token)).ifPresent(t -> t.setRevoked(true));
    }

    private AuthResponse issue(User u) {
        byte[] raw = new byte[48];
        RANDOM.nextBytes(raw);
        String refresh = Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
        RefreshToken t = new RefreshToken();
        t.setUserId(u.getId());
        t.setTokenHash(hash(refresh));
        t.setExpiresAt(Instant.now().plus(props.security().refreshTokenTtl()));
        refreshTokens.save(t);
        String access = jwt.issue(new AuthUser(u.getId(), u.getEmail(), u.getRole()));
        return new AuthResponse(access, refresh, jwt.ttlSeconds(), UserDto.of(u));
    }

    private static String hash(String token) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) { throw new IllegalStateException(e); }
    }
}
