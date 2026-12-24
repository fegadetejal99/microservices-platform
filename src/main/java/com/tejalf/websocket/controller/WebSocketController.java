package com.tejalf.websocket.controller;


import com.tejalf.websocket.service.WebSocketService;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;


@RestController
@RequestMapping("/api/websocket")
@RequiredArgsConstructor
public class WebSocketController {

    @Autowired
    private WebSocketService webSocketService;

    @GetMapping
    public String sayHello() {
        return webSocketService.sayHello();
    }


    @GetMapping("/health")
    public String healthCheck() {
        return webSocketService.healthCheck();
    }


}
