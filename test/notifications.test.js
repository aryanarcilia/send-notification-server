const assert = require('node:assert/strict');
const { test, before, after, mock } = require('node:test');
const firebase = require('../firebase');

const messages = [];
mock.method(firebase, 'getFirebaseAdmin', () => ({
    messaging: () => ({
        send: async message => {
            messages.push(message);
            return 'mock-message-id';
        }
    })
}));
const app = require('../index');

let server;
let baseUrl;
before(async () => {
    await new Promise(resolve => {
        server = app.listen(0, '127.0.0.1', resolve);
    });
    baseUrl = `http://127.0.0.1:${server.address().port}/api`;
});
after(async () => {
    if (server) {
        await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
    mock.restoreAll();
});

const post = async (payload, path = '/send-notification') => {
    const response = await fetch(`${baseUrl}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
    return { status: response.status, body: await response.json() };
};

const valid = { token: 'mock-device-token', title: 'Hello', body: 'Test notification' };

test('serves the browser client and its assets', async () => {
    const response = await fetch(`${baseUrl.replace(/\/api$/, '')}/test/`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /text\/html/);
    assert.match(await response.text(), /Notification Lab/);
    for (const asset of ['client.js', 'styles.css']) {
        const result = await fetch(`${baseUrl.replace(/\/api$/, '')}/test/${asset}`);
        assert.equal(result.status, 200);
        assert.ok((await result.text()).length > 0);
    }
});

test('keeps the root JSON endpoint and health check', async () => {
    const root = await fetch(baseUrl.replace(/\/api$/, ''));
    assert.equal((await root.json()).message, 'Send Notification Server');
    const health = await fetch(`${baseUrl}/health`);
    assert.equal((await health.json()).success, true);
});

test('static client cannot serve project credentials or source', async () => {
    for (const path of ['/test/serviceAccountKey.json', '/test/.env', '/test/index.js',
        '/test/%2e%2e%2fserviceAccountKey.json']) {
        const response = await fetch(`${baseUrl.replace(/\/api$/, '')}${path}`);
        assert.equal(response.status, 404);
    }
});

test('valid device notification preserves data and text', async () => {
    const payload = {
        ...valid,
        body: '<script>alert(1)</script> ; $(echo test) --',
        data: { screen: 'home', count: '1' }
    };
    const response = await post(payload);
    assert.equal(response.status, 200);
    assert.equal(response.body.messageId, 'mock-message-id');
    assert.deepEqual(messages.at(-1), {
        notification: { title: payload.title, body: payload.body },
        data: payload.data,
        token: payload.token
    });
    assert.equal({}.polluted, undefined);
});

test('forwards Android and APNs options to Firebase', async () => {
    const payload = {
        ...valid,
        data: {
            notificationId: 'notification-123',
            recipientEmployeeId: 'employee-456',
            appLink: 'operationround://notifications'
        },
        android: {
            priority: 'high',
            notification: { channelId: 'opms_default' }
        },
        apns: { payload: { aps: { badge: 5, sound: 'default' } } }
    };
    const response = await post(payload);
    assert.equal(response.status, 200);
    assert.deepEqual(messages.at(-1).android, payload.android);
    assert.deepEqual(messages.at(-1).apns, payload.apns);
    assert.deepEqual(messages.at(-1).data, payload.data);
});

for (const topic of ['news', 'news-en_1.0~50%', '/topics/news']) {
    test(`valid topic: ${topic}`, async () => {
        const response = await post({ topic, title: 'Hello', body: 'World' });
        assert.equal(response.status, 200);
        assert.equal(messages.at(-1).topic, topic);
    });
}

const invalidCases = [
    ['array body', []],
    ['missing fields', {}],
    ['no destination', { title: 'Hello', body: 'World' }],
    ['two destinations', { ...valid, topic: 'news' }],
    ['null second destination', { ...valid, topic: null }],
    ['object token', { ...valid, token: { $ne: null } }],
    ['array token', { ...valid, token: ['token'] }],
    ['empty token', { ...valid, token: '' }],
    ['whitespace token', { ...valid, token: 'token value' }],
    ['control character token', { ...valid, token: 'token\u0000value' }],
    ['oversized token', { ...valid, token: 'a'.repeat(4097) }],
    ['numeric title', { ...valid, title: 42 }],
    ['array title', { ...valid, title: ['Hello'] }],
    ['missing title', { token: valid.token, body: 'World' }],
    ['blank title', { ...valid, title: ' \n ' }],
    ['object body', { ...valid, body: { text: 'World' } }],
    ['blank body', { ...valid, body: ' \t ' }],
    ['null data', { ...valid, data: null }],
    ['array data', { ...valid, data: [] }],
    ['string data', { ...valid, data: 'value' }],
    ['numeric data value', { ...valid, data: { count: 1 } }],
    ['nested data value', { ...valid, data: { nested: { value: 'test' } } }],
    ['unsupported field', { ...valid, condition: "'news' in topics" }],
    ['oversized payload', { ...valid, body: 'a'.repeat(4096) }],
    ['oversized multibyte payload', { ...valid, body: '\u754c'.repeat(1400) }],
    ['smaller topic payload limit', { topic: 'news', title: 'Hello', body: 'a'.repeat(2048) }]
];
invalidCases.push(
    ['Android options must be an object', { ...valid, android: [] }],
    ['unsupported Android property', { ...valid, android: { ttl: '10s' } }],
    ['invalid Android priority', { ...valid, android: { priority: 'urgent' } }],
    ['Android notification must be an object', { ...valid, android: { notification: [] } }],
    ['unsupported Android notification property', {
        ...valid, android: { notification: { channelId: 'opms_default', imageUrl: 'https://example.test' } }
    }],
    ['empty Android channel', { ...valid, android: { notification: { channelId: '  ' } } }],
    ['APNs options must be an object', { ...valid, apns: [] }],
    ['unsupported APNs property', { ...valid, apns: { headers: { 'apns-push-type': 'alert' } } }],
    ['APNs payload must be an object', { ...valid, apns: { payload: [] } }],
    ['unsupported APNs payload property', { ...valid, apns: { payload: { custom: true } } }],
    ['APNs aps must be an object', { ...valid, apns: { payload: { aps: [] } } }],
    ['unsupported APNs aps property', { ...valid, apns: { payload: { aps: { alert: 'Override' } } } }],
    ['fractional APNs badge', { ...valid, apns: { payload: { aps: { badge: 1.5 } } } }],
    ['negative APNs badge', { ...valid, apns: { payload: { aps: { badge: -1 } } } }],
    ['string APNs badge', { ...valid, apns: { payload: { aps: { badge: '5' } } } }],
    ['non-string APNs sound', { ...valid, apns: { payload: { aps: { sound: 5 } } } }],
    ['oversized platform configuration', {
        ...valid, android: { notification: { channelId: 'a'.repeat(4100) } }
    }]
);

for (const topic of ['', 'news other', 'news/other', "'news' in topics", {}, 'a'.repeat(901)]) {
    invalidCases.push([`invalid topic ${JSON.stringify(topic).slice(0, 50)}`, {
        topic, title: 'Hello', body: 'World'
    }]);
}
for (const key of ['__proto__', 'constructor', 'prototype', 'from', 'message_type',
    'google.key', 'gcm', 'gcm.notification.key', '']) {
    invalidCases.push([`invalid data key ${key}`, {
        ...valid, data: JSON.parse(`{${JSON.stringify(key)}:"test"}`)
    }]);
}
for (const [name, payload] of invalidCases) {
    test(`rejects ${name} before Firebase`, async () => {
        const count = messages.length;
        const response = await post(payload);
        assert.equal(response.status, 400);
        assert.equal(response.body.success, false);
        assert.equal(typeof response.body.error, 'string');
        assert.equal(messages.length, count);
        assert.equal({}.polluted, undefined);
    });
}

test('accepts exactly the serialized token payload limit', async () => {
    const overhead = Buffer.byteLength(JSON.stringify({
        notification: { title: 'Hello', body: '' }, data: {}
    }));
    const payload = { ...valid, body: 'a'.repeat(4096 - overhead) };
    assert.equal((await post(payload)).status, 200);
    payload.body += 'a';
    assert.equal((await post(payload)).status, 400);
});

test('accepts exactly the serialized topic payload limit', async () => {
    const overhead = Buffer.byteLength(JSON.stringify({
        notification: { title: 'Hello', body: '' }, data: {}
    }));
    const payload = { topic: 'news', title: 'Hello', body: 'a'.repeat(2048 - overhead) };
    assert.equal((await post(payload)).status, 200);
    payload.body += 'a';
    assert.equal((await post(payload)).status, 400);
});

test('test endpoint validates token before sending', async () => {
    const response = await post({ token: valid.token }, '/send-test-notification');
    assert.equal(response.status, 200);
    assert.equal(messages.at(-1).data.type, 'test');
    for (const payload of [{}, { token: {} }, { token: '' }, { ...valid }]) {
        const count = messages.length;
        assert.equal((await post(payload, '/send-test-notification')).status, 400);
        assert.equal(messages.length, count);
    }
});

test('URL-encoded nested input is rejected before Firebase', async () => {
    const count = messages.length;
    const response = await fetch(`${baseUrl}/send-notification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'token[$ne]=null&title=Hello&body=World'
    });
    assert.equal(response.status, 400);
    assert.equal(messages.length, count);
});
