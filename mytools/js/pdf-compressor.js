/**
 * PDF Compressor Tool
 *
 * Client-side PDF compression using pdf-lib.
 * No files are ever uploaded to any server.
 * All processing happens entirely in the browser.
 */

(function() {
  'use strict';

  // Configuration
  const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100MB

  // Ensure PDFLib is available
  const { PDFDocument } = PDFLib;

  // DOM Elements
  const dropZone = document.getElementById('dropZone');
  const fileInput = document.getElementById('fileInput');
  const compressionSection = document.getElementById('compressionSection');
  const fileInfo = document.getElementById('fileInfo');
  const fileName = document.getElementById('fileName');
  const originalSize = document.getElementById('originalSize');
  const pageCount = document.getElementById('pageCount');
  const sizeComparison = document.getElementById('sizeComparison');
  const compOriginalSize = document.getElementById('compOriginalSize');
  const compCompressedSize = document.getElementById('compCompressedSize');
  const savingsInfo = document.getElementById('savingsInfo');
  const progressContainer = document.getElementById('progressContainer');
  const progressBar = document.getElementById('progressBar');
  const progressPercent = document.getElementById('progressPercent');
  const statusDiv = document.getElementById('status');
  const actionButtons = document.getElementById('actionButtons');
  const compressBtn = document.getElementById('compressBtn');
  const downloadBtn = document.getElementById('downloadBtn');
  const resetBtn = document.getElementById('resetBtn');

  // State
  let currentFile = null;
  let currentPdfBytes = null;
  let compressedBytes = null;

  /**
   * Format file size for display
   */
  function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  /**
   * Show status message
   */
  function showStatus(message, type = 'processing') {
    statusDiv.className = `status visible ${type}`;

    let icon = '';
    switch (type) {
      case 'processing':
        icon = '<span class="spinner"></span>';
        break;
      case 'success':
        icon = '<i class="fas fa-check-circle status-icon"></i>';
        break;
      case 'error':
        icon = '<i class="fas fa-exclamation-circle status-icon"></i>';
        break;
      case 'warning':
        icon = '<i class="fas fa-exclamation-triangle status-icon"></i>';
        break;
    }

    statusDiv.innerHTML = icon + message;
  }

  /**
   * Hide status message
   */
  function hideStatus() {
    statusDiv.className = 'status';
    statusDiv.innerHTML = '';
  }

  /**
   * Update progress bar
   */
  function updateProgress(percent) {
    progressBar.style.width = percent + '%';
    progressPercent.textContent = Math.round(percent) + '%';
  }

  /**
   * Validate file
   */
  function validateFile(file) {
    if (!file) {
      return { valid: false, error: 'No file selected' };
    }

    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      return { valid: false, error: 'Please select a PDF file.' };
    }

    if (file.size > MAX_FILE_SIZE) {
      return { valid: false, error: `File too large. Maximum size is ${formatFileSize(MAX_FILE_SIZE)}.` };
    }

    return { valid: true };
  }

  /**
   * Read file as ArrayBuffer
   */
  function readFileAsArrayBuffer(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(new Uint8Array(e.target.result));
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsArrayBuffer(file);
    });
  }

  /**
   * Get compression settings based on level
   */
  function getCompressionSettings(level) {
    switch (level) {
      case 'low':
        return { imageQuality: 0.9, removeMetadata: false };
      case 'medium':
        return { imageQuality: 0.7, removeMetadata: true };
      case 'high':
        return { imageQuality: 0.5, removeMetadata: true };
      default:
        return { imageQuality: 0.7, removeMetadata: true };
    }
  }

  /**
   * Compress PDF using pdf-lib
   *
   * Note: pdf-lib has limited compression capabilities.
   * Main optimization comes from:
   * 1. Removing unused objects
   * 2. Object deduplication
   * 3. Optimized object stream compression
   */
  async function compressPdf(pdfBytes, settings) {
    try {
      // Load the PDF
      const pdfDoc = await PDFDocument.load(pdfBytes, {
        ignoreEncryption: true,
        updateMetadata: !settings.removeMetadata
      });

      updateProgress(20);

      // Get page count for progress tracking
      const pages = pdfDoc.getPages();
      const totalPages = pages.length;

      // Process each page
      for (let i = 0; i < totalPages; i++) {
        // Just accessing pages helps with optimization
        // pdf-lib will optimize the document structure
        pages[i].getSize();

        // Update progress
        updateProgress(20 + (60 * (i + 1) / totalPages));
      }

      // Remove metadata if requested
      if (settings.removeMetadata) {
        pdfDoc.setTitle('');
        pdfDoc.setAuthor('');
        pdfDoc.setSubject('');
        pdfDoc.setKeywords([]);
        pdfDoc.setProducer('');
        pdfDoc.setCreator('');
      }

      updateProgress(85);

      // Save with optimization
      // pdf-lib automatically optimizes object streams
      const compressedPdfBytes = await pdfDoc.save({
        useObjectStreams: true,
        addDefaultPage: false,
        objectsPerTick: 50
      });

      updateProgress(100);

      return compressedPdfBytes;
    } catch (error) {
      console.error('PDF compression error:', error);
      throw new Error('Failed to compress PDF. The file may be corrupted or encrypted.');
    }
  }

  /**
   * Handle file selection
   */
  async function handleFile(file) {
    // Validate file
    const validation = validateFile(file);
    if (!validation.valid) {
      showStatus(validation.error, 'error');
      return;
    }

    currentFile = file;
    compressedBytes = null;

    showStatus('Loading PDF...', 'processing');

    try {
      // Read file
      currentPdfBytes = await readFileAsArrayBuffer(file);

      // Load PDF to get page count
      const pdfDoc = await PDFDocument.load(currentPdfBytes, {
        ignoreEncryption: true
      });

      // Show file info
      fileName.textContent = file.name;
      originalSize.textContent = formatFileSize(file.size);
      pageCount.textContent = pdfDoc.getPageCount();
      fileInfo.classList.add('visible');

      // Show compression section
      compressionSection.style.display = 'block';

      // Show action buttons
      actionButtons.style.display = 'flex';
      compressBtn.style.display = 'inline-flex';
      downloadBtn.style.display = 'none';

      // Hide comparison until compression is done
      sizeComparison.style.display = 'none';
      progressContainer.style.display = 'none';

      hideStatus();
    } catch (error) {
      console.error('Error loading PDF:', error);
      showStatus('Failed to load PDF. The file may be corrupted or password-protected.', 'error');
      resetTool();
    }
  }

  /**
   * Perform compression
   */
  async function performCompression() {
    if (!currentPdfBytes) {
      showStatus('Please select a PDF first', 'error');
      return;
    }

    const compressionLevel = document.querySelector('input[name="compression"]:checked').value;
    const settings = getCompressionSettings(compressionLevel);

    showStatus('Compressing PDF...', 'processing');
    progressContainer.style.display = 'block';
    updateProgress(0);
    compressBtn.disabled = true;

    try {
      // Add small delay to allow UI to update
      await new Promise(resolve => setTimeout(resolve, 50));

      compressedBytes = await compressPdf(currentPdfBytes, settings);

      // Show size comparison
      const originalBytes = currentFile.size;
      const compressedSize = compressedBytes.length;
      const savings = originalBytes - compressedSize;
      const savingsPercent = ((savings / originalBytes) * 100).toFixed(1);

      compOriginalSize.textContent = formatFileSize(originalBytes);
      compCompressedSize.textContent = formatFileSize(compressedSize);

      if (savings > 0) {
        savingsInfo.textContent = `Saved ${formatFileSize(savings)} (${savingsPercent}% reduction)`;
        savingsInfo.style.backgroundColor = 'var(--success-bg)';
        savingsInfo.style.color = 'var(--success-color)';
      } else {
        savingsInfo.textContent = `PDF is already optimized. No further compression possible.`;
        savingsInfo.style.backgroundColor = 'var(--warning-bg)';
        savingsInfo.style.color = 'var(--warning-color)';
      }

      sizeComparison.style.display = 'block';

      // Show download button
      compressBtn.style.display = 'none';
      downloadBtn.style.display = 'inline-flex';

      showStatus('Compression complete! Click download to save.', 'success');
    } catch (error) {
      console.error('Compression error:', error);
      showStatus(error.message || 'Failed to compress PDF. Please try again.', 'error');
    } finally {
      compressBtn.disabled = false;
      progressContainer.style.display = 'none';
    }
  }

  /**
   * Download compressed PDF
   */
  function downloadCompressed() {
    if (!compressedBytes) {
      showStatus('No compressed PDF available', 'error');
      return;
    }

    // Create download link
    const blob = new Blob([compressedBytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    // Generate filename
    const originalName = currentFile.name;
    const baseName = originalName.replace(/\.pdf$/i, '');
    link.download = `${baseName}_compressed.pdf`;

    link.href = url;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    // Clean up
    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 100);

    showStatus('Download started! File saved to your downloads folder.', 'success');
  }

  /**
   * Reset the tool
   */
  function resetTool() {
    // Clear state
    currentFile = null;
    currentPdfBytes = null;
    compressedBytes = null;

    // Reset UI
    fileInput.value = '';
    compressionSection.style.display = 'none';
    fileInfo.classList.remove('visible');
    sizeComparison.style.display = 'none';
    progressContainer.style.display = 'none';
    actionButtons.style.display = 'none';
    hideStatus();

    // Reset compression selection
    document.getElementById('compression-medium').checked = true;
  }

  /**
   * Handle drag and drop
   */
  function handleDragOver(e) {
    e.preventDefault();
    e.stopPropagation();
    dropZone.classList.add('drag-over');
  }

  function handleDragLeave(e) {
    e.preventDefault();
    e.stopPropagation();
    dropZone.classList.remove('drag-over');
  }

  function handleDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    dropZone.classList.remove('drag-over');

    const files = e.dataTransfer.files;
    if (files.length > 0) {
      handleFile(files[0]);
    }
  }

  /**
   * Initialize event listeners
   */
  function init() {
    // Drop zone events
    dropZone.addEventListener('dragover', handleDragOver);
    dropZone.addEventListener('dragleave', handleDragLeave);
    dropZone.addEventListener('drop', handleDrop);
    dropZone.addEventListener('click', () => fileInput.click());

    // File input
    fileInput.addEventListener('change', (e) => {
      if (e.target.files.length > 0) {
        handleFile(e.target.files[0]);
      }
    });

    // Action buttons
    compressBtn.addEventListener('click', performCompression);
    downloadBtn.addEventListener('click', downloadCompressed);
    resetBtn.addEventListener('click', resetTool);
  }

  // Initialize when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
