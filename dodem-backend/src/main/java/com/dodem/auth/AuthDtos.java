package com.dodem.auth;

import com.dodem.users.Role;
import com.dodem.users.UserDtos.UserDto;
import jakarta.validation.constraints.*;

public final class AuthDtos {
    private AuthDtos() {}

    public record RegisterRequest(@NotBlank @Size(max = 150) String fullName,
                                  @NotBlank @Email @Size(max = 255) String email,
                                  @NotBlank @Size(min = 8, max = 72) String password,
                                  @Size(max = 30) String phone,
                                  Role role) {}
    public record LoginRequest(@NotBlank @Email String email, @NotBlank String password) {}
    public record RefreshRequest(@NotBlank String refreshToken) {}
    public record AuthResponse(String accessToken, String refreshToken, long expiresIn, UserDto user) {}
}
