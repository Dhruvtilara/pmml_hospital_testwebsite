# 📊 PMML Hospital — Architecture & Changelog Summary

Both `backend/` (PHP 8 + Ratchet + MongoDB) and `backend-node/` (Express + Mongoose + `ws`) are synchronized to full feature parity with `frontend/` (React 18 + Vite).

## Key Fixes Applied
1. **PHP Backend (`backend/`):** Wired `Validator`, `ApiResponse`, and `ErrorHandler` into `index.php`; fixed `@` error-handler compatibility; unified UTC date handling; fixed `init-db.php` schema (`specialization`, `user_id`, `department`, `available_slots`, `on_duty`); fixed `QueueService::reorderQueue()` and `QueueController::next()`/`skip()`; added upload validation, authenticated file serving, consultation notes, persistent notifications, and profile updates.
2. **Node.js Backend (`backend-node/`):** Implemented complete parity (`Doctor` & `Notification` models, `AdminController`, `DashboardController`, `NotificationController`, `DoctorAssign`, `QueueService`, `multer` uploads, native `ws` server matching frontend protocol); fixed public privilege escalation on `/register`, fixed 86-second `JWT_EXPIRY` bug, added IDOR/ownership checks, and fixed `Dockerfile` `health` script.
3. **Frontend (`frontend/`):** Wired `Landing.jsx` as `/` (PMML Hospital), added `/profile`, fixed WebSocket subscription race + added 15s polling fallback, fixed `DoctorPanel` missing initial "Call First Patient" button, added consultation notes/prescription UI, manual doctor picker, walk-in patient fields, certificate/document preview, user search/delete, and working ESLint + Vitest tests.
4. **DevOps & CI:** Updated `docker-compose.yml` (with persistent `uploads_data` volume and `node` profile), `frontend/vercel.json` CSP/security headers, `.github/workflows/ci.yml`, and unified all docs.
