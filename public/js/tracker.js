/**
 * ============================================================================
 * OBJECT TRACKER - Smart Counting Logic
 * ============================================================================
 * 
 * Implements temporal consistency tracking to prevent double counting.
 * Uses IOU (Intersection over Union) matching to track objects across frames.
 * 
 * Key Features:
 * - Track objects across multiple frames
 * - Count only when object appears for N consecutive frames
 * - Remove stale tracks after M frames without detection
 * - Assign unique IDs to prevent double counting
 * ============================================================================
 */

class ObjectTracker {
    constructor(options = {}) {
        // Configuration
        this.config = {
            // Minimum IOU to consider same object
            iouThreshold: options.iouThreshold || 0.3,

            // Frames needed to confirm a new detection
            consecutiveFramesThreshold: options.consecutiveFramesThreshold || 3,

            // Frames of absence before removing track
            staleTrackThreshold: options.staleTrackThreshold || 5,

            // Minimum confidence to consider detection
            confidenceThreshold: options.confidenceThreshold || 0.5
        };

        // Active tracks: Map of trackId -> trackData
        this.tracks = new Map();

        // Counter for unique track IDs
        this.nextTrackId = 1;

        // Total confirmed count (packets)
        this.totalCount = 0;

        // Tray count
        this.trayCount = 0;

        // Counts per class
        this.classCounts = {};

        // Counting history for export
        this.countHistory = [];

        // Frame counter for timestamps
        this.frameCount = 0;

        // Session start time
        this.sessionStart = Date.now();

        // Callback for new counts
        this.onNewCount = null;
    }

    /**
     * Check if a point is within a bounding box
     */
    isPointInBox(point, box) {
        const x1 = box.x - box.width / 2;
        const y1 = box.y - box.height / 2;
        const x2 = box.x + box.width / 2;
        const y2 = box.y + box.height / 2;

        return point.x >= x1 && point.x <= x2 && 
               point.y >= y1 && point.y <= y2;
    }

    /**
     * Find the tray containing this packet detection
     */
    findContainingTray(detection) {
        for (const [trackId, track] of this.tracks) {
            const className = track.class || '';
            if (className.toLowerCase().includes('tray') || className.toLowerCase().includes('crate')) {
                if (this.isPointInBox(detection, track.lastBox)) {
                    return track;
                }
            }
        }
        return null;
    }

    /**
     * Calculate Intersection over Union (IOU) between two bounding boxes
     * Boxes are in format: { x, y, width, height } where x,y is center
     */
    calculateIOU(box1, box2) {
        // Convert center coords to corners
        const b1 = {
            x1: box1.x - box1.width / 2,
            y1: box1.y - box1.height / 2,
            x2: box1.x + box1.width / 2,
            y2: box1.y + box1.height / 2
        };

        const b2 = {
            x1: box2.x - box2.width / 2,
            y1: box2.y - box2.height / 2,
            x2: box2.x + box2.width / 2,
            y2: box2.y + box2.height / 2
        };

        // Calculate intersection
        const intersectX1 = Math.max(b1.x1, b2.x1);
        const intersectY1 = Math.max(b1.y1, b2.y1);
        const intersectX2 = Math.min(b1.x2, b2.x2);
        const intersectY2 = Math.min(b1.y2, b2.y2);

        if (intersectX2 < intersectX1 || intersectY2 < intersectY1) {
            return 0; // No intersection
        }

        const intersectionArea = (intersectX2 - intersectX1) * (intersectY2 - intersectY1);

        // Calculate union
        const area1 = box1.width * box1.height;
        const area2 = box2.width * box2.height;
        const unionArea = area1 + area2 - intersectionArea;

        return intersectionArea / unionArea;
    }

    /**
     * Find the best matching track for a detection
     */
    findBestMatch(detection) {
        let bestTrackId = null;
        let bestIOU = 0;

        for (const [trackId, track] of this.tracks) {
            // Only match detections of same class
            if (detection.class !== track.class) continue;

            const iou = this.calculateIOU(detection, track.lastBox);

            if (iou > bestIOU && iou >= this.config.iouThreshold) {
                bestIOU = iou;
                bestTrackId = trackId;
            }
        }

        return { trackId: bestTrackId, iou: bestIOU };
    }

