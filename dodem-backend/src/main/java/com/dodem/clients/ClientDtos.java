package com.dodem.clients;

import com.dodem.events.EventDtos.ActivityDto;
import com.dodem.events.EventDtos.StaffDto;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public final class ClientDtos {
    private ClientDtos() {}

    /** A client (event owner) with the numbers the admin needs at a glance. Revenue is in the platform base currency. */
    public record ClientDto(Long userId, Long clientId, String companyName, String contactName, String email, String phone,
                            String website, String country, String address, String notes, boolean enabled, Instant since,
                            long events, long upcomingEvents, long ticketsSold, BigDecimal revenue) {}

    public record CreateClientRequest(@NotBlank @Size(max = 200) String companyName,
                                      @NotBlank @Size(max = 150) String contactName,
                                      @NotBlank @Email @Size(max = 255) String email,
                                      @Size(max = 30) String phone,
                                      @Size(max = 255) String website, @Size(max = 80) String country,
                                      @Size(max = 255) String address, @Size(max = 2000) String notes) {}

    public record UpdateClientRequest(@NotBlank @Size(max = 200) String companyName,
                                      @NotBlank @Size(max = 150) String contactName,
                                      @Size(max = 30) String phone,
                                      @Size(max = 255) String website, @Size(max = 80) String country,
                                      @Size(max = 255) String address, @Size(max = 2000) String notes) {}

    /** One of a client's events with the people working it. */
    public record ClientEventDto(Long id, String title, String lifecycle, Instant startAt, Instant endAt, String timezone,
                                 String location, List<StaffDto> team, List<ActivityDto> activities) {}

    /** Returned once on creation: the temporary password is stored only hashed and never shown again. */
    public record CreatedClient(ClientDto client, String temporaryPassword) {}
}
