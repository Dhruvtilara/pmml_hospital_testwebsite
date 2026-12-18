# 🚀 START HERE — PMML Hospital (PHP Backend + Docker)

Follow these steps to run the **PHP backend (`backend/`)**, **MongoDB**, and **React frontend (`frontend/`)**.

> Looking to run the Node.js backend without local PHP? See [`START_HERE_NODE.md`](START_HERE_NODE.md).

---

## Step 1: Start MongoDB & PHP Backend

```bash
cd d:\PROJECTS\PMML-Hospital-main
docker compose up --build
```

Wait until you see:
- `pmml-hospital-mongo` healthy
- `pmml-hospital-backend` running HTTP (`:8000`) and Ratchet WebSocket (`:8001`)

Verify health:
```bash
curl http://localhost:8000/api/health
```

---

## Step 2: Initialize & Seed the Database

In a **new terminal**:
```bash
docker compose exec backend php setup/init-db.php
```

This creates all collections, indexes, and test accounts:
- **Admin:** `admin@pmml.local` / `admin123`
- **Doctors:** `doctor1@pmml.local` – `doctor4@pmml.local` / `doctor123` (all `on_duty`)
- **Front Desk:** `staff@pmml.local` / `staff123`
- **Queue Manager:** `manager@pmml.local` / `manager123`
- **Patients:** `patient1@pmml.local`, `patient2@pmml.local` / `patient123`

---

## Step 3: Start Frontend

In a **new terminal**:
```bash
cd d:\PROJECTS\PMML-Hospital-main\frontend
npm install
npm run dev
```

Open **http://localhost:5173** in your browser.