    /**
     * Process a new frame of detections
     * @param {Array} detections - Array of detection objects from Roboflow
     * @returns {Object} - Processing results
     */
    processFrame(detections) {
        this.frameCount++;
        const timestamp = Date.now();

        // Filter by confidence
        const validDetections = detections.filter(d =>
            d.confidence >= this.config.confidenceThreshold
        );

        // Track which existing tracks were matched
        const matchedTrackIds = new Set();
        const newDetections = [];
        let newCountsThisFrame = 0;

        // Match detections to existing tracks
        for (const detection of validDetections) {
            const { trackId, iou } = this.findBestMatch(detection);

            if (trackId !== null && !matchedTrackIds.has(trackId)) {
                // Update existing track
                matchedTrackIds.add(trackId);
                const track = this.tracks.get(trackId);

                track.lastBox = {
                    x: detection.x,
                    y: detection.y,
                    width: detection.width,
                    height: detection.height
                };
                track.confidence = detection.confidence;
                track.consecutiveFrames++;
                track.lastSeenFrame = this.frameCount;
                track.framesAbsent = 0;

                // Check if we should confirm this as a new count
                if (!track.counted && track.consecutiveFrames >= this.config.consecutiveFramesThreshold) {
                    track.counted = true;
                    
                    const className = track.class || 'milk_packet';
                    
                    if (className.toLowerCase().includes('tray') || className.toLowerCase().includes('crate')) {
                        this.trayCount++;
                        // Initialize contents for tray tracking
                        track.contents = {};
                        track.packetCount = 0;
                    } else {
                        this.totalCount++;
                        
                        // Check if this packet is inside a tray
                        const containingTray = this.findContainingTray(detection);
                        if (containingTray) {
                            containingTray.packetCount++;
                            containingTray.contents[className] = (containingTray.contents[className] || 0) + 1;
                            track.inTray = containingTray.id;
                        }
                    }

                    // Update class counts
                    this.classCounts[className] = (this.classCounts[className] || 0) + 1;

                    newCountsThisFrame++;

                    // Record in history
                    this.countHistory.push({
                        id: this.totalCount,
                        trackId: trackId,
                        timestamp: timestamp,
                        frameNumber: this.frameCount,
                        confidence: track.confidence,
                        class: className,
                        boundingBox: { ...track.lastBox }
                    });

                    // Trigger callback
                    if (this.onNewCount) {
                        this.onNewCount({
                            count: this.totalCount,
                            trackId: trackId,
                            confidence: track.confidence,
                            class: className,
                            trayCount: this.trayCount,
                            trayContents: track.inTray ? this.tracks.get(track.inTray).contents : null,
                            totalContents: track.contents || null // If this is a tray, pass its full contents
                        });
                    }
                }
            } else {
                // New detection - create new track
                newDetections.push(detection);
            }
        }

        // Create new tracks for unmatched detections
        for (const detection of newDetections) {
            // Check if this detection overlaps with any existing track
            const { trackId } = this.findBestMatch(detection);
            if (trackId !== null) continue; // Skip if overlapping

            const newTrackId = this.nextTrackId++;
            this.tracks.set(newTrackId, {
                id: newTrackId,
                lastBox: {
                    x: detection.x,
                    y: detection.y,
                    width: detection.width,
                    height: detection.height
                },
                confidence: detection.confidence,
                class: detection.class || 'milk_packet',
                consecutiveFrames: 1,
                firstSeenFrame: this.frameCount,
                lastSeenFrame: this.frameCount,
                framesAbsent: 0,
                counted: false
            });
        }

        // Update absence count for unmatched tracks and remove stale ones
        const staleTrackIds = [];
        for (const [trackId, track] of this.tracks) {
            if (!matchedTrackIds.has(trackId)) {
                track.framesAbsent++;
                track.consecutiveFrames = 0; // Reset consecutive count

                if (track.framesAbsent >= this.config.staleTrackThreshold) {
                    staleTrackIds.push(trackId);
                }
            }
        }

        // Remove stale tracks
        for (const trackId of staleTrackIds) {
            this.tracks.delete(trackId);
        }

        // Calculate average confidence
        let avgConfidence = 0;
        if (validDetections.length > 0) {
            avgConfidence = validDetections.reduce((sum, d) => sum + d.confidence, 0) / validDetections.length;
        }

        return {
            totalCount: this.totalCount,
            trayCount: this.trayCount,
            classCounts: this.classCounts,
            currentFrameDetections: validDetections.length,
            activeTracks: this.tracks.size,
            newCountsThisFrame: newCountsThisFrame,
            averageConfidence: avgConfidence,
            tracks: this.getActiveTracks()
        };
    }

    /**
     * Get all active tracks with their current state
     */
    getActiveTracks() {
        const tracks = [];
        for (const [trackId, track] of this.tracks) {
            tracks.push({
                id: trackId,
                box: track.lastBox,
                confidence: track.confidence,
                class: track.class,
                consecutiveFrames: track.consecutiveFrames,
                counted: track.counted
            });
        }
        return tracks;
    }

    /**
     * Reset the tracker
     */
    reset() {
        this.tracks.clear();
        this.nextTrackId = 1;
        this.totalCount = 0;
        this.trayCount = 0;
        this.classCounts = {};
        this.countHistory = [];
        this.frameCount = 0;
        this.sessionStart = Date.now();
    }

    /**
     * Update configuration
     */
    updateConfig(newConfig) {
        Object.assign(this.config, newConfig);
    }

    /**
     * Get session statistics
     */
    getStats() {
        const sessionDuration = (Date.now() - this.sessionStart) / 1000; // seconds
        const packetsPerMinute = sessionDuration > 0
            ? (this.totalCount / sessionDuration) * 60
            : 0;

        return {
            totalCount: this.totalCount,
            trayCount: this.trayCount,
            classCounts: this.classCounts,
            sessionDuration: sessionDuration,
            packetsPerMinute: packetsPerMinute.toFixed(1),
            frameCount: this.frameCount,
            activeTracks: this.tracks.size
        };
    }

    /**
     * Get count history for export
     */
    getHistory() {
        return {
            sessionStart: new Date(this.sessionStart).toISOString(),
            sessionDuration: (Date.now() - this.sessionStart) / 1000,
            totalCount: this.totalCount,
            trayCount: this.trayCount,
            frameCount: this.frameCount,
            detections: this.countHistory
        };
    }
}

// Export for use in other modules
window.ObjectTracker = ObjectTracker;
