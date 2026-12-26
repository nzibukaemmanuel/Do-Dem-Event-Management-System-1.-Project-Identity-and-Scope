package com.dodem.clients;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.dodem.categories.EventCategoryRepository;
import com.dodem.common.ApiException;
import com.dodem.events.*;
import com.dodem.events.EventDtos.*;
import com.dodem.security.AuthUser;
import com.dodem.users.*;
import java.time.Duration;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

@SpringBootTest
@Import(com.dodem.TestcontainersConfigurationHolder.class)
class ClientTeamIT {
    @Autowired ClientService clients;
    @Autowired EventService eventService;
    @Autowired UserRepository users;
    @Autowired EventRepository events;
    @Autowired EventCategoryRepository categories;

    private AuthUser user(Role role) {
        User u = new User();
        u.setEmail(UUID.randomUUID() + "@t.test"); u.setFullName("Test " + role); u.setPasswordHash("x"); u.setRole(role);
        users.save(u);
        return new AuthUser(u.getId(), u.getEmail(), role);
    }

    private Event event(AuthUser organizer) {
        Instant start = Instant.now().plus(Duration.ofDays(10));
        Event e = new Event();
        e.setOrganizer(users.findById(organizer.id()).orElseThrow()); e.setCategory(categories.findAll().get(0)); e.setTitle("Team Event");
        e.setStartAt(start); e.setEndAt(start.plusSeconds(7200)); e.setCapacity(10);
        return events.save(e);
    }

    private static ActivityRequest activity(Set<Long> staffIds) {
        return new ActivityRequest("Doors", null, Instant.now().plus(Duration.ofDays(10)), null, staffIds);
    }

    @Test
    void organizerPutsTheirTeamOnActivitiesAndTheAdminSeesIt() {
        AuthUser organizer = user(Role.ORGANIZER), admin = user(Role.ADMIN), door = user(Role.STAFF);
        Event e = event(organizer);
        eventService.addStaff(e.getId(), organizer, new StaffRequest(door.email(), null, null));
        ActivityDto a = eventService.addActivity(e.getId(), organizer, activity(Set.of(door.id())));
        assertThat(a.team()).extracting(StaffDto::userId).containsExactly(door.id());

        var seen = clients.events(admin, organizer.id());
        assertThat(seen).hasSize(1);
        assertThat(seen.get(0).team()).extracting(StaffDto::userId).containsExactly(door.id());
        assertThat(seen.get(0).activities().get(0).team()).extracting(StaffDto::userId).containsExactly(door.id());

        eventService.removeStaff(e.getId(), door.id(), organizer);
        assertThat(eventService.activities(e.getId(), organizer).get(0).team()).isEmpty();
    }

    @Test
    void peopleOutsideTheEventTeamCannotBeAssigned() {
        AuthUser organizer = user(Role.ORGANIZER), outsider = user(Role.STAFF);
        Event e = event(organizer);
        assertThatThrownBy(() -> eventService.addActivity(e.getId(), organizer, activity(Set.of(outsider.id()))))
            .isInstanceOf(ApiException.class);
    }

    @Test
    void anOrganizerCannotTouchAnotherOrganizersEvent() {
        AuthUser owner = user(Role.ORGANIZER), other = user(Role.ORGANIZER);
        Event e = event(owner);
        assertThatThrownBy(() -> eventService.staff(e.getId(), other)).isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> eventService.addActivity(e.getId(), other, activity(null))).isInstanceOf(ApiException.class);
        assertThat(clients.events(user(Role.ADMIN), other.id())).isEmpty();
    }
}
