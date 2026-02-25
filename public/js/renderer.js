/**
 * ============================================================================
 * CANVAS RENDERER - Detection Visualization
 * ============================================================================
 * 
 * Handles rendering of video frames and detection overlays on canvas.
 * Features:
 * - Bounding box drawing with labels
 * - Confidence score display
 * - Track ID visualization
 * - Low-light enhancement filter
 * ============================================================================
 */

class CanvasRenderer {
    constructor(canvas, video) {
        this.canvas = canvas;
        this.video = video;
        this.ctx = canvas.getContext('2d');

        // Configuration
        this.config = {
            showBoundingBoxes: true,
            showLabels: true,
            showConfidence: true,
            showTrackId: false,
            lowLightMode: false,

            // Visual style
            boxColor: '#00d4ff',
            boxColorCounted: '#22c55e',
            boxColorUncounted: '#f59e0b',
            boxLineWidth: 2,
            labelFont: '12px Inter, sans-serif',
            labelPadding: 4
        };

        // FPS calculation
        this.frameCount = 0;
        this.lastFpsUpdate = Date.now();
        this.currentFps = 0;
    }

    /**
     * Resize canvas to match video dimensions
     */
    resize() {
        if (this.video.videoWidth && this.video.videoHeight) {
            this.canvas.width = this.video.videoWidth;
            this.canvas.height = this.video.videoHeight;
        }
    }

    /**
     * Render a frame with detection overlays
     * @param {Array} tracks - Array of track objects to render
     * @param {Object} imageInfo - Original image dimensions from API
     */
    render(tracks = [], imageInfo = null) {
        // Resize canvas if needed
        if (this.canvas.width !== this.video.videoWidth ||
            this.canvas.height !== this.video.videoHeight) {
            this.resize();
        }

        // Clear canvas
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        // Draw video frame
        if (this.config.lowLightMode) {
            // Apply brightness/contrast enhancement
            this.ctx.filter = 'brightness(1.3) contrast(1.1)';
        } else {
            this.ctx.filter = 'none';
        }

        this.ctx.drawImage(this.video, 0, 0, this.canvas.width, this.canvas.height);

        // Reset filter
        this.ctx.filter = 'none';

        // Draw bounding boxes
        if (this.config.showBoundingBoxes && tracks.length > 0) {
            this.drawBoundingBoxes(tracks, imageInfo);
        }

        // Update FPS
        this.updateFps();
    }

    /**
     * Draw bounding boxes for all tracks
     */
    drawBoundingBoxes(tracks, imageInfo) {
        // Calculate scale factors if image dimensions differ from canvas
        const scaleX = imageInfo ? this.canvas.width / imageInfo.width : 1;
        const scaleY = imageInfo ? this.canvas.height / imageInfo.height : 1;

        for (const track of tracks) {
            const box = track.box;

            // Scale coordinates
            const x = (box.x - box.width / 2) * scaleX;
            const y = (box.y - box.height / 2) * scaleY;
            const width = box.width * scaleX;
            const height = box.height * scaleY;

            // Choose color based on counted status
            let color;
            if (track.counted) {
                color = this.config.boxColorCounted;
            } else if (track.consecutiveFrames >= 2) {
                color = this.config.boxColorUncounted;
            } else {
                color = this.config.boxColor;
            }

            // Draw box
            this.ctx.strokeStyle = color;
            this.ctx.lineWidth = this.config.boxLineWidth;
            this.ctx.strokeRect(x, y, width, height);

            // Draw corner accents
            this.drawCornerAccents(x, y, width, height, color);

            // Draw label background and text
            if (this.config.showLabels) {
                this.drawLabel(track, x, y, color);
            }
        }
    }

