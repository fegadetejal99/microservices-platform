package com.test.gateway.filter;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.util.UUID;

/**
 * Adds or propagates a correlation ID (X-Trace-Id) on every request and response
 * so a single user action can be traced across all microservices.
 */
@Component
public class TraceIdGlobalFilter implements GlobalFilter, Ordered {

    public static final String TRACE_HEADER = "X-Trace-Id";
    private static final Logger log = LoggerFactory.getLogger(TraceIdGlobalFilter.class);

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        String existing = exchange.getRequest().getHeaders().getFirst(TRACE_HEADER);
        String traceId = (existing != null && !existing.isBlank()) ? existing : UUID.randomUUID().toString();

        long startMs = System.currentTimeMillis();
        ServerHttpRequest mutatedRequest = exchange.getRequest().mutate()
                .header(TRACE_HEADER, traceId)
                .build();
        exchange.getResponse().getHeaders().set(TRACE_HEADER, traceId);

        String method = String.valueOf(mutatedRequest.getMethod());
        String path = mutatedRequest.getURI().getPath();

        return chain.filter(exchange.mutate().request(mutatedRequest).build())
                .doFinally(signal -> {
                    long durationMs = System.currentTimeMillis() - startMs;
                    var status = exchange.getResponse().getStatusCode();
                    log.info("[traceId={}] {} {} -> {} ({} ms)", traceId, method, path, status, durationMs);
                });
    }

    @Override
    public int getOrder() {
        return -300;
    }
}
