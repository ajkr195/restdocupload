package com.example.demo.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;

public class DocumentUpdateDto {

	@NotBlank(message = "File name is mandatory and cannot be blank")
	private String fileName;

	@NotBlank(message = "File type is mandatory and cannot be blank")
	private String fileType;

	@NotNull(message = "File size is mandatory")
	@PositiveOrZero(message = "File size must be a valid non-negative number")
	private Long fileSize;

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
}
