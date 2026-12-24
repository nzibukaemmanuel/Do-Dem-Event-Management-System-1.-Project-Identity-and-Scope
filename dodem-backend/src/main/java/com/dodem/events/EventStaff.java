package com.dodem.events;

import jakarta.persistence.*;
import java.io.Serializable;
import lombok.*;

@Entity
@Table(name = "event_staff")
@IdClass(EventStaff.Key.class)
@Getter @Setter @NoArgsConstructor @AllArgsConstructor
public class EventStaff {
    @Id @Column(name = "event_id") private Long eventId;
    @Id @Column(name = "user_id") private Long userId;

    @Data @NoArgsConstructor @AllArgsConstructor
    public static class Key implements Serializable { private Long eventId; private Long userId; }
}
