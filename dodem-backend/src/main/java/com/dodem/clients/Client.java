package com.dodem.clients;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "clients")
@Getter @Setter
public class Client {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "user_id", nullable = false, unique = true) private Long userId;
    @Column(name = "company_name", nullable = false) private String companyName;
    @Column(name = "contact_email") private String contactEmail;
    private String website;
    private String country;
    private String address;
    private String notes;
    @Column(name = "created_at", updatable = false) private Instant createdAt = Instant.now();
    @Column(name = "updated_at") private Instant updatedAt = Instant.now();
    @Column(name = "created_by", updatable = false) private Long createdBy;

    @PreUpdate void touch() { updatedAt = Instant.now(); }
}
