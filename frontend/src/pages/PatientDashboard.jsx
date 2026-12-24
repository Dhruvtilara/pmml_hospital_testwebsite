import { useState, useEffect, useContext, useCallback } from "react";
import {
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Plus,
  RefreshCw,
  Stethoscope,
} from "lucide-react";
import { AppContext } from "../context/appContextValue.js";
import { useWebSocket } from "../hooks/useWebSocket.js";
import Modal from "../components/Modal.jsx";
import * as api from "../api/index.js";

const statusBadge = {
  pending:         { bg: "var(--brand-50)", color: "var(--brand-800)", label: "Pending" },
  confirmed:       { bg: "var(--emerald-50)", color: "var(--emerald-700)", label: "Confirmed" },
  in_queue:        { bg: "var(--amber-50)", color: "var(--amber-700)", label: "In Queue" },
  in_consultation: { bg: "var(--emerald-100)", color: "var(--emerald-700)", label: "With Doctor Now" },
  skipped:         { bg: "var(--rose-50)", color: "var(--rose-700)", label: "Skipped" },
  completed:       { bg: "var(--bg-muted)", color: "var(--ink-700)", label: "Completed" },
  cancelled:       { bg: "var(--rose-50)", color: "var(--rose-700)", label: "Cancelled" },
  rescheduled:     { bg: "#f3e8ff", color: "#6b21a8", label: "Rescheduled" },
};

function positionHint(pos) {
  if (pos === 5) return "start heading over";
  if (pos === 3) return "please be ready";
  if (pos === 2) return "proceed to waiting area";
  return "";
}

const WS_MESSAGES = {
  "queue.position": (msg) =>
    msg.position === 1
      ? "You are next!"
      : `${msg.position} patients ahead — ${positionHint(msg.position)}`,
  "queue.your_turn": (msg) => msg.message || "It's your turn — proceed to the doctor now!",
  "queue.skipped": (msg) => msg.message || "You were skipped. Please contact the front desk.",
  "queue.cancelled": (msg) => msg.message || "Your appointment was cancelled.",
};

