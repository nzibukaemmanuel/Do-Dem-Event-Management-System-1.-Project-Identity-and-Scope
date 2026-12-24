package com.dodem;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Import;

/** Public alias so tests in sub-packages can import the package-private Testcontainers setup. */
@TestConfiguration(proxyBeanMethods = false)
@Import(TestcontainersConfiguration.class)
public class TestcontainersConfigurationHolder {}