    /**
     * Draw corner accents for a more modern look
     */
    drawCornerAccents(x, y, width, height, color) {
        const cornerLength = Math.min(15, width / 4, height / 4);
        const lineWidth = 3;

        this.ctx.strokeStyle = color;
        this.ctx.lineWidth = lineWidth;
        this.ctx.lineCap = 'round';

        // Top-left corner
        this.ctx.beginPath();
        this.ctx.moveTo(x, y + cornerLength);
        this.ctx.lineTo(x, y);
        this.ctx.lineTo(x + cornerLength, y);
        this.ctx.stroke();

        // Top-right corner
        this.ctx.beginPath();
        this.ctx.moveTo(x + width - cornerLength, y);
        this.ctx.lineTo(x + width, y);
        this.ctx.lineTo(x + width, y + cornerLength);
        this.ctx.stroke();

        // Bottom-right corner
        this.ctx.beginPath();
        this.ctx.moveTo(x + width, y + height - cornerLength);
        this.ctx.lineTo(x + width, y + height);
        this.ctx.lineTo(x + width - cornerLength, y + height);
        this.ctx.stroke();

        // Bottom-left corner
        this.ctx.beginPath();
        this.ctx.moveTo(x + cornerLength, y + height);
        this.ctx.lineTo(x, y + height);
        this.ctx.lineTo(x, y + height - cornerLength);
        this.ctx.stroke();
    }

    /**
     * Draw label with confidence and status
     */
    drawLabel(track, x, y, color) {
        const padding = this.config.labelPadding;

        // Build label text
        let labelText = track.class || 'Packet';
        if (this.config.showConfidence) {
            labelText += ` ${Math.round(track.confidence * 100)}%`;
        }
        if (this.config.showTrackId) {
            labelText += ` #${track.id}`;
        }
        if (track.counted) {
            labelText += ' ✓';
        }

        // Measure text
        this.ctx.font = this.config.labelFont;
        const textMetrics = this.ctx.measureText(labelText);
        const textWidth = textMetrics.width;
        const textHeight = 14;

        // Draw background
        const bgX = x;
        const bgY = y - textHeight - padding * 2;
        const bgWidth = textWidth + padding * 2;
        const bgHeight = textHeight + padding * 2;

        // Adjust if label would go above canvas
        const actualBgY = bgY < 0 ? y + 2 : bgY;

        this.ctx.fillStyle = color;
        this.ctx.globalAlpha = 0.9;
        this.ctx.fillRect(bgX, actualBgY, bgWidth, bgHeight);
        this.ctx.globalAlpha = 1;

        // Draw text
        this.ctx.fillStyle = '#ffffff';
        this.ctx.font = this.config.labelFont;
        this.ctx.fillText(labelText, bgX + padding, actualBgY + textHeight);
    }

    /**
     * Update FPS calculation
     */
    updateFps() {
        this.frameCount++;
        const now = Date.now();
        const elapsed = now - this.lastFpsUpdate;

        if (elapsed >= 1000) {
            this.currentFps = Math.round((this.frameCount * 1000) / elapsed);
            this.frameCount = 0;
            this.lastFpsUpdate = now;
        }
    }

    /**
     * Get current FPS
     */
    getFps() {
        return this.currentFps;
    }

    /**
     * Update configuration
     */
    updateConfig(newConfig) {
        Object.assign(this.config, newConfig);
    }

    /**
     * Draw a placeholder when no video
     */
    drawPlaceholder(message = 'No video feed') {
        this.ctx.fillStyle = '#0a0a1a';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        this.ctx.fillStyle = '#6c6c7c';
        this.ctx.font = '16px Inter, sans-serif';
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        this.ctx.fillText(message, this.canvas.width / 2, this.canvas.height / 2);
        this.ctx.textAlign = 'left';
        this.ctx.textBaseline = 'alphabetic';
    }

    /**
     * Draw processing indicator
     */
    drawProcessingIndicator() {
        // Draw semi-transparent overlay
        this.ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        // Draw spinner
        const centerX = this.canvas.width / 2;
        const centerY = this.canvas.height / 2;
        const radius = 20;
        const angle = (Date.now() / 200) % (Math.PI * 2);

        this.ctx.strokeStyle = '#00d4ff';
        this.ctx.lineWidth = 3;
        this.ctx.lineCap = 'round';

        this.ctx.beginPath();
        this.ctx.arc(centerX, centerY, radius, angle, angle + Math.PI * 1.5);
        this.ctx.stroke();
    }
}

// Export for use in other modules
window.CanvasRenderer = CanvasRenderer;
