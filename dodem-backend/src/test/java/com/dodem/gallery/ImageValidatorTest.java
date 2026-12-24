package com.dodem.gallery;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.dodem.common.ApiException;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;

class ImageValidatorTest {
    static byte[] image(String format) throws Exception {
        var out = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(8, 8, BufferedImage.TYPE_INT_RGB), format, out);
        return out.toByteArray();
    }

    @Test void acceptsRealPngAndJpeg() throws Exception {
        assertThat(ImageValidator.validate(image("png"), "image/png").extension()).isEqualTo("png");
        assertThat(ImageValidator.validate(image("jpg"), "image/jpeg").extension()).isEqualTo("jpg");
    }

    @Test void rejectsDisallowedTypes() {
        assertThatThrownBy(() -> ImageValidator.validate(new byte[64], "image/svg+xml")).isInstanceOf(ApiException.class).hasMessageContaining("Only JPEG");
        assertThatThrownBy(() -> ImageValidator.validate(new byte[64], "text/html")).isInstanceOf(ApiException.class);
    }

    @Test void rejectsContentThatDoesNotMatchTheDeclaredType() throws Exception {
        assertThatThrownBy(() -> ImageValidator.validate(image("png"), "image/jpeg")).hasMessageContaining("does not match");
        assertThatThrownBy(() -> ImageValidator.validate("<script>alert(1)</script>".getBytes(), "image/png")).isInstanceOf(ApiException.class);
    }

    @Test void rejectsTruncatedImagesWithValidMagicBytes() throws Exception {
        byte[] png = image("png");
        byte[] cut = java.util.Arrays.copyOf(png, 20);
        assertThatThrownBy(() -> ImageValidator.validate(cut, "image/png")).isInstanceOf(ApiException.class);
    }

    @Test void rejectsEmptyAndOversizedFiles() {
        assertThatThrownBy(() -> ImageValidator.validate(new byte[0], "image/png")).hasMessageContaining("No file");
        assertThatThrownBy(() -> ImageValidator.validate(new byte[(int) ImageValidator.MAX_BYTES + 1], "image/png")).hasMessageContaining("5 MB");
    }
}
