package com.dodem.gallery;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.dodem.config.AppProperties;
import java.nio.file.Path;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class LocalFileStoreTest {
    @TempDir Path dir;
    LocalFileStore store;

    @BeforeEach void setup() throws Exception {
        store = new LocalFileStore(new AppProperties(null, null, new AppProperties.Storage(dir.toString(), "local", null), null, null));
    }

    @Test void roundTripsAndDeletes() throws Exception {
        store.put("a1.png", new byte[] {1, 2, 3}, "image/png");
        var f = store.get("a1.png").orElseThrow();
        assertThat(f.length()).isEqualTo(3);
        assertThat(f.contentType()).isEqualTo("image/png");
        assertThat(f.content().readAllBytes()).containsExactly(1, 2, 3);
        f.content().close();
        store.delete("a1.png");
        assertThat(store.get("a1.png")).isEmpty();
    }

    @Test void neverEscapesTheUploadDirectory() throws Exception {
        for (String bad : new String[] {"../secret.txt", "..\\secret.txt", "/etc/passwd", "a/b.png", ".hidden", "a..b/../c", "", " "}) {
            assertThat(store.get(bad)).as(bad).isEmpty();
            assertThatThrownBy(() -> store.put(bad, new byte[] {1}, "image/png")).isInstanceOf(IllegalArgumentException.class);
            store.delete(bad); // silently ignored
        }
    }

    @Test void refusesToOverwriteAnExistingFile() throws Exception {
        store.put("x.png", new byte[] {1}, "image/png");
        assertThatThrownBy(() -> store.put("x.png", new byte[] {2}, "image/png")).isInstanceOf(java.nio.file.FileAlreadyExistsException.class);
    }

    @Test void missingFilesAreEmpty() { assertThat(store.get("nope.png")).isEmpty(); }
}
