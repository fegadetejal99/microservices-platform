package com.platform.auth.controller;

import com.platform.auth.service.JwtService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * Exposes login, token inspection, and health endpoints.
 * In a real production system, this service would verify passwords against a
 * database or be replaced by an identity provider such as Keycloak.
 */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private static final Logger log = LoggerFactory.getLogger(AuthController.class);

    private final JwtService jwtService;
    private final String demoUsername;
    private final String demoPassword;
    private final String demoRole;

    public AuthController(
            JwtService jwtService,
            @Value("${auth.demo-user.username}") String demoUsername,
            @Value("${auth.demo-user.password}") String demoPassword,
            @Value("${auth.demo-user.role}") String demoRole) {
        this.jwtService = jwtService;
        this.demoUsername = demoUsername;
        this.demoPassword = demoPassword;
        this.demoRole = demoRole;
    }

    public record LoginRequest(String username, String password) {}

    @PostMapping("/login")
    public ResponseEntity<?> login(
            @RequestBody LoginRequest request,
            @RequestHeader(value = "X-Trace-Id", required = false) String traceId) {
        if (request == null
                || !demoUsername.equals(request.username())
                || !demoPassword.equals(request.password())) {
            log.warn("[traceId={}] Failed login attempt for user={}", traceId,
                    request != null ? request.username() : "null");
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Invalid username or password"));
        }

        String token = jwtService.createToken(demoUsername, demoRole);
        log.info("[traceId={}] Issued JWT for user={}", traceId, demoUsername);

        return ResponseEntity.ok(Map.of(
                "token", token,
                "tokenType", "Bearer",
                "expiresInSeconds", jwtService.getExpirationSeconds(),
                "user", Map.of(
                        "username", demoUsername,
                        "role", demoRole
                )
        ));
    }

    @GetMapping("/me")
    public ResponseEntity<?> me(@RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authHeader) {
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Missing Bearer token"));
        }
        try {
            String token = authHeader.substring("Bearer ".length()).trim();
            Map<String, Object> claims = jwtService.validateAndDecode(token);
            return ResponseEntity.ok(claims);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", e.getMessage()));
        }
    }

    @GetMapping("/health")
    public Map<String, String> health() {
        return Map.of("status", "ok", "service", "auth-service");
    }
}
