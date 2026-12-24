package com.dodem.gallery;

import static org.assertj.core.api.Assertions.assertThat;

import com.dodem.config.AppProperties;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.utility.DockerImageName;

/** Runs the S3 store against an S3-API server (Adobe S3Mock) in Docker. */
class S3FileStoreIT {
    static GenericContainer<?> minio = new GenericContainer<>(DockerImageName.parse("adobe/s3mock:latest"))
        .withEnv("COM_ADOBE_TESTING_S3MOCK_STORE_INITIAL_BUCKETS", "seed-bucket").withExposedPorts(9090)
        .waitingFor(Wait.forHttp("/").forPort(9090).forStatusCode(200));
    static S3FileStore store;

    @BeforeAll static void start() {
        minio.start();
        var s3 = new AppProperties.S3("it-bucket", "us-east-1", "http://" + minio.getHost() + ":" + minio.getMappedPort(9090), "testkey", "testsecret123", true);
        store = new S3FileStore(new AppProperties(null, null, new AppProperties.Storage("unused", "s3", s3), null, null));
        store.ensureBucket();
    }

    @AfterAll static void stop() { minio.stop(); }

    @Test void createsBucketThenRoundTripsAnObject() throws Exception {
        store.put("pic1.png", new byte[] {9, 8, 7, 6}, "image/png");
        var f = store.get("pic1.png").orElseThrow();
        assertThat(f.contentType()).isEqualTo("image/png");
        assertThat(f.length()).isEqualTo(4);
        assertThat(f.content().readAllBytes()).containsExactly(9, 8, 7, 6);
        f.content().close();
    }

    @Test void deleteRemovesTheObjectAndMissingKeysAreEmpty() throws Exception {
        store.put("gone.png", new byte[] {1, 2, 3}, "image/png");
        store.delete("gone.png");
        assertThat(store.get("gone.png")).isEmpty();
        assertThat(store.get("never-existed.png")).isEmpty();
    }

    @Test void unsafeNamesAreRejectedBeforeReachingTheBucket() {
        assertThat(store.get("../x")).isEmpty();
        assertThat(store.get("a/b.png")).isEmpty();
        store.delete("../x"); // no exception
    }
}
