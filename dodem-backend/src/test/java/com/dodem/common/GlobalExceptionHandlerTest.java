package com.dodem.common;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

class GlobalExceptionHandlerTest {
    @RestController
    @RequestMapping("/t")
    static class Dummy {
        @PostMapping(value = "/json", consumes = "application/json", produces = "application/json") String json(@org.springframework.web.bind.annotation.RequestBody String b) { return "\"ok\""; }
        @org.springframework.web.bind.annotation.GetMapping("/boom") String boom() { throw new IllegalStateException("secret internals"); }
        @org.springframework.web.bind.annotation.GetMapping("/teapot") String api() { throw ApiException.notFound("Thing"); }
    }

    MockMvc mvc;

    @BeforeEach void setup() {
        mvc = MockMvcBuilders.standaloneSetup(new Dummy()).setControllerAdvice(new GlobalExceptionHandler()).build();
    }

    @Test void wrongMethodIs405NotAServerError() throws Exception {
        mvc.perform(get("/t/json")).andExpect(status().isMethodNotAllowed()).andExpect(jsonPath("$.status").value(405));
    }

    @Test void wrongContentTypeIs415() throws Exception {
        mvc.perform(post("/t/json").contentType(MediaType.TEXT_PLAIN).content("x")).andExpect(status().isUnsupportedMediaType());
    }

    @Test void unacceptableRepresentationIs406() throws Exception {
        mvc.perform(post("/t/json").contentType(MediaType.APPLICATION_JSON).accept(MediaType.APPLICATION_XML).content("{}"))
            .andExpect(status().isNotAcceptable());
    }

    @Test void unknownErrorsStayGenericAndDoNotLeakDetails() throws Exception {
        mvc.perform(get("/t/boom")).andExpect(status().isInternalServerError())
            .andExpect(jsonPath("$.message").value("Unexpected server error"));
    }

    @Test void apiExceptionsKeepTheirStatus() throws Exception {
        mvc.perform(get("/t/teapot")).andExpect(status().isNotFound());
    }
}