export default function PatientDashboard() {
  const { user, token, logout } = useContext(AppContext);

  const [appointments, setAppointments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [toast, setToast] = useState(null);

  const [bookOpen, setBookOpen] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [cancelTarget, setCancelTarget] = useState(null);

  const [bookForm, setBookForm] = useState({
    doctor_id: "",
    problem_description: "",
    appointment_date: "",
    time_slot: { start: "09:00", end: "09:30" },
  });
  const [bookLoading, setBookLoading] = useState(false);
  const [bookError, setBookError] = useState(null);

  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [rescheduleForm, setRescheduleForm] = useState({
    new_date: "",
    new_time_slot: { start: "09:00", end: "09:30" },
  });
  const [rescheduleLoading, setRescheduleLoading] = useState(false);
  const [rescheduleError, setRescheduleError] = useState(null);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 5000);
  }, []);

  const fetchAppointments = useCallback(async () => {
    try {
      const data = await api.getMyAppointments(token);
      setAppointments(data.appointments || []);
      setError(null);
    } catch (err) {
      if (err?.status === 401 || err?.status === 403) {
        logout();
      } else {
        setError("Could not load appointments.");
      }
    } finally {
      setLoading(false);
    }
  }, [token, logout]);

  useEffect(() => {
    let active = true;
    api
      .getMyAppointments(token)
      .then((data) => {
        if (active) {
          setAppointments(data.appointments || []);
          setError(null);
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err?.status === 401 || err?.status === 403) {
          logout();
        } else {
          setError("Could not load appointments.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    api
      .getNotifications(token)
      .then((data) => {
        if (active && Array.isArray(data.notifications)) {
          setNotifications(
            data.notifications.map((n) => ({
              id: n._id,
              text: n.message,
              event: n.event,
              read: n.read,
              time: new Date(n.created_at).toLocaleTimeString(),
            }))
          );
        }
      })
      .catch(() => {});

    api
      .getDoctors()
      .then((res) => {
        if (active) setDoctors(res.doctors || []);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [token, logout]);

  const today = new Date().toISOString().split("T")[0];
  const activeAppt = appointments.find(
    (a) =>
      a.appointment_date === today &&
      ["pending", "confirmed", "in_queue", "in_consultation"].includes(a.status)
  );

  const handleWsMessage = useCallback(
    (msg) => {
      const builder = WS_MESSAGES[msg.event];
      if (!builder) return;
      const text = builder(msg);
      const note = {
        id: `${Date.now()}-${Math.random()}`,
        text,
        event: msg.event,
        read: false,
        time: new Date().toLocaleTimeString(),
      };
      setNotifications((prev) => [note, ...prev].slice(0, 30));
      showToast(text);
      fetchAppointments();
    },
    [fetchAppointments, showToast]
  );

  const { send, connected } = useWebSocket(handleWsMessage);

  useEffect(() => {
    if (connected && activeAppt?._id && token) {
      send({ event: "subscribe", appointment_id: activeAppt._id, token });
    }
  }, [connected, activeAppt?._id, token, send]);

  useEffect(() => {
    if (connected || !activeAppt) return;
    const timer = setInterval(fetchAppointments, 15000);
    return () => clearInterval(timer);
  }, [connected, activeAppt, fetchAppointments]);

  const handleMarkRead = async () => {
    try {
      await api.markNotificationsRead(token);
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch {
      // ignore
    }
  };

  const handleConfirm = async (apptId) => {
    try {
      await api.updateAppointmentStatus(apptId, "confirmed", token);
      fetchAppointments();
      showToast("Appointment arrival confirmed.");
    } catch (err) {
      showToast(err?.error || "Could not confirm.");
    }
  };

  const handleCancelConfirm = async () => {
    if (!cancelTarget) return;
    try {
      await api.updateAppointmentStatus(cancelTarget, "cancelled", token);
      setCancelTarget(null);
      fetchAppointments();
      showToast("Appointment cancelled.");
    } catch (err) {
      showToast(err?.error || "Could not cancel.");
    }
  };

  const handleBook = async () => {
    setBookError(null);
    if (!bookForm.problem_description.trim()) {
      setBookError("Please describe your problem.");
      return;
    }
    if (!bookForm.appointment_date) {
      setBookError("Please select a date.");
      return;
    }
    if (bookForm.time_slot.start >= bookForm.time_slot.end) {
      setBookError("End time must be after start time.");
      return;
    }
    setBookLoading(true);
    try {
      await api.bookAppointment(
        {
          booking_type: "online",
          problem_description: bookForm.problem_description.trim(),
          appointment_date: bookForm.appointment_date,
          time_slot: bookForm.time_slot,
          doctor_id: bookForm.doctor_id || null,
        },
        token
      );
      setBookOpen(false);
      setBookForm({
        doctor_id: "",
        problem_description: "",
        appointment_date: "",
        time_slot: { start: "09:00", end: "09:30" },
      });
      fetchAppointments();
      showToast("Appointment booked successfully.");
    } catch (err) {
      setBookError(err?.error || "Booking failed. No available doctor may be found.");
    } finally {
      setBookLoading(false);
    }
  };

  const handleReschedule = async () => {
    setRescheduleError(null);
    if (!rescheduleForm.new_date) {
      setRescheduleError("Please select a new date.");
      return;
    }
    if (rescheduleForm.new_time_slot.start >= rescheduleForm.new_time_slot.end) {
      setRescheduleError("End time must be after start time.");
      return;
    }
    setRescheduleLoading(true);
    try {
      await api.rescheduleAppointment(
        {
          appointment_id: rescheduleTarget._id,
          new_date: rescheduleForm.new_date,
          new_time_slot: rescheduleForm.new_time_slot,
        },
        token
      );
      setRescheduleOpen(false);
      setRescheduleTarget(null);
      fetchAppointments();
      showToast("Appointment rescheduled.");
    } catch (err) {
      setRescheduleError(err?.error || "Reschedule failed.");
    } finally {
      setRescheduleLoading(false);
    }
  };

  const selectedDoc = doctors.find((d) => d._id === bookForm.doctor_id);
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="page-shell-narrow">
      {toast && <div className="toast-banner">{toast}</div>}

      <div className="page-header">
        <div>
          <h1 className="page-title">Welcome, {user.name}</h1>
          <div className="page-subtitle">
            <span>{today}</span>
            <span className={`live-pill ${connected ? "" : "polling"}`}>
              {connected ? (
                <>
                  <span className="live-dot" /> Live updates active
                </>
              ) : (
                <>
                  <RefreshCw size={11} /> Auto-syncing
                </>
              )}
            </span>
          </div>
        </div>
        <button className="btn btn-primary" onClick={() => setBookOpen(true)}>
          <Plus size={16} /> Book Appointment
        </button>
      </div>

      {/* Live Queue Ticket Card */}
      {activeAppt && (
        <div
          className="card"
          style={{
            background: "linear-gradient(135deg, var(--brand-900) 0%, var(--brand-800) 100%)",
            color: "#fff",
            borderColor: "transparent",
            boxShadow: "var(--shadow-md)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "8px" }}>
            <span style={{ fontSize: "12px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", opacity: 0.78 }}>
              Today&apos;s Active Queue Pass
            </span>
            <span className="badge" style={{ background: "rgba(255,255,255,0.16)", color: "#fff" }}>
              {statusBadge[activeAppt.status]?.label || activeAppt.status}
            </span>
          </div>

          <div style={{ display: "flex", gap: "24px", flexWrap: "wrap", alignItems: "center" }}>
            <div
              style={{
                background: "rgba(255,255,255,0.1)",
                border: "1px solid rgba(255,255,255,0.18)",
                borderRadius: "var(--radius-md)",
                padding: "16px 22px",
                textAlign: "center",
                minWidth: "120px",
              }}
            >
              <div className="mono tabular" style={{ fontSize: "38px", fontWeight: 800, color: "#5eead4", lineHeight: 1 }}>
                {activeAppt.status === "in_consultation" ? "NOW" : `#${activeAppt.queue_position}`}
              </div>
              <div style={{ fontSize: "11.5px", opacity: 0.8, marginTop: "6px" }}>
                {activeAppt.status === "in_consultation" ? "In Consultation" : "Queue Position"}
              </div>
            </div>

            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "6px" }}>
              {activeAppt.doctor_name && (
                <div style={{ fontSize: "17px", fontWeight: 700, display: "flex", alignItems: "center", gap: "8px" }}>
                  <Stethoscope size={17} color="#5eead4" />
                  {activeAppt.doctor_name}
                  {activeAppt.doctor_specialization ? ` · ${activeAppt.doctor_specialization}` : ""}
                </div>
              )}
              <div style={{ fontSize: "14px", opacity: 0.9 }}>
                {activeAppt.problem_description}
              </div>
              <div style={{ fontSize: "13px", opacity: 0.78, display: "flex", alignItems: "center", gap: "14px", flexWrap: "wrap" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                  <Clock size={13} /> {activeAppt.time_slot?.start} – {activeAppt.time_slot?.end}
                </span>
                <span className="mono">Token #{activeAppt.appointment_number}</span>
              </div>
            </div>

            {activeAppt.status === "pending" && (
              <button className="btn btn-emerald" onClick={() => handleConfirm(activeAppt._id)}>
                <CheckCircle2 size={15} /> Confirm Arrival
              </button>
            )}
          </div>
        </div>
      )}

      {/* Notifications */}
      {notifications.length > 0 && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Bell size={17} color="var(--brand-600)" />
              Notifications
              {unreadCount > 0 && (
                <span className="badge" style={{ background: "var(--brand-50)", color: "var(--brand-800)" }}>
                  {unreadCount} unread
                </span>
              )}
            </h2>
            {unreadCount > 0 && (
              <button className="btn btn-ghost btn-sm" onClick={handleMarkRead}>
                Mark all read
              </button>
            )}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {notifications.map((n) => (
              <div
                key={n.id}
                style={{
                  background: n.read ? "var(--bg-subtle)" : "var(--brand-50)",
                  border: `1px solid ${n.read ? "var(--border)" : "var(--brand-100)"}`,
                  borderRadius: "var(--radius-sm)",
                  padding: "10px 14px",
                  fontSize: "13.5px",
                  color: n.read ? "var(--ink-500)" : "var(--brand-900)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "12px",
                }}
              >
                <span style={{ fontWeight: n.read ? 400 : 600 }}>{n.text}</span>
                <span className="mono" style={{ fontSize: "11.5px", opacity: 0.7, whiteSpace: "nowrap" }}>
                  {n.time}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* All Appointments */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Calendar size={17} color="var(--brand-600)" /> All Appointments
          </h2>
          <span style={{ fontSize: "12.5px", color: "var(--ink-400)" }}>
            {appointments.length} total
          </span>
        </div>

        {loading && <p style={{ color: "var(--ink-500)", fontSize: "14px" }}>Loading appointments...</p>}
        {error && <div className="alert-error">{error}</div>}
        {!loading && appointments.length === 0 && (
          <p style={{ color: "var(--ink-500)", fontSize: "14px" }}>
            No appointments yet. Click &ldquo;Book Appointment&rdquo; above to get started.
          </p>
        )}

        {appointments.map((appt) => {
          const badge = statusBadge[appt.status] || {};
          const isActive = ["pending", "confirmed", "in_queue"].includes(appt.status);
          return (
            <div
              key={appt._id}
              style={{
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-md)",
                padding: "16px 18px",
                marginBottom: "10px",
                background: "var(--bg-subtle)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: "14.5px", color: "var(--ink-900)" }}>
                    {appt.appointment_date} &nbsp;·&nbsp; {appt.time_slot?.start}–{appt.time_slot?.end}
                    {appt.doctor_name ? ` · ${appt.doctor_name}` : ""}
                  </div>
                  <div style={{ fontSize: "13.5px", color: "var(--ink-500)", marginTop: "3px" }}>
                    {appt.problem_description}
                    {appt.doctor_specialization ? ` (${appt.doctor_specialization})` : ""}
                  </div>
                  <div className="mono tabular" style={{ fontSize: "12px", color: "var(--ink-400)", marginTop: "4px" }}>
                    Queue #{appt.queue_position} &nbsp;·&nbsp; Token #{appt.appointment_number}
                  </div>
                </div>

                <span className="badge" style={{ background: badge.bg || "var(--bg-muted)", color: badge.color || "var(--ink-700)" }}>
                  {badge.label || appt.status}
                </span>

                {isActive && (
                  <div style={{ display: "flex", gap: "8px" }}>
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setRescheduleTarget(appt);
                        setRescheduleOpen(true);
                      }}
                    >
                      Reschedule
                    </button>
                    <button className="btn btn-danger btn-sm" onClick={() => setCancelTarget(appt._id)}>
                      Cancel
                    </button>
                  </div>
                )}
              </div>

              {(appt.consultation_notes || appt.prescription || appt.skip_reason) && (
                <div
                  style={{
                    marginTop: "12px",
                    padding: "12px 14px",
                    background: "var(--bg-surface)",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius-sm)",
                    fontSize: "13px",
                    color: "var(--ink-700)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "4px",
                  }}
                >
                  {appt.skip_reason && (
                    <div>
                      <strong>Skip Reason:</strong> {appt.skip_reason}
                    </div>
                  )}
                  {appt.consultation_notes && (
                    <div style={{ display: "flex", alignItems: "flex-start", gap: "6px" }}>
                      <FileText size={14} color="var(--brand-600)" style={{ marginTop: "3px", flexShrink: 0 }} />
                      <span>
                        <strong>Doctor Notes:</strong> {appt.consultation_notes}
                      </span>
                    </div>
                  )}
                  {appt.prescription && (
                    <div>
                      <strong>Prescription (Rx):</strong> {appt.prescription}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Book Appointment Modal */}
      <Modal isOpen={bookOpen} onClose={() => setBookOpen(false)} title="Book New Appointment" size="md">
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div>
            <label className="field-label">Select Doctor (optional)</label>
            <select
              className="select"
              value={bookForm.doctor_id}
              onChange={(e) => setBookForm((p) => ({ ...p, doctor_id: e.target.value }))}
            >
              <option value="">Auto-assign best available doctor based on symptoms</option>
              {doctors
                .filter((d) => d.status !== "off_duty")
                .map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.name} — {d.specialization} ({d.department})
                  </option>
                ))}
            </select>
            {selectedDoc?.available_slots?.length > 0 && (
              <p style={{ fontSize: "12px", color: "var(--ink-500)", marginTop: "5px" }}>
                Available hours: {selectedDoc.available_slots.map((s) => `${s.start}–${s.end}`).join(", ")}
              </p>
            )}
          </div>

          <div>
            <label className="field-label">Describe your problem / symptoms</label>
            <textarea
              className="textarea"
              value={bookForm.problem_description}
              onChange={(e) => setBookForm((p) => ({ ...p, problem_description: e.target.value }))}
              rows={3}
              placeholder="e.g. Chest pain, headache, skin rash..."
            />
          </div>

          <div>
            <label className="field-label">Appointment Date</label>
            <input
              className="input"
              type="date"
              value={bookForm.appointment_date}
              min={today}
              onChange={(e) => setBookForm((p) => ({ ...p, appointment_date: e.target.value }))}
            />
          </div>

          <div className="form-grid-2">
            <div>
              <label className="field-label">Start Time</label>
              <input
                className="input"
                type="time"
                value={bookForm.time_slot.start}
                onChange={(e) =>
                  setBookForm((p) => ({ ...p, time_slot: { ...p.time_slot, start: e.target.value } }))
                }
              />
            </div>
            <div>
              <label className="field-label">End Time</label>
              <input
                className="input"
                type="time"
                value={bookForm.time_slot.end}
                onChange={(e) =>
                  setBookForm((p) => ({ ...p, time_slot: { ...p.time_slot, end: e.target.value } }))
                }
              />
            </div>
          </div>

          {bookError && <div className="alert-error">{bookError}</div>}

          <button className="btn btn-primary btn-lg" onClick={handleBook} disabled={bookLoading}>
            {bookLoading ? "Booking..." : "Confirm Booking"}
          </button>
        </div>
      </Modal>

      {/* Cancel Modal */}
      <Modal isOpen={!!cancelTarget} onClose={() => setCancelTarget(null)} title="Cancel Appointment" size="sm">
        <p style={{ color: "var(--ink-500)", fontSize: "14px", marginBottom: "20px" }}>
          Are you sure you want to cancel this appointment? This cannot be undone.
        </p>
        <div style={{ display: "flex", gap: "10px" }}>
          <button className="btn btn-danger-solid" style={{ flex: 1 }} onClick={handleCancelConfirm}>
            Yes, Cancel
          </button>
          <button className="btn btn-ghost" style={{ flex: 1 }} onClick={() => setCancelTarget(null)}>
            Keep It
          </button>
        </div>
      </Modal>

      {/* Reschedule Modal */}
      <Modal
        isOpen={rescheduleOpen}
        onClose={() => {
          setRescheduleOpen(false);
          setRescheduleTarget(null);
          setRescheduleError(null);
        }}
        title="Reschedule Appointment"
        size="md"
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div>
            <label className="field-label">New Date</label>
            <input
              className="input"
              type="date"
              value={rescheduleForm.new_date}
              min={today}
              onChange={(e) => setRescheduleForm((p) => ({ ...p, new_date: e.target.value }))}
            />
          </div>
          <div className="form-grid-2">
            <div>
              <label className="field-label">Start Time</label>
              <input
                className="input"
                type="time"
                value={rescheduleForm.new_time_slot.start}
                onChange={(e) =>
                  setRescheduleForm((p) => ({
                    ...p,
                    new_time_slot: { ...p.new_time_slot, start: e.target.value },
                  }))
                }
              />
            </div>
            <div>
              <label className="field-label">End Time</label>
              <input
                className="input"
                type="time"
                value={rescheduleForm.new_time_slot.end}
                onChange={(e) =>
                  setRescheduleForm((p) => ({
                    ...p,
                    new_time_slot: { ...p.new_time_slot, end: e.target.value },
                  }))
                }
              />
            </div>
          </div>

          {rescheduleError && <div className="alert-error">{rescheduleError}</div>}

          <button className="btn btn-primary btn-lg" onClick={handleReschedule} disabled={rescheduleLoading}>
            {rescheduleLoading ? "Rescheduling..." : "Confirm Reschedule"}
          </button>
        </div>
      </Modal>
    </div>
  );
}
