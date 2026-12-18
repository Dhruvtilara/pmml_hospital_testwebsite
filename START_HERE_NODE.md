# 🚀 START HERE — PMML Hospital (Node.js Backend)

`backend-node/` implements the full PMML Hospital API and native WebSocket protocol in Node.js (Express + Mongoose + `ws`), sharing the exact same MongoDB schema and endpoints as `backend/` (PHP).

---

## Option 1: Full Docker Compose (Node.js + MongoDB)

```bash
cd d:\PROJECTS\PMML-Hospital-main
docker compose --profile node up --build backend-node mongo
```

Seed the database in a new terminal:
```bash
docker compose exec backend-node npm run init-db
```

---

## Option 2: Run Node.js Locally + MongoDB in Docker

```bash
# 1. Start MongoDB
docker compose up -d mongo

# 2. Configure & seed backend-node
# Update backend-node/.env if connecting to localhost instead of docker network:
# MONGO_URI=mongodb://localhost:27017/pmml_hospital
cd d:\PROJECTS\PMML-Hospital-main\backend-node
npm install
npm run init-db
npm run dev
```

API listens on `http://localhost:8000` and WebSocket listens on both `ws://localhost:8000` and `ws://localhost:8001`.

---

## Start Frontend

```bash
cd d:\PROJECTS\PMML-Hospital-main\frontend
npm install
npm run dev
```

Open **http://localhost:5173**.

---

## 🧪 Seeded Test Credentials

| Role | Email | Password |
|------|-------|----------|
| Admin | `admin@pmml.local` | `admin123` |
| Doctor | `doctor1@pmml.local` – `doctor4@pmml.local` | `doctor123` |
| Front Desk | `staff@pmml.local` | `staff123` |
| Queue Manager | `manager@pmml.local` | `manager123` |
| Patient | `patient1@pmml.local`, `patient2@pmml.local` | `patient123` |
