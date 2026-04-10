# Task Manager API — Assignment 3
## Event-Driven Notifications & Advanced Data Handling

Built on top of Assignment 2. Adds real-time reminders (BullMQ + Redis), task categories, tags, and a simulated analytics webhook with retry logic.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js + Express.js |
| Auth DB | PostgreSQL + Sequelize |
| Task DB | MongoDB + Mongoose |
| Queue | BullMQ + Redis |
| HTTP client | Axios |
| Auth | JWT + bcrypt.js |
| Config | dotenv |
| Containers | Docker + Docker Compose |

---

## Setup & Run

### Option 1 — Docker (Recommended)

```bash
git clone <your-repo-url>
cd task-manager-api

cp .env.example .env
# Edit .env and set your ANALYTICS_WEBHOOK_URL and REMINDER_WEBHOOK_URL
# Get a free test URL at https://webhook.site

docker-compose up --build
```

Server starts at: `http://localhost:3000`

### Option 2 — Local

**Prerequisites:** Node.js 18+, PostgreSQL, MongoDB, Redis running locally.

```bash
cp .env.example .env
# Fill in your local DB credentials

npm install
npm run dev
```

---

## Environment Variables

| Variable | Description |
|---|---|
| `PORT` | Server port (default: 3000) |
| `JWT_SECRET` | Secret key for JWT signing |
| `JWT_EXPIRES_IN` | Token expiry (e.g. `7d`) |
| `PG_HOST` | PostgreSQL host |
| `PG_PORT` | PostgreSQL port |
| `PG_DATABASE` | PostgreSQL database name |
| `PG_USER` | PostgreSQL username |
| `PG_PASSWORD` | PostgreSQL password |
| `MONGO_URI` | MongoDB connection string |
| `REDIS_HOST` | Redis host (for BullMQ) |
| `REDIS_PORT` | Redis port |
| `ANALYTICS_WEBHOOK_URL` | Webhook URL for task completion events |
| `REMINDER_WEBHOOK_URL` | Webhook URL for task reminder notifications |

---

## API Documentation

### Base URL
```
http://localhost:3000/api
```

### Authentication
All protected routes require:
```
Authorization: Bearer <token>
```

---

### Auth Endpoints

#### POST /api/auth/register
Register a new user.

**Body:**
```json
{
  "email": "user@example.com",
  "password": "SecurePass123",
  "name": "John Doe"
}
```

**Response:**
```json
{
  "success": true,
  "data": { "user": { "id": 1, "email": "...", "name": "..." }, "token": "..." }
}
```

#### POST /api/auth/login
Login and receive JWT.

**Body:**
```json
{ "email": "user@example.com", "password": "SecurePass123" }
```

#### GET /api/auth/profile *(protected)*
Get current user profile.

---

### Task Endpoints

#### POST /api/tasks *(protected)*
Create a new task. Automatically schedules a reminder 1 hour before due date.

**Body:**
```json
{
  "title": "Fix login bug",
  "description": "OAuth token expiry issue",
  "dueDate": "2024-12-25T10:00:00Z",
  "status": "pending",
  "category": "Work",
  "tags": ["bug", "high-priority", "client-a"]
}
```

| Field | Type | Required | Notes |
|---|---|---|---|
| title | string | Yes | Max 200 chars |
| description | string | No | Max 1000 chars |
| dueDate | ISO date | Yes | Must be future date |
| status | string | No | `pending`, `in-progress`, `completed` |
| category | string | No | Must match an existing category name |
| tags | string[] | No | Free-form, auto lowercased |

#### GET /api/tasks *(protected)*
Get all tasks with optional filters.

**Query Params:**

| Param | Type | Example | Description |
|---|---|---|---|
| status | string | `pending` | Filter by status |
| category | string | `Work` | Filter by category name |
| tags | string | `bug,urgent` | Comma-separated — task must have ALL tags |
| page | number | `1` | Page number |
| limit | number | `10` | Results per page |
| sortBy | string | `dueDate` | Field to sort by |
| order | string | `asc` | `asc` or `desc` |

**Example:**
```
GET /api/tasks?category=Work&tags=bug,urgent&status=pending
```

#### GET /api/tasks/:id *(protected)*
Get a single task by ID.

#### PATCH /api/tasks/:id *(protected)*
Update a task. When `status` changes to `completed`:
- Reminder is cancelled automatically
- Analytics webhook is fired (with retry logic)

**Body:** (all fields optional)
```json
{
  "title": "Updated title",
  "dueDate": "2024-12-26T10:00:00Z",
  "status": "completed",
  "category": "Personal",
  "tags": ["done"]
}
```

#### DELETE /api/tasks/:id *(protected)*
Delete a task. Cancels any scheduled reminder automatically.

