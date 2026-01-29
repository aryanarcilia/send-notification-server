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