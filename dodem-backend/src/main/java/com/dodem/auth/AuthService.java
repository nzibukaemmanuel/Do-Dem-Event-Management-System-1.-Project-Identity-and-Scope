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
    private final LoginAttempts attempts;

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
        return issue(u, null);
    }

    /** noRollbackFor: the failed-attempt audit row must survive the 401. */
    @Transactional(noRollbackFor = ApiException.class)
    public AuthResponse login(LoginRequest r) {
        String email = r.email().trim();
        attempts.checkNotLocked(email);
        User u = users.findByEmailIgnoreCase(email).orElse(null);
        // identical error for unknown user / wrong password avoids account enumeration
        if (u == null || !u.isEnabled() || !encoder.matches(r.password(), u.getPasswordHash())) {
            attempts.recordFailure(email);
            if (u != null) audit.log(u.getId(), "LOGIN_FAILED", "User", u.getId(), null);
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid email or password");
        }
        attempts.clear(email);
        audit.log(u.getId(), "LOGIN", "User", u.getId(), null);
        return issue(u, null);
    }

    /**
     * Rotation with reuse detection: each refresh token works once. Presenting one that was already used (or logged out)
     * means it was copied, so the whole chain it belongs to is revoked and both the thief and the owner must sign in again.
     * noRollbackFor keeps that revocation when the 401 is thrown.
     */
    @Transactional(noRollbackFor = ApiException.class)
    public AuthResponse refresh(String token) {
        RefreshToken t = refreshTokens.findByTokenHash(hash(token))
            .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Invalid refresh token"));
        if (t.isRevoked()) {
            refreshTokens.revokeFamily(t.getFamilyId());
            audit.log(t.getUserId(), "REFRESH_TOKEN_REUSE", "User", t.getUserId(), "family revoked");
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Refresh token already used; please sign in again");
        }
        if (t.getExpiresAt().isBefore(Instant.now())) throw new ApiException(HttpStatus.UNAUTHORIZED, "Refresh token expired");
        t.setRevoked(true);
        User u = users.findById(t.getUserId()).filter(User::isEnabled)
            .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Account unavailable"));
        return issue(u, t.getFamilyId());
    }

    public void logout(String token) {
        refreshTokens.findByTokenHash(hash(token)).ifPresent(t -> t.setRevoked(true));
    }

    private AuthResponse issue(User u, java.util.UUID family) {
        byte[] raw = new byte[48];
        RANDOM.nextBytes(raw);
        String refresh = Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
        RefreshToken t = new RefreshToken();
        t.setUserId(u.getId());
        t.setFamilyId(family == null ? java.util.UUID.randomUUID() : family);
        t.setTokenHash(hash(refresh));
        t.setExpiresAt(Instant.now().plus(props.security().refreshTokenTtl()));
        refreshTokens.save(t);
        String access = jwt.issue(new AuthUser(u.getId(), u.getEmail(), u.getRole(), u.isMustChangePassword()));
        return new AuthResponse(access, refresh, jwt.ttlSeconds(), UserDto.of(u));
    }

    private static String hash(String token) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) { throw new IllegalStateException(e); }
    }
}
