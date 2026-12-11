package com.example.demo.entity;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import java.time.LocalDateTime;

@Entity
@Table(name = "my_documents")
public class MyDocuments {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@NotBlank(message = "File name is mandatory")
	@Column(nullable = false)
	private String fileName;

	@NotBlank(message = "File type is mandatory")
	@Column(nullable = false)
	private String fileType;

	@NotNull(message = "File size is mandatory")
	@PositiveOrZero(message = "File size must be zero or positive")
	@Column(nullable = false)
	private Long fileSize;

	@Lob
	@Basic(fetch = FetchType.LAZY)
	@NotNull(message = "File content is mandatory")
	@Column(nullable = false, length = 104857600)
	private byte[] data;

	@Column(nullable = false, updatable = false)
	private LocalDateTime uploadedAt;

	@PrePersist
	protected void onCreate() {
		this.uploadedAt = LocalDateTime.now();
	}

	public Long getId() {
		return id;
	}

	public void setId(Long id) {
		this.id = id;
	}

	public String getFileName() {
		return fileName;
	}

	public void setFileName(String fileName) {
		this.fileName = fileName;
	}

	public String getFileType() {
		return fileType;
	}

	public void setFileType(String fileType) {
		this.fileType = fileType;
	}

	public Long getFileSize() {
		return fileSize;
	}

	public void setFileSize(Long fileSize) {
		this.fileSize = fileSize;
	}

	public byte[] getData() {
		return data;
	}

	public void setData(byte[] data) {
		this.data = data;
	}

	public LocalDateTime getUploadedAt() {
		return uploadedAt;
	}

	public void setUploadedAt(LocalDateTime uploadedAt) {
		this.uploadedAt = uploadedAt;
	}
}
