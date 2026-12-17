package com.test.gateway.filter;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Simple fixed-window per-IP rate limiter for API routes.
 * Demonstrates protecting downstream services from traffic bursts at the gateway.
 * (In multi-instance production deployments, store these counters in Redis.)
 */
@Component
public class RateLimitGlobalFilter implements GlobalFilter, Ordered {

    private final boolean enabled;
    private final int maxRequests;
    private final long windowSeconds;
    private final ConcurrentHashMap<String, WindowCounter> counters = new ConcurrentHashMap<>();

    private static class WindowCounter {
        final long windowStartEpoch;
        final AtomicInteger count = new AtomicInteger(0);

        WindowCounter(long windowStartEpoch) {
            this.windowStartEpoch = windowStartEpoch;
        }
    }

    public RateLimitGlobalFilter(
            @Value("${gateway.rate-limit.enabled:true}") boolean enabled,
            @Value("${gateway.rate-limit.max-requests:60}") int maxRequests,
            @Value("${gateway.rate-limit.window-seconds:60}") long windowSeconds) {
        this.enabled = enabled;
        this.maxRequests = maxRequests;
        this.windowSeconds = windowSeconds;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        if (!enabled) {
            return chain.filter(exchange);
        }

        String path = exchange.getRequest().getURI().getPath();
        if (!path.startsWith("/api/")) {
            return chain.filter(exchange);
        }

        String clientKey = resolveClientIp(exchange);
        long now = Instant.now().getEpochSecond();
        WindowCounter window = counters.compute(clientKey, (key, existing) -> {
            if (existing == null || now - existing.windowStartEpoch >= windowSeconds) {
                return new WindowCounter(now);
            }
            return existing;
        });

        int current = window.count.incrementAndGet();
        int remaining = Math.max(0, maxRequests - current);
        exchange.getResponse().getHeaders().set("X-RateLimit-Limit", String.valueOf(maxRequests));
        exchange.getResponse().getHeaders().set("X-RateLimit-Remaining", String.valueOf(remaining));

        if (current > maxRequests) {
            exchange.getResponse().setStatusCode(HttpStatus.TOO_MANY_REQUESTS);
            exchange.getResponse().getHeaders().setContentType(MediaType.APPLICATION_JSON);
            String body = "{\"error\":\"Rate limit exceeded\",\"limit\":" + maxRequests
                    + ",\"windowSeconds\":" + windowSeconds + "}";
            DataBuffer buffer = exchange.getResponse().bufferFactory()
                    .wrap(body.getBytes(StandardCharsets.UTF_8));
            return exchange.getResponse().writeWith(Mono.just(buffer));
        }

        return chain.filter(exchange);
    }

    private String resolveClientIp(ServerWebExchange exchange) {
        String forwarded = exchange.getRequest().getHeaders().getFirst("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        InetSocketAddress addr = exchange.getRequest().getRemoteAddress();
        return addr != null ? addr.getAddress().getHostAddress() : "unknown";
    }

    @Override
    public int getOrder() {
        return -200;
    }
}
