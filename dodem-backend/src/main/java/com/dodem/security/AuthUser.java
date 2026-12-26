package com.dodem.security;

import com.dodem.users.Role;

public record AuthUser(Long id, String email, Role role, boolean mustChangePassword) {
    public AuthUser(Long id, String email, Role role) { this(id, email, role, false); }
    public boolean isAdmin() { return role == Role.ADMIN; }
    public boolean seesAllEvents() { return role.seesAllEvents(); }
}
