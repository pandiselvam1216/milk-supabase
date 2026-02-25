/**
 * ============================================================================
 * DATA EXPORTER - CSV and JSON Export
 * ============================================================================
 * 
 * Handles exporting detection data and statistics to CSV and JSON formats.
 * Enables users to download their counting session data for analysis.
 * ============================================================================
 */

class DataExporter {
    constructor() {
        // Store references finally
        this.tracker = null;
    }

    /**
     * Set the tracker reference
     */
    setTracker(tracker) {
        this.tracker = tracker;
    }

    /**
     * Export data as CSV file
     */
    exportCSV() {
        if (!this.tracker) {
            console.error('Tracker not set');
            return;
        }

        const history = this.tracker.getHistory();
        const stats = this.tracker.getStats();

        // Build CSV content
        let csvContent = '';

        // Header row
        csvContent += 'ID,Track ID,Timestamp,Frame Number,Confidence,X,Y,Width,Height\n';

        // Data rows
        for (const detection of history.detections) {
            const row = [
                detection.id,
                detection.trackId,
                new Date(detection.timestamp).toISOString(),
                detection.frameNumber,
                (detection.confidence * 100).toFixed(1) + '%',
                Math.round(detection.boundingBox.x),
                Math.round(detection.boundingBox.y),
                Math.round(detection.boundingBox.width),
                Math.round(detection.boundingBox.height)
            ];
            csvContent += row.join(',') + '\n';
        }

        // Add summary section
        csvContent += '\n';
        csvContent += 'Summary\n';
        csvContent += `Session Start,${history.sessionStart}\n`;
        csvContent += `Session Duration (seconds),${Math.round(history.sessionDuration)}\n`;
        csvContent += `Total Packets Counted,${history.totalCount}\n`;
        csvContent += `Packets Per Minute,${stats.packetsPerMinute}\n`;
        csvContent += `Total Frames Processed,${history.frameCount}\n`;

        // Create and trigger download
        this.downloadFile(csvContent, 'milk_count_export.csv', 'text/csv');
    }

    /**
     * Export data as JSON file
     */
    exportJSON() {
        if (!this.tracker) {
            console.error('Tracker not set');
            return;
        }

        const history = this.tracker.getHistory();
        const stats = this.tracker.getStats();

        // Build JSON structure
        const exportData = {
            meta: {
                exportedAt: new Date().toISOString(),
                application: 'MilkCount AI',
                version: '1.0.0'
            },
            session: {
                startTime: history.sessionStart,
                durationSeconds: Math.round(history.sessionDuration),
                totalFrames: history.frameCount
            },
            statistics: {
                totalPackets: history.totalCount,
                packetsPerMinute: parseFloat(stats.packetsPerMinute),
                activeTracks: stats.activeTracks
            },
            detections: history.detections.map(d => ({
                id: d.id,
                trackId: d.trackId,
                timestamp: new Date(d.timestamp).toISOString(),
                frameNumber: d.frameNumber,
                confidence: parseFloat((d.confidence * 100).toFixed(1)),
                boundingBox: {
                    x: Math.round(d.boundingBox.x),
                    y: Math.round(d.boundingBox.y),
                    width: Math.round(d.boundingBox.width),
                    height: Math.round(d.boundingBox.height)
                }
            }))
        };

        // Pretty print JSON
        const jsonContent = JSON.stringify(exportData, null, 2);

        // Create and trigger download
        this.downloadFile(jsonContent, 'milk_count_export.json', 'application/json');
    }

    /**
     * Create a download link and trigger it
     */
    downloadFile(content, filename, mimeType) {
        // Create blob
        const blob = new Blob([content], { type: mimeType });

        // Create download link
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = this.generateFilename(filename);

        // Trigger download
        document.body.appendChild(link);
        link.click();

        // Cleanup
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    }

    /**
     * Generate timestamped filename
     */
    generateFilename(basename) {
        const now = new Date();
        const timestamp = now.toISOString()
            .replace(/[:-]/g, '')
            .replace('T', '_')
            .split('.')[0];

        const extension = basename.split('.').pop();
        const name = basename.split('.').slice(0, -1).join('.');

        return `${name}_${timestamp}.${extension}`;
    }

    /**
     * Get quick summary for display
     */
    getSummary() {
        if (!this.tracker) {
            return null;
        }

        const stats = this.tracker.getStats();
        return {
            totalCount: stats.totalCount,
            packetsPerMinute: stats.packetsPerMinute,
            sessionDuration: this.formatDuration(stats.sessionDuration)
        };
    }

    /**
     * Format duration as HH:MM:SS
     */
    formatDuration(seconds) {
        const hrs = Math.floor(seconds / 3600);
        const mins = Math.floor((seconds % 3600) / 60);
        const secs = Math.floor(seconds % 60);

        return [hrs, mins, secs]
            .map(v => v.toString().padStart(2, '0'))
            .join(':');
    }
}

// Export for use in other modules
window.DataExporter = DataExporter;
