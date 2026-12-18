# 🏥 PMML Hospital — Complete Setup & Deployment Guide

## 1. Local Setup

Choose either backend:
- **PHP + Docker:** see [`START_HERE.md`](START_HERE.md)
- **Node.js:** see [`START_HERE_NODE.md`](START_HERE_NODE.md)

### Environment Files
- `backend/.env` — PHP backend configuration (`MONGO_URI`, `JWT_SECRET`, `ALLOWED_ORIGINS`, `UPLOAD_PATH`)
- `backend-node/.env` — Node.js backend configuration (`PORT`, `WS_PORT`, `MONGO_URI`, `JWT_SECRET`, `ALLOWED_ORIGINS`)
- `frontend/.env.local` — Frontend local dev (`VITE_API_URL=http://localhost:8000`, `VITE_WS_URL=ws://localhost:8001`)

> Never commit production `.env` secrets. Always set strong random `JWT_SECRET` values and exact `ALLOWED_ORIGINS` URLs in production.

---

## 2. Automated Verification

```bash
# Frontend (ESLint + Vitest + Vite build)
cd frontend
npm run lint
npm test
npm run build

# Node.js backend (unit + integration + WebSocket tests)
cd backend-node
npm test

# PHP backend (syntax + validator checks)
cd backend
php tests/run_tests.php
```

---

## 3. Production Deployment

### Backend on Render (`render.yaml`)
1. Push repository to GitHub.
2. In Render Dashboard, create a **New Blueprint** pointing to this repo (`render.yaml`).
3. Set `MONGO_URI` (MongoDB Atlas URI) and `ALLOWED_ORIGINS` (your Vercel URL) in Render Environment Variables.
4. Note: Render free tier does not expose custom TCP/WS port `8001` separately for the PHP container; the frontend automatically falls back to polling every 15s when `VITE_WS_URL` is blank. (If deploying `backend-node/Dockerfile`, native WebSockets run directly on `$PORT` alongside HTTP.)

### Frontend on Vercel
1. Import repo in Vercel with Root Directory set to `frontend` and Framework Preset `Vite`.
2. Set `VITE_API_URL` to your Render backend URL and `VITE_WS_URL` (leave blank if using Render free tier with PHP, or `wss://<render-host>` with Node.js).
3. Deploy — [`frontend/vercel.json`](frontend/vercel.json) handles SPA rewrites and security headers.
