package com.test.gateway.controller;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * Fallback endpoints invoked by Resilience4j circuit breakers when a downstream
 * service is unavailable or times out. Demonstrates fault isolation: one service
 * being down returns a clear 503 response while the rest of the platform keeps working.
 */
@RestController
@RequestMapping("/fallback")
public class FallbackController {

    @RequestMapping("/tasks")
    public ResponseEntity<Map<String, String>> tasksFallback() {
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(Map.of(
                "service", "task-service",
                "status", "unavailable",
                "message", "task-service is temporarily unavailable. Circuit breaker fallback triggered; other services remain online."
        ));
    }

    @RequestMapping("/auth")
    public ResponseEntity<Map<String, String>> authFallback() {
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(Map.of(
                "service", "auth-service",
                "status", "unavailable",
                "message", "auth-service is temporarily unavailable. Circuit breaker fallback triggered."
        ));
    }

    @RequestMapping("/websocket")
    public ResponseEntity<Map<String, String>> websocketFallback() {
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(Map.of(
                "service", "websocket-service",
                "status", "unavailable",
                "message", "websocket-service is temporarily unavailable. Circuit breaker fallback triggered."
        ));
    }
}
