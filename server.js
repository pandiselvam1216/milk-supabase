/**
 * ============================================================================
 * MILK PACKET COUNTING SERVER
 * ============================================================================
 * 
 * Express server acting as a secure proxy to Roboflow AI API.
 * This keeps the API key safe on the server side and handles all
 * communication with Roboflow's computer vision service.
 * 
 * Author: NeuraGlobal
 * Version: 1.0.0
 * ============================================================================
 */

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const app = express();

// ============================================================================
// CONFIGURATION
// ============================================================================

const CONFIG = {
    port: process.env.PORT || 3000,
    roboflow: {
        apiKey: process.env.ROBOFLOW_API_KEY,
        workspace: process.env.ROBOFLOW_WORKSPACE || 'cashew-so0fy',
        workflowId: process.env.ROBOFLOW_WORKFLOW_ID || 'find-packagings-2',
        baseUrl: 'https://serverless.roboflow.com'
    },
    supabase: {
        url: process.env.SUPABASE_URL,
        key: process.env.SUPABASE_KEY
    }
};

// Validate required environment variables
if (!CONFIG.roboflow.apiKey) {
    console.error('❌ ERROR: ROBOFLOW_API_KEY is not set in environment variables');
    process.exit(1);
}

// Initialize Supabase (optional, will warn if missing)
let supabase = null;
if (CONFIG.supabase.url && CONFIG.supabase.key) {
    supabase = createClient(CONFIG.supabase.url, CONFIG.supabase.key);
    console.log('✅ Supabase: Initialized and ready');
} else {
    console.warn('⚠️  Supabase: Credentials missing. Data persistence disabled.');
}

// ============================================================================
// MIDDLEWARE
// ============================================================================

// Enable CORS for frontend access
app.use(cors({
    origin: true, // Allow all origins in development
    methods: ['GET', 'POST'],
    allowedHeaders: ['Content-Type']
}));

// Parse JSON bodies (limit to 10MB for base64 images)
app.use(express.json({ limit: '10mb' }));

// Serve static files from public directory
app.use(express.static(path.join(__dirname, 'public')));

// Rate limiting to prevent API abuse
// 60 requests per minute (1 request per second average)
const apiLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute window
    max: 60, // 60 requests per window
    message: {
        error: 'Too many requests, please slow down',
        retryAfter: 60
    },
    standardHeaders: true,
    legacyHeaders: false
});

// Apply rate limiting to API routes
app.use('/api/', apiLimiter);

// Request logging middleware
app.use((req, res, next) => {
    const timestamp = new Date().toISOString();
    console.log(`[${timestamp}] ${req.method} ${req.path}`);
    next();
});

// ============================================================================
// API ROUTES
// ============================================================================

/**
 * Health Check Endpoint
 * GET /api/health
 * 
 * Returns server status and configuration info
 */
app.get('/api/health', (req, res) => {
    res.json({
        status: 'online',
        timestamp: new Date().toISOString(),
        version: '1.0.0',
        roboflow: {
            workspace: CONFIG.roboflow.workspace,
            workflowId: CONFIG.roboflow.workflowId,
            connected: true
        }
    });
});

/**
 * Detection Endpoint
 * POST /api/detect
 * 
 * Receives a base64 image from the frontend and sends it to Roboflow
 * for object detection. Returns the predictions.
 * 
 * Request Body:
 * {
 *   "image": "base64_encoded_image_string"
 * }
 * 
 * Response:
 * {
 *   "success": true,
 *   "predictions": [...],
 *   "image": { "width": 640, "height": 480 },
 *   "latency": 250
 * }
 */
