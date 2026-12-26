package com.dodem.users;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.dodem.auth.AuthDtos.LoginRequest;
import com.dodem.auth.AuthDtos.RegisterRequest;
import com.dodem.auth.AuthService;
import com.dodem.common.ApiException;
import com.dodem.security.AuthUser;
import com.dodem.users.UserDtos.*;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;

@SpringBootTest
@Import(com.dodem.TestcontainersConfigurationHolder.class)
class UserServiceIT {
    @Autowired UserService service;
    @Autowired AuthService auth;
    @Autowired JdbcTemplate jdbc;

    private AuthUser admin() {
        Long id = jdbc.queryForObject("insert into users (email, password_hash, full_name, role_id) values (?, 'x', 'Admin', 1) returning id",
            Long.class, "adm-" + UUID.randomUUID() + "@t.test");
        return new AuthUser(id, "admin@t.test", Role.ADMIN);
    }

    private static String email() { return "team" + UUID.randomUUID() + "@t.test"; }

    @Test
    void newStaffGetsTheChosenRoleAndCanSignInWithTheTemporaryPassword() {
        CreatedStaff created = service.createStaff(admin(), new CreateStaffRequest("Kofi Door", email(), null, Role.STAFF, null));
        var login = auth.login(new LoginRequest(created.user().email(), created.temporaryPassword()));
        assertThat(login.user().role()).isEqualTo(Role.STAFF);
        assertThat(service.team()).extracting(UserDto::email).contains(created.user().email());
    }

    @Test
    void clientsAreNotListedAndCannotBeCreatedOrPromotedHere() {
        AuthUser admin = admin();
        var client = auth.register(new RegisterRequest("A Client", email(), "Passw0rd!x", null, null)).user();
        assertThat(service.team()).extracting(UserDto::id).doesNotContain(client.id());
        assertThatThrownBy(() -> service.setRole(admin, client.id(), Role.ADMIN)).isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> service.createStaff(admin, new CreateStaffRequest("X", email(), null, Role.ORGANIZER, null)))
            .isInstanceOf(ApiException.class);
    }

    @Test
    void theTemporaryPasswordMustBeReplaced() {
        CreatedStaff created = service.createStaff(admin(), new CreateStaffRequest("New Hire", email(), null, Role.FINANCE, "Temp#Pass2026xy"));
        assertThat(created.temporaryPassword()).isEqualTo("Temp#Pass2026xy");
        var first = auth.login(new LoginRequest(created.user().email(), "Temp#Pass2026xy"));
        assertThat(first.user().mustChangePassword()).isTrue();

        AuthUser me = new AuthUser(created.user().id(), created.user().email(), Role.FINANCE, true);
        assertThatThrownBy(() -> service.changePassword(me, new ChangePasswordRequest("Temp#Pass2026xy", "Temp#Pass2026xy")))
            .isInstanceOf(ApiException.class);
        service.changePassword(me, new ChangePasswordRequest("Temp#Pass2026xy", "MyOwn#Pass2026"));
        assertThat(auth.login(new LoginRequest(created.user().email(), "MyOwn#Pass2026")).user().mustChangePassword()).isFalse();
    }

    @Test
    void adminCannotChangeTheirOwnRole() {
        AuthUser admin = admin();
        assertThatThrownBy(() -> service.setRole(admin, admin.id(), Role.STAFF)).isInstanceOf(ApiException.class);
    }
}
