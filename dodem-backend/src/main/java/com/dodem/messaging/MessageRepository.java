package com.dodem.messaging;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface MessageRepository extends JpaRepository<Message, Long> {
    long countByRecipientIdAndReadFalse(Long recipientId);

    @Query("select m from Message m where m.recipientId = :uid and (:unread = false or m.read = false) "
        + "and (:q = '' or lower(m.subject) like concat('%', :q, '%') or lower(m.body) like concat('%', :q, '%')) order by m.id desc")
    Page<Message> search(@Param("uid") Long uid, @Param("q") String q, @Param("unread") boolean unread, Pageable p);
}
