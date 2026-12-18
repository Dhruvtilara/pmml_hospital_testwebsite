# 🧪 PMML Hospital — Unified API Reference

All endpoints below are identically implemented by both `backend/` (PHP) and `backend-node/` (Node.js).

Base URL: `http://localhost:8000/api`

---

## ✅ Health Check
```bash
curl http://localhost:8000/api/health
```

---

## 🔐 Authentication & Profile

- `POST /api/auth/register` — Public patient signup (`{ name, email, password, phone? }`) → `201 { token, user }`
- `POST /api/auth/login` — Sign in (`{ email, password }`) → `{ token, user }`
- `GET /api/auth/me` — Get verified current user (`Authorization: Bearer <token>`)
- `PUT /api/auth/profile` — Update own `name`, `phone`, or password (`{ name?, phone?, current_password?, new_password? }`)

---

## 🔔 Notifications

- `GET /api/notifications` — List user notifications (newest first)
- `PUT /api/notifications/read` — Mark all notifications as read

---

## 👨‍⚕️ Doctors & Files

- `GET /api/doctors` — Public list of all doctors (`{ doctors }`)
- `GET /api/doctors/:id` — Public single doctor (`{ doctor }`)
- `GET /api/doctors/assign?problem=chest%20pain&date=2026-12-20` — Smart doctor assignment
- `POST /api/doctors` — Admin only (`multipart/form-data` or JSON: `name, email, specialization, department, available_slots?, certificate?`)
- `PUT /api/doctors/:id` — Admin or owning doctor (update profile/status/slots, upload `certificate`, or verify `{ action: "verify", certificate_filename }`)
- `DELETE /api/doctors/:id` — Admin only
- `GET /api/uploads/certs/:filename` — Authenticated certificate retrieval (Admin or owning doctor)

---

## 📅 Appointments

- `POST /api/appointments` — Book appointment (`patient`, `front_desk`, `queue_manager`):
  ```json
  {
    "booking_type": "online",
    "problem_description": "Chest pain",
    "appointment_date": "2026-12-20",
    "time_slot": { "start": "10:00", "end": "10:30" },
    "doctor_id": null
  }
  ```
- `GET /api/appointments/my` — Patient's own appointments
- `GET /api/appointments/date/:date` — Appointments for date (`front_desk`, `queue_manager`, `admin`, `doctor`)
- `PUT /api/appointments/:id/status` — Update status (`confirmed`, `cancelled`, `skipped`, `completed`, `in_consultation`)
- `PUT /api/appointments/:id/notes` — Save `consultation_notes` and `prescription` (`doctor`, `admin`)
- `POST /api/appointments/reschedule` — `{ appointment_id, new_date, new_time_slot: { start, end } }`

---

## 📋 Queue Management

- `GET /api/queue/:doctorId?date=2026-12-20` — Live queue with `current_position`, `current_appointment`, `queue_list`, `total_active`
- `POST /api/queue/next` — Complete active patient (optional `consultation_notes`, `prescription`) and call next waiting patient (`{ doctor_id, date? }`)
- `POST /api/queue/skip/:appointmentId` — Skip waiting patient (`{ reason }`)

---

## 📊 Dashboard & Admin

- `GET /api/dashboard?date=2026-12-20` — Hospital stats (`admin`, `queue_manager`)
- `GET /api/admin/users` — List all users (`admin`)
- `POST /api/admin/users` — Create staff user (`front_desk`, `queue_manager`, `admin`) with optional `document`
- `PUT /api/admin/users/:id` — Update `role` or `is_active`
- `DELETE /api/admin/users/:id` — Delete user (`admin`)
