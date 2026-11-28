const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const path = require('path');
require('dotenv').config();

const { initializeFirebase } = require('./firebase');
const notificationRoutes = require('./routes/notifications');

const app = express();
const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0';

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Request logging middleware
app.use((req, res, next) => {
    console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
    next();
});

// Routes
app.use('/api', notificationRoutes);
app.use('/test', express.static(path.join(__dirname, 'public')));

// Root endpoint
app.get('/', (req, res) => {
    res.json({
        success: true,
        message: 'Send Notification Server',
        version: '1.0.0',
        endpoints: {
            health: 'GET /api/health',
            sendNotification: 'POST /api/send-notification',
            sendTestNotification: 'POST /api/send-test-notification'
        }
    });
});

// Error handling middleware
app.use((err, req, res, next) => {
    console.error('Error:', err);
    res.status(500).json({
        success: false,
        error: err.message || 'Internal server error'
    });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({
        success: false,
        error: 'Not found'
    });
});

// Importing the app for tests must not load credentials or open a listening port.
if (require.main === module) {
    try {
        initializeFirebase();
    } catch (error) {
        console.error('Failed to initialize Firebase:', error.message);
        console.error('Please make sure you have a valid serviceAccountKey.json file');
    }
    app.listen(PORT, HOST, () => {
        console.log(`🚀 Server is running on ${HOST}:${PORT}`);
        console.log(`📍 Local: http://localhost:${PORT}`);

        // Show network IP if available
        const os = require('os');
        const networkInterfaces = os.networkInterfaces();
        const addresses = [];

        Object.keys(networkInterfaces).forEach(interfaceName => {
            networkInterfaces[interfaceName].forEach(iface => {
                if (iface.family === 'IPv4' && !iface.internal) {
                    addresses.push(iface.address);
                }
            });
        });

        if (addresses.length > 0) {
            addresses.forEach(addr => {
                console.log(`📍 Network: http://${addr}:${PORT}`);
            });
        }
    });
}

module.exports = app;
