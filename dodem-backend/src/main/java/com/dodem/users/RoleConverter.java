package com.dodem.users;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

@Converter(autoApply = false)
public class RoleConverter implements AttributeConverter<Role, Short> {
    @Override public Short convertToDatabaseColumn(Role r) { return r == null ? null : r.id(); }
    @Override public Role convertToEntityAttribute(Short id) { return id == null ? null : Role.fromId(id); }
}
