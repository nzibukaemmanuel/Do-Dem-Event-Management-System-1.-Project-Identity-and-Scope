package com.dodem.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.dodem.auth.AuthDtos.*;
import com.dodem.common.ApiException;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;

@SpringBootTest
@Import(com.dodem.TestcontainersConfigurationHolder.class)
class AuthFlowIT {
    @Autowired AuthService auth;
    @Autowired JdbcTemplate jdbc;

    private String register() {
        String email = "auth" + UUID.randomUUID() + "@t.test";
        auth.register(new RegisterRequest("Auth Tester", email, "Passw0rd!x", null, null));
        return email;
    }

    private static HttpStatus statusOf(Runnable r) {
        try { r.run(); return null; } catch (ApiException e) { return e.status(); }
    }

    @Test
    void refreshTokenIsSingleUseAndReuseRevokesTheWholeChain() {
        String email = register();
        AuthResponse first = auth.login(new LoginRequest(email, "Passw0rd!x"));
        AuthResponse second = auth.refresh(first.refreshToken());
        AuthResponse third = auth.refresh(second.refreshToken());
        assertThat(third.refreshToken()).isNotEqualTo(second.refreshToken());

        // replaying an already-used token is theft: 401, and the legitimate newest token dies too
        assertThat(statusOf(() -> auth.refresh(first.refreshToken()))).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(statusOf(() -> auth.refresh(third.refreshToken()))).isEqualTo(HttpStatus.UNAUTHORIZED);
        Integer live = jdbc.queryForObject("select count(*) from refresh_tokens t join users u on u.id = t.user_id where u.email = ? and not t.revoked", Integer.class, email);
        assertThat(live).as("only the separate registration session survives").isEqualTo(1);
        Integer audited = jdbc.queryForObject("select count(*) from audit_log where action = 'REFRESH_TOKEN_REUSE'", Integer.class);
        assertThat(audited).isPositive();
    }

    @Test
    void separateSignInsAreSeparateFamilies() {
        String email = register();
        AuthResponse laptop = auth.login(new LoginRequest(email, "Passw0rd!x"));
        AuthResponse phone = auth.login(new LoginRequest(email, "Passw0rd!x"));
        auth.refresh(laptop.refreshToken());
        assertThat(statusOf(() -> auth.refresh(laptop.refreshToken()))).isEqualTo(HttpStatus.UNAUTHORIZED);   // laptop chain revoked
        assertThat(auth.refresh(phone.refreshToken()).accessToken()).isNotBlank();                            // phone unaffected
    }

    @Test
    void loggedOutTokenCannotBeRefreshed() {
        String email = register();
        AuthResponse r = auth.login(new LoginRequest(email, "Passw0rd!x"));
        auth.logout(r.refreshToken());
        assertThat(statusOf(() -> auth.refresh(r.refreshToken()))).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void repeatedFailuresLockTheAddressEvenForTheCorrectPasswordThenSuccessClearsTheCount() {
        String email = register();
        for (int i = 0; i < 4; i++) assertThat(statusOf(() -> auth.login(new LoginRequest(email, "wrong")))).isEqualTo(HttpStatus.UNAUTHORIZED);
        auth.login(new LoginRequest(email, "Passw0rd!x"));                       // success resets the counter
        for (int i = 0; i < 5; i++) assertThat(statusOf(() -> auth.login(new LoginRequest(email, "wrong")))).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(statusOf(() -> auth.login(new LoginRequest(email, "Passw0rd!x")))).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
    }

    @Test
    void unknownAddressesAreLockedTooSoTheLockRevealsNothing() {
        String email = "ghost" + UUID.randomUUID() + "@t.test";
        for (int i = 0; i < 5; i++) assertThat(statusOf(() -> auth.login(new LoginRequest(email, "x")))).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThatThrownBy(() -> auth.login(new LoginRequest(email, "x"))).isInstanceOf(ApiException.class).hasMessageContaining("Too many");
    }
}