app.post('/api/detect', async (req, res) => {
    const startTime = Date.now();
    
    try {
        // Validate request
        const { image } = req.body;
        
        if (!image) {
            return res.status(400).json({
                success: false,
                error: 'No image provided',
                message: 'Please include a base64 encoded image in the request body'
            });
        }

        // Prepare Roboflow API request
        const roboflowUrl = `${CONFIG.roboflow.baseUrl}/${CONFIG.roboflow.workspace}/workflows/${CONFIG.roboflow.workflowId}`;
        
        const payload = {
            api_key: CONFIG.roboflow.apiKey,
            inputs: {
                image: {
                    type: 'base64',
                    value: image
                }
            }
        };

        // Call Roboflow API
        const response = await fetch(roboflowUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        // Handle API errors
        if (!response.ok) {
            const errorText = await response.text();
            console.error(`❌ Roboflow API error: ${response.status} - ${errorText}`);
            
            return res.status(response.status).json({
                success: false,
                error: 'Roboflow API error',
                message: `API returned status ${response.status}`,
                details: errorText
            });
        }

        // Parse response
        const data = await response.json();
        const latency = Date.now() - startTime;

        // Extract predictions from Roboflow response
        // The response structure: { outputs: [{ predictions: { predictions: [...] } }] }
        let predictions = [];
        let imageInfo = { width: 640, height: 480 };

        if (data.outputs && data.outputs.length > 0) {
            const output = data.outputs[0];
            
            if (output.predictions) {
                predictions = output.predictions.predictions || [];
                imageInfo = output.predictions.image || imageInfo;
            }
        }

        // Log detection results
        console.log(`✅ Detection complete: ${predictions.length} objects found (${latency}ms)`);

        // Return simplified response to frontend
        res.json({
            success: true,
            predictions: predictions,
            image: imageInfo,
            latency: latency,
            timestamp: new Date().toISOString()
        });

    } catch (error) {
        const latency = Date.now() - startTime;
        console.error(`❌ Detection error (${latency}ms):`, error.message);

        res.status(500).json({
            success: false,
            error: 'Detection failed',
            message: error.message,
            latency: latency
        });
    }
});

/**
 * Save Detection Endpoint
 * POST /api/save-detection
 * 
 * Persists a confirmed detection to Supabase
 */
app.post('/api/save-detection', async (req, res) => {
    if (!supabase) {
        return res.status(503).json({
            success: false,
            error: 'Service Unavailable',
            message: 'Supabase is not configured'
        });
    }

    try {
        const { session_id, type, class_name, confidence, tray_id } = req.body;

        const { data, error } = await supabase
            .from('milk_detections')
            .insert([
                { 
                    session_id, 
                    type, 
                    class_name, 
                    confidence, 
                    tray_id 
                }
            ]);

        if (error) throw error;

        res.json({ success: true, data });
    } catch (error) {
        console.error('❌ Supabase Save Error:', error.message);
        res.status(500).json({
            success: false,
            error: 'Database error',
            message: error.message
        });
    }
});

/**
 * Configuration Endpoint
 * GET /api/config
 * 
 * Returns non-sensitive configuration for the frontend
 */
app.get('/api/config', (req, res) => {
    res.json({
        defaultConfidence: 0.5,
        captureInterval: 400,
        maxFrameWidth: 640,
        maxFrameHeight: 480,
        consecutiveFramesThreshold: 3,
        staleTrackThreshold: 5
    });
});

// ============================================================================
// ERROR HANDLING
// ============================================================================

// 404 handler for API routes
app.use('/api/*', (req, res) => {
    res.status(404).json({
        success: false,
        error: 'Endpoint not found',
        message: `The endpoint ${req.originalUrl} does not exist`
    });
});

// Global error handler
app.use((err, req, res, next) => {
    console.error('❌ Server error:', err);
    
    res.status(500).json({
        success: false,
        error: 'Internal server error',
        message: process.env.NODE_ENV === 'development' ? err.message : 'An unexpected error occurred'
    });
});

// ============================================================================
// SERVER STARTUP
// ============================================================================

app.listen(CONFIG.port, () => {
    console.log('');
    console.log('╔══════════════════════════════════════════════════════════════╗');
    console.log('║           🥛 MILK PACKET COUNTING SERVER                    ║');
    console.log('╠══════════════════════════════════════════════════════════════╣');
    console.log(`║  Status:    🟢 Online                                        ║`);
    console.log(`║  Port:      ${CONFIG.port.toString().padEnd(48)}║`);
    console.log(`║  Workspace: ${CONFIG.roboflow.workspace.padEnd(48)}║`);
    console.log(`║  Workflow:  ${CONFIG.roboflow.workflowId.padEnd(48)}║`);
    console.log('╠══════════════════════════════════════════════════════════════╣');
    console.log(`║  Open: http://localhost:${CONFIG.port}                              ║`);
    console.log('╚══════════════════════════════════════════════════════════════╝');
    console.log('');
});

module.exports = app;
