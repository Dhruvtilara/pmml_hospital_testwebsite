# ✅ PMML Hospital — Verification Checklist

## Implemented & Verified Systems
- [x] **Unified Database & API Contract:** `backend/` (PHP) and `backend-node/` (Node.js) share identical MongoDB collections (`users`, `doctors`, `appointments`, `queues`, `notifications`), endpoints, and WebSocket events.
- [x] **Security & Validation:** Public `/register` locked to `patient`, JWT active-user DB check, file upload MIME/extension/size validation (JPG/PNG/PDF <= 5 MB), authenticated `/api/uploads/certs/:filename` download, ownership checks on reschedule/status/WS subscriptions, CSPRNG generated passwords, and fixed `jsonwebtoken` numeric `JWT_EXPIRY` seconds handling.
- [x] **Queue State Machine:** Accurate `in_consultation` tracking, safe queue reordering without position pointer drift, doctor Start/Next/Skip controls, consultation notes & prescriptions, and persistent patient notifications.
- [x] **Frontend Features & Fixes:** Rebranded `Landing.jsx` at `/`, `/profile` page, manual doctor selection + slot validation, walk-in patient name/phone capture, WebSocket subscription race fix + polling fallback, certificate viewing, admin search/delete/doctor-refresh fixes, and working ESLint + Vitest suite.

## Pre-Production Checklist
- [ ] Replace dev `JWT_SECRET` with a 32+ byte random secret
- [ ] Configure MongoDB Atlas `MONGO_URI`
- [ ] Set exact `ALLOWED_ORIGINS` (Vercel URL)
- [ ] Run `init-db` once against production DB or create initial admin
- [ ] Use object storage (e.g. S3/R2) if deploying to hosts with ephemeral disks
