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
     * Get color for a specific class
     */
    getClassColor(className) {
        if (!className) return this.config.boxColor;
        
        const cls = className.toLowerCase();
        
        if (cls.includes('blue')) return '#3b82f6';
        if (cls.includes('red')) return '#ef4444';
        if (cls.includes('orange')) return '#f97316';
        if (cls.includes('green')) return '#22c55e';
        if (cls.includes('tray')) return '#7c3aed'; // Purple for trays
        
        return this.config.boxColor; // Default
    }

    /**
     * Draw label with confidence and status
     */
    drawLabel(track, x, y, defaultColor) {
        const padding = this.config.labelPadding;
        const color = this.getClassColor(track.class);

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

    /**
     * Analyze the color of a detection box using grid sampling
     * prioritizes vibrant colors by filtering out white/gray neutral pixels
     */
    analyzeBoxColor(source, box, imageInfo) {
        try {
            // Create temp canvas for sampling
            const sampleCanvas = document.createElement('canvas');
            const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
            
            const sourceWidth = source.videoWidth || source.naturalWidth;
            const sourceHeight = source.videoHeight || source.naturalHeight;
            
            const scaleX = imageInfo ? sourceWidth / imageInfo.width : 1;
            const scaleY = imageInfo ? sourceHeight / imageInfo.height : 1;
            
            const x = (box.x - box.width / 2) * scaleX;
            const y = (box.y - box.height / 2) * scaleY;
            const width = box.width * scaleX;
            const height = box.height * scaleY;

            // Define grid (3x3 sampling points across the box)
            const cols = 3;
            const rows = 3;
            const colorBuckets = { 'Orange': 0, 'Blue': 0, 'Red': 0, 'Green': 0, 'Neutral': 0 };

            sampleCanvas.width = 1;
            sampleCanvas.height = 1;

            for (let r_idx = 0; r_idx < rows; r_idx++) {
                for (let c_idx = 0; c_idx < cols; c_idx++) {
                    // Use inner 70% of the box to avoid background (crate) bleed
                    const innerScale = 0.7;
                    const sampleX = x + (width * (1 - innerScale) / 2) + (width * innerScale * (c_idx + 1) / (cols + 1));
                    const sampleY = y + (height * (1 - innerScale) / 2) + (height * innerScale * (r_idx + 1) / (rows + 1));

                    // Sample 5x5 area around point for stability
                    sampleCtx.clearRect(0, 0, 1, 1);
                    sampleCtx.drawImage(
                        source,
                        Math.max(0, sampleX - 2), Math.max(0, sampleY - 2), 
                        5, 5,
                        0, 0, 1, 1
                    );

                    const data = sampleCtx.getImageData(0, 0, 1, 1).data;
                    const r = data[0], g = data[1], b = data[2];

                    // HSV conversion
                    const max = Math.max(r, g, b);
                    const min = Math.min(r, g, b);
                    const delta = max - min;
                    const s = max === 0 ? 0 : delta / max;
                    const v = max / 255;

                    // FILTER neutrals (White, Gray, Black)
                    // If saturation is low or brightness is extreme, it's neutral packaging
                    if (s < 0.22 || v < 0.15 || v > 0.95) {
                        colorBuckets['Neutral']++;
                        continue;
                    }

                    // Hue calculation
                    let h = 0;
                    if (delta !== 0) {
                        if (max === r) h = ((g - b) / delta) % 6;
                        else if (max === g) h = (b - r) / delta + 2;
                        else h = (r - g) / delta + 4;
                        h = Math.round(h * 60);
                        if (h < 0) h += 360;
                    }

                    // Categorize based on Hue
                    // Merge Red into Orange for brand consistency (most red is actually orange ink)
                    if ((h >= 0 && h <= 55) || (h >= 345)) colorBuckets['Orange']++; 
                    else if (h > 180 && h <= 275) colorBuckets['Blue']++; 
                    else if (h > 60 && h <= 170) colorBuckets['Green']++;
                    else colorBuckets['Neutral']++;
                }
            }

            // Find dominant vibrant color
            let dominantColor = 'Neutral';
            let maxVotes = 0;

            for (const [color, votes] of Object.entries(colorBuckets)) {
                if (color === 'Neutral') continue;
                if (votes > maxVotes) {
                    maxVotes = votes;
                    dominantColor = color;
                }
            }

            // Fallback to White if no vibrant color found
            if (dominantColor === 'Neutral' || maxVotes === 0) {
                return 'White Packet';
            }

            return `${dominantColor} Packet`;
        } catch (error) {
            console.warn('Robust color analysis failed:', error);
            return 'Packet';
        }
    }
}

// Export for use in other modules
window.CanvasRenderer = CanvasRenderer;
