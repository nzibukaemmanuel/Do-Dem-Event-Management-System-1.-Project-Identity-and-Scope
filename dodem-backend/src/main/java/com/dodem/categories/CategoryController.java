package com.dodem.categories;

import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class CategoryController {
    public record CategoryDto(Long id, String name, String slug) {}
    private final EventCategoryRepository repo;

    @GetMapping("/api/public/categories")
    public List<CategoryDto> list() {
        return repo.findAll().stream().map(c -> new CategoryDto(c.getId(), c.getName(), c.getSlug())).toList();
    }
}
