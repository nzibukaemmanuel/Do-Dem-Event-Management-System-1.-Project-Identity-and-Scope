package com.dodem.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

class CorsOriginsTest {
    @Test void parsesAndNormalisesOrigins() {
        assertThat(CorsOrigins.parse("http://localhost:4200, https://app.dodem.com/ ,http://localhost:4200"))
            .containsExactly("http://localhost:4200", "https://app.dodem.com");
    }
    @Test void rejectsWildcards() {
        assertThatThrownBy(() -> CorsOrigins.parse("*")).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> CorsOrigins.parse("https://*.example.com")).isInstanceOf(IllegalStateException.class);
    }
    @Test void rejectsPathsAndBadSchemes() {
        assertThatThrownBy(() -> CorsOrigins.parse("https://a.com/app")).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> CorsOrigins.parse("ftp://a.com")).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> CorsOrigins.parse("not a url")).isInstanceOf(IllegalStateException.class);
    }
    @Test void rejectsEmpty() {
        assertThatThrownBy(() -> CorsOrigins.parse("  ")).isInstanceOf(IllegalStateException.class);
    }
}
