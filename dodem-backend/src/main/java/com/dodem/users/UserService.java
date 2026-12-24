package com.dodem.users;

import com.dodem.common.ApiException;
import com.dodem.common.AuditService;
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
        u.setPasswordHash(encoder.encode(r.newPassword()));
        audit.log(a.id(), "PASSWORD_CHANGED", "User", u.getId(), null);
    }

    @Transactional(readOnly = true)
    public List<UserDto> all() { return users.findAll().stream().map(UserDto::of).toList(); }

    public UserDto setRole(AuthUser admin, Long id, Role role) {
        User u = get(id);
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
}
