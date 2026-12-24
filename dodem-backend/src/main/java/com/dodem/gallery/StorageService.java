package com.dodem.gallery;

import com.dodem.common.ApiException;
import com.dodem.config.AppProperties;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.*;
import java.util.Map;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

/** Validated image storage on local disk (swap for S3/GCS behind the same methods). */
@Service
public class StorageService {
    private static final long MAX_BYTES = 5L * 1024 * 1024;
    private static final Map<String, String> TYPES = Map.of("image/jpeg", "jpg", "image/png", "png", "image/gif", "gif", "image/webp", "webp");
    private final Path root;

    public StorageService(AppProperties props) throws IOException {
        this.root = Paths.get(props.storage().uploadDir()).toAbsolutePath().normalize();
        Files.createDirectories(root);
    }

    /** @return the stored file name */
    public String saveImage(MultipartFile file) {
        if (file == null || file.isEmpty()) throw ApiException.badRequest("No file uploaded");
        if (file.getSize() > MAX_BYTES) throw new ApiException(org.springframework.http.HttpStatus.PAYLOAD_TOO_LARGE, "Images may be at most 5 MB");
        String ext = TYPES.get(file.getContentType());
        if (ext == null) throw ApiException.badRequest("Only JPEG, PNG, GIF or WebP images are allowed");
        try {
            byte[] bytes = file.getBytes();
            if (!magicMatches(bytes, ext)) throw ApiException.badRequest("The file content does not match an image of that type");
            if (!ext.equals("webp")) { // decode to prove it is a real image
                try (InputStream in = new java.io.ByteArrayInputStream(bytes)) {
                    if (ImageIO.read(in) == null) throw ApiException.badRequest("The file is not a valid image");
                }
            }
            String name = UUID.randomUUID() + "." + ext;
            Files.write(root.resolve(name), bytes, StandardOpenOption.CREATE_NEW);
            return name;
        } catch (IOException e) { throw new IllegalStateException("Could not store file", e); }
    }

    public Path resolve(String name) {
        Path p = root.resolve(name).normalize();
        if (!p.startsWith(root) || !Files.isRegularFile(p)) throw ApiException.notFound("File");
        return p;
    }

    public void deleteByUrl(String url) {
        if (url == null || !url.startsWith("/api/files/")) return;
        try { Files.deleteIfExists(root.resolve(url.substring("/api/files/".length())).normalize()); } catch (IOException ignored) { }
    }

    private static boolean magicMatches(byte[] b, String ext) {
        if (b.length < 12) return false;
        return switch (ext) {
            case "jpg" -> (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8;
            case "png" -> (b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G';
            case "gif" -> b[0] == 'G' && b[1] == 'I' && b[2] == 'F';
            case "webp" -> b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F' && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P';
            default -> false;
        };
    }
}
