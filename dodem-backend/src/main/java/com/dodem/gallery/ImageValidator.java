package com.dodem.gallery;

import com.dodem.common.ApiException;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Map;
import javax.imageio.ImageIO;
import org.springframework.http.HttpStatus;

/** Validates uploaded images: size, declared type, magic bytes and (where the JDK can) a full decode. */
public final class ImageValidator {
    public static final long MAX_BYTES = 5L * 1024 * 1024;
    private static final Map<String, String> TYPES = Map.of("image/jpeg", "jpg", "image/png", "png", "image/gif", "gif", "image/webp", "webp");

    public record ValidImage(byte[] bytes, String extension, String contentType) {}

    private ImageValidator() {}

    public static ValidImage validate(byte[] bytes, String declaredType) {
        if (bytes == null || bytes.length == 0) throw ApiException.badRequest("No file uploaded");
        if (bytes.length > MAX_BYTES) throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "Images may be at most 5 MB");
        String ext = TYPES.get(declaredType);
        if (ext == null) throw ApiException.badRequest("Only JPEG, PNG, GIF or WebP images are allowed");
        if (!magicMatches(bytes, ext)) throw ApiException.badRequest("The file content does not match an image of that type");
        if (!ext.equals("webp")) { // decode to prove it is a real image
            try (InputStream in = new ByteArrayInputStream(bytes)) {
                if (ImageIO.read(in) == null) throw ApiException.badRequest("The file is not a valid image");
            } catch (IOException e) { throw ApiException.badRequest("The file is not a valid image"); }
        }
        return new ValidImage(bytes, ext, declaredType);
    }

    static boolean magicMatches(byte[] b, String ext) {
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
