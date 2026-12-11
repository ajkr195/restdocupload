document.addEventListener('DOMContentLoaded', () => {
    // ==================== STATE MANAGEMENT & URL SYNC ====================
    const defaultState = {
        page: 0,
        size: 5,
        sortBy: 'id',
        sortDir: 'desc',
        fileName: '',
        fileType: '',
        minSize: '',
        maxSize: ''
    };

    function getStateFromUrl() {
        const params = new URLSearchParams(window.location.search);
        return {
            page: Math.max(parseInt(params.get('page'), 10) || 0, 0),
            size: Math.max(parseInt(params.get('size'), 10) || 5, 1),
            sortBy: params.get('sortBy') || 'id',
            sortDir: params.get('sortDir') === 'asc' ? 'asc' : 'desc',
            fileName: params.get('fileName') || '',
            fileType: params.get('fileType') || '',
            minSize: params.get('minSize') || '',
            maxSize: params.get('maxSize') || ''
        };
    }

    let state = getStateFromUrl();

    function pushStateToUrl() {
        const params = new URLSearchParams();
        params.set('page', state.page);
        params.set('size', state.size);
        params.set('sortBy', state.sortBy);
        params.set('sortDir', state.sortDir);

        if (state.fileName) params.set('fileName', state.fileName);
        if (state.fileType) params.set('fileType', state.fileType);
        if (state.minSize !== '') params.set('minSize', state.minSize);
        if (state.maxSize !== '') params.set('maxSize', state.maxSize);

        const newUrl = `${window.location.pathname}?${params.toString()}`;
        window.history.pushState({ ...state }, '', newUrl);
    }

    window.addEventListener('popstate', () => {
        state = getStateFromUrl();
        syncInputsWithState();
        fetchDocuments(false);
    });

    // ==================== THEME MANAGEMENT (LOCALSTORAGE) ====================
    const themeToggleBtn = document.getElementById('themeToggleBtn');
    const themeIcon = document.getElementById('themeIcon');
    const themeLabel = document.getElementById('themeLabel');

    function applyTheme(theme) {
        document.documentElement.setAttribute('data-bs-theme', theme);
        localStorage.setItem('docvault-theme', theme);
        if (theme === 'dark') {
            themeIcon.className = 'bi bi-sun-fill text-warning';
            themeLabel.textContent = 'Light Mode';
        } else {
            themeIcon.className = 'bi bi-moon-stars-fill';
            themeLabel.textContent = 'Dark Mode';
        }
    }

    // Initialize button visuals from stored theme
    applyTheme(localStorage.getItem('docvault-theme') || 'light');

    themeToggleBtn.addEventListener('click', () => {
        const current = document.documentElement.getAttribute('data-bs-theme');
        applyTheme(current === 'dark' ? 'light' : 'dark');
    });

    // ==================== FILE ICON & FORMATTING HELPERS ====================
    function getFileIconHtml(fileName = '', fileType = '') {
        const name = fileName.toLowerCase();
        const type = fileType.toLowerCase();

        // PDF
        if (type.includes('pdf') || name.endsWith('.pdf')) {
            return '<i class="bi bi-file-earmark-pdf-fill file-type-icon icon-pdf" title="PDF Document"></i>';
        }
        // MS Word
        if (type.includes('word') || type.includes('msword') || name.endsWith('.doc') || name.endsWith('.docx')) {
            return '<i class="bi bi-file-earmark-word-fill file-type-icon icon-word" title="Microsoft Word Document"></i>';
        }
        // MS Excel
        if (type.includes('excel') || type.includes('spreadsheet') || name.endsWith('.xls') || name.endsWith('.xlsx') || name.endsWith('.csv')) {
            return '<i class="bi bi-file-earmark-excel-fill file-type-icon icon-excel" title="Microsoft Excel Spreadsheet"></i>';
        }
        // MS PowerPoint
        if (type.includes('powerpoint') || type.includes('presentation') || name.endsWith('.ppt') || name.endsWith('.pptx')) {
            return '<i class="bi bi-file-earmark-ppt-fill file-type-icon icon-ppt" title="Microsoft PowerPoint Presentation"></i>';
        }
        // Images
        if (type.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg|bmp|ico)$/.test(name)) {
            return '<i class="bi bi-file-earmark-image-fill file-type-icon icon-image" title="Image File"></i>';
        }
        // Default Generic File
        return '<i class="bi bi-file-earmark-text-fill file-type-icon text-secondary" title="Document"></i>';
    }

    function formatBytes(bytes) {
        if (bytes === 0) return '0 Bytes';
        if (!bytes || bytes < 0) return 'N/A';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]} (${bytes.toLocaleString()} B)`;
    }

    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str ?? '';
        return div.innerHTML;
    }

    function showGlobalAlert(message, type = 'success', details = []) {
        const container = document.getElementById('globalAlertContainer');
        let listHtml = '';
        if (details.length > 0) {
            listHtml = `<ul class="mb-0 mt-1">${details.map(d => `<li>${escapeHtml(d)}</li>`).join('')}</ul>`;
        }
        container.innerHTML = `
            <div class="alert alert-${type} alert-dismissible fade show shadow-sm" role="alert">
                <strong>${escapeHtml(message)}</strong>
                ${listHtml}
                <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
            </div>
        `;
    }

    // ==================== MULTI-FILE UPLOAD WITH PROGRESS BAR ====================
    const uploadForm = document.getElementById('uploadForm');
    const fileInput = document.getElementById('fileInput');
    const fileInputError = document.getElementById('fileInputError');
    const selectedFilesList = document.getElementById('selectedFilesList');
    const uploadProgressWrapper = document.getElementById('uploadProgressWrapper');
    const uploadProgressBar = document.getElementById('uploadProgressBar');
    const uploadProgressPercent = document.getElementById('uploadProgressPercent');
    const uploadProgressStatus = document.getElementById('uploadProgressStatus');
    const uploadSubmitBtn = document.getElementById('uploadSubmitBtn');
    const clearUploadBtn = document.getElementById('clearUploadBtn');

    fileInput.addEventListener('change', () => {
        fileInput.classList.remove('is-invalid');
        fileInputError.textContent = '';

        const files = Array.from(fileInput.files);
        if (files.length === 0) {
            selectedFilesList.classList.add('d-none');
            selectedFilesList.innerHTML = '';
            return;
        }

        selectedFilesList.classList.remove('d-none');
        selectedFilesList.innerHTML = `
            <div class="small fw-semibold mb-1">Selected Files (${files.length}):</div>
            <ul class="list-group list-group-flush border rounded">
                ${files.map(f => `
                    <li class="list-group-item d-flex justify-content-between align-items-center py-1 px-2 small">
                        <span class="d-flex align-items-center gap-2 text-truncate">
                            ${getFileIconHtml(f.name, f.type)}
                            <span class="text-truncate">${escapeHtml(f.name)}</span>
                        </span>
                        <span class="badge text-bg-light border">${formatBytes(f.size)}</span>
                    </li>
                `).join('')}
            </ul>
        `;
    });

    clearUploadBtn.addEventListener('click', () => {
        uploadForm.reset();
        fileInput.classList.remove('is-invalid');
        fileInputError.textContent = '';
        selectedFilesList.classList.add('d-none');
        selectedFilesList.innerHTML = '';
        uploadProgressWrapper.classList.add('d-none');
    });

    uploadForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        fileInput.classList.remove('is-invalid');
        fileInputError.textContent = '';

        const files = Array.from(fileInput.files);
        if (files.length === 0) {
            fileInput.classList.add('is-invalid');
            fileInputError.textContent = 'Please select at least one file before uploading.';
            return;
        }

        // Validate non-empty files
        const emptyFiles = files.filter(f => f.size === 0);
        if (emptyFiles.length > 0) {
            fileInput.classList.add('is-invalid');
            fileInputError.textContent = `Empty (0-byte) files are not allowed: ${emptyFiles.map(f => f.name).join(', ')}`;
            return;
        }

        // Prepare UI Progress Bar
        uploadSubmitBtn.disabled = true;
        uploadProgressWrapper.classList.remove('d-none');
        updateProgressBar(5, 'Reading files into memory...');

        try {
            // Track client-side file reading + Fetch API upload stages
            const formData = new FormData();
            for (let i = 0; i < files.length; i++) {
                formData.append('files', files[i]);
                const readPct = Math.round(((i + 1) / files.length) * 45);
                updateProgressBar(readPct, `Preparing ${files[i].name}...`);
            }

            // Smooth progress animation while Fetch API transfers multipart LOB payload to server
            let currentPct = 50;
            updateProgressBar(currentPct, 'Uploading LOB payload to server...');
            const progressInterval = setInterval(() => {
                if (currentPct < 92) {
                    currentPct += Math.ceil((95 - currentPct) * 0.2);
                    updateProgressBar(currentPct, 'Persisting binary LOB data in H2...');
                }
            }, 150);

            const response = await fetch('/api/documents/upload', {
                method: 'POST',
                body: formData
            });

            clearInterval(progressInterval);

            if (!response.ok) {
                const errData = await response.json().catch(() => ({ message: 'Upload failed.' }));
                updateProgressBar(100, 'Upload failed', 'bg-danger');
                showGlobalAlert(errData.message || 'File upload failed.', 'danger');
                return;
            }

            const uploadedDocs = await response.json();
            updateProgressBar(100, 'Upload complete!', 'bg-success');
            showGlobalAlert(`Successfully uploaded ${uploadedDocs.length} document(s) to the database.`, 'success');

            setTimeout(() => {
                uploadForm.reset();
                selectedFilesList.classList.add('d-none');
                selectedFilesList.innerHTML = '';
                uploadProgressWrapper.classList.add('d-none');
                updateProgressBar(0, '');
            }, 900);

            state.page = 0;
            fetchDocuments(true);
        } catch (error) {
            updateProgressBar(100, 'Network error', 'bg-danger');
            showGlobalAlert('Network error occurred during file upload.', 'danger');
        } finally {
            uploadSubmitBtn.disabled = false;
        }
    });

    function updateProgressBar(percent, statusText, colorClass = '') {
        uploadProgressBar.style.width = `${percent}%`;
        uploadProgressBar.setAttribute('aria-valuenow', percent);
        uploadProgressBar.textContent = `${percent}%`;
        uploadProgressPercent.textContent = `${percent}%`;
        uploadProgressStatus.textContent = statusText;

        uploadProgressBar.classList.remove('bg-success', 'bg-danger');
        if (colorClass) {
            uploadProgressBar.classList.add(colorClass);
        }
    }

    // ==================== FETCH & RENDER DOCUMENTS TABLE ====================
    const tableBody = document.getElementById('documentsTableBody');
    const paginationSummary = document.getElementById('paginationSummary');
    const paginationControls = document.getElementById('paginationControls');

    async function fetchDocuments(shouldPushUrl = true) {
        if (shouldPushUrl) {
            pushStateToUrl();
        }
        updateSortIcons();

        const queryParams = new URLSearchParams({
            page: state.page,
            size: state.size,
            sortBy: state.sortBy,
            sortDir: state.sortDir
        });
        if (state.fileName) queryParams.set('fileName', state.fileName);
        if (state.fileType) queryParams.set('fileType', state.fileType);
        if (state.minSize !== '') queryParams.set('minSize', state.minSize);
        if (state.maxSize !== '') queryParams.set('maxSize', state.maxSize);

        try {
            const response = await fetch(`/api/documents?${queryParams.toString()}`);
            if (!response.ok) {
                throw new Error('Failed to load documents');
            }
            const data = await response.json();
            const content = data.content || [];
            const pageMeta = data.page || { number: 0, size: state.size, totalElements: 0, totalPages: 0 };

            // If user deleted the last item on a page > 0, step back one page
            if (content.length === 0 && pageMeta.totalPages > 0 && state.page >= pageMeta.totalPages) {
                state.page = pageMeta.totalPages - 1;
                fetchDocuments(true);
                return;
            }

            renderTable(content);
            renderPagination(pageMeta);
        } catch (err) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="5" class="text-center text-danger py-4">
                        <i class="bi bi-exclamation-circle me-1"></i> Error loading documents from server.
                    </td>
                </tr>
            `;
        }
    }

    function renderTable(documents) {
        if (!documents || documents.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="5" class="text-center py-4 text-muted">
                        <i class="bi bi-inbox fs-3 d-block mb-1"></i>
                        No documents found matching your criteria.
                    </td>
                </tr>
            `;
            return;
        }

        tableBody.innerHTML = documents.map(doc => `
            <tr>
                <td class="fw-semibold">#${doc.id}</td>
                <td>
                    <div class="d-flex align-items-center gap-2">
                        ${getFileIconHtml(doc.fileName, doc.fileType)}
                        <span class="text-break fw-medium">${escapeHtml(doc.fileName)}</span>
                    </div>
                </td>
                <td><span class="badge text-bg-secondary font-monospace">${escapeHtml(doc.fileType)}</span></td>
                <td class="text-nowrap">${formatBytes(doc.fileSize)}</td>
                <td class="text-end text-nowrap">
                    <div class="btn-group btn-group-sm" role="group" aria-label="Document Actions">
                        <button type="button" class="btn btn-outline-info" title="View Details" onclick="openViewModal(${doc.id})">
                            <i class="bi bi-eye"></i>
                        </button>
                        <button type="button" class="btn btn-outline-primary" title="Edit Metadata" onclick="openEditModal(${doc.id})">
                            <i class="bi bi-pencil"></i>
                        </button>
                        <button type="button" class="btn btn-outline-danger" title="Delete Document" onclick="openDeleteModal(${doc.id})">
                            <i class="bi bi-trash"></i>
                        </button>
                    </div>
                </td>
            </tr>
        `).join('');
    }

    // ==================== PAGINATION (LIMITED VISIBLE BUTTONS, PAGE 1 ALWAYS VISIBLE, FIRST/PREV/NEXT/LAST) ====================
    function renderPagination(pageMeta) {
        const totalElements = pageMeta.totalElements ?? 0;
        const totalPages = pageMeta.totalPages ?? 0;
        const currentPage = pageMeta.number ?? 0; // 0-indexed
        const pageSize = pageMeta.size ?? state.size;

        if (totalElements === 0) {
            paginationSummary.textContent = 'Showing 0 to 0 of 0 entries';
        } else {
            const start = currentPage * pageSize + 1;
            const end = Math.min((currentPage + 1) * pageSize, totalElements);
            paginationSummary.textContent = `Showing ${start} to ${end} of ${totalElements} entries`;
        }

        if (totalPages <= 0) {
            // Always show Page 1 button even when table is empty
            paginationControls.innerHTML = `
                <li class="page-item disabled"><button class="page-link" disabled>First</button></li>
                <li class="page-item disabled"><button class="page-link" disabled>Previous</button></li>
                <li class="page-item active"><button class="page-link" disabled>1</button></li>
                <li class="page-item disabled"><button class="page-link" disabled>Next</button></li>
                <li class="page-item disabled"><button class="page-link" disabled>Last</button></li>
            `;
            return;
        }

        const isFirst = currentPage === 0;
        const isLast = currentPage >= totalPages - 1;
        const items = [];

        // First & Previous Buttons
        items.push(`
            <li class="page-item ${isFirst ? 'disabled' : ''}">
                <button class="page-link" data-page="0" ${isFirst ? 'disabled' : ''}>First</button>
            </li>
            <li class="page-item ${isFirst ? 'disabled' : ''}">
                <button class="page-link" data-page="${currentPage - 1}" ${isFirst ? 'disabled' : ''}>Previous</button>
            </li>
        `);

        // Compute visible page indices (0-indexed):
        // Page 1 (index 0) is ALWAYS visible, plus a limited sliding window around currentPage
        const visiblePages = new Set([0]);
        const windowRadius = 1; // shows current-1, current, current+1

        for (let i = currentPage - windowRadius; i <= currentPage + windowRadius; i++) {
            if (i > 0 && i < totalPages) {
                visiblePages.add(i);
            }
        }

        // If near the start, pad up to 4 buttons so user has quick access
        let pad = 1;
        while (visiblePages.size < Math.min(4, totalPages) && pad < totalPages) {
            visiblePages.add(pad);
            pad++;
        }

        const sortedPages = Array.from(visiblePages).sort((a, b) => a - b);
        let prevPage = null;

        for (const p of sortedPages) {
            if (prevPage !== null && p - prevPage > 1) {
                items.push(`<li class="page-item disabled"><span class="page-link">...</span></li>`);
            }
            items.push(`
                <li class="page-item ${p === currentPage ? 'active' : ''}">
                    <button class="page-link" data-page="${p}">${p + 1}</button>
                </li>
            `);
            prevPage = p;
        }

        // Trailing ellipsis if there are remaining pages beyond the visible window
        if (prevPage !== null && prevPage < totalPages - 1) {
            items.push(`<li class="page-item disabled"><span class="page-link">...</span></li>`);
        }

        // Next & Last Buttons
        items.push(`
            <li class="page-item ${isLast ? 'disabled' : ''}">
                <button class="page-link" data-page="${currentPage + 1}" ${isLast ? 'disabled' : ''}>Next</button>
            </li>
            <li class="page-item ${isLast ? 'disabled' : ''}">
                <button class="page-link" data-page="${totalPages - 1}" ${isLast ? 'disabled' : ''}>Last</button>
            </li>
        `);

        paginationControls.innerHTML = items.join('');

        paginationControls.querySelectorAll('button.page-link[data-page]').forEach(btn => {
            btn.addEventListener('click', () => {
                const targetPage = parseInt(btn.getAttribute('data-page'), 10);
                if (!isNaN(targetPage) && targetPage >= 0 && targetPage < totalPages && targetPage !== state.page) {
                    state.page = targetPage;
                    fetchDocuments(true);
                }
            });
        });
    }

    // ==================== SORTING & FILTERING ====================
    const filterForm = document.getElementById('filterForm');
    const filterFileName = document.getElementById('filterFileName');
    const filterFileType = document.getElementById('filterFileType');
    const filterMinSize = document.getElementById('filterMinSize');
    const filterMaxSize = document.getElementById('filterMaxSize');
    const pageSizeSelect = document.getElementById('pageSizeSelect');
    const clearFiltersBtn = document.getElementById('clearFiltersBtn');
    const resetAllStateBtn = document.getElementById('resetAllStateBtn');

    function syncInputsWithState() {
        filterFileName.value = state.fileName;
        filterFileType.value = state.fileType;
        filterMinSize.value = state.minSize;
        filterMaxSize.value = state.maxSize;
        pageSizeSelect.value = String(state.size);
    }

    function updateSortIcons() {
        document.querySelectorAll('.sortable-col').forEach(th => {
            const col = th.getAttribute('data-sort');
            const icon = th.querySelector('.sort-icon');
            if (col === state.sortBy) {
                icon.className = state.sortDir === 'asc'
                    ? 'bi bi-sort-up sort-icon text-primary'
                    : 'bi bi-sort-down sort-icon text-primary';
            } else {
                icon.className = 'bi bi-arrow-down-up sort-icon small text-muted';
            }
        });
    }

    document.querySelectorAll('.sortable-col').forEach(th => {
        th.addEventListener('click', () => {
            const col = th.getAttribute('data-sort');
            if (state.sortBy === col) {
                state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
            } else {
                state.sortBy = col;
                state.sortDir = 'asc';
            }
            state.page = 0;
            fetchDocuments(true);
        });
    });

    filterForm.addEventListener('submit', (e) => {
        e.preventDefault();
        state.fileName = filterFileName.value.trim();
        state.fileType = filterFileType.value.trim();
        state.minSize = filterMinSize.value.trim();
        state.maxSize = filterMaxSize.value.trim();
        state.page = 0;
        fetchDocuments(true);
    });

    pageSizeSelect.addEventListener('change', () => {
        state.size = parseInt(pageSizeSelect.value, 10) || 5;
        state.page = 0;
        fetchDocuments(true);
    });

    function resetAllFilters() {
        state = { ...defaultState };
        syncInputsWithState();
        fetchDocuments(true);
    }

    clearFiltersBtn.addEventListener('click', resetAllFilters);
    resetAllStateBtn.addEventListener('click', resetAllFilters);

    // Sidebar Quick Type Filters
    document.querySelectorAll('.quick-filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            state.fileType = btn.getAttribute('data-type') || '';
            state.page = 0;
            syncInputsWithState();
            fetchDocuments(true);

            // Close mobile offcanvas if open
            const offcanvasEl = document.getElementById('sidebarOffcanvas');
            const bsOffcanvas = bootstrap.Offcanvas.getInstance(offcanvasEl);
            if (bsOffcanvas) bsOffcanvas.hide();
        });
    });

    // ==================== MODALS: VIEW, EDIT/UPDATE, DELETE ====================
    const viewModal = new bootstrap.Modal(document.getElementById('viewDocumentModal'));
    const editModal = new bootstrap.Modal(document.getElementById('editDocumentModal'));
    const deleteModal = new bootstrap.Modal(document.getElementById('deleteDocumentModal'));

    window.openViewModal = async function (id) {
        try {
            const res = await fetch(`/api/documents/${id}`);
            if (!res.ok) throw new Error('Document not found');
            const doc = await res.json();

            document.getElementById('viewModalIcon').innerHTML = getFileIconHtml(doc.fileName, doc.fileType);
            document.getElementById('viewDocId').textContent = `#${doc.id}`;
            document.getElementById('viewDocName').textContent = doc.fileName;
            document.getElementById('viewDocType').textContent = doc.fileType;
            document.getElementById('viewDocSize').textContent = formatBytes(doc.fileSize);
            document.getElementById('viewDocUploadedAt').textContent = doc.uploadedAt
                ? new Date(doc.uploadedAt).toLocaleString()
                : 'N/A';
            document.getElementById('viewDownloadBtn').href = `/api/documents/${doc.id}/download`;

            const previewWrapper = document.getElementById('viewPreviewWrapper');
            const previewContainer = document.getElementById('viewPreviewContainer');
            const lowerType = (doc.fileType || '').toLowerCase();

            if (lowerType.startsWith('image/')) {
                previewWrapper.classList.remove('d-none');
                previewContainer.innerHTML = `<img src="/api/documents/${doc.id}/download?inline=true" alt="${escapeHtml(doc.fileName)}" class="img-fluid rounded shadow-sm" style="max-height: 360px;">`;
            } else if (lowerType.includes('pdf')) {
                previewWrapper.classList.remove('d-none');
                previewContainer.innerHTML = `<iframe src="/api/documents/${doc.id}/download?inline=true" class="w-100 rounded border" style="height: 380px;"></iframe>`;
            } else {
                previewWrapper.classList.add('d-none');
                previewContainer.innerHTML = '';
            }

            viewModal.show();
        } catch (err) {
            showGlobalAlert('Could not load document details.', 'danger');
        }
    };

    // Edit Modal Logic + Mandatory Field Validation
    const editDocumentForm = document.getElementById('editDocumentForm');
    const editModalErrorSummary = document.getElementById('editModalErrorSummary');
    const editFileNameInput = document.getElementById('editFileName');
    const editFileTypeInput = document.getElementById('editFileType');
    const editFileSizeInput = document.getElementById('editFileSize');

    function clearEditValidationErrors() {
        editModalErrorSummary.classList.add('d-none');
        editModalErrorSummary.innerHTML = '';
        [editFileNameInput, editFileTypeInput, editFileSizeInput].forEach(input => {
            input.classList.remove('is-invalid');
        });
        document.getElementById('editFileNameError').textContent = '';
        document.getElementById('editFileTypeError').textContent = '';
        document.getElementById('editFileSizeError').textContent = '';
    }

    function displayEditValidationErrors(errorsMap, summaryMessage = 'Please fix the validation errors below:') {
        const errorMessages = Object.values(errorsMap);
        if (errorMessages.length > 0) {
            editModalErrorSummary.classList.remove('d-none');
            editModalErrorSummary.innerHTML = `
                <strong>${escapeHtml(summaryMessage)}</strong>
                <ul class="mb-0 mt-1">
                    ${errorMessages.map(msg => `<li>${escapeHtml(msg)}</li>`).join('')}
                </ul>
            `;
        }

        if (errorsMap.fileName) {
            editFileNameInput.classList.add('is-invalid');
            document.getElementById('editFileNameError').textContent = errorsMap.fileName;
        }
        if (errorsMap.fileType) {
            editFileTypeInput.classList.add('is-invalid');
            document.getElementById('editFileTypeError').textContent = errorsMap.fileType;
        }
        if (errorsMap.fileSize) {
            editFileSizeInput.classList.add('is-invalid');
            document.getElementById('editFileSizeError').textContent = errorsMap.fileSize;
        }
    }

    window.openEditModal = async function (id) {
        clearEditValidationErrors();
        try {
            const res = await fetch(`/api/documents/${id}`);
            if (!res.ok) throw new Error('Document not found');
            const doc = await res.json();

            document.getElementById('editDocId').value = doc.id;
            editFileNameInput.value = doc.fileName;
            editFileTypeInput.value = doc.fileType;
            editFileSizeInput.value = doc.fileSize;

            editModal.show();
        } catch (err) {
            showGlobalAlert('Could not fetch document for editing.', 'danger');
        }
    };

    editDocumentForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        clearEditValidationErrors();

        const id = document.getElementById('editDocId').value;
        const fileNameVal = editFileNameInput.value.trim();
        const fileTypeVal = editFileTypeInput.value.trim();
        const fileSizeRaw = editFileSizeInput.value.trim();

        // Client-side mandatory validation (all fields required)
        const clientErrors = {};
        if (!fileNameVal) {
            clientErrors.fileName = 'File name is mandatory and cannot be empty.';
        }
        if (!fileTypeVal) {
            clientErrors.fileType = 'File type is mandatory and cannot be empty.';
        }
        if (fileSizeRaw === '' || isNaN(Number(fileSizeRaw)) || Number(fileSizeRaw) < 0) {
            clientErrors.fileSize = 'File size is mandatory and must be a non-negative integer.';
        }

        if (Object.keys(clientErrors).length > 0) {
            displayEditValidationErrors(clientErrors);
            return;
        }

        const payload = {
            fileName: fileNameVal,
            fileType: fileTypeVal,
            fileSize: parseInt(fileSizeRaw, 10)
        };

        try {
            const response = await fetch(`/api/documents/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (!response.ok) {
                const errData = await response.json().catch(() => ({ message: 'Validation failed' }));
                if (errData.errors) {
                    displayEditValidationErrors(errData.errors, errData.message);
                } else {
                    editModalErrorSummary.classList.remove('d-none');
                    editModalErrorSummary.textContent = errData.message || 'Failed to update document.';
                }
                return;
            }

            editModal.hide();
            showGlobalAlert(`Document #${id} updated successfully.`, 'success');
            fetchDocuments(false);
        } catch (err) {
            editModalErrorSummary.classList.remove('d-none');
            editModalErrorSummary.textContent = 'Network error while updating document.';
        }
    });

    // Delete Modal Logic
    window.openDeleteModal = async function (id) {
        try {
            const res = await fetch(`/api/documents/${id}`);
            if (!res.ok) throw new Error('Document not found');
            const doc = await res.json();

            document.getElementById('deleteDocId').value = doc.id;
            document.getElementById('deleteDocName').textContent = doc.fileName;
            document.getElementById('deleteDocMeta').textContent = `ID: #${doc.id} | Type: ${doc.fileType} | Size: ${formatBytes(doc.fileSize)}`;

            deleteModal.show();
        } catch (err) {
            showGlobalAlert('Could not load document for deletion.', 'danger');
        }
    };

    document.getElementById('confirmDeleteBtn').addEventListener('click', async () => {
        const id = document.getElementById('deleteDocId').value;
        try {
            const response = await fetch(`/api/documents/${id}`, {
                method: 'DELETE'
            });

            if (!response.ok) {
                const errData = await response.json().catch(() => ({ message: 'Delete failed' }));
                deleteModal.hide();
                showGlobalAlert(errData.message || 'Could not delete document.', 'danger');
                return;
            }

            deleteModal.hide();
            showGlobalAlert(`Document #${id} permanently deleted.`, 'success');
            fetchDocuments(false);
        } catch (err) {
            deleteModal.hide();
            showGlobalAlert('Network error while deleting document.', 'danger');
        }
    });

    // ==================== INITIAL BOOTSTRAP ====================
    syncInputsWithState();
    fetchDocuments(true);
});
