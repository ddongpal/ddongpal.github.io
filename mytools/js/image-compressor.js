/**
 * Image Compressor Tool
 *
 * Client-side image compression using Canvas API.
 * No files are ever uploaded to any server.
 * All processing happens entirely in the browser.
 */

(function() {
  'use strict';

  // Configuration
  const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB
  const SUPPORTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

  // DOM Elements
  const dropZone = document.getElementById('dropZone');
  const fileInput = document.getElementById('fileInput');
  const qualitySection = document.getElementById('qualitySection');
  const customQuality = document.getElementById('customQuality');
  const qualitySlider = document.getElementById('qualitySlider');
  const qualityValue = document.getElementById('qualityValue');
  const fileInfo = document.getElementById('fileInfo');
  const fileName = document.getElementById('fileName');
  const originalSize = document.getElementById('originalSize');
  const previewSection = document.getElementById('previewSection');
  const originalPreview = document.getElementById('originalPreview');
  const compressedPreview = document.getElementById('compressedPreview');
  const sizeComparison = document.getElementById('sizeComparison');
  const compOriginalSize = document.getElementById('compOriginalSize');
  const compCompressedSize = document.getElementById('compCompressedSize');
  const savingsInfo = document.getElementById('savingsInfo');
  const statusDiv = document.getElementById('status');
  const actionButtons = document.getElementById('actionButtons');
  const compressBtn = document.getElementById('compressBtn');
  const downloadBtn = document.getElementById('downloadBtn');
  const resetBtn = document.getElementById('resetBtn');

  // State
  let currentFile = null;
  let compressedBlob = null;
  let compressedDataUrl = null;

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
   * Get selected quality value
   */
  function getQualityValue() {
    const selected = document.querySelector('input[name="quality"]:checked');
    if (!selected) return 0.7;

    if (selected.value === 'custom') {
      return parseInt(qualitySlider.value, 10) / 100;
    }

    return parseFloat(selected.value);
  }

  /**
   * Validate file
   */
  function validateFile(file) {
    if (!file) {
      return { valid: false, error: 'No file selected' };
    }

    if (!SUPPORTED_TYPES.includes(file.type)) {
      return { valid: false, error: 'Unsupported file type. Please use JPG, PNG, or WebP.' };
    }

    if (file.size > MAX_FILE_SIZE) {
      return { valid: false, error: `File too large. Maximum size is ${formatFileSize(MAX_FILE_SIZE)}.` };
    }

    return { valid: true };
  }

  /**
   * Load image file
   */
  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => resolve({ img, dataUrl: e.target.result });
        img.onerror = () => reject(new Error('Failed to load image'));
        img.src = e.target.result;
      };

      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(file);
    });
  }

  /**
   * Compress image using Canvas API
   */
  async function compressImage(file, quality) {
    const { img, dataUrl } = await loadImage(file);

    // Create canvas
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    // Set canvas dimensions to image dimensions
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;

    // Draw image on canvas
    ctx.drawImage(img, 0, 0);

    // Determine output type (JPEG for best compression, preserve PNG for transparency)
    let outputType = 'image/jpeg';
    if (file.type === 'image/png') {
      // Check if image has transparency
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const hasTransparency = imageData.data.some((value, index) => index % 4 === 3 && value < 255);
      if (hasTransparency) {
        outputType = 'image/png';
      }
    } else if (file.type === 'image/webp') {
      outputType = 'image/webp';
    }

    // Convert to blob
    return new Promise((resolve) => {
      canvas.toBlob(
        (blob) => {
          // For PNG, quality parameter is ignored, so we return as-is
          // For JPEG/WebP, the quality parameter controls compression
          const compressedDataUrl = canvas.toDataURL(outputType, quality);
          resolve({
            blob,
            dataUrl: compressedDataUrl,
            originalDataUrl: dataUrl
          });
        },
        outputType,
        quality
      );
    });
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
    compressedBlob = null;
    compressedDataUrl = null;

    // Show file info
    fileName.textContent = file.name;
    originalSize.textContent = formatFileSize(file.size);
    fileInfo.classList.add('visible');

    // Show quality section
    qualitySection.style.display = 'block';

    // Show action buttons
    actionButtons.style.display = 'flex';
    compressBtn.style.display = 'inline-flex';
    downloadBtn.style.display = 'none';

    // Load and show original preview
    try {
      const { dataUrl } = await loadImage(file);
      originalPreview.src = dataUrl;
      compressedPreview.src = '';
      previewSection.style.display = 'block';
    } catch (error) {
      showStatus('Failed to load image preview', 'error');
    }

    // Hide comparison until compression is done
    sizeComparison.style.display = 'none';
    hideStatus();
  }

  /**
   * Perform compression
   */
  async function performCompression() {
    if (!currentFile) {
      showStatus('Please select an image first', 'error');
      return;
    }

    const quality = getQualityValue();
    showStatus('Compressing image...', 'processing');
    compressBtn.disabled = true;

    try {
      const result = await compressImage(currentFile, quality);

      compressedBlob = result.blob;
      compressedDataUrl = result.dataUrl;

      // Show compressed preview
      compressedPreview.src = compressedDataUrl;

      // Show size comparison
      const originalBytes = currentFile.size;
      const compressedBytes = compressedBlob.size;
      const savings = originalBytes - compressedBytes;
      const savingsPercent = ((savings / originalBytes) * 100).toFixed(1);

      compOriginalSize.textContent = formatFileSize(originalBytes);
      compCompressedSize.textContent = formatFileSize(compressedBytes);

      if (savings > 0) {
        savingsInfo.textContent = `Saved ${formatFileSize(savings)} (${savingsPercent}% reduction)`;
        savingsInfo.style.backgroundColor = 'var(--success-bg)';
        savingsInfo.style.color = 'var(--success-color)';
      } else {
        savingsInfo.textContent = `No size reduction at this quality level`;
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
      showStatus('Failed to compress image. Please try again.', 'error');
    } finally {
      compressBtn.disabled = false;
    }
  }

  /**
   * Download compressed image
   */
  function downloadCompressed() {
    if (!compressedBlob) {
      showStatus('No compressed image available', 'error');
      return;
    }

    // Create download link
    const url = URL.createObjectURL(compressedBlob);
    const link = document.createElement('a');

    // Generate filename
    const originalName = currentFile.name;
    const extension = originalName.substring(originalName.lastIndexOf('.'));
    const baseName = originalName.substring(0, originalName.lastIndexOf('.'));
    link.download = `${baseName}_compressed${extension}`;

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
    compressedBlob = null;
    compressedDataUrl = null;

    // Reset UI
    fileInput.value = '';
    qualitySection.style.display = 'none';
    fileInfo.classList.remove('visible');
    previewSection.style.display = 'none';
    sizeComparison.style.display = 'none';
    actionButtons.style.display = 'none';
    originalPreview.src = '';
    compressedPreview.src = '';
    hideStatus();

    // Reset quality selection
    document.getElementById('quality-medium').checked = true;
    customQuality.style.display = 'none';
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
   * Handle paste
   */
  function handlePaste(e) {
    const items = e.clipboardData.items;

    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          handleFile(file);
          break;
        }
      }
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

    // Paste handler
    document.addEventListener('paste', handlePaste);

    // Quality selector
    document.querySelectorAll('input[name="quality"]').forEach(radio => {
      radio.addEventListener('change', (e) => {
        customQuality.style.display = e.target.value === 'custom' ? 'block' : 'none';
      });
    });

    // Quality slider
    qualitySlider.addEventListener('input', (e) => {
      qualityValue.textContent = e.target.value + '%';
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
