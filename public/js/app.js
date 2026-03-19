/**
 * ============================================================================
 * MILKCOUNT AI - MAIN APPLICATION
 * ============================================================================
 * 
 * Main application controller that orchestrates:
 * - Webcam initialization and frame capture
 * - API communication with backend
 * - Object tracking and counting
 * - UI updates and user interactions
 * 
 * Author: NeuraGlobal
 * Version: 1.0.0
 * ============================================================================
 */

class MilkCountApp {
    constructor() {
        // ====================================================================
        // STATE
        // ====================================================================
        this.state = {
            isRunning: false,
            isPaused: false,
            isProcessing: false,
            cameraReady: false,
            apiConnected: false,
            autoMode: true,
            sourceMode: 'camera', // 'camera' or 'image'
            imageLoaded: false,
            lastDetectionTime: null
        };

        this.sessionId = this.generateSessionId();

        // ====================================================================
        // CONFIGURATION
        // ====================================================================
        this.config = {
            captureInterval: 400,        // ms between captures
            confidenceThreshold: 0.5,    // 0-1
            consecutiveFrames: 3,        // frames to confirm detection
            staleTrackThreshold: 5,      // frames before removing track
            maxFrameWidth: 640,          // resize width
            maxFrameHeight: 480,         // resize height
            jpegQuality: 0.7,            // compression quality
            lowLightMode: false,
            showBoundingBoxes: true
        };

        // ====================================================================
        // MODULES
        // ====================================================================
        this.tracker = null;
        this.renderer = null;
        this.exporter = null;

        // ====================================================================
        // DOM ELEMENTS
        // ====================================================================
        this.elements = {};

        // ====================================================================
        // TIMERS
        // ====================================================================
        this.captureInterval = null;
        this.statsInterval = null;
        this.sessionTimer = null;

        // ====================================================================
        // STATS
        // ====================================================================
        this.stats = {
            latency: 0,
            fps: 0,
            currentDetections: 0,
            avgConfidence: 0
        };

        // ====================================================================
        // VIDEO STREAM
        // ====================================================================
        this.stream = null;
        this.currentCamera = 'environment'; // or 'user'

        // Initialize
        this.init();
    }

    // ========================================================================
    // INITIALIZATION
    // ========================================================================

    async init() {
        console.log('🥛 MilkCount AI - Initializing...');

        // Cache DOM elements
        this.cacheElements();

        // Initialize modules
        this.initModules();

        // Bind event listeners
        this.bindEvents();

        // Load saved settings
        this.loadSettings();

        // Check API health
        await this.checkApiHealth();

        console.log('✅ Initialization complete');
    }

    cacheElements() {
        this.elements = {
            // Video elements
            videoElement: document.getElementById('videoElement'),
            canvasElement: document.getElementById('canvasElement'),
            videoWrapper: document.getElementById('videoWrapper'),
            permissionOverlay: document.getElementById('permissionOverlay'),

            // Buttons
            btnRequestCamera: document.getElementById('btnRequestCamera'),
            btnStartStop: document.getElementById('btnStartStop'),
            btnReset: document.getElementById('btnReset'),
            btnSettings: document.getElementById('btnSettings'),
            btnSwitchCamera: document.getElementById('btnSwitchCamera'),
            btnFullscreen: document.getElementById('btnFullscreen'),
            btnExportCSV: document.getElementById('btnExportCSV'),
            btnExportJSON: document.getElementById('btnExportJSON'),
            btnClearLog: document.getElementById('btnClearLog'),
            btnSaveSettings: document.getElementById('btnSaveSettings'),

            // Stats displays
            totalCount: document.getElementById('totalCount'),
            currentDetections: document.getElementById('currentDetections'),
            avgConfidence: document.getElementById('avgConfidence'),
            packetsPerMin: document.getElementById('packetsPerMin'),
            latencyValue: document.getElementById('latencyValue'),
            fpsCounter: document.getElementById('fpsCounter'),
            sessionDuration: document.getElementById('sessionDuration'),
            trayCount: document.getElementById('trayCount'),
            colorBreakdown: document.getElementById('colorBreakdown'),

            // Status indicator
            statusIndicator: document.getElementById('statusIndicator'),

            // Mode toggle
            autoModeToggle: document.getElementById('autoModeToggle'),

            // Settings inputs
            confidenceSlider: document.getElementById('confidenceSlider'),
            confidenceValue: document.getElementById('confidenceValue'),
            intervalSlider: document.getElementById('intervalSlider'),
            intervalValue: document.getElementById('intervalValue'),
            framesSlider: document.getElementById('framesSlider'),
            framesValue: document.getElementById('framesValue'),
            lowLightMode: document.getElementById('lowLightMode'),
            showBboxes: document.getElementById('showBboxes'),

            // Misc
            logContent: document.getElementById('logContent'),
            lowLightBadge: document.getElementById('lowLightBadge'),
            confidenceIcon: document.getElementById('confidenceIcon'),

            // Toast
            notificationToast: document.getElementById('notificationToast'),
            toastTitle: document.getElementById('toastTitle'),
            toastBody: document.getElementById('toastBody'),

            // Source mode tabs
            tabCamera: document.getElementById('tabCamera'),
            tabImage: document.getElementById('tabImage'),

            // Image upload elements
            uploadOverlay: document.getElementById('uploadOverlay'),
            btnUploadImage: document.getElementById('btnUploadImage'),
            imageUploadInput: document.getElementById('imageUploadInput'),
            btnSelectImage: document.getElementById('btnSelectImage'),
            uploadedImage: document.getElementById('uploadedImage')
        };
    }

