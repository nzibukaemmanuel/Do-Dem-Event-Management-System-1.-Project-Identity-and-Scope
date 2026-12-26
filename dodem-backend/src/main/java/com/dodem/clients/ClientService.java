package com.dodem.clients;

import com.dodem.clients.ClientDtos.*;
import com.dodem.common.ApiException;
import com.dodem.common.AuditService;
import com.dodem.common.TemporaryPassword;
import com.dodem.events.EventRepository;
import com.dodem.events.EventService;
import com.dodem.security.AuthUser;
import com.dodem.users.Role;
import com.dodem.users.User;
import com.dodem.users.UserRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional
public class ClientService {
    private final ClientRepository clients;
    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final AuditService audit;
    private final JdbcTemplate jdbc;
    private final EventRepository events;
    private final EventService eventService;

    @Transactional(readOnly = true)
    public List<ClientDto> list() {
        return users.findAll().stream().filter(u -> u.getRole() == Role.ORGANIZER)
            .map(u -> dto(u, clients.findByUserId(u.getId()).orElse(null)))
            .sorted((a, b) -> a.companyName().compareToIgnoreCase(b.companyName())).toList();
    }

    @Transactional(readOnly = true)
    public ClientDto get(Long userId) {
        User u = organizer(userId);
        return dto(u, clients.findByUserId(userId).orElse(null));
    }

    @Transactional(readOnly = true)
    public List<ClientEventDto> events(AuthUser admin, Long userId) {
        organizer(userId);
        return events.findByOrganizerIdOrderByStartAtDesc(userId).stream()
            .map(e -> new ClientEventDto(e.getId(), e.getTitle(), e.lifecycle(), e.getStartAt(), e.getEndAt(), e.getTimezone(),
                e.getLocation(), eventService.staff(e.getId(), admin), eventService.activities(e.getId(), admin)))
            .toList();
    }

    public CreatedClient create(AuthUser admin, CreateClientRequest r) {
        String email = r.email().trim().toLowerCase();
        if (users.existsByEmailIgnoreCase(email)) throw ApiException.conflict("An account with this email already exists");
        String password = TemporaryPassword.generate();
        User u = new User();
        u.setEmail(email); u.setFullName(r.contactName().trim()); u.setPhone(blank(r.phone()));
        u.setPasswordHash(encoder.encode(password)); u.setRole(Role.ORGANIZER);
        u = users.save(u);
        Client c = new Client();
        c.setUserId(u.getId()); c.setCreatedBy(admin.id()); c.setContactEmail(email);
        apply(c, r.companyName(), r.website(), r.country(), r.address(), r.notes());
        clients.save(c);
        audit.log(admin.id(), "CLIENT_CREATED", "User", u.getId(), c.getCompanyName());
        return new CreatedClient(dto(u, c), password);
    }

    public ClientDto update(AuthUser admin, Long userId, UpdateClientRequest r) {
        User u = organizer(userId);
        u.setFullName(r.contactName().trim()); u.setPhone(blank(r.phone()));
        Client c = clients.findByUserId(userId).orElseGet(() -> {
            Client n = new Client(); n.setUserId(userId); n.setCreatedBy(admin.id()); n.setContactEmail(u.getEmail()); return n;
        });
        apply(c, r.companyName(), r.website(), r.country(), r.address(), r.notes());
        clients.save(c);
        audit.log(admin.id(), "CLIENT_UPDATED", "User", userId, c.getCompanyName());
        return dto(u, c);
    }

    public ClientDto setEnabled(AuthUser actor, Long userId, boolean enabled) {
        User u = organizer(userId);
        u.setEnabled(enabled);
        audit.log(actor.id(), enabled ? "USER_ENABLED" : "USER_DISABLED", "User", userId, null);
        return dto(u, clients.findByUserId(userId).orElse(null));
    }

    private User organizer(Long userId) {
        User u = users.findById(userId).orElseThrow(() -> ApiException.notFound("Client"));
        if (u.getRole() != Role.ORGANIZER) throw ApiException.notFound("Client");
        return u;
    }

    private static void apply(Client c, String company, String website, String country, String address, String notes) {
        c.setCompanyName(company.trim()); c.setWebsite(blank(website)); c.setCountry(blank(country));
        c.setAddress(blank(address)); c.setNotes(blank(notes));
    }

    private static String blank(String s) { return s == null || s.isBlank() ? null : s.trim(); }

    /** Numbers come straight from the database: events, tickets that exist, and confirmed paid bookings at their frozen rate. */
    private ClientDto dto(User u, Client c) {
        Long id = u.getId();
        long events = count("select count(*) from events where organizer_id = ?", id);
        long upcoming = count("select count(*) from events where organizer_id = ? and status = 'PUBLISHED' and start_at > now()", id);
        long tickets = count("select count(*) from tickets t join events e on e.id = t.event_id where e.organizer_id = ? and t.status <> 'CANCELLED'", id);
        BigDecimal revenue = jdbc.queryForObject(
            "select coalesce(sum(b.total_amount * b.exchange_rate), 0) from bookings b join events e on e.id = b.event_id "
          + "where e.organizer_id = ? and b.status = 'CONFIRMED' and b.payment_status = 'SUCCESSFUL'", BigDecimal.class, id);
        return new ClientDto(id, c == null ? null : c.getId(), c == null ? u.getFullName() : c.getCompanyName(), u.getFullName(),
            u.getEmail(), u.getPhone(), c == null ? null : c.getWebsite(), c == null ? null : c.getCountry(),
            c == null ? null : c.getAddress(), c == null ? null : c.getNotes(), u.isEnabled(),
            c == null ? u.getCreatedAt() : c.getCreatedAt(), events, upcoming, tickets,
            revenue == null ? BigDecimal.ZERO : revenue.setScale(2, RoundingMode.HALF_UP));
    }

    private long count(String sql, Object... args) {
        Long n = jdbc.queryForObject(sql, Long.class, args);
        return n == null ? 0 : n;
    }
}
