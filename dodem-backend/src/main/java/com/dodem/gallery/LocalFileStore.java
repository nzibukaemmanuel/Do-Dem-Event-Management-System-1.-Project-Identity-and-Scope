package com.dodem.gallery;

import com.dodem.config.AppProperties;
import java.io.IOException;
import java.nio.file.*;
import java.util.Optional;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/** Default store: files on a local directory (mount a volume in production). */
@Component
@ConditionalOnProperty(name = "dodem.storage.type", havingValue = "local", matchIfMissing = true)
public class LocalFileStore implements FileStore {
    private final Path root;

    public LocalFileStore(AppProperties props) throws IOException {
        this.root = Paths.get(props.storage().uploadDir()).toAbsolutePath().normalize();
        Files.createDirectories(root);
    }

    @Override public void put(String name, byte[] bytes, String contentType) throws IOException {
        Files.write(resolve(name), bytes, StandardOpenOption.CREATE_NEW);
    }

    @Override public Optional<StoredFile> get(String name) {
        if (!FileStore.safeName(name)) return Optional.empty();
        Path p = resolve(name);
        if (!Files.isRegularFile(p)) return Optional.empty();
        try { return Optional.of(new StoredFile(Files.newInputStream(p), Files.size(p), contentTypeOf(name))); }
        catch (IOException e) { return Optional.empty(); }
    }

    @Override public void delete(String name) {
        if (!FileStore.safeName(name)) return;
        try { Files.deleteIfExists(resolve(name)); } catch (IOException ignored) { }
    }

    private Path resolve(String name) {
        if (!FileStore.safeName(name)) throw new IllegalArgumentException("Invalid file name");
        Path p = root.resolve(name).normalize();
        if (!p.startsWith(root)) throw new IllegalArgumentException("Invalid file name");
        return p;
    }

    static String contentTypeOf(String name) {
        String n = name.toLowerCase();
        if (n.endsWith(".png")) return "image/png";
        if (n.endsWith(".gif")) return "image/gif";
        if (n.endsWith(".webp")) return "image/webp";
        if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
        return "application/octet-stream";
    }
}
