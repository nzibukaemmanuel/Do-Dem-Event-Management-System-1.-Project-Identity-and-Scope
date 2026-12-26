package com.dodem.common;

import java.security.SecureRandom;

/** One-time password for accounts an admin creates on someone's behalf. */
public final class TemporaryPassword {
    private static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private TemporaryPassword() {}

    public static String generate() {
        String password;
        do {
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < 14; i++) sb.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
            password = sb.append("#7").toString();
        } while (!password.matches(".*[a-z].*") || !password.matches(".*[A-Z].*"));
        return password;
    }
}
