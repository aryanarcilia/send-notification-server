const express = require('express');
const router = express.Router();
const {
    sendNotificationToToken,
    sendNotificationToTopic,
    sendTestNotification
} = require('../services/notificationService');

/**
 * POST /api/send-notification
 * Send a notification to a device token or topic
 */
router.post('/send-notification', async (req, res) => {
    try {
        const { token, topic, title, body, data } = req.body;

        // Validate input
        if (!title || !body) {
            return res.status(400).json({
                success: false,
                error: 'Title and body are required'
            });
        }

        if (!token && !topic) {
            return res.status(400).json({
                success: false,
                error: 'Either token or topic is required'
            });
        }

        let messageId;
        if (token) {
            messageId = await sendNotificationToToken(token, title, body, data || {});
        } else {
            messageId = await sendNotificationToTopic(topic, title, body, data || {});
        }

        res.json({
            success: true,
            messageId,
            message: 'Notification sent successfully'
        });
    } catch (error) {
        console.error('Error in send-notification:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to send notification'
        });
    }
});

/**
 * POST /api/send-test-notification
 * Send a test notification
 */
router.post('/send-test-notification', async (req, res) => {
    try {
        const { token } = req.body;

        if (!token) {
            return res.status(400).json({
                success: false,
                error: 'Token is required'
            });
        }

        const messageId = await sendTestNotification(token);

        res.json({
            success: true,
            messageId,
            message: 'Test notification sent successfully'
        });
    } catch (error) {
        console.error('Error in send-test-notification:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to send test notification'
        });
    }
});

/**
 * GET /api/health
 * Health check endpoint
 */
router.get('/health', (req, res) => {
    res.json({
        success: true,
        message: 'Server is running',
        timestamp: new Date().toISOString()
    });
});

module.exports = router;
