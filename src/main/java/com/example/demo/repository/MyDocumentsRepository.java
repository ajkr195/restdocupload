package com.example.demo.repository;


import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import com.example.demo.entity.MyDocuments;

@Repository
public interface MyDocumentsRepository extends JpaRepository<MyDocuments, Long> {

    @Query("""
        SELECT d FROM MyDocuments d
        WHERE (:fileName IS NULL OR :fileName = '' OR LOWER(d.fileName) LIKE LOWER(CONCAT('%', :fileName, '%')))
          AND (:fileType IS NULL OR :fileType = '' OR LOWER(d.fileType) LIKE LOWER(CONCAT('%', :fileType, '%')))
          AND (:minSize IS NULL OR d.fileSize >= :minSize)
          AND (:maxSize IS NULL OR d.fileSize <= :maxSize)
    """)
    Page<MyDocuments> searchDocuments(
            @Param("fileName") String fileName,
            @Param("fileType") String fileType,
            @Param("minSize") Long minSize,
            @Param("maxSize") Long maxSize,
            Pageable pageable
    );
}

