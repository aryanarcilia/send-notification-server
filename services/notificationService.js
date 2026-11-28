const { getFirebaseAdmin } = require('../firebase');

/**
 * Send a notification to a specific device token
 * @param {string} token - FCM device token
 * @param {string} title - Notification title
 * @param {string} body - Notification body
 * @param {object} data - Additional data payload
 * @returns {Promise<string>} - Message ID
 */
const sendNotificationToToken = async (token, title, body, data = {}, android, apns) => {
    const admin = getFirebaseAdmin();

    const message = {
        notification: {
            title,
            body
        },
        data,
        ...(android ? { android } : {}),
        ...(apns ? { apns } : {}),
        token
    };

    try {
        const response = await admin.messaging().send(message);
        console.log('✅ Notification sent successfully:', response);
        return response;
    } catch (error) {
        console.error('❌ Error sending notification:', error);
        throw error;
    }
};

/**
 * Send a notification to a topic
 * @param {string} topic - FCM topic name
 * @param {string} title - Notification title
 * @param {string} body - Notification body
 * @param {object} data - Additional data payload
 * @returns {Promise<string>} - Message ID
 */
const sendNotificationToTopic = async (topic, title, body, data = {}, android, apns) => {
    const admin = getFirebaseAdmin();

    const message = {
        notification: {
            title,
            body
        },
        data,
        ...(android ? { android } : {}),
        ...(apns ? { apns } : {}),
        topic
    };

    try {
        const response = await admin.messaging().send(message);
        console.log('✅ Notification sent to topic successfully:', response);
        return response;
    } catch (error) {
        console.error('❌ Error sending notification to topic:', error);
        throw error;
    }
};

/**
 * Send a test notification
 * @param {string} token - FCM device token
 * @returns {Promise<string>} - Message ID
 */
const sendTestNotification = async (token) => {
    const title = '🧪 Test Notification';
    const body = `This is a test notification sent at ${new Date().toLocaleString()}`;
    const data = {
        type: 'test',
        timestamp: Date.now().toString()
    };

    return sendNotificationToToken(token, title, body, data);
};

module.exports = {
    sendNotificationToToken,
    sendNotificationToTopic,
    sendTestNotification
};
