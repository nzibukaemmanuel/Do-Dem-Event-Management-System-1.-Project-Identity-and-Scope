package com.dodem;

import org.springframework.boot.SpringApplication;

public class TestDodemBackendApplication {

	public static void main(String[] args) {
		SpringApplication.from(DodemBackendApplication::main).with(TestcontainersConfiguration.class).run(args);
	}

}
