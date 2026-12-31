# FlashDrop API

A high-concurrency, production-architected flash-sale order API built with **Node.js**, **TypeScript**, **Express**, **PostgreSQL (Drizzle ORM)**, and **Redis (BullMQ)**.

Designed to handle burst traffic safely without overselling inventory, duplicate order charges, or main-thread bottlenecks.

---

## Key Architectural Features

* **Atomic Inventory Control & ACID Transactions:** Uses PostgreSQL transactions (`db.transaction`) with conditional atomic stock updates (`stock >= quantity`) to prevent race conditions and overselling during flash-sale spikes.
* **Idempotent Order Creation:** Supports `Idempotency-Key` headers backed by Redis (24-hour TTL) so network retries return the original order safely without double-charging or deducting stock twice.
* **Cache-Aside & Cursor Pagination:** Implements keyset/cursor-based pagination (`WHERE id < cursor`) paired with Redis cache-aside (`EX: 30`) and automatic cache invalidation on writes.
* **Asynchronous Background Workers:** Offloads post-order receipt processing to **BullMQ** workers with exponential backoff retries (`attempts: 3`) so HTTP responses stay fast.
* **Backpressure-Safe CSV Streaming:** Streams large order exports directly from PostgreSQL to the HTTP response using Node.js async generators and `stream/promises` (`pipeline`), keeping memory usage flat.
* **Authentication, RBAC & Distributed Rate Limiting:**
  * One-way salted password hashing with `bcrypt` and stateless JWT authentication (`requireAuth`).
  * Role-Based Access Control middleware (`requireRole('admin')`) separating `401 Unauthorized` from `403 Forbidden`.
  * Hardened with `helmet`, strict `cors`, and Redis-backed rate limiting (`express-rate-limit` + `rate-limit-redis`).
* **Production Observability & Graceful Shutdown:** Structured JSON logging with **Pino** (request correlation IDs + automatic header/password redaction), dependency-aware `GET /health` readiness checks, and `SIGTERM`/`SIGINT` graceful connection draining.
* **Automated Integration Testing & CI/CD:** End-to-end HTTP integration tests using **Vitest** and **Supertest** against real PostgreSQL and Redis instances, packaged via a multi-stage `Dockerfile`, `docker-compose.yml`, and **GitHub Actions CI**.

---

## Tech Stack

* **Runtime & Language:** Node.js 22, TypeScript (Strict Mode)
* **Framework & Validation:** Express, Zod
* **Database & ORM:** PostgreSQL 16, Drizzle ORM
* **Caching, Queues & Rate Limiting:** Redis 7, BullMQ, `rate-limit-redis`
* **Security & Logging:** `bcrypt`, `jsonwebtoken`, `helmet`, `cors`, Pino (`pino-http`)
* **Testing & DevOps:** Vitest, Supertest, Docker (Multi-Stage), Docker Compose, GitHub Actions

---

## Project Structure

```text
flashdrop-api/
├── .github/workflows/ci.yml   # Automated CI pipeline (build, schema push, integration tests)
├── src/
│   ├── db/                    # Drizzle client & PostgreSQL schema (users, products, orders)
│   ├── lib/                   # Redis client & structured Pino logger
│   ├── middleware/            # JWT AuthN/AuthZ middleware & centralized error handler
│   ├── queues/                # BullMQ queue & receipt background worker
│   ├── routes/                # Modular Express routers (/auth, /orders)
│   ├── schema/                # Zod runtime request validation schemas
│   ├── tests/                 # Supertest + Vitest integration test suite
│   ├── types/                 # Express Request type augmentations
│   ├── app.ts                 # Express application setup (testable without binding a port)
│   └── index.ts               # Server entry point & graceful shutdown handler
├── utils/                     # Operational AppError class
├── Dockerfile                 # Multi-stage production Docker build
└── docker-compose.yml         # Full-stack local orchestration (API + Postgres + Redis)
```

---

## Getting Started

### Option 1: Run Full Stack with Docker Compose

```bash
docker compose up --build
```

Push the database schema into the running Postgres container:

```bash
docker compose exec api npx drizzle-kit push
```

### Option 2: Run Locally for Development

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Create a `.env` file in the project root:
   ```env
   PORT=3000
   DATABASE_URL=postgres://flashdrop:flashdrop_password@localhost:5432/flashdrop
   REDIS_URL=redis://localhost:6379
   JWT_SECRET=your-secret-key
   ALLOWED_ORIGIN=http://localhost:5173
   ```

3. **Push Drizzle schema to PostgreSQL:**
   ```bash
   npx drizzle-kit push
   ```

4. **Start the development server:**
   ```bash
   npm run dev
   ```

---

## API Endpoints

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Readiness check verifying PostgreSQL and Redis connectivity |
| `POST` | `/seed` | Public | Seeds a sample flash-sale product into the database |
| `POST` | `/auth/register` | Public (Rate-Limited) | Registers a new user (`customer` or `admin`) with hashed password |
| `POST` | `/auth/login` | Public (Rate-Limited) | Authenticates user credentials and returns a signed JWT |
| `POST` | `/orders` | Public | Atomically deducts stock, creates an order, and queues a receipt job |
| `GET` | `/orders` | Public | Lists orders using cursor pagination (`?limit=5&cursor=10`) with Redis caching |
| `GET` | `/orders/export` | `Bearer JWT` (`admin`) | Streams all orders as a downloadable CSV file |

---

## Running Tests

Ensure PostgreSQL and Redis are running locally, then execute the Vitest + Supertest integration suite:

```bash
npm test
```
