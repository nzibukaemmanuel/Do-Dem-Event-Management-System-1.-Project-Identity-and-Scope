package com.dodem.gallery;

import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface GalleryImageRepository extends JpaRepository<GalleryImage, Long> {
    List<GalleryImage> findByEventIdOrderByIdDesc(Long eventId);
    List<GalleryImage> findByEventIdInOrderByIdDesc(Collection<Long> eventIds);
}
