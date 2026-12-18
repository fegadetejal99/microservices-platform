package com.tejalf.websocket.config;

import com.tejalf.websocket.listener.TaskStatusEventListener;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.listener.ChannelTopic;
import org.springframework.data.redis.listener.RedisMessageListenerContainer;

/**
 * Subscribes websocket-service to Redis Pub/Sub task status events.
 * Disable with REDIS_ENABLED=false when running standalone without Redis.
 */
@Configuration
@ConditionalOnProperty(name = "redis.enabled", havingValue = "true", matchIfMissing = false)
public class RedisTaskEventConfig {

    @Bean
    public ChannelTopic taskStatusTopic(
            @Value("${redis.task-status-channel:task.status.changed}") String channelName) {
        return new ChannelTopic(channelName);
    }

    @Bean
    public RedisMessageListenerContainer redisMessageListenerContainer(
            RedisConnectionFactory connectionFactory,
            TaskStatusEventListener listener,
            ChannelTopic taskStatusTopic) {
        RedisMessageListenerContainer container = new RedisMessageListenerContainer();
        container.setConnectionFactory(connectionFactory);
        container.addMessageListener(listener, taskStatusTopic);
        return container;
    }
}
