# 🔧 PMML Hospital — Troubleshooting Guide

## 1. Check Backend Health
```bash
curl http://localhost:8000/api/health
```
Expected: `{"status":"ok","db":"connected",...}`

## 2. "Invalid credentials" on Login
Ensure the database is seeded:
- PHP Docker: `docker compose exec backend php setup/init-db.php`
- Node.js: `cd backend-node && npm run init-db`

Default test accounts:
- Admin: `admin@pmml.local` / `admin123`
- Doctor: `doctor1@pmml.local` / `doctor123`
- Front Desk: `staff@pmml.local` / `staff123`
- Queue Manager: `manager@pmml.local` / `manager123`
- Patient: `patient1@pmml.local` / `patient123`

## 3. "MongoDB connection refused"
- Ensure MongoDB is running: `docker compose up -d mongo`
- If running `backend-node` locally (outside Docker), set `MONGO_URI=mongodb://localhost:27017/pmml_hospital` in `backend-node/.env`.

## 4. "WebSocket connection failed"
- Both `backend/` (port `8001`) and `backend-node/` (ports `8000` and `8001`) use native WebSocket protocol.
- When `VITE_WS_URL` is blank or unreachable (e.g. Render free tier), the frontend automatically polls every 15 seconds so queues remain up to date.

## 5. Port Already in Use (Windows PowerShell)
```powershell
netstat -ano | findstr :8000
taskkill /PID <PID> /F
```
