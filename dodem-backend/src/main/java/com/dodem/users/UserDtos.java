package com.dodem.users;

import jakarta.validation.constraints.*;

public final class UserDtos {
    private UserDtos() {}

    private static final String STRONG_PASSWORD = "(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[^A-Za-z0-9]).*";

    public record UserDto(Long id, String email, String fullName, String phone, String avatarUrl, Role role, boolean enabled,
                          boolean mustChangePassword) {
        public static UserDto of(User u) {
            return new UserDto(u.getId(), u.getEmail(), u.getFullName(), u.getPhone(), u.getAvatarUrl(), u.getRole(), u.isEnabled(), u.isMustChangePassword());
        }
    }
    public record UpdateProfileRequest(@NotBlank @Size(max = 150) String fullName, @Size(max = 30) String phone) {}
    public record ChangePasswordRequest(@NotBlank String currentPassword,
                                        @NotBlank @Size(min = 8, max = 72) String newPassword) {}
    public record CreateStaffRequest(@NotBlank @Size(max = 150) String fullName,
                                     @NotBlank @Email @Size(max = 255) String email,
                                     @Size(max = 30) String phone,
                                     @NotNull Role role,
                                     @Size(min = 12, max = 72) @Pattern(regexp = STRONG_PASSWORD,
                                         message = "needs an upper case letter, a lower case letter, a number and a symbol")
                                     String password) {}   // temporary; generated when left out
    /** Returned once on creation: the temporary password is stored only hashed and never shown again. */
    public record CreatedStaff(UserDto user, String temporaryPassword) {}
    public record SetRoleRequest(@NotNull Role role) {}
    public record SetEnabledRequest(boolean enabled) {}
}
