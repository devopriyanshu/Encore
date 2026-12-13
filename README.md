# Encore — Event Ticket Booking

Encore is a full-stack event discovery and ticket booking app. Attendees can discover upcoming events, filter by name, venue, category, date, and price, reserve tickets, and manage cancellations. Administrators can publish, edit, and remove events, and add inventory.

## Stack

- **API:** Node.js 20+, TypeScript, Express, JWT authentication, Zod request validation
- **Database:** SQLite file database via `better-sqlite3`; schema and indexes are initialized at startup
- **Web:** React, TypeScript, Vite, Tailwind CSS, responsive custom styling
- **Tests:** Vitest, Supertest, React Testing Library

## Backend structure and implementation

I separated the backend by responsibility and API domain so each part has a clear job: routes connect URLs to controller handlers, controllers validate requests and form responses, models handle SQLite queries and booking transactions, and middleware handles authentication and errors.

```text
backend/src/
├── app.ts                    # Express app setup and route mounting
├── server.ts                 # Environment configuration and HTTP server lifecycle
├── database.ts               # SQLite connection, schema, and admin provisioning
├── seed.ts                   # Local sample data
├── config/
│   └── environment.ts        # Root .env loading and project-relative paths
├── controllers/              # Request validation and HTTP responses
│   ├── authController.ts
│   ├── bookingController.ts
│   └── eventController.ts
├── middleware/               # Authentication, authorization, and error handling
│   ├── auth.ts
│   └── errorHandler.ts
├── models/                   # Database access and booking transactions
│   ├── bookingModel.ts
│   ├── eventModel.ts
│   └── userModel.ts
├── routes/                   # Endpoint definitions by API domain
│   ├── authRoutes.ts
│   ├── bookingRoutes.ts
│   └── eventRoutes.ts
└── utils/
    └── http.ts               # Shared ID parsing and validation helpers
```

## Run locally

### Requirements

- Node.js 20 or newer and npm
- No external database service is needed; SQLite persists to `backend/data/events.sqlite`

### Setup

```bash
npm install
cp .env.example .env
```

Edit `.env` and set a unique `JWT_SECRET` of at least 32 characters and a strong `ADMIN_PASSWORD` of at least 12 characters. The configured administrator is provisioned when the app is seeded or started. Public registration always creates an attendee account; it cannot grant administrator access.

Create the local admin account and a small set of upcoming sample events:

```bash
npm run seed --workspace backend
```

Start the API and Vite frontend together:

```bash
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The API listens on [http://localhost:3000](http://localhost:3000). Sign in to the app with `ADMIN_EMAIL` / `ADMIN_PASSWORD`, or create an attendee account.

To run either side separately:

```bash
npm run dev --workspace backend
npm run dev --workspace frontend
```

The frontend uses `http://localhost:3000/api` by default. Override it with `VITE_API_URL` if the API is hosted elsewhere. Set `WEB_ORIGIN` to the exact frontend origin when serving across origins.

## API overview

All event and booking endpoints require `Authorization: Bearer <JWT>`. Event reads/search and booking operations are available to authenticated users; event writes and seat additions require an administrator.

| Method   | Path                        | Purpose                                                                                  |
| -------- | --------------------------- | ---------------------------------------------------------------------------------------- |
| `POST`   | `/api/auth/register`        | Register attendee                                                                        |
| `POST`   | `/api/auth/login`           | Sign in and receive an 8-hour JWT                                                        |
| `GET`    | `/api/events`               | List upcoming events                                                                     |
| `GET`    | `/api/events/search`        | Filter using `name`, `venue`, `category`, `startDate`, `endDate`, `minPrice`, `maxPrice` |
| `POST`   | `/api/events`               | Create event (admin)                                                                     |
| `PUT`    | `/api/events/:id`           | Update event (admin)                                                                     |
| `DELETE` | `/api/events/:id`           | Delete event (admin)                                                                     |
| `POST`   | `/api/events/:id/book`      | Book `{ "tickets": 2 }`                                                                  |
| `POST`   | `/api/events/:id/add-seats` | Add `{ "seats": 50 }` (admin)                                                            |
| `GET`    | `/api/bookings/me`          | List the signed-in user's bookings                                                       |
| `POST`   | `/api/bookings/:id/cancel`  | Cancel an owned upcoming booking                                                         |

Booking and cancellation each run in a SQLite transaction. Inventory is only decremented after validation, and cancellation atomically returns tickets and marks the booking cancelled. Event codes are unique without regard to case. Booking prices are snapshots of the price at booking time.

## Tests and build

```bash
npm test
npm run build
```

The backend tests use isolated in-memory SQLite databases; this is test-only. The running application always uses the persistent file database configured by `DATABASE_PATH`.

### Latest test report

The latest recorded run is in [TEST_REPORT.md](./TEST_REPORT.md). It covers attendee/admin authentication, duplicate account and event codes, role restrictions, booking inventory and pricing, event date rules, owner-only cancellation, search filters, and the attendee booking interface.

## My AI Usage

- **Tool:** GitHub Copilot in VS Code (Copilot SDK).
- **How I used it:** I used Copilot to brainstorm the REST API routes and implementation approaches. I relied on it more heavily for frontend work, including UI ideas, React components, and user interactions. I also used it to help with backend implementation, tests, and investigating build or test failures.
- **Reflection:** AI helped me explore design options and move faster, especially while building the frontend. I reviewed the suggestions, made implementation decisions, and used tests and builds to check behavior rather than treating generated output as verified.