    initModules() {
        // Initialize tracker
        this.tracker = new ObjectTracker({
            confidenceThreshold: this.config.confidenceThreshold,
            consecutiveFramesThreshold: this.config.consecutiveFrames,
            staleTrackThreshold: this.config.staleTrackThreshold
        });

        // Set callback for new counts
        this.tracker.onNewCount = (data) => {
            this.onNewCount(data);
        };

        // Initialize renderer
        this.renderer = new CanvasRenderer(
            this.elements.canvasElement,
            this.elements.videoElement
        );

        // Initialize exporter
        this.exporter = new DataExporter();
        this.exporter.setTracker(this.tracker);
    }

    bindEvents() {
        // Camera permission
        this.elements.btnRequestCamera.addEventListener('click', () => {
            this.requestCamera();
        });

        // Start/Stop button
        this.elements.btnStartStop.addEventListener('click', () => {
            this.toggleCounting();
        });

        // Reset button
        this.elements.btnReset.addEventListener('click', () => {
            this.resetCounter();
        });

        // Camera switch
        this.elements.btnSwitchCamera.addEventListener('click', () => {
            this.switchCamera();
        });

        // Fullscreen
        this.elements.btnFullscreen.addEventListener('click', () => {
            this.toggleFullscreen();
        });

        // Auto mode toggle
        this.elements.autoModeToggle.addEventListener('change', (e) => {
            this.state.autoMode = e.target.checked;
        });

        // Export buttons
        this.elements.btnExportCSV.addEventListener('click', () => {
            this.exporter.exportCSV();
            this.showToast('Export Complete', 'CSV file downloaded');
        });

        this.elements.btnExportJSON.addEventListener('click', () => {
            this.exporter.exportJSON();
            this.showToast('Export Complete', 'JSON file downloaded');
        });

        // Clear log
        this.elements.btnClearLog.addEventListener('click', () => {
            this.clearLog();
        });

        // Settings sliders
        this.elements.confidenceSlider.addEventListener('input', (e) => {
            this.elements.confidenceValue.textContent = `${e.target.value}%`;
        });

        this.elements.intervalSlider.addEventListener('input', (e) => {
            this.elements.intervalValue.textContent = `${e.target.value}ms`;
        });

        this.elements.framesSlider.addEventListener('input', (e) => {
            this.elements.framesValue.textContent = e.target.value;
        });

        // Save settings
        this.elements.btnSaveSettings.addEventListener('click', () => {
            this.saveSettings();
        });

        // Video events
        this.elements.videoElement.addEventListener('loadedmetadata', () => {
            this.renderer.resize();
        });

        // Source mode tabs
        this.elements.tabCamera.addEventListener('click', () => {
            this.switchSourceMode('camera');
        });

        this.elements.tabImage.addEventListener('click', () => {
            this.switchSourceMode('image');
        });

        // Image upload events
        this.elements.btnUploadImage.addEventListener('click', () => {
            this.elements.imageUploadInput.click();
        });

        this.elements.btnSelectImage.addEventListener('click', () => {
            this.elements.imageUploadInput.click();
        });

        this.elements.imageUploadInput.addEventListener('change', (e) => {
            if (e.target.files && e.target.files[0]) {
                this.handleImageUpload(e.target.files[0]);
            }
        });

        // Drag and drop for image upload
        const uploadOverlay = this.elements.uploadOverlay;
        if (uploadOverlay) {
            uploadOverlay.addEventListener('dragover', (e) => {
                e.preventDefault();
                uploadOverlay.classList.add('drag-over');
            });

            uploadOverlay.addEventListener('dragleave', (e) => {
                e.preventDefault();
                uploadOverlay.classList.remove('drag-over');
            });

            uploadOverlay.addEventListener('drop', (e) => {
                e.preventDefault();
                uploadOverlay.classList.remove('drag-over');
                if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                    this.handleImageUpload(e.dataTransfer.files[0]);
                }
            });
        }
    }

    // ========================================================================
    // SOURCE MODE SWITCHING
    // ========================================================================

    switchSourceMode(mode) {
        if (this.state.sourceMode === mode) return;

        this.state.sourceMode = mode;

        // Update tab styling
        this.elements.tabCamera.classList.toggle('active', mode === 'camera');
        this.elements.tabImage.classList.toggle('active', mode === 'image');

        // Update UI visibility based on mode
        if (mode === 'camera') {
            // Show camera elements
            this.elements.permissionOverlay.style.display = this.state.cameraReady ? 'none' : 'flex';
            this.elements.uploadOverlay.style.display = 'none';
            this.elements.uploadedImage.style.display = 'none';
            this.elements.btnSwitchCamera.style.display = 'flex';
            this.elements.btnUploadImage.style.display = 'none';

            // Show video element if camera ready
            if (this.state.cameraReady) {
                this.elements.videoElement.style.display = 'block';
            }

            this.addLogEntry('Switched to Camera mode', 'info');

        } else if (mode === 'image') {
            // Stop camera if running
            if (this.state.isRunning) {
                this.stopCounting();
            }

            // Hide camera elements
            this.elements.permissionOverlay.style.display = 'none';
            this.elements.uploadOverlay.style.display = this.state.imageLoaded ? 'none' : 'flex';
            this.elements.videoElement.style.display = 'none';
            this.elements.btnSwitchCamera.style.display = 'none';
            this.elements.btnUploadImage.style.display = 'flex';

            // Show uploaded image if loaded
            if (this.state.imageLoaded) {
                this.elements.uploadedImage.style.display = 'block';
            }

            this.addLogEntry('Switched to Image mode', 'info');
        }
    }

    // ========================================================================
    // IMAGE UPLOAD HANDLING
    // ========================================================================

    handleImageUpload(file) {
        // Validate file type
        if (!file.type.startsWith('image/')) {
            this.showToast('Invalid File', 'Please upload an image file');
            return;
        }

        // Validate file size (max 10MB)
        if (file.size > 10 * 1024 * 1024) {
            this.showToast('File Too Large', 'Maximum file size is 10MB');
            return;
        }

        const reader = new FileReader();

        reader.onload = (e) => {
            const img = this.elements.uploadedImage;
            img.src = e.target.result;

            img.onload = () => {
                // Hide upload overlay, show image
                this.elements.uploadOverlay.style.display = 'none';
                img.style.display = 'block';

                this.state.imageLoaded = true;

                // Resize canvas to match image
                this.elements.canvasElement.width = img.naturalWidth;
                this.elements.canvasElement.height = img.naturalHeight;

                // Draw image on canvas
                const ctx = this.elements.canvasElement.getContext('2d');
                ctx.drawImage(img, 0, 0);

                this.addLogEntry(`Image loaded: ${file.name}`, 'success');
                this.showToast('Image Loaded', 'Click "Analyze Image" to detect packets');

                // Enable the analyze button by updating start button text
                this.elements.btnStartStop.innerHTML = '<i class="bi bi-search"></i><span>Analyze Image</span>';
                this.elements.btnReset.disabled = false;

                // Auto-analyze the image
                this.processUploadedImage();
            };
        };

        reader.onerror = () => {
            this.showToast('Error', 'Failed to read image file');
        };

        reader.readAsDataURL(file);
    }

    async processUploadedImage() {
        if (!this.state.imageLoaded || this.state.isProcessing) return;

        this.state.isProcessing = true;
        this.updateStatus('processing', 'Analyzing image...');

        const startTime = Date.now();

        try {
            // Get base64 from uploaded image
            const img = this.elements.uploadedImage;
            const tempCanvas = document.createElement('canvas');

            // Calculate dimensions
            let width = img.naturalWidth;
            let height = img.naturalHeight;

            if (width > this.config.maxFrameWidth) {
                const ratio = this.config.maxFrameWidth / width;
                width = this.config.maxFrameWidth;
                height = Math.round(height * ratio);
            }

            tempCanvas.width = width;
            tempCanvas.height = height;

            const ctx = tempCanvas.getContext('2d');
            ctx.drawImage(img, 0, 0, width, height);

            const dataUrl = tempCanvas.toDataURL('image/jpeg', this.config.jpegQuality);
            const base64Image = dataUrl.replace(/^data:image\/jpeg;base64,/, '');

            // Send to backend
            const response = await this.sendToBackend(base64Image);

            if (response.success) {
                // Re-classify generic labels using color analysis
                response.predictions = response.predictions.map(pred => {
                    const cls = (pred.class || '').toLowerCase();
                    if (cls === 'packaging' || cls === 'milk_packet' || cls === 'packet' || cls === '') {
                        const newClass = this.renderer.analyzeBoxColor(img, pred, response.image);
                        return { ...pred, class: newClass };
                    }
                    return pred;
                });

                const detectionCount = response.predictions.length;

                // Draw detections on canvas
                this.drawImageDetections(response.predictions, response.image);

                // Update stats
                this.elements.totalCount.textContent = detectionCount;
                this.elements.currentDetections.textContent = detectionCount;

                // Calculate average confidence
                if (detectionCount > 0) {
                    const avgConf = response.predictions.reduce((sum, p) => sum + p.confidence, 0) / detectionCount;
                    this.elements.avgConfidence.textContent = `${Math.round(avgConf * 100)}%`;
                }

                // Update latency
                this.elements.latencyValue.textContent = `${response.latency}ms`;

                this.updateStatus('online', 'Analysis complete');
                this.addLogEntry(`Detected ${detectionCount} packet(s) in image`, 'success');
                this.showToast('Analysis Complete', `Found ${detectionCount} milk packet(s)`);

                // Update color breakdown and tray count for image
                const classCounts = {};
                let imageTrayCount = 0;
                let imagePacketCount = 0;

                response.predictions.forEach(p => {
                    const cls = p.class || 'Packet';
                    if (cls.toLowerCase().includes('tray') || cls.toLowerCase().includes('crate')) {
                        imageTrayCount++;
                    } else {
                        imagePacketCount++;
                        classCounts[cls] = (classCounts[cls] || 0) + 1;
                    }
                });
                
                this.elements.totalCount.textContent = imagePacketCount;
                this.elements.trayCount.textContent = imageTrayCount;
                this.renderColorBreakdown(classCounts);

                // Save each detection to Supabase
                response.predictions.forEach(p => {
                    const cls = p.class || 'Packet';
                    const isTray = cls.toLowerCase().includes('tray') || cls.toLowerCase().includes('crate');
                    
                    this.saveDetectionToServer({
                        session_id: this.sessionId,
                        type: isTray ? 'tray' : 'packet',
                        class_name: cls,
                        confidence: p.confidence,
                        tray_id: isTray ? 'upload_tray' : null // Image mode doesn't track nesting IDs the same way
                    });
                });

            } else {
                this.updateStatus('offline', 'Analysis failed');
                this.addLogEntry(`Analysis error: ${response.error}`, 'error');
            }

        } catch (error) {
            console.error('Image processing error:', error);
            this.updateStatus('offline', 'Error');
            this.addLogEntry(`Processing error: ${error.message}`, 'error');
        } finally {
            this.state.isProcessing = false;
        }
    }

    drawImageDetections(predictions, imageInfo) {
        const canvas = this.elements.canvasElement;
        const ctx = canvas.getContext('2d');
        const img = this.elements.uploadedImage;

        // Resize canvas to match display size
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;

        // Draw original image
        ctx.drawImage(img, 0, 0);

        // Calculate scale factors
        const scaleX = imageInfo ? canvas.width / imageInfo.width : 1;
        const scaleY = imageInfo ? canvas.height / imageInfo.height : 1;

        // Draw each detection
        for (const pred of predictions) {
            const x = (pred.x - pred.width / 2) * scaleX;
            const y = (pred.y - pred.height / 2) * scaleY;
            const width = pred.width * scaleX;
            const height = pred.height * scaleY;

            // Use renderer's class color for consistency
            const color = this.renderer.getClassColor(pred.class);

            // Draw box
            ctx.strokeStyle = color;
            ctx.lineWidth = 3;
            ctx.strokeRect(x, y, width, height);

            // Draw corner accents
            const cornerLength = Math.min(15, width / 4, height / 4);
            ctx.strokeStyle = color;
            ctx.lineWidth = 4;
            ctx.lineCap = 'round';

            // Top-left
            ctx.beginPath();
            ctx.moveTo(x, y + cornerLength);
            ctx.lineTo(x, y);
            ctx.lineTo(x + cornerLength, y);
            ctx.stroke();

            // Top-right
            ctx.beginPath();
            ctx.moveTo(x + width - cornerLength, y);
            ctx.lineTo(x + width, y);
            ctx.lineTo(x + width, y + cornerLength);
            ctx.stroke();

            // Bottom-right
            ctx.beginPath();
            ctx.moveTo(x + width, y + height - cornerLength);
            ctx.lineTo(x + width, y + height);
            ctx.lineTo(x + width - cornerLength, y + height);
            ctx.stroke();

            // Bottom-left
            ctx.beginPath();
            ctx.moveTo(x + cornerLength, y + height);
            ctx.lineTo(x, y + height);
            ctx.lineTo(x, y + height - cornerLength);
            ctx.stroke();

            // Draw label
            const label = `${pred.class || 'Packet'} ${Math.round(pred.confidence * 100)}%`;
            ctx.font = 'bold 14px Inter, sans-serif';
            const textWidth = ctx.measureText(label).width;

            // Label background
            ctx.fillStyle = color;
            ctx.fillRect(x, y - 24, textWidth + 12, 22);

            // Label text
            ctx.fillStyle = '#ffffff';
            ctx.fillText(label, x + 6, y - 8);
        }
    }

    // ========================================================================
    // CAMERA HANDLING
    // ========================================================================

    async requestCamera() {
        try {
            this.updateStatus('processing', 'Requesting camera...');

            const constraints = {
                video: {
                    facingMode: this.currentCamera,
                    width: { ideal: this.config.maxFrameWidth },
                    height: { ideal: this.config.maxFrameHeight }
                },
                audio: false
            };

            this.stream = await navigator.mediaDevices.getUserMedia(constraints);
            this.elements.videoElement.srcObject = this.stream;

            await this.elements.videoElement.play();

            // Hide permission overlay
            this.elements.permissionOverlay.style.display = 'none';

            this.state.cameraReady = true;
            this.updateStatus('online', 'Camera ready');

            // Start render loop
            this.startRenderLoop();

            this.addLogEntry('Camera initialized successfully', 'success');

        } catch (error) {
            console.error('Camera error:', error);
            this.updateStatus('offline', 'Camera denied');
            this.addLogEntry(`Camera error: ${error.message}`, 'error');
            this.showToast('Camera Error', error.message);
        }
    }

    async switchCamera() {
        if (!this.state.cameraReady) return;

        // Toggle camera
        this.currentCamera = this.currentCamera === 'environment' ? 'user' : 'environment';

        // Stop current stream
        if (this.stream) {
            this.stream.getTracks().forEach(track => track.stop());
        }

        // Request new camera
        await this.requestCamera();
    }

    toggleFullscreen() {
        if (!document.fullscreenElement) {
            this.elements.videoWrapper.requestFullscreen();
        } else {
            document.exitFullscreen();
        }
    }

    // ========================================================================
    // COUNTING CONTROL
    // ========================================================================

    toggleCounting() {
        if (!this.state.cameraReady) {
            this.showToast('Camera Required', 'Please enable camera first');
            return;
        }

        if (this.state.isRunning) {
            this.stopCounting();
        } else {
            this.startCounting();
        }
    }

    startCounting() {
        this.state.isRunning = true;

        // Update button
        this.elements.btnStartStop.classList.add('active');
        this.elements.btnStartStop.innerHTML = '<i class="bi bi-pause-fill"></i><span>Pause</span>';

        // Enable reset button
        this.elements.btnReset.disabled = false;

        // Start capture loop
        this.startCaptureLoop();

        // Start session timer
        this.startSessionTimer();

        this.updateStatus('online', 'Counting active');
        this.addLogEntry('Counting started', 'success');
    }

    stopCounting() {
        this.state.isRunning = false;

        // Update button
        this.elements.btnStartStop.classList.remove('active');
        this.elements.btnStartStop.innerHTML = '<i class="bi bi-play-fill"></i><span>Start Counting</span>';

        // Stop capture loop
        this.stopCaptureLoop();

        // Stop session timer
        this.stopSessionTimer();

        this.updateStatus('online', 'Paused');
        this.addLogEntry('Counting paused', 'warning');
    }

    resetCounter() {
        // Reset tracker
        this.tracker.reset();

        // Reset UI
        this.elements.totalCount.textContent = '0';
        this.elements.currentDetections.textContent = '0';
        this.elements.avgConfidence.textContent = '--%';
        this.elements.packetsPerMin.textContent = '0';
        this.elements.sessionDuration.textContent = 'Session: 00:00:00';
        this.elements.trayCount.textContent = '0';
        this.elements.colorBreakdown.innerHTML = '<div class="color-empty">No packets detected</div>';

        // Clear log
        this.clearLog();

        // Restart session timer if running
        if (this.state.isRunning) {
            this.stopSessionTimer();
            this.startSessionTimer();
        }

        this.addLogEntry('Counter reset', 'warning');
        this.showToast('Counter Reset', 'All counts have been cleared');
    }

    // ========================================================================
    // CAPTURE LOOP
    // ========================================================================

    startCaptureLoop() {
        if (this.captureInterval) {
            clearInterval(this.captureInterval);
        }

        this.captureInterval = setInterval(() => {
            if (this.state.isRunning && !this.state.isProcessing) {
                this.captureAndProcess();
            }
        }, this.config.captureInterval);
    }

    stopCaptureLoop() {
        if (this.captureInterval) {
            clearInterval(this.captureInterval);
            this.captureInterval = null;
        }
    }

    async captureAndProcess() {
        if (!this.state.cameraReady || this.state.isProcessing) return;

        this.state.isProcessing = true;
        const startTime = Date.now();

        try {
            // Capture frame to temporary canvas
            const frame = this.captureFrame();

            // Send to backend
            const response = await this.sendToBackend(frame);

            if (response.success) {
                // Re-classify generic labels using color analysis
                response.predictions = response.predictions.map(pred => {
                    const cls = (pred.class || '').toLowerCase();
                    if (cls === 'packaging' || cls === 'milk_packet' || cls === 'packet' || cls === '') {
                        const newClass = this.renderer.analyzeBoxColor(this.elements.videoElement, pred, response.image);
                        return { ...pred, class: newClass };
                    }
                    return pred;
                });

                // Process detections through tracker
                const result = this.tracker.processFrame(response.predictions);

                // Update UI
                this.updateStatsUI(result, response);

                // Store tracks for rendering
                this.currentTracks = result.tracks;
                this.currentImageInfo = response.image;
            } else {
                console.error('API error:', response.error);
            }

        } catch (error) {
            console.error('Processing error:', error);
            this.updateStatus('offline', 'API Error');
        } finally {
            this.state.isProcessing = false;
            this.stats.latency = Date.now() - startTime;
        }
    }

    captureFrame() {
        // Create temporary canvas for capture
        const tempCanvas = document.createElement('canvas');
        const video = this.elements.videoElement;

        // Calculate dimensions maintaining aspect ratio
        let width = video.videoWidth;
        let height = video.videoHeight;

        if (width > this.config.maxFrameWidth) {
            const ratio = this.config.maxFrameWidth / width;
            width = this.config.maxFrameWidth;
            height = Math.round(height * ratio);
        }

        if (height > this.config.maxFrameHeight) {
            const ratio = this.config.maxFrameHeight / height;
            height = this.config.maxFrameHeight;
            width = Math.round(width * ratio);
        }

        tempCanvas.width = width;
        tempCanvas.height = height;

        const ctx = tempCanvas.getContext('2d');
        ctx.drawImage(video, 0, 0, width, height);

        // Convert to base64 JPEG
        const dataUrl = tempCanvas.toDataURL('image/jpeg', this.config.jpegQuality);

        // Remove data URL prefix
        return dataUrl.replace(/^data:image\/jpeg;base64,/, '');
    }

    async sendToBackend(base64Image) {
        const response = await fetch('/api/detect', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ image: base64Image })
        });

        return await response.json();
    }

    // ========================================================================
    // RENDER LOOP
    // ========================================================================

    startRenderLoop() {
        const render = () => {
            // Render video frame with overlays
            this.renderer.render(
                this.currentTracks || [],
                this.currentImageInfo
            );

            // Update FPS display
            const fps = this.renderer.getFps();
            const fpsValue = this.elements.fpsCounter?.querySelector('.fps-value');
            if (fpsValue) fpsValue.textContent = fps;

            requestAnimationFrame(render);
        };

        requestAnimationFrame(render);
    }

    // ========================================================================
    // SESSION TIMER
    // ========================================================================

    startSessionTimer() {
        const startTime = Date.now();

        this.sessionTimer = setInterval(() => {
            const elapsed = Math.floor((Date.now() - startTime) / 1000);
            const hours = Math.floor(elapsed / 3600);
            const minutes = Math.floor((elapsed % 3600) / 60);
            const seconds = elapsed % 60;

            const formatted = [hours, minutes, seconds]
                .map(v => v.toString().padStart(2, '0'))
                .join(':');

            if (this.elements.sessionDuration) {
                this.elements.sessionDuration.textContent = `Session: ${formatted}`;
            }
        }, 1000);
    }

    stopSessionTimer() {
        if (this.sessionTimer) {
            clearInterval(this.sessionTimer);
            this.sessionTimer = null;
        }
    }

    // ========================================================================
    // UI UPDATES
    // ========================================================================

    updateStatsUI(result, response) {
        // Total count
        this.elements.totalCount.textContent = result.totalCount;

        // Current detections
        this.elements.currentDetections.textContent = result.currentFrameDetections;

        // Average confidence
        if (result.averageConfidence > 0) {
            const confPercent = Math.round(result.averageConfidence * 100);
            this.elements.avgConfidence.textContent = `${confPercent}%`;

            // Update confidence indicator color
            const icon = this.elements.confidenceIcon;
            icon.classList.remove('low', 'medium', 'high');
            if (confPercent < 50) {
                icon.classList.add('low');
            } else if (confPercent < 75) {
                icon.classList.add('medium');
            } else {
                icon.classList.add('high');
            }
        }

        // Latency
        this.elements.latencyValue.textContent = `${response.latency}ms`;

        // Packets per minute
        const stats = this.tracker.getStats();
        this.elements.packetsPerMin.textContent = stats.packetsPerMinute;

        // Tray count
        this.elements.trayCount.textContent = result.trayCount;

        // Color breakdown
        this.renderColorBreakdown(result.classCounts);

        // Animate count if new
        if (result.newCountsThisFrame > 0) {
            this.elements.totalCount.classList.add('count-bump');
            setTimeout(() => {
                this.elements.totalCount.classList.remove('count-bump');
            }, 300);
        }
    }

    renderColorBreakdown(classCounts) {
        const container = this.elements.colorBreakdown;
        const classes = Object.keys(classCounts);

        if (classes.length === 0) {
            container.innerHTML = '<div class="color-empty">No packets detected</div>';
            return;
        }

        // Sort by count (descending)
        const sortedEntries = Object.entries(classCounts)
            .sort((a, b) => b[1] - a[1]);

        // Show only the highest color (top 1) without counts
        const topClass = sortedEntries[0][0];
        const color = this.renderer.getClassColor(topClass);

        container.innerHTML = `
            <div class="color-item highest-only fade-in">
                <div class="color-info">
                    <span class="color-dot" style="background: ${color}"></span>
                    <span class="color-name" style="font-size: 1.5rem; font-weight: 700;">${topClass.split(' ')[0]}</span>
                </div>
            </div>
        `;
    }

    updateStatus(state, message) {
        const dot = this.elements.statusIndicator.querySelector('.status-dot');
        const text = this.elements.statusIndicator.querySelector('.status-text');

        dot.className = 'status-dot ' + state;
        text.textContent = message;

        this.state.apiConnected = (state === 'online');
    }

    onNewCount(data) {
        const time = new Date().toLocaleTimeString();
        const confidence = Math.round(data.confidence * 100);
        const className = data.class || 'Packet';
        
        if (className.toLowerCase().includes('tray') || className.toLowerCase().includes('crate')) {
            this.addLogEntry(`Tray #${data.trayCount} crossed`, 'info');
            this.updateTrayBreakdown(data.totalContents || {});
            
            // Save to Supabase
            this.saveDetectionToServer({
                session_id: this.sessionId,
                type: 'tray',
                class_name: className,
                confidence: data.confidence,
                tray_id: data.trackId.toString()
            });
        } else {
            this.addLogEntry(`${className} packet #${data.count} counted`, 'success');
            if (data.trayContents) {
                this.updateTrayBreakdown(data.trayContents);
            }

            // Save to Supabase
            this.saveDetectionToServer({
                session_id: this.sessionId,
                type: 'packet',
                class_name: className,
                confidence: data.confidence,
                tray_id: data.trayId ? data.trayId.toString() : null
            });
        }
    }

    async saveDetectionToServer(detectionData) {
        try {
            const response = await fetch('/api/save-detection', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(detectionData)
            });
            const result = await response.json();
            if (!result.success) {
                console.warn('⚠️ Failed to save to Supabase:', result.message);
            }
        } catch (error) {
            console.error('❌ Database Sync Error:', error.message);
        }
    }

    generateSessionId() {
        return 'session_' + Math.random().toString(36).substr(2, 9) + '_' + Date.now();
    }

    updateTrayBreakdown(contents) {
        const card = document.getElementById('trayDetailCard');
        const container = document.getElementById('trayPacketBreakdown');
        
        if (!card || !container) return;
        
        const entries = Object.entries(contents);
        if (entries.length === 0) {
            card.style.display = 'none';
            return;
        }

        card.style.display = 'block';
        container.innerHTML = entries.map(([color, count]) => {
            const colorValue = this.renderer.getClassColor(color);
            return `
                <div class="tray-packet-chip fade-in">
                    <span class="tray-packet-dot" style="background: ${colorValue}"></span>
                    <span>${count}x ${color.split(' ')[0]}</span>
                </div>
            `;
        }).join('');
    }

    // ========================================================================
    // LOG MANAGEMENT
    // ========================================================================

    addLogEntry(message, type = 'info') {
        const logContent = this.elements.logContent;

        // Remove empty state if present
        const emptyState = logContent.querySelector('.log-empty');
        if (emptyState) {
            emptyState.remove();
        }

        // Create entry
        const entry = document.createElement('div');
        entry.className = `log-entry ${type} fade-in`;

        const time = new Date().toLocaleTimeString();
        entry.innerHTML = `
            <span class="log-time">${time}</span>
            <span class="log-message">${message}</span>
        `;

        // Add to top
        logContent.insertBefore(entry, logContent.firstChild);

        // Limit entries
        while (logContent.children.length > 50) {
            logContent.removeChild(logContent.lastChild);
        }
    }

    clearLog() {
        this.elements.logContent.innerHTML = `
            <div class="log-empty">
                <i class="bi bi-inbox"></i>
                <span>No activity yet</span>
            </div>
        `;
    }

    // ========================================================================
    // SETTINGS
    // ========================================================================

    loadSettings() {
        const saved = localStorage.getItem('milkcount_settings');
        if (saved) {
            try {
                const settings = JSON.parse(saved);
                Object.assign(this.config, settings);

                // Update UI
                this.elements.confidenceSlider.value = this.config.confidenceThreshold * 100;
                this.elements.confidenceValue.textContent = `${this.config.confidenceThreshold * 100}%`;

                this.elements.intervalSlider.value = this.config.captureInterval;
                this.elements.intervalValue.textContent = `${this.config.captureInterval}ms`;

                this.elements.framesSlider.value = this.config.consecutiveFrames;
                this.elements.framesValue.textContent = this.config.consecutiveFrames;

                this.elements.lowLightMode.checked = this.config.lowLightMode;
                this.elements.showBboxes.checked = this.config.showBoundingBoxes;

            } catch (e) {
                console.error('Error loading settings:', e);
            }
        }
    }

    saveSettings() {
        // Read from UI
        this.config.confidenceThreshold = parseInt(this.elements.confidenceSlider.value) / 100;
        this.config.captureInterval = parseInt(this.elements.intervalSlider.value);
        this.config.consecutiveFrames = parseInt(this.elements.framesSlider.value);
        this.config.lowLightMode = this.elements.lowLightMode.checked;
        this.config.showBoundingBoxes = this.elements.showBboxes.checked;

        // Update tracker config
        this.tracker.updateConfig({
            confidenceThreshold: this.config.confidenceThreshold,
            consecutiveFramesThreshold: this.config.consecutiveFrames
        });

        // Update renderer config
        this.renderer.updateConfig({
            lowLightMode: this.config.lowLightMode,
            showBoundingBoxes: this.config.showBoundingBoxes
        });

        // Update low light badge
        if (this.elements.lowLightBadge) {
            this.elements.lowLightBadge.style.display = this.config.lowLightMode ? 'flex' : 'none';
        }

        // Restart capture loop with new interval
        if (this.state.isRunning) {
            this.stopCaptureLoop();
            this.startCaptureLoop();
        }

        // Save to localStorage
        localStorage.setItem('milkcount_settings', JSON.stringify({
            confidenceThreshold: this.config.confidenceThreshold,
            captureInterval: this.config.captureInterval,
            consecutiveFrames: this.config.consecutiveFrames,
            lowLightMode: this.config.lowLightMode,
            showBoundingBoxes: this.config.showBoundingBoxes
        }));

        this.showToast('Settings Saved', 'Your preferences have been updated');
        this.addLogEntry('Settings updated', 'info');
    }

    // ========================================================================
    // API HEALTH CHECK
    // ========================================================================

    async checkApiHealth() {
        try {
            const response = await fetch('/api/health');
            const data = await response.json();

            if (data.status === 'online') {
                this.updateStatus('online', 'Ready');
                this.addLogEntry('Connected to AI service', 'success');
            } else {
                this.updateStatus('offline', 'API offline');
            }
        } catch (error) {
            console.error('Health check failed:', error);
            this.updateStatus('offline', 'API unreachable');
            this.addLogEntry('Failed to connect to AI service', 'error');
        }
    }

    // ========================================================================
    // TOAST NOTIFICATIONS
    // ========================================================================

    showToast(title, message) {
        this.elements.toastTitle.textContent = title;
        this.elements.toastBody.textContent = message;

        const toast = new bootstrap.Toast(this.elements.notificationToast);
        toast.show();
    }

    async saveDetectionToServer(detectionData) {
        try {
            const response = await fetch('/api/save-detection', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(detectionData)
            });
            const result = await response.json();
            if (!result.success) {
                console.warn('⚠️ Failed to save to Supabase:', result.message);
            }
        } catch (error) {
            console.error('❌ Database Sync Error:', error.message);
        }
    }

    generateSessionId() {
        return 'session_' + Math.random().toString(36).substr(2, 9) + '_' + Date.now();
    }
}

// ============================================================================
// INITIALIZE APP ON DOM READY
// ============================================================================

document.addEventListener('DOMContentLoaded', () => {
    window.app = new MilkCountApp();
});