---

### Category Endpoints

#### POST /api/categories *(protected)*
Create a new category.

**Body:**
```json
{
  "name": "Work",
  "description": "Work-related tasks",
  "color": "#6366f1"
}
```

| Field | Type | Required |
|---|---|---|
| name | string | Yes |
| description | string | No |
| color | hex string | No (default: `#6366f1`) |

#### GET /api/categories *(protected)*
List all categories for the authenticated user.

#### GET /api/categories/:id *(protected)*
Get a single category.

#### PATCH /api/categories/:id *(protected)*
Update a category.

#### DELETE /api/categories/:id *(protected)*
Delete a category. Tasks using that category are automatically uncategorized.

---

### Tag Endpoints

#### GET /api/tags *(protected)*
Get all unique tags used across the user's tasks.

**Response:**
```json
{
  "success": true,
  "data": { "tags": ["bug", "client-a", "high-priority"], "count": 3 }
}
```

---

## Design Decisions

### Task Categorization
Categories are **user-defined** (dynamic), not pre-defined. Reasoning:
- Gives users full control and flexibility
- Pre-defined categories (like "Work", "Personal") are too opinionated for a general API
- Each user gets their own category namespace (unique per userId + name)
- Deleting a category gracefully uncategorizes all related tasks

### Tag Management
Tags are **free-form strings** stored directly on the task document. Reasoning:
- Tags don't need a separate collection — MongoDB arrays handle this efficiently
- `distinct()` query efficiently retrieves all unique tags per user
- Auto-lowercased for consistent filtering (`Bug` and `bug` are the same)
- Tasks can have multiple tags, filtered with `$all` operator (AND logic)

### Reminder Scheduling (BullMQ)
- On task create/update with a `dueDate`, a BullMQ delayed job is created
- The job fires exactly 1 hour before due date
- Job ID is stored on the task document (`reminderJobId`)
- When due date changes: old job is cancelled, new one is scheduled
- When task is completed or deleted: reminder job is cancelled immediately
- If due date is less than 1 hour away: reminder is skipped with a console warning
- Worker logs to console and optionally POSTs to `REMINDER_WEBHOOK_URL`

### Webhook Retry Logic
- Trigger: task status changes to `completed`
- Payload: `{ event, taskId, title, userId, completedAt, category, tags }`
- Retry strategy: **3 attempts** with **exponential backoff** (1s → 2s → 4s)
- Webhook is fired **asynchronously** — API response is not delayed by webhook
- Failure after all retries is logged to console (non-fatal)
- URL configured via `ANALYTICS_WEBHOOK_URL` environment variable

---

## Project Structure

```
src/
├── app.js                    # Express app entry point
├── config/
│   ├── mongo.js              # MongoDB connection
│   └── postgres.js           # PostgreSQL connection
├── controllers/
│   ├── authController.js     # Register, login, profile
│   ├── taskController.js     # CRUD + reminder + webhook logic
│   ├── categoryController.js # Category CRUD
│   └── tagController.js      # Tag listing
├── middleware/
│   ├── auth.js               # JWT authentication
│   └── errorHandler.js       # Global error handler
├── models/
│   ├── User.js               # Sequelize model (PostgreSQL)
│   ├── Task.js               # Mongoose model (MongoDB)
│   └── Category.js           # Mongoose model (MongoDB)
├── queues/
│   └── reminderQueue.js      # BullMQ queue + worker + helpers
├── routes/
│   ├── auth.js
│   ├── tasks.js
│   ├── categories.js
│   └── tags.js
└── services/
    └── webhookService.js     # Analytics webhook with retry logic
```

---

## Testing with Postman

Import the collection or test manually:

1. Register → get token
2. Create a category (`POST /api/categories`)
3. Create a task with category + tags + dueDate 2 hours from now
4. Watch console for scheduled reminder log
5. Filter tasks: `GET /api/tasks?category=Work&tags=bug`
6. Mark task complete: `PATCH /api/tasks/:id` with `{ "status": "completed" }`
7. Check webhook.site for analytics payload
8. For reminder demo: set dueDate to 61 minutes from now and wait

---

## Demo Video Checklist (max 7 min)

- [ ] `docker-compose up --build` — show all 4 services starting
- [ ] Register + Login
- [ ] Create category → create task with category, tags, dueDate 61 min away
- [ ] Watch reminder fire in console after ~1 min (set dueDate to 2 min away for demo)
- [ ] GET /api/tasks?category=Work (filter demo)
- [ ] GET /api/tasks?tags=bug,urgent (tag filter)
- [ ] PATCH task → status: completed → show webhook.site receiving payload
- [ ] Explain: reminder cancellation on complete/delete, exponential backoff retries
