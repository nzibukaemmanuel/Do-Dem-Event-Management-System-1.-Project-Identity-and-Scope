package com.dodem.notifications;

/** Outbound SMS port. Swap the implementation (Twilio, Africa's Talking...) by defining another bean. */
public interface SmsSender {
    void send(String phone, String message);
}
