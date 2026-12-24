package com.dodem.users;

import jakarta.validation.constraints.*;

public final class UserDtos {
    private UserDtos() {}

    public record UserDto(Long id, String email, String fullName, String phone, String avatarUrl, Role role, boolean enabled) {
        public static UserDto of(User u) {
            return new UserDto(u.getId(), u.getEmail(), u.getFullName(), u.getPhone(), u.getAvatarUrl(), u.getRole(), u.isEnabled());
        }
    }
    public record UpdateProfileRequest(@NotBlank @Size(max = 150) String fullName, @Size(max = 30) String phone) {}
    public record ChangePasswordRequest(@NotBlank String currentPassword,
                                        @NotBlank @Size(min = 8, max = 72) String newPassword) {}
    public record SetRoleRequest(@NotNull Role role) {}
    public record SetEnabledRequest(boolean enabled) {}
}
