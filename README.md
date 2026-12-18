# 🏥 PMML Hospital Management System

Hi! Welcome to **PMML Hospital** — a full-stack, real-time hospital appointment and queue management platform featuring live patient tracking via WebSockets, role-based access control, smart doctor auto-assignment, certificate verification, consultation notes, and an administration portal.

**Stack:** React 18 · Vite · Dual Parity Backends (**PHP 8.2 + Ratchet WS** & **Node.js + Express + `ws`**) · MongoDB · JWT

---

## 🏗️ System Architecture

Both `backend/` (PHP) and `backend-node/` (Node.js) share the **exact same MongoDB schema, REST API endpoints, JWT claims, and native WebSocket JSON protocol**.

```
┌──────────────────────┐     HTTP/JSON      ┌──────────────────────────────┐
│   React Frontend     │ ◄────────────────► │  REST API (Port 8000)        │
│   (Vite · Port 5173) │                    │  backend/ (PHP) OR           │
│                      │     Native WS      │  backend-node/ (Express)     │
│   useWebSocket.js    │ ◄────────────────► │  WebSocket (Port 8001/8000)  │
└──────────────────────┘                    └──────────────┬───────────────┘
                                                           │ MongoDB
                                                           ▼
                                            ┌──────────────────────────────┐
                                            │   MongoDB 7.x                │
                                            │   DB: pmml_hospital          │
                                            │   Collections: users ·       │
                                            │   doctors · appointments ·   │
                                            │   queues · notifications     │
                                            └──────────────────────────────┘
```

---

## ✨ Features

### Patient Portal (`/patient`)
- Book appointments with **smart doctor auto-assignment** or manual doctor selection + available slot validation
- Live queue position tracking via WebSocket (with automatic 15s polling fallback)
- Confirm arrival, reschedule, or cancel appointments
- Persistent + real-time notifications (`"5 ahead"`, `"You're next!"`, `"Your turn!"`, skipped/cancelled alerts)
- View doctor consultation notes and prescriptions after completed visits

### Staff Portal — Front Desk & Queue Manager (`/queue`)
- Live queue monitor for all doctors showing the currently in-consultation patient and waiting queue with patient details & symptoms
- Walk-in booking with patient name, phone, and optional doctor assignment
- Advance queue and skip patients with recorded reasons

### Doctor Panel (`/doctor/panel`)
- View live queue for the day, call first/next patient, skip no-shows, and record consultation notes & prescriptions
- Toggle duty status (`on_duty` / `off_duty` / `in_consultation`)
- Upload and view medical degree certificates (JPG, PNG, PDF up to 5 MB)

### Admin Dashboard & Panel (`/dashboard`, `/admin`, `/doctors`)
- Hospital-wide statistics (online vs walk-in bookings, waiting/completed counts, doctor status, department load, long-queue alerts)
- User management with search, role filtering, role updates, activation toggle, and user deletion
- Add doctors with custom available slots & certificate upload; add staff with document upload
- Authenticated certificate preview and verification workflow

### Account Profile (`/profile`)
- All roles can update their name, phone number, and password

---

## 🚀 Quick Start

### Option A: Zero-Docker Instant Demo (Node.js + In-Memory MongoDB)
```bash
# Terminal 1 — Start backend + seeded in-memory MongoDB (HTTP :8000, WS :8001)
cd backend-node
npm install
npm run dev:memory

# Terminal 2 — Start React frontend (:5173)
cd frontend
npm install
npm run dev
```

### Option B: Node.js Backend + Persistent MongoDB
See [`START_HERE_NODE.md`](START_HERE_NODE.md).
```bash
docker compose up -d mongo
cd backend-node && npm install && npm run init-db && npm run dev
cd frontend && npm install && npm run dev
```

### Option C: PHP Backend via Docker Compose
See [`START_HERE.md`](START_HERE.md).
```bash
docker compose up --build -d
docker compose exec backend php setup/init-db.php
cd frontend && npm install && npm run dev
```

Open **http://localhost:5173** in your browser.

---

## 🔐 Seeded Test Credentials

| Role | Email | Password | Landing Route |
|------|-------|----------|---------------|
| `admin` | `admin@pmml.local` | `admin123` | `/dashboard` |
| `front_desk` | `staff@pmml.local` | `staff123` | `/queue` |
| `queue_manager` | `manager@pmml.local` | `manager123` | `/queue` |
| `doctor` | `doctor1@pmml.local` – `doctor4@pmml.local` | `doctor123` | `/doctor/panel` |
| `patient` | `patient1@pmml.local`, `patient2@pmml.local` | `patient123` | `/patient` |

---

## 🧪 Testing & Linting

```bash
# Frontend (ESLint + Vitest + Vite build)
cd frontend
npm run lint
npm test
npm run build

# Node.js backend (unit + integration + WebSocket tests)
cd backend-node
npm test

# PHP backend (requires PHP 8.2+)
cd backend
php tests/run_tests.php
```

---

## ☁️ Deployment

- **Frontend → Vercel:** Root directory `frontend`, Framework `Vite`, set `VITE_API_URL` and optional `VITE_WS_URL`. [`frontend/vercel.json`](frontend/vercel.json) provides SPA rewrites and security headers.
- **Backend → Render:** [`render.yaml`](render.yaml) deploys [`backend/Dockerfile`](backend/Dockerfile) running PHP API + Ratchet WS via `supervisord`. Set `MONGO_URI` and `ALLOWED_ORIGINS` in Render Dashboard. (Alternatively, [`backend-node/Dockerfile`](backend-node/Dockerfile) runs both HTTP + native WS on `$PORT`.)

---

## 📁 Project Structure

```
PMML-Hospital-main/
├── .github/workflows/ci.yml  # CI pipeline (Frontend, Node.js, PHP)
├── backend/                  # PHP 8.2 REST API + Ratchet WS + MongoDB
├── backend-node/             # Node.js Express REST API + ws + Mongoose (full parity)
├── frontend/                 # React 18 + Vite SPA
├── docker-compose.yml        # MongoDB + PHP backend + Node backend (profile: node)
├── render.yaml               # Render Docker Blueprint
├── START_HERE.md             # PHP quick start
├── START_HERE_NODE.md        # Node.js quick start
├── API-TESTING.md            # Unified REST API reference
├── SETUP.md                  # Detailed setup & deployment guide
└── TROUBLESHOOTING.md        # Common issues & fixes
```
