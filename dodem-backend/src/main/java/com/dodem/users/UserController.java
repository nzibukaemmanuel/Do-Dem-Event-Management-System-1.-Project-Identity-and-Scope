package com.dodem.users;

import com.dodem.security.CurrentUser;
import com.dodem.users.UserDtos.*;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequiredArgsConstructor
public class UserController {
    private final UserService service;

    @GetMapping("/api/users/me")
    public UserDto me() { return service.me(CurrentUser.require()); }

    @PutMapping("/api/users/me")
    public UserDto update(@Valid @RequestBody UpdateProfileRequest r) { return service.updateProfile(CurrentUser.require(), r); }

    @PutMapping("/api/users/me/password")
    public ResponseEntity<Void> password(@Valid @RequestBody ChangePasswordRequest r) {
        service.changePassword(CurrentUser.require(), r);
        return ResponseEntity.noContent().build();
    }

    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping("/api/admin/users")
    public List<UserDto> team() { return service.team(); }

    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/api/admin/users")
    @ResponseStatus(HttpStatus.CREATED)
    public CreatedStaff create(@Valid @RequestBody CreateStaffRequest r) { return service.createStaff(CurrentUser.require(), r); }

    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/api/admin/users/{id}/role")
    public UserDto role(@PathVariable Long id, @Valid @RequestBody SetRoleRequest r) {
        return service.setRole(CurrentUser.require(), id, r.role());
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/api/admin/users/{id}/enabled")
    public UserDto enabled(@PathVariable Long id, @RequestBody SetEnabledRequest r) {
        return service.setEnabled(CurrentUser.require(), id, r.enabled());
    }
}
