package com.dodem.venues;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "venues")
@Getter @Setter
public class Venue {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(nullable = false) private String name;
    private String address;
    @Column(nullable = false) private String city;
    private String country;
    private Integer capacity;
    @Column(name = "created_by") private Long createdBy;
    @Column(name = "created_at", updatable = false) private Instant createdAt = Instant.now();
}
