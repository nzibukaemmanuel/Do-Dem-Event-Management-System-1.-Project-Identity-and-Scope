package com.dodem.gallery;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "event_images")
@Getter @Setter
public class GalleryImage {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(name = "event_id", nullable = false) private Long eventId;
    @Column(nullable = false) private String url;
    private String album;
    private String caption;
    @Column(name = "created_at", updatable = false) private Instant createdAt = Instant.now();
}
