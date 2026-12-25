package com.dodem.clients;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.dodem.auth.AuthDtos.LoginRequest;
import com.dodem.auth.AuthService;
import com.dodem.clients.ClientDtos.*;
import com.dodem.common.ApiException;
import com.dodem.security.AuthUser;
import com.dodem.users.Role;
import java.math.BigDecimal;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;

@SpringBootTest
@Import(com.dodem.TestcontainersConfigurationHolder.class)
class ClientServiceIT {
    @Autowired ClientService service;
    @Autowired AuthService auth;
    @Autowired JdbcTemplate jdbc;

    private AuthUser admin() {
        var ids = jdbc.queryForList("select id from users where role_id = 1 limit 1", Long.class);
        Long id = ids.isEmpty() ? null : ids.get(0);
        if (id == null) {
            id = jdbc.queryForObject("insert into users (email, password_hash, full_name, role_id) values (?, 'x', 'Admin', 1) returning id",
                Long.class, "adm-" + UUID.randomUUID() + "@t.test");
        }
        return new AuthUser(id, "admin@t.test", Role.ADMIN);
    }

    private CreateClientRequest request(String email) {
        return new CreateClientRequest("Acme Events Ltd", "Ama Mensah", email, "+233200000000", "https://acme.test", "Ghana", "Accra", "VIP client");
    }

    @Test
    void creatingAClientMakesAnOrganizerWhoCanSignInWithTheTemporaryPassword() {
        String email = "client" + UUID.randomUUID() + "@t.test";
        CreatedClient created = service.create(admin(), request(email));
        assertThat(created.temporaryPassword()).hasSizeGreaterThanOrEqualTo(12);
        assertThat(created.client().companyName()).isEqualTo("Acme Events Ltd");
        assertThat(created.client().events()).isZero();
        assertThat(created.client().revenue()).isEqualByComparingTo(BigDecimal.ZERO);

        var login = auth.login(new LoginRequest(email, created.temporaryPassword()));
        assertThat(login.user().role()).isEqualTo(Role.ORGANIZER);
        assertThat(service.list()).extracting(ClientDto::email).contains(email);
        String stored = jdbc.queryForObject("select password_hash from users where email = ?", String.class, email);
        assertThat(stored).doesNotContain(created.temporaryPassword());
    }

    @Test
    void duplicateEmailIsRejected() {
        String email = "dup" + UUID.randomUUID() + "@t.test";
        service.create(admin(), request(email));
        assertThatThrownBy(() -> service.create(admin(), request(email.toUpperCase()))).isInstanceOf(ApiException.class);
    }

    @Test
    void updatingChangesTheProfileAndOnlyOrganizersAreClients() {
        String email = "upd" + UUID.randomUUID() + "@t.test";
        CreatedClient created = service.create(admin(), request(email));
        ClientDto updated = service.update(admin(), created.client().userId(),
            new UpdateClientRequest("Acme Global", "Ama Mensah-Owusu", null, null, "Kenya", null, null));
        assertThat(updated.companyName()).isEqualTo("Acme Global");
        assertThat(updated.contactName()).isEqualTo("Ama Mensah-Owusu");
        assertThat(updated.country()).isEqualTo("Kenya");
        assertThat(updated.phone()).isNull();

        Long adminId = admin().id();
        assertThatThrownBy(() -> service.get(adminId)).isInstanceOf(ApiException.class);
    }
}
