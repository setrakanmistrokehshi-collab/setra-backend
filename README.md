# Chat Backend — v2 (Clean Rebuild)

Scalable Node.js/Express chat backend with real-time Socket.IO, BullMQ message queuing, MongoDB, Redis, and Clerk auth.

---

## Stack

| Layer       | Technology                        |
|-------------|-----------------------------------|
| Runtime     | Node.js 20 (ESM)                  |
| Framework   | Express 5                         |
| Auth        | Clerk (`@clerk/express`)          |
| Database    | MongoDB via Mongoose              |
| Cache/Queue | Redis (ioredis) + BullMQ          |
| Real-time   | Socket.IO + Redis adapter         |
| Validation  | Zod                               |
| Encryption  | AES-256-GCM (server-side)         |

---

## Quick Start

```bash
cp .env.example .env
# fill in MONGO_URI, REDIS_URL, CLERK_SECRET_KEY, ENCRYPTION_SECRET

npm install
npm run dev           # server on :5000
npm run worker        # message worker (separate process for prod)
```

---

## API Routes

### Messages — `/api/messages`
| Method | Path                      | Description                    |
|--------|---------------------------|--------------------------------|
| POST   | `/send`                   | Send encrypted message         |
| POST   | `/decrypt`                | Decrypt a received message     |
| GET    | `/conversations`          | List all conversations         |
| GET    | `/unread-count`           | Total unread count             |
| GET    | `/history/:recipientId`   | Paginated DM history           |
| PUT    | `/status/:messageId`      | Mark delivered/read            |
| DELETE | `/:messageId`             | Soft-delete (per side)         |

### Groups — `/api/groups`
| Method | Path                          | Description               |
|--------|-------------------------------|---------------------------|
| POST   | `/`                           | Create group              |
| GET    | `/my`                         | List my groups            |
| GET    | `/:groupId`                   | Get group                 |
| PATCH  | `/:groupId`                   | Rename (admins)           |
| DELETE | `/:groupId`                   | Delete (creator)          |
| POST   | `/:groupId/members`           | Add member (admins)       |
| DELETE | `/:groupId/members`           | Kick member (admins)      |
| POST   | `/:groupId/admins`            | Promote/demote admin      |

### Users — `/api/users`
| Method | Path                  | Description                  |
|--------|-----------------------|------------------------------|
| GET    | `/search?q=`          | Search users                 |
| GET    | `/me`                 | Get own profile              |
| PUT    | `/me`                 | Update profile               |
| POST   | `/me/public-key`      | Upload E2EE public key       |
| GET    | `/:userId`            | Get user profile             |
| GET    | `/:userId/key`        | Get user's public key        |

### Admin — `/api/admin` *(requires accountType: 'admin')*
| Method | Path                         | Description              |
|--------|------------------------------|--------------------------|
| GET    | `/stats`                     | Dashboard stats          |
| GET    | `/online`                    | Live connected users     |
| GET    | `/users`                     | List users (paginated)   |
| GET    | `/users/:clerkId`            | Get user                 |
| PATCH  | `/users/:clerkId/ban`        | Ban/unban user           |
| PATCH  | `/users/:clerkId/type`       | Change account type      |
| DELETE | `/messages/:messageId`       | Delete any message       |
| DELETE | `/groups/:groupId`           | Delete any group         |

### Clerk Webhook — `/api/clerk/webhook`
Receives Clerk events (user.created, user.updated, user.deleted).
Set `CLERK_WEBHOOK_SECRET` from Clerk Dashboard → Webhooks.

---

## Socket.IO Events

### Client → Server
| Event             | Payload                          | Description              |
|-------------------|----------------------------------|--------------------------|
| `typing-start`    | `recipientId: string`            | Start typing indicator   |
| `typing-stop`     | `recipientId: string`            | Stop typing indicator    |
| `join-group`      | `groupId: string`                | Join group room          |
| `leave-group`     | `groupId: string`                | Leave group room         |
| `update-presence` | `status: 'online'|'away'|'busy'` | Update presence          |
| `upload-public-key` | `key: string`                  | Store E2EE public key    |
| `get-public-key`  | `clerkId: string`                | Fetch user's public key  |
| `heartbeat`       | —                                | Ping                     |

### Server → Client
| Event             | Payload                          | Description              |
|-------------------|----------------------------------|--------------------------|
| `connected`       | `{ clerkId, username, avatar }`  | Welcome on connect       |
| `receive-message` | `{ messageId, from, ciphertext, iv, tag, salt, timestamp }` | New message |
| `online-users`    | `User[]`                         | Updated online list      |
| `typing-start`    | `{ from: clerkId }`              | Typing indicator         |
| `typing-stop`     | `{ from: clerkId }`              | Typing stopped           |
| `force-disconnect`| `{ reason }`                     | Admin ban action         |

---

## Scaling

- **Single server**: `WORKER_ENABLED=true` runs the BullMQ worker in the same process.
- **Multi-instance**: Run `npm run worker` as a separate process/dyno. The Redis adapter keeps Socket.IO events in sync across all instances.
- **Horizontal**: Deploy behind a load balancer with sticky sessions disabled — Redis handles everything.

---

## First Admin

Run this once in MongoDB shell or Compass to give yourself admin access:

```js
db.users.updateOne({ clerkId: "user_YOUR_CLERK_ID" }, { $set: { accountType: "admin" } })
```

---

## Environment Variables

See `.env.example` for all required variables and descriptions.
