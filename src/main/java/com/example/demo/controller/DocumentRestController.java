package com.example.demo.controller;


import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PagedModel;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.example.demo.dto.DocumentResponseDto;
import com.example.demo.dto.DocumentUpdateDto;
import com.example.demo.entity.MyDocuments;
import com.example.demo.repository.MyDocumentsRepository;

import jakarta.persistence.EntityNotFoundException;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/documents")
public class DocumentRestController {

    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of("id", "fileName", "fileType", "fileSize", "uploadedAt");
    private final MyDocumentsRepository repository;

    public DocumentRestController(MyDocumentsRepository repository) {
        this.repository = repository;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public PagedModel<DocumentResponseDto> getDocuments(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "5") int size,
            @RequestParam(defaultValue = "id") String sortBy,
            @RequestParam(defaultValue = "desc") String sortDir,
            @RequestParam(required = false) String fileName,
            @RequestParam(required = false) String fileType,
            @RequestParam(required = false) Long minSize,
            @RequestParam(required = false) Long maxSize
    ) {
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 100);
        String safeSortBy = ALLOWED_SORT_FIELDS.contains(sortBy) ? sortBy : "id";
        Sort sort = sortDir.equalsIgnoreCase("asc")
                ? Sort.by(safeSortBy).ascending()
                : Sort.by(safeSortBy).descending();

        Pageable pageable = PageRequest.of(safePage, safeSize, sort);
        Page<DocumentResponseDto> dtoPage = repository
                .searchDocuments(fileName, fileType, minSize, maxSize, pageable)
                .map(DocumentResponseDto::fromEntity);

        return new PagedModel<>(dtoPage);
    }

    @GetMapping("/{id}")
    @Transactional(readOnly = true)
    public ResponseEntity<DocumentResponseDto> getDocumentById(@PathVariable Long id) {
        MyDocuments doc = repository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Document not found with ID: " + id));
        return ResponseEntity.ok(DocumentResponseDto.fromEntity(doc));
    }

    @PostMapping(value = "/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional
    public ResponseEntity<List<DocumentResponseDto>> uploadDocuments(
            @RequestParam("files") MultipartFile[] files
    ) throws IOException {
        if (files == null || files.length == 0) {
            throw new IllegalArgumentException("At least one file must be selected for upload.");
        }

        List<DocumentResponseDto> savedDtos = new ArrayList<>();
        for (MultipartFile file : files) {
            if (file.isEmpty()) {
                throw new IllegalArgumentException("Empty files are not permitted: " + file.getOriginalFilename());
            }

            String originalName = StringUtils.hasText(file.getOriginalFilename())
                    ? StringUtils.cleanPath(file.getOriginalFilename())
                    : "unnamed_file";
            String contentType = StringUtils.hasText(file.getContentType())
                    ? file.getContentType()
                    : "application/octet-stream";

            MyDocuments doc = new MyDocuments();
            doc.setFileName(originalName);
            doc.setFileType(contentType);
            doc.setFileSize(file.getSize());
            doc.setData(file.getBytes());

            MyDocuments saved = repository.save(doc);
            savedDtos.add(DocumentResponseDto.fromEntity(saved));
        }

        return ResponseEntity.status(HttpStatus.CREATED).body(savedDtos);
    }

    @PutMapping("/{id}")
    @Transactional
    public ResponseEntity<DocumentResponseDto> updateDocument(
            @PathVariable Long id,
            @Valid @RequestBody DocumentUpdateDto updateDto
    ) {
        MyDocuments doc = repository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Document not found with ID: " + id));

        doc.setFileName(updateDto.getFileName().trim());
        doc.setFileType(updateDto.getFileType().trim());
        doc.setFileSize(updateDto.getFileSize());

        MyDocuments updated = repository.save(doc);
        return ResponseEntity.ok(DocumentResponseDto.fromEntity(updated));
    }

    @DeleteMapping("/{id}")
    @Transactional
    public ResponseEntity<Void> deleteDocument(@PathVariable Long id) {
        if (!repository.existsById(id)) {
            throw new EntityNotFoundException("Document not found with ID: " + id);
        }
        repository.deleteById(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}/download")
    @Transactional(readOnly = true)
    public ResponseEntity<byte[]> downloadDocument(
            @PathVariable Long id,
            @RequestParam(defaultValue = "false") boolean inline
    ) {
        MyDocuments doc = repository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Document not found with ID: " + id));

        MediaType mediaType;
        try {
            mediaType = MediaType.parseMediaType(doc.getFileType());
        } catch (Exception e) {
            mediaType = MediaType.APPLICATION_OCTET_STREAM;
        }

        ContentDisposition disposition = (inline ? ContentDisposition.inline() : ContentDisposition.attachment())
                .filename(doc.getFileName(), StandardCharsets.UTF_8)
                .build();

        return ResponseEntity.ok()
                .contentType(mediaType)
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                .contentLength(doc.getData().length)
                .body(doc.getData());
    }
}

