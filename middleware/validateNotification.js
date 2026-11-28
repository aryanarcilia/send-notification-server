const hasOwn = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = value => typeof value === 'string' && value.trim().length > 0;
const unsafeKeys = new Set(['__proto__', 'constructor', 'prototype']);
const hasOnlyKeys = (value, keys) => Object.keys(value).every(key => keys.has(key));

const validateNotification = (testOnly = false) => (req, res, next) => {
    const reject = error => res.status(400).json({ success: false, error });
    const input = req.body;

    if (!isObject(input)) {
        return reject('Request body must be an object');
    }

    const allowedFields = testOnly
        ? new Set(['token'])
        : new Set(['token', 'topic', 'title', 'body', 'data', 'android', 'apns']);
    if (Object.keys(input).some(key => !allowedFields.has(key))) {
        return reject('Request contains unsupported fields');
    }

    const hasToken = hasOwn(input, 'token');
    const hasTopic = hasOwn(input, 'topic');
    if (testOnly ? !hasToken : hasToken === hasTopic) {
        return reject(testOnly ? 'Token is required' : 'Exactly one of token or topic is required');
    }

    if (hasToken && (!isText(input.token) || /\s|\p{Cc}/u.test(input.token) ||
        Buffer.byteLength(input.token, 'utf8') > 4096)) {
        return reject('Token must be a non-empty string without whitespace or control characters, at most 4096 bytes');
    }

    if (hasTopic) {
        if (typeof input.topic !== 'string' || input.topic.length > 900 ||
            !/^(?:\/topics\/)?[a-zA-Z0-9_.~%-]+$/.test(input.topic)) {
            return reject('Topic must be a valid topic name, at most 900 characters');
        }
    }

    if (testOnly) {
        return next();
    }

    if (!isText(input.title) || !isText(input.body)) {
        return reject('Title and body must be non-empty strings');
    }

    if (hasOwn(input, 'data')) {
        if (!isObject(input.data)) {
            return reject('Data must be an object containing only string values');
        }
        for (const [key, value] of Object.entries(input.data)) {
            if (!key.trim() || unsafeKeys.has(key) || key === 'from' ||
                key === 'message_type' || key === 'gcm' || key.startsWith('google') ||
                key.startsWith('gcm.')) {
                return reject('Data contains an empty, reserved, or unsafe key');
            }
            if (typeof value !== 'string') {
                return reject('Data must be an object containing only string values');
            }
        }
    }

    if (hasOwn(input, 'android')) {
        const { android } = input;
        if (!isObject(android) || !hasOnlyKeys(android, new Set(['priority', 'notification']))) {
            return reject('Android must contain only priority and notification');
        }
        if (hasOwn(android, 'priority') && !['high', 'normal'].includes(android.priority)) {
            return reject('Android priority must be high or normal');
        }
        if (hasOwn(android, 'notification')) {
            const notification = android.notification;
            if (!isObject(notification) ||
                !hasOnlyKeys(notification, new Set(['channelId'])) ||
                (hasOwn(notification, 'channelId') &&
                    (!isText(notification.channelId) || notification.channelId.length > 100))) {
                return reject('Android notification may contain only a non-empty channelId of at most 100 characters');
            }
        }
    }

    if (hasOwn(input, 'apns')) {
        const { apns } = input;
        if (!isObject(apns) || !hasOnlyKeys(apns, new Set(['payload']))) {
            return reject('APNs may contain only payload');
        }
        if (hasOwn(apns, 'payload')) {
            const { payload } = apns;
            if (!isObject(payload) || !hasOnlyKeys(payload, new Set(['aps']))) {
                return reject('APNs payload may contain only aps');
            }
            if (hasOwn(payload, 'aps')) {
                const { aps } = payload;
                if (!isObject(aps) || !hasOnlyKeys(aps, new Set(['badge', 'sound']))) {
                    return reject('APNs aps may contain only badge and sound');
                }
                if (hasOwn(aps, 'badge') &&
                    (!Number.isInteger(aps.badge) || aps.badge < 0 || aps.badge > 2147483647)) {
                    return reject('APNs badge must be a non-negative 32-bit integer');
                }
                if (hasOwn(aps, 'sound') &&
                    (typeof aps.sound !== 'string' || !isText(aps.sound) || aps.sound.length > 100)) {
                    return reject('APNs sound must be a non-empty string of at most 100 characters');
                }
            }
        }
    }

    // Bound the serialized content, excluding the destination token or topic.
    const payload = {
        notification: { title: input.title, body: input.body },
        data: input.data || {},
        ...(input.android ? { android: input.android } : {}),
        ...(input.apns ? { apns: input.apns } : {})
    };
    const limit = hasTopic ? 2048 : 4096;
    if (Buffer.byteLength(JSON.stringify(payload), 'utf8') > limit) {
        return reject(`Serialized notification and data must not exceed ${limit} bytes`);
    }

    return next();
};

module.exports = validateNotification;
