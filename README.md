# Send Notification Server

Express.js server with Firebase Cloud Messaging integration for sending push notifications.

## Setup

1. Install dependencies:

```bash
npm install
```

2. Get your Firebase Service Account Key:

   - Go to Firebase Console > Project Settings > Service Accounts
   - Click "Generate New Private Key"
   - Save the JSON file as `serviceAccountKey.json` in the project root

3. Configure environment variables:

   - Copy `.env.example` to `.env`
   - Update the values if needed

4. Start the server:

```bash
npm start
```

## Browser Test Client

Start the server with `npm start`, then open `http://localhost:3000/test/`
(use your configured port if different). No separate frontend install is needed.

- Check the API connection; the server origin defaults to the current server.
- Choose **Device**, **Topic**, or **Quick test**.
- Paste a device FCM token or enter a topic. Add title, message, and optional
  JSON data for device/topic messages.
- Inspect the live request preview, then click **Send notification**.
- View the HTTP status, response JSON, message ID, or validation error.

This client sends real notifications through the server's Firebase project.
It does not register a device or generate FCM tokens. Tokens are kept only in
page memory, not browser storage. A successful health check only confirms the
API is reachable; Firebase delivery still requires valid server credentials.
The original `/` JSON endpoint is unchanged.

## API Endpoints

### Send Notification

**POST** `/api/send-notification`

Send a push notification to a specific device or topic.

**Request Body:**

```json
{
  "token": "device-fcm-token",
  "title": "Notification Title",
  "body": "Notification message body",
  "data": {
    "key": "value"
  }
}
```

Or send to a topic:

```json
{
  "topic": "news",
  "title": "Notification Title",
  "body": "Notification message body",
  "data": {
    "key": "value"
  }
}
```

**Response:**

```json
{
  "success": true,
  "messageId": "projects/xxx/messages/xxx"
}
```

### Send Test Notification

**POST** `/api/send-test-notification`

Send a test notification.

**Request Body:**

```json
{
  "token": "device-fcm-token"
}
```

## Development

```bash
npm run dev
```

## Request Validation

- Send exactly one of `token` or `topic`; both must be non-empty strings.
- Tokens cannot contain whitespace or control characters and are limited to 4096 bytes.
- Topics accept letters, numbers, `_`, `-`, `.`, `~`, and `%`, with an optional
  `/topics/` prefix, and are limited to 900 characters including the prefix.
- `title` and `body` must be non-blank strings.
- Optional `data` must be an object with string values only. Reserved FCM keys
  and prototype-related keys are rejected.
- Optional `android` accepts `priority` (`high` or `normal`) and
  `notification.channelId`. The client and API pass `channelId` through; the
  receiving Android app must create that channel.
- Optional `apns` accepts `payload.aps.badge` (non-negative integer) and
  `payload.aps.sound` (non-empty string). The client and API pass these values
  through to Firebase Admin. Other Android/APNs fields are currently rejected
  by the local API validator.
- Unsupported request fields are rejected. The test endpoint accepts only `token`.
- The serialized notification and data are capped conservatively at 4096 UTF-8
  bytes for token messages and 2048 bytes for topic messages, excluding the
  destination. Firebase can still reject invalid or expired tokens and payloads.
- Invalid fields return HTTP 400 without calling Firebase. Notification content
  is treated as text, not executed or sanitized as HTML; receiving apps must
  handle rendering and navigation safely.

Example request using both platform configurations:

```json
{
  "token": "device-fcm-token",
  "title": "Notification title",
  "body": "Notification message",
  "data": {
    "notificationId": "notification-123",
    "recipientEmployeeId": "employee-456",
    "appLink": "operationround://notifications"
  },
  "android": {
    "priority": "high",
    "notification": { "channelId": "opms_default" }
  },
  "apns": {
    "payload": { "aps": { "badge": 5, "sound": "default" } }
  }
}
```

`data` values must be strings (including IDs). `title` and `body` must already
be localized for the recipient; the notification server does not query
`UserSetting.language` or localize messages itself.

## Tests

```bash
npm test
```

Tests use mocked Firebase messaging: no service-account file is loaded and no
real notifications are sent.

This API intentionally has no authentication for local testing. It listens on
all interfaces by default; use `HOST=127.0.0.1 npm start` for host-only access.
Docker's default port mapping also exposes port 3000 on all host interfaces;
change it to `127.0.0.1:3000:3000` for host-only access.
