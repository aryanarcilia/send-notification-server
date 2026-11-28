'use strict';

const element = id => document.getElementById(id);
const form = element('notification-form');
const fields = {
    token: element('token'),
    topic: element('topic'),
    title: element('title'),
    body: element('body'),
    data: element('data'),
    android: element('android'),
    apns: element('apns')
};
const byteLength = value => new TextEncoder().encode(JSON.stringify(value)).length;
const mode = () => form.querySelector('input[name="mode"]:checked').value;
let sending = false;

element('server').value = location.origin === 'null' ? 'http://localhost:3000' : location.origin;

function serverOrigin() {
    let url;
    try {
        url = new URL(element('server').value.trim());
    } catch {
        throw new Error('Enter a valid server origin, such as http://localhost:3000.');
    }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
        url.pathname !== '/' || url.search || url.hash) {
        throw new Error('Use an HTTP or HTTPS origin without a path, credentials, query, or fragment.');
    }
    return url.origin;
}

function requestPayload() {
    const currentMode = mode();
    const destination = currentMode === 'topic'
        ? { topic: fields.topic.value.trim() }
        : { token: fields.token.value.trim() };
    if (currentMode === 'test') {
        return destination;
    }
    let data = {};
    if (fields.data.value.trim()) {
        try {
            data = JSON.parse(fields.data.value);
        } catch {
            throw new Error('Additional data is not valid JSON.');
        }
        if (data === null || typeof data !== 'object' || Array.isArray(data) ||
            Object.values(data).some(value => typeof value !== 'string')) {
            throw new Error('Additional data must be a JSON object with string values only.');
        }
    }
    const payload = { ...destination, title: fields.title.value, body: fields.body.value, data };
    for (const key of ['android', 'apns']) {
        if (fields[key].value.trim()) {
            let value;
            try {
                value = JSON.parse(fields[key].value);
            } catch {
                throw new Error(`${key === 'android' ? 'Android' : 'APNs'} options are not valid JSON.`);
            }
            if (value === null || typeof value !== 'object' || Array.isArray(value)) {
                throw new Error(`${key === 'android' ? 'Android' : 'APNs'} options must be a JSON object.`);
            }
            payload[key] = value;
        }
    }
    return payload;
}

function endpoint() {
    return mode() === 'test' ? '/api/send-test-notification' : '/api/send-notification';
}

function updatePreview() {
    element('endpoint').textContent = `POST ${endpoint()}`;
    try {
        const payload = requestPayload();
        element('request-preview').textContent = JSON.stringify(payload, null, 2);
        element('payload-size').textContent = `${byteLength(payload)} B`;
        element('preview-note').textContent = 'Full request size. The server separately validates notification content limits.';
    } catch (error) {
        element('request-preview').textContent = error.message;
        element('payload-size').textContent = '--';
        element('preview-note').textContent = 'Fix the JSON before sending.';
    }
}

function updateMode() {
    const currentMode = mode();
    const topicMode = currentMode === 'topic';
    const testMode = currentMode === 'test';
    element('token-group').hidden = topicMode;
    element('topic-group').hidden = !topicMode;
    fields.token.disabled = topicMode;
    fields.token.required = !topicMode;
    fields.topic.disabled = !topicMode;
    fields.topic.required = topicMode;
    element('content-fields').hidden = testMode;
    for (const key of ['title', 'body', 'data', 'android', 'apns']) {
        fields[key].disabled = testMode;
    }
    element('test-note').hidden = !testMode;
    element('form-error').hidden = true;
    updatePreview();
}

async function request(path, payload) {
    const url = `${serverOrigin()}${path}`;
    const started = performance.now();
    let response;
    try {
        response = await fetch(url, {
            method: payload ? 'POST' : 'GET',
            ...(payload ? {
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            } : {}),
            credentials: 'omit',
            cache: 'no-store',
            signal: AbortSignal.timeout(15000)
        });
    } catch (error) {
        if (error.name === 'TimeoutError' || error.name === 'AbortError') {
            throw new Error('Request timed out. Delivery status is unknown; check server logs before retrying.');
        }
        throw new Error('Cannot reach the server. Check the origin, running server, and browser network/CORS settings.');
    }
    const text = await response.text();
    let result;
    try {
        result = JSON.parse(text);
    } catch {
        throw new Error(`HTTP ${response.status}: the server did not return JSON. Check the server origin.`);
    }
    return { response, result, url, duration: Math.round(performance.now() - started) };
}

element('check-health').addEventListener('click', async () => {
    const button = element('check-health');
    const status = element('connection-status');
    button.disabled = true;
    status.textContent = 'Checking...';
    status.dataset.state = 'idle';
    try {
        const { response, result, duration } = await request('/api/health');
        if (!response.ok || result?.success !== true) {
            throw new Error(`Health check failed (HTTP ${response.status}).`);
        }
        status.textContent = `API reachable / ${duration} ms`;
        status.dataset.state = 'success';
    } catch (error) {
        status.textContent = error.message;
        status.dataset.state = 'error';
    } finally {
        button.disabled = false;
    }
});

element('server').addEventListener('input', () => {
    element('connection-status').textContent = 'Not checked';
    element('connection-status').dataset.state = 'idle';
});

element('sample-data').addEventListener('click', () => {
    fields.data.value = JSON.stringify({ screen: 'home', type: 'test' }, null, 2);
    updatePreview();
});
element('sample-platform').addEventListener('click', () => {
    fields.android.value = JSON.stringify({
        priority: 'high',
        notification: { channelId: 'opms_default' }
    }, null, 2);
    fields.apns.value = JSON.stringify({
        payload: { aps: { badge: 5, sound: 'default' } }
    }, null, 2);
    updatePreview();
});

form.addEventListener('input', () => {
    element('form-error').hidden = true;
    updatePreview();
});
form.querySelectorAll('input[name="mode"]').forEach(radio => radio.addEventListener('change', updateMode));

form.addEventListener('submit', async event => {
    event.preventDefault();
    if (sending || !form.reportValidity()) {
        return;
    }
    const button = element('send');
    const status = element('response-status');
    const errorBox = element('form-error');
    errorBox.hidden = true;
    let payload;
    try {
        payload = requestPayload();
        serverOrigin();
        if (mode() !== 'test' && (!payload.title.trim() || !payload.body.trim())) {
            throw new Error('Title and message cannot be blank.');
        }
        const destination = payload.token ?? payload.topic;
        if (!destination) {
            throw new Error('Enter a device token or topic.');
        }
    } catch (error) {
        errorBox.textContent = error.message;
        errorBox.hidden = false;
        return;
    }
    const path = endpoint();
    sending = true;
    button.disabled = true;
    button.textContent = 'Sending...';
    status.textContent = 'SENDING';
    status.dataset.state = 'idle';
    element('response-meta').textContent = `POST ${path}`;
    element('response-output').textContent = 'Waiting for the server...';
    try {
        const { response, result, url, duration } = await request(path, payload);
        status.textContent = `HTTP ${response.status}`;
        status.dataset.state = response.ok && result?.success === true ? 'success' : 'error';
        element('response-meta').textContent = `POST ${url} / ${duration} ms`;
        element('response-output').textContent = JSON.stringify(result, null, 2);
    } catch (error) {
        status.textContent = 'REQUEST ERROR';
        status.dataset.state = 'error';
        element('response-output').textContent = error.message;
    } finally {
        sending = false;
        button.disabled = false;
        button.textContent = 'Send notification \u2192';
    }
});

updateMode();
element('check-health').click();
