package com.tejalf.websocket.listener;

import com.tejalf.websocket.publisher.MessagePublisher;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.connection.Message;
import org.springframework.data.redis.connection.MessageListener;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;

/**
 * Bridges Redis Pub/Sub events (`task.status.changed`) to connected browsers
 * subscribed to the STOMP topic `/topic/tasks`.
 */
@Component
public class TaskStatusEventListener implements MessageListener {

    private static final Logger log = LoggerFactory.getLogger(TaskStatusEventListener.class);
    private static final String TASKS_TOPIC = "/topic/tasks";

    private final MessagePublisher messagePublisher;

    public TaskStatusEventListener(MessagePublisher messagePublisher) {
        this.messagePublisher = messagePublisher;
    }

    @Override
    public void onMessage(Message message, byte[] pattern) {
        String payload = new String(message.getBody(), StandardCharsets.UTF_8);
        log.info("Forwarding Redis task event to STOMP {}: {}", TASKS_TOPIC, payload);
        messagePublisher.publish(TASKS_TOPIC, payload);
    }
}
