const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";
const BASE = API_URL.endsWith("/api") ? API_URL : `${API_URL}/api`;

const headers = (token, json = true) => ({
  ...(json && { "Content-Type": "application/json" }),
  ...(token && { Authorization: `Bearer ${token}` }),
});

const handle = async (res) => {
  let data;
  try {
    const text = await res.text();
    data = text ? JSON.parse(text) : {};
  } catch {
    throw {
      error: `Server returned invalid response (HTTP ${res.status})`,
      code: "PARSE_ERROR",
      status: res.status,
    };
  }

  if (!res.ok) {
    throw {
      ...data,
      error: data?.error || data?.message || `Request failed (HTTP ${res.status})`,
      status: res.status,
    };
  }
  return data;
};

const safeFetch = async (url, options = {}) => {
  try {
    const res = await fetch(url, options);
    return await handle(res);
  } catch (err) {
    if (err && (err.code || err.error || err.status)) throw err;
    throw {
      error: "Unable to reach the server. Please check your connection.",
      code: "NETWORK_ERROR",
    };
  }
};

// ── AUTH & PROFILE ────────────────────────────────────────────────
export const register = (body) =>
  safeFetch(`${BASE}/auth/register`, {
    method: "POST",
    headers: headers(null),
    body: JSON.stringify(body),
  });

export const login = (body) =>
  safeFetch(`${BASE}/auth/login`, {
    method: "POST",
    headers: headers(null),
    body: JSON.stringify(body),
  });

export const getMe = (token) =>
  safeFetch(`${BASE}/auth/me`, { headers: headers(token) });

export const updateProfile = (body, token) =>
  safeFetch(`${BASE}/auth/profile`, {
    method: "PUT",
    headers: headers(token),
    body: JSON.stringify(body),
  });

// ── NOTIFICATIONS ─────────────────────────────────────────────────
export const getNotifications = (token) =>
  safeFetch(`${BASE}/notifications`, { headers: headers(token) });

export const markNotificationsRead = (token) =>
  safeFetch(`${BASE}/notifications/read`, {
    method: "PUT",
    headers: headers(token),
  });

// ── APPOINTMENTS ──────────────────────────────────────────────────
export const bookAppointment = (body, token) =>
  safeFetch(`${BASE}/appointments`, {
    method: "POST",
    headers: headers(token),
    body: JSON.stringify(body),
  });

export const getMyAppointments = (token) =>
  safeFetch(`${BASE}/appointments/my`, { headers: headers(token) });

export const updateAppointmentStatus = (id, status, token, extra = {}) =>
  safeFetch(`${BASE}/appointments/${id}/status`, {
    method: "PUT",
    headers: headers(token),
    body: JSON.stringify({ status, ...extra }),
  });

export const updateAppointmentNotes = (id, body, token) =>
  safeFetch(`${BASE}/appointments/${id}/notes`, {
    method: "PUT",
    headers: headers(token),
    body: JSON.stringify(body),
  });

export const rescheduleAppointment = (body, token) =>
  safeFetch(`${BASE}/appointments/reschedule`, {
    method: "POST",
    headers: headers(token),
    body: JSON.stringify(body),
  });

export const getAppointmentsByDate = (date, token, doctorId = null) =>
  safeFetch(
    `${BASE}/appointments/date/${date}${doctorId ? `?doctor_id=${doctorId}` : ""}`,
    { headers: headers(token) }
  );

// ── QUEUE ─────────────────────────────────────────────────────────
export const getQueue = (doctorId, token, date = null) =>
  safeFetch(
    `${BASE}/queue/${doctorId}${date ? `?date=${encodeURIComponent(date)}` : ""}`,
    { headers: headers(token) }
  );

export const advanceQueue = (doctorId, token, extra = {}) =>
  safeFetch(`${BASE}/queue/next`, {
    method: "POST",
    headers: headers(token),
    body: JSON.stringify({ doctor_id: doctorId, ...extra }),
  });

export const skipPatient = (appointmentId, reason, token) =>
  safeFetch(`${BASE}/queue/skip/${appointmentId}`, {
    method: "POST",
    headers: headers(token),
    body: JSON.stringify({ reason }),
  });

// ── DOCTORS & FILES ───────────────────────────────────────────────
export const getDoctors = () => safeFetch(`${BASE}/doctors`);

export const addDoctor = (formData, token) =>
  safeFetch(`${BASE}/doctors`, {
    method: "POST",
    headers: headers(token, false),
    body: formData,
  });

export const updateDoctor = (id, body, token) =>
  safeFetch(`${BASE}/doctors/${id}`, {
    method: "PUT",
    headers: headers(token),
    body: JSON.stringify(body),
  });

export const deleteDoctor = (id, token) =>
  safeFetch(`${BASE}/doctors/${id}`, {
    method: "DELETE",
    headers: headers(token),
  });

export const uploadDoctorCert = (id, file, token) => {
  const fd = new FormData();
  fd.append("certificate", file);
  return safeFetch(`${BASE}/doctors/${id}`, {
    method: "PUT",
    headers: headers(token, false),
    body: fd,
  });
};

export const assignDoctor = (problem, date, token) =>
  safeFetch(
    `${BASE}/doctors/assign?problem=${encodeURIComponent(problem)}&date=${encodeURIComponent(date)}`,
    { headers: headers(token) }
  );

export const fetchUploadedFileUrl = async (filename, token) => {
  const res = await fetch(`${BASE}/uploads/certs/${encodeURIComponent(filename)}`, {
    headers: headers(token, false),
  });
  if (!res.ok) {
    let errMsg = `Unable to load file (HTTP ${res.status})`;
    try {
      const json = await res.json();
      errMsg = json.error || json.message || errMsg;
    } catch {
      // ignore non-JSON error
    }
    throw { error: errMsg, status: res.status };
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
};

// ── DASHBOARD + ADMIN ─────────────────────────────────────────────
export const getDashboard = (token, date = null) =>
  safeFetch(`${BASE}/dashboard${date ? `?date=${encodeURIComponent(date)}` : ""}`, {
    headers: headers(token),
  });

export const getAdminUsers = (token) =>
  safeFetch(`${BASE}/admin/users`, { headers: headers(token) });

export const addAdminUser = (formData, token) =>
  safeFetch(`${BASE}/admin/users`, {
    method: "POST",
    headers: headers(token, false),
    body: formData,
  });

export const updateAdminUser = (id, body, token) =>
  safeFetch(`${BASE}/admin/users/${id}`, {
    method: "PUT",
    headers: headers(token),
    body: JSON.stringify(body),
  });

export const deleteAdminUser = (id, token) =>
  safeFetch(`${BASE}/admin/users/${id}`, {
    method: "DELETE",
    headers: headers(token),
  });
