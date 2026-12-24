package com.dodem.gallery;

import java.io.IOException;
import java.io.InputStream;
import java.util.Optional;

/** Where uploaded files live. Names are random and never contain path separators. */
public interface FileStore {
    record StoredFile(InputStream content, long length, String contentType) {}

    void put(String name, byte[] bytes, String contentType) throws IOException;

    Optional<StoredFile> get(String name);

    void delete(String name);

    /** Rejects anything that could escape the store (path separators, dot segments). */
    static boolean safeName(String name) {
        return name != null && !name.isBlank() && name.length() <= 100 && name.matches("[A-Za-z0-9][A-Za-z0-9._-]*") && !name.contains("..");
    }
}
