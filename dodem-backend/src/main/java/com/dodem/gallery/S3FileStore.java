package com.dodem.gallery;

import com.dodem.config.AppProperties;
import jakarta.annotation.PostConstruct;
import java.io.IOException;
import java.net.URI;
import java.util.Optional;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.DefaultCredentialsProvider;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.http.urlconnection.UrlConnectionHttpClient;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.model.*;

/**
 * Object storage in any S3-compatible service (AWS S3, MinIO, Cloudflare R2, ...). Files are served through the API,
 * so URLs stay stable and the bucket can stay private. Without explicit keys the standard AWS credential chain is used
 * (environment, instance role, ...).
 */
@Slf4j
@Component
@ConditionalOnProperty(name = "dodem.storage.type", havingValue = "s3")
public class S3FileStore implements FileStore {
    private final S3Client s3;
    private final String bucket;

    public S3FileStore(AppProperties props) {
        var c = props.storage().s3();
        this.bucket = c.bucket();
        var b = S3Client.builder().region(Region.of(c.region())).httpClientBuilder(UrlConnectionHttpClient.builder())
            .serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled(c.pathStyle()).build());
        if (c.endpoint() != null && !c.endpoint().isBlank()) b.endpointOverride(URI.create(c.endpoint()));
        if (c.accessKey() != null && !c.accessKey().isBlank())
            b.credentialsProvider(StaticCredentialsProvider.create(AwsBasicCredentials.create(c.accessKey(), c.secretKey())));
        else b.credentialsProvider(DefaultCredentialsProvider.builder().build());
        this.s3 = b.build();
    }

    /** Creates the bucket when it does not exist yet (convenient for MinIO and first deployments). */
    @PostConstruct
    void ensureBucket() {
        try { s3.headBucket(HeadBucketRequest.builder().bucket(bucket).build()); }
        catch (NoSuchBucketException e) { create(); }
        catch (S3Exception e) {
            if (e.statusCode() == 404) create();
            else throw e;
        }
    }

    private void create() {
        s3.createBucket(CreateBucketRequest.builder().bucket(bucket).build());
        log.info("Created S3 bucket {}", bucket);
    }

    @Override public void put(String name, byte[] bytes, String contentType) throws IOException {
        if (!FileStore.safeName(name)) throw new IllegalArgumentException("Invalid file name");
        try {
            s3.putObject(PutObjectRequest.builder().bucket(bucket).key(name).contentType(contentType).build(), RequestBody.fromBytes(bytes));
        } catch (RuntimeException e) { throw new IOException("Could not upload to object storage", e); }
    }

    @Override public Optional<StoredFile> get(String name) {
        if (!FileStore.safeName(name)) return Optional.empty();
        try {
            var in = s3.getObject(GetObjectRequest.builder().bucket(bucket).key(name).build());
            var r = in.response();
            return Optional.of(new StoredFile(in, r.contentLength(), r.contentType() == null ? "application/octet-stream" : r.contentType()));
        } catch (NoSuchKeyException e) { return Optional.empty(); }
        catch (S3Exception e) { if (e.statusCode() == 404) return Optional.empty(); throw e; }
    }

    @Override public void delete(String name) {
        if (!FileStore.safeName(name)) return;
        try { s3.deleteObject(DeleteObjectRequest.builder().bucket(bucket).key(name).build()); }
        catch (RuntimeException e) { log.warn("Could not delete {} from object storage: {}", name, e.getMessage()); }
    }

}
