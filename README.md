# ExcellenceSchool — Private School Management System

A full-stack management platform for private schools built with **Django 6** + **Next.js 16**, featuring role-based dashboards for Admins, Teachers, and Students.

---

## Features

| Feature | Description |
|---|---|
| **Authentication** | JWT (access + refresh), httpOnly cookies, role-based route protection |
| **People Management** | Teachers, Students, subscription Plans with MONTHLY/SESSION types |
| **Class Management** | Classes, weekly schedules, session cancellations with student notifications |
| **Attendance** | Per-class marking (teacher), admin override, per-student history |
| **Notifications** | In-app bell, polling, plan expiry / session cancellation / plan renewal events |
| **Dashboards** | Animated stats, today's schedule, attendance rates, plan status |
| **Responsive UI** | Mobile bottom nav, desktop sidebar, dark/light mode toggle |

---

## Tech Stack

**Backend:** Django 6, DRF, SimpleJWT, PostgreSQL, Gunicorn  
**Frontend:** Next.js 16 (App Router), TypeScript, Tailwind CSS v4, shadcn/ui, Zustand  
**Infra:** Docker, nginx, pytest, Vitest + React Testing Library

---

## Local Development

### Prerequisites
- Python 3.12+
- Node.js 20+
- PostgreSQL 16+ (or use Docker)

### Backend setup

```bash
cd ExcellenceSchool

# Create virtualenv and install dependencies
python -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r requirements.txt

# Configure environment
cp .env.example .env
# Edit .env — set SECRET_KEY and database credentials

# Create the database
psql -U postgres -c "CREATE DATABASE excellence_school;"

# Apply migrations and seed
python manage.py migrate
python manage.py seed             # creates default admin + sample data

# Run development server
python manage.py runserver
# → API available at http://localhost:8000/api/
```

### Frontend setup

```bash
cd school_frontend
npm install
npm run dev
# → App available at http://localhost:3000
```

### Default credentials (after seed)

| Role | Email | Password |
|---|---|---|
| Admin | admin@excellence.dz | Admin123! |
| Teacher | teacher@excellence.dz | Teacher123! |
| Student | student@excellence.dz | Student123! |

---

## Running Tests

### Backend (pytest)

```bash
# Requires a running PostgreSQL instance or use --reuse-db
pip install -r requirements.txt
pytest tests/ -v
pytest tests/ --cov=. --cov-report=html   # with coverage
```

### Frontend (Vitest)

```bash
cd school_frontend
npm test               # run once
npm run test:watch     # watch mode
npm run test:ui        # Vitest UI browser interface
```

---

## Docker Deployment

### Quick start

```bash
# 1. Copy and edit environment file
cp .env.example .env
# Edit .env — set SECRET_KEY and DB_PASSWORD

# 2. Build and start all services
docker compose up -d --build

# 3. Seed the database (first time only)
docker compose exec backend python manage.py seed

# App → http://localhost
# API → http://localhost/api/
```

### Services

| Service | Port | Description |
|---|---|---|
| nginx | 80 | Reverse proxy (frontend + API) |
| frontend | 3000 (internal) | Next.js app |
| backend | 8000 (internal) | Django / Gunicorn |
| postgres | 5432 (internal) | PostgreSQL database |

### Useful commands

```bash
# View logs
docker compose logs -f backend
docker compose logs -f frontend

# Run migrations
docker compose exec backend python manage.py migrate

# Django shell
docker compose exec backend python manage.py shell

# Run plan expiry check (cron job)
docker compose exec backend python manage.py check_plan_expiry

# Stop everything
docker compose down

# Stop and remove volumes (data loss!)
docker compose down -v
```

---

## Project Structure

```
ExcellenceSchool/
├── accounts/          # Auth: User model, login/logout/refresh views
├── people/            # Teachers, Students, Plans, StudentPlans
├── classes/           # Classes, Schedules, CancelledSessions
├── attendance/        # Attendance records + stats
├── notifications/     # Notification model + management command
├── school_backend/    # Django settings, urls, wsgi
├── tests/             # pytest test suite
├── school_frontend/   # Next.js application
│   ├── app/           # App Router pages (admin/teacher/student)
│   ├── components/    # Shared UI components
│   ├── lib/           # API client modules
│   ├── store/         # Zustand auth store
│   └── __tests__/     # Vitest tests
├── nginx/             # nginx config
├── backend.Dockerfile
├── frontend.Dockerfile
├── docker-compose.yml
├── .env.example
└── requirements.txt
```

---

## API Overview

All endpoints require `Authorization: Bearer <token>` except `/api/auth/login/` and `/api/auth/refresh/`.

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/login/` | Login (rate-limited: 5/min) |
| POST | `/api/auth/refresh/` | Refresh access token |
| POST | `/api/auth/logout/` | Logout + blacklist refresh token |
| GET | `/api/auth/me/` | Current user profile |
| GET/POST | `/api/teachers/` | List / create teachers |
| GET/POST | `/api/students/` | List active students |
| GET | `/api/students/expired/` | List expired-plan students |
| GET | `/api/students/my-profile/` | Student's own profile + plan |
| POST | `/api/students/{id}/assign-plan/` | Assign a plan to student |
| POST | `/api/students/{id}/renew-plan/` | Renew expired plan (sends notification) |
| GET/POST | `/api/classes/` | List / create classes |
| GET | `/api/classes/today/` | Today's scheduled sessions |
| GET | `/api/classes/my-classes/` | Teacher's own classes |
| POST | `/api/schedule/{id}/cancel/` | Cancel a session (notifies students) |
| POST | `/api/attendance/mark/` | Mark attendance for a class |
| GET | `/api/attendance/my-attendance/` | Student's own attendance |
| GET | `/api/attendance/stats/` | Attendance statistics |
| GET | `/api/notifications/` | Paginated notifications |
| GET | `/api/notifications/unread-count/` | Unread count |
| PATCH | `/api/notifications/{id}/read/` | Mark one notification read |
| PATCH | `/api/notifications/read-all/` | Mark all notifications read |

---

## Environment Variables Reference

See [`.env.example`](.env.example) for all variables with descriptions.

Key variables:

| Variable | Required | Description |
|---|---|---|
| `SECRET_KEY` | Yes | Django secret key |
| `DEBUG` | No | `False` in production |
| `DB_PASSWORD` | Yes | PostgreSQL password |
| `ALLOWED_HOSTS` | Yes | Comma-separated allowed hosts |
| `CORS_ALLOWED_ORIGINS` | Yes | Comma-separated allowed origins |

---

## License

Private project — all rights reserved.
