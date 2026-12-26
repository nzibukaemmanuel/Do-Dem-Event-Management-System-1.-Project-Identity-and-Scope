package com.dodem.users;

import com.dodem.common.ApiException;
import com.dodem.common.AuditService;
import com.dodem.common.TemporaryPassword;
import com.dodem.security.AuthUser;
import com.dodem.users.UserDtos.*;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional
public class UserService {
    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final AuditService audit;

    @Transactional(readOnly = true)
    public User get(Long id) { return users.findById(id).orElseThrow(() -> ApiException.notFound("User")); }

    @Transactional(readOnly = true)
    public UserDto me(AuthUser a) { return UserDto.of(get(a.id())); }

    public UserDto updateProfile(AuthUser a, UpdateProfileRequest r) {
        User u = get(a.id());
        u.setFullName(r.fullName().trim());
        u.setPhone(r.phone());
        return UserDto.of(u);
    }

    public void changePassword(AuthUser a, ChangePasswordRequest r) {
        User u = get(a.id());
        if (!encoder.matches(r.currentPassword(), u.getPasswordHash())) throw ApiException.badRequest("Current password is incorrect");
        if (r.newPassword().equals(r.currentPassword())) throw ApiException.badRequest("Choose a password different from the current one");
        u.setPasswordHash(encoder.encode(r.newPassword()));
        u.setMustChangePassword(false);
        audit.log(a.id(), "PASSWORD_CHANGED", "User", u.getId(), null);
    }

    @Transactional(readOnly = true)
    public List<UserDto> team() {
        return users.findAll().stream().filter(u -> u.getRole().isTeam()).map(UserDto::of).toList();
    }

    public CreatedStaff createStaff(AuthUser admin, CreateStaffRequest r) {
        requireTeamRole(r.role());
        String email = r.email().trim().toLowerCase();
        if (users.existsByEmailIgnoreCase(email)) throw ApiException.conflict("An account with this email already exists");
        String password = r.password() == null ? TemporaryPassword.generate() : r.password();
        User u = new User();
        u.setEmail(email);
        u.setFullName(r.fullName().trim());
        u.setPhone(r.phone() == null || r.phone().isBlank() ? null : r.phone().trim());
        u.setPasswordHash(encoder.encode(password));
        u.setRole(r.role());
        u.setMustChangePassword(true);
        users.save(u);
        audit.log(admin.id(), "STAFF_CREATED", "User", u.getId(), r.role().name());
        return new CreatedStaff(UserDto.of(u), password);
    }

    public UserDto setRole(AuthUser admin, Long id, Role role) {
        requireTeamRole(role);
        if (admin.id().equals(id)) throw ApiException.badRequest("You cannot change your own role");
        User u = get(id);
        if (!u.getRole().isTeam()) throw ApiException.badRequest("Client accounts cannot be given a team position");
        u.setRole(role);
        audit.log(admin.id(), "USER_ROLE_CHANGED", "User", id, role.name());
        return UserDto.of(u);
    }

    public UserDto setEnabled(AuthUser admin, Long id, boolean enabled) {
        if (admin.id().equals(id) && !enabled) throw ApiException.badRequest("You cannot disable your own account");
        User u = get(id);
        u.setEnabled(enabled);
        audit.log(admin.id(), enabled ? "USER_ENABLED" : "USER_DISABLED", "User", id, null);
        return UserDto.of(u);
    }

    private static void requireTeamRole(Role role) {
        if (!role.isTeam()) throw ApiException.badRequest("Choose a team position, not a client account type");
    }
}
