package com.dodem.gallery;

import com.dodem.common.ApiException;
import java.io.IOException;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

/** Validates uploads and hands them to the configured {@link FileStore} (local disk or S3-compatible object storage). */
@Service
@RequiredArgsConstructor
public class StorageService {
    private static final String URL_PREFIX = "/api/files/";
    private final FileStore store;

    /** @return the stored file name */
    public String saveImage(MultipartFile file) {
        if (file == null || file.isEmpty()) throw ApiException.badRequest("No file uploaded");
        try {
            var img = ImageValidator.validate(file.getBytes(), file.getContentType());
            String name = UUID.randomUUID() + "." + img.extension();
            store.put(name, img.bytes(), img.contentType());
            return name;
        } catch (IOException e) { throw new IllegalStateException("Could not store file", e); }
    }

    public FileStore.StoredFile open(String name) {
        return store.get(name).orElseThrow(() -> ApiException.notFound("File"));
    }

    public void deleteByUrl(String url) {
        if (url == null || !url.startsWith(URL_PREFIX)) return;
        store.delete(url.substring(URL_PREFIX.length()));
    }
}
