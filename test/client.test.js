const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
const script = fs.readFileSync(path.join(__dirname, '../public/client.js'), 'utf8');

// A minimal DOM fixture exercises client behavior without a browser or Firebase.
function createClient() {
    const elements = new Map();
    const requests = [];
    let selectedMode = 'device';
    let respond = () => ({ status: 200, result: { success: true, messageId: 'mock-message-id' } });
    for (const [, id] of html.matchAll(/\bid="([^"]+)"/g)) {
        assert.ok(!elements.has(id), `Duplicate element ID: ${id}`);
        elements.set(id, {
            value: '', textContent: '', dataset: {}, hidden: false, disabled: false,
            listeners: {},
            addEventListener(event, handler) { this.listeners[event] = handler; },
            click() { return this.listeners.click?.(); },
            reportValidity() { return true; }
        });
    }
    const get = id => {
        assert.ok(elements.has(id), `Missing element: ${id}`);
        return elements.get(id);
    };
    const radios = ['device', 'topic', 'test'].map(value => ({
        value,
        addEventListener(event, handler) { this[event] = handler; }
    }));
    get('notification-form').querySelector = () => ({ value: selectedMode });
    get('notification-form').querySelectorAll = () => radios;
    get('title').value = 'Hello';
    get('body').value = 'World';
    const context = vm.createContext({
        document: { getElementById: get },
        location: { origin: 'http://localhost:3000' },
        URL, TextEncoder, AbortSignal, performance,
        fetch: async (url, options) => {
            requests.push({ url, options });
            const response = await respond();
            return {
                status: response.status,
                ok: response.status >= 200 && response.status < 300,
                text: async () => response.text ?? JSON.stringify(response.result)
            };
        }
    });
    vm.runInContext(script, context);
    return {
        get, requests,
        async settle() { await new Promise(resolve => setImmediate(resolve)); },
        respond(handler) { respond = handler; },
        async mode(value) {
            selectedMode = value;
            await radios.find(radio => radio.value === value).change();
        },
        async input(id, value) {
            get(id).value = value;
            await get('notification-form').listeners.input();
        },
        submit() {
            return get('notification-form').listeners.submit({ preventDefault() {} });
        }
    };
}

test('client starts with a health check, never an automatic notification', async () => {
    const client = createClient();
    await client.settle();
    assert.equal(client.requests.length, 1);
    assert.equal(client.requests[0].url, 'http://localhost:3000/api/health');
    assert.equal(client.requests[0].options.method, 'GET');
    assert.equal(client.get('connection-status').dataset.state, 'success');
});

test('device mode builds JSON and displays the successful response', async () => {
    const client = createClient();
    await client.settle();
    await client.input('token', ' mock-token ');
    await client.get('sample-data').click();
    await client.submit();
    const request = client.requests.at(-1);
    assert.equal(request.options.method, 'POST');
    assert.equal(request.options.credentials, 'omit');
    assert.deepEqual(JSON.parse(request.options.body), {
        token: 'mock-token', title: 'Hello', body: 'World',
        data: { screen: 'home', type: 'test' }
    });
    assert.equal(client.get('response-status').textContent, 'HTTP 200');
    assert.match(client.get('response-output').textContent, /mock-message-id/);
    assert.equal(client.get('send').disabled, false);
});

test('sample platform settings are included in the request preview and send', async () => {
    const client = createClient();
    await client.settle();
    await client.input('token', 'mock-token');
    await client.get('sample-platform').click();
    assert.deepEqual(JSON.parse(client.get('request-preview').textContent).android, {
        priority: 'high', notification: { channelId: 'opms_default' }
    });
    await client.submit();
    assert.deepEqual(JSON.parse(client.requests.at(-1).options.body).apns, {
        payload: { aps: { badge: 5, sound: 'default' } }
    });
});

test('topic mode excludes the token and updates the preview', async () => {
    const client = createClient();
    await client.settle();
    await client.input('token', 'unused-token');
    await client.mode('topic');
    await client.input('topic', 'news');
    assert.equal(client.get('token').disabled, true);
    assert.equal(client.get('topic').required, true);
    await client.submit();
    const payload = JSON.parse(client.requests.at(-1).options.body);
    assert.equal(payload.topic, 'news');
    assert.equal(Object.hasOwn(payload, 'token'), false);
    assert.equal(JSON.parse(client.get('request-preview').textContent).topic, 'news');
});

test('quick test ignores hidden content and malformed data', async () => {
    const client = createClient();
    await client.settle();
    await client.input('token', 'mock-token');
    await client.input('data', '{invalid');
    await client.input('android', '{invalid');
    await client.mode('test');
    assert.equal(client.get('content-fields').hidden, true);
    assert.equal(client.get('title').disabled, true);
    assert.equal(client.get('test-note').hidden, false);
    await client.submit();
    assert.equal(client.requests.at(-1).url, 'http://localhost:3000/api/send-test-notification');
    assert.deepEqual(JSON.parse(client.requests.at(-1).options.body), { token: 'mock-token' });
    await client.mode('device');
    assert.equal(client.get('title').disabled, false);
    assert.equal(client.get('content-fields').hidden, false);
});

for (const value of ['{invalid', 'null', '[]', '{"count":1}', '{"nested":{}}']) {
    test(`client rejects invalid data without a send: ${value}`, async () => {
        const client = createClient();
        await client.settle();
        await client.input('token', 'mock-token');
        await client.input('data', value);
        await client.submit();
        assert.equal(client.requests.length, 1);
        assert.equal(client.get('form-error').hidden, false);
    });
}

test('server validation errors render as text, not HTML', async () => {
    const client = createClient();
    await client.settle();
    await client.input('token', 'mock-token');
    client.respond(() => ({
        status: 400, result: { success: false, error: '<img src=x onerror=alert(1)>' }
    }));
    await client.submit();
    assert.equal(client.get('response-status').dataset.state, 'error');
    assert.match(client.get('response-output').textContent, /<img src=x/);
    assert.doesNotMatch(script, /\.innerHTML|\.outerHTML|insertAdjacentHTML|document\.write/);
});

test('rejects server origins containing paths or credentials', async () => {
    for (const origin of ['not a url', 'javascript:alert(1)', 'http://localhost:3000/api',
        'http://user:secret@localhost:3000']) {
        const client = createClient();
        await client.settle();
        await client.input('token', 'mock-token');
        client.get('server').value = origin;
        await client.submit();
        assert.equal(client.requests.length, 1);
        assert.equal(client.get('form-error').hidden, false);
    }
});

test('network errors, timeouts and non-JSON responses restore the send button', async () => {
    const cases = [
        () => { throw new Error('offline'); },
        () => { const error = new Error('timeout'); error.name = 'TimeoutError'; throw error; },
        () => ({ status: 502, text: '<html>Bad gateway</html>' })
    ];
    for (const handler of cases) {
        const client = createClient();
        await client.settle();
        await client.input('token', 'mock-token');
        client.respond(handler);
        await client.submit();
        assert.equal(client.get('response-status').textContent, 'REQUEST ERROR');
        assert.equal(client.get('send').disabled, false);
        assert.equal(client.requests.length, 2);
    }
});

test('duplicate submit is blocked while a notification is pending', async () => {
    const client = createClient();
    await client.settle();
    await client.input('token', 'mock-token');
    let finish;
    client.respond(() => new Promise(resolve => { finish = resolve; }));
    const pending = client.submit();
    await client.submit();
    assert.equal(client.requests.length, 2);
    assert.equal(client.get('send').disabled, true);
    finish({ status: 200, result: { success: true } });
    await pending;
    assert.equal(client.get('send').disabled, false);
});
