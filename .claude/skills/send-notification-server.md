# Skill: send-notification-server

> Specialised guidance for working in the `send-notification-server` project —
> an Express.js + Firebase Admin SDK service that delivers FCM push notifications.

---

## Project at a Glance

| Item | Detail |
|---|---|
| Runtime | Node.js 20 (LTS) |
| Framework | Express 5 |
| Push provider | Firebase Cloud Messaging (FCM) via `firebase-admin` |
| Port (default) | 3000 |
| Entry point | `index.js` |

---

## Key Files

```
index.js                     # Express setup, middleware, server bootstrap
firebase.js                  # Firebase Admin SDK init / singleton getter
routes/notifications.js      # Route handlers — POST /send-notification, POST /send-test-notification, GET /health
services/notificationService.js  # Core FCM send logic
.env / .env.example          # Environment variables
serviceAccountKey.json       # Firebase credentials (gitignored — never commit)
test.http                    # VS Code REST Client requests for manual testing
docs/index.html              # HTML API documentation
```

---

## Environment Variables

| Variable | Default | Notes |
|---|---|---|
| `PORT` | `3000` | HTTP port |
| `HOST` | `0.0.0.0` | Bind address (required for Docker) |
| `NODE_ENV` | `development` | Set to `production` for deployments |
| `FIREBASE_SERVICE_ACCOUNT_PATH` | `./serviceAccountKey.json` | Path to Firebase service account file |

---

## API Endpoints

### `GET /api/health`
Health check — returns `{ success, message, timestamp }`.

### `POST /api/send-notification`
Send a notification to a **device token** or **topic**.

Required body fields: `title`, `body`, and one of `token` | `topic`.
Optional: `data` (object — all values must be strings).

```json
{
  "token": "<fcm-device-token>",
  "title": "Hello",
  "body": "World",
  "data": { "screen": "home" }
}
```

### `POST /api/send-test-notification`
Send a pre-formatted test notification to a device.

Required body field: `token`.

---

## Common Tasks

### Run locally (development)
```bash
npm run dev          # nodemon — auto-reloads on file change
npm start            # plain node
```

### Run with Docker
```bash
docker compose up --build
# or detached:
docker compose up -d --build
```

### Test endpoints manually
Open `test.http` in VS Code with the **REST Client** extension and click "Send Request".

### Add a new notification type
1. Add a new function in `services/notificationService.js` — follow the pattern of `sendNotificationToToken`.
2. Add a route handler in `routes/notifications.js` under a new `router.post(...)`.
3. Register no new middleware — the existing body-parser and CORS setup in `index.js` covers all routes.

### Change the Firebase project
Replace `serviceAccountKey.json` with the new service account from Firebase Console → Project Settings → Service Accounts → Generate new private key.

---

## Error Response Shape

All errors return:
```json
{ "success": false, "error": "<message>" }
```

Common FCM error messages:
- `"Requested entity was not found."` — invalid or expired device token.
- `"Firebase Admin SDK not initialized."` — `serviceAccountKey.json` is missing or malformed.

---

## Conventions in this Codebase

- **No try/catch duplication** — `notificationService.js` throws; route handlers catch and return `500`.
- **Singleton Firebase app** — `firebase.js` guards against double-initialisation with a module-level `firebaseApp` variable.
- **No auth middleware** — this server is intended to run inside a private network / behind an API gateway. Add an API key check in `index.js` middleware if exposed publicly.
- **`data` payload values must be strings** — FCM requires all keys in the `data` map to be strings; validate/stringify before passing.

---

## Security Reminders

- `serviceAccountKey.json` is in `.gitignore` — never remove that entry.
- In Docker, mount the key as a read-only volume, not baked into the image.
- CORS is wide-open (`cors()` with no options). Restrict `origin` in `index.js` before exposing to the internet.
