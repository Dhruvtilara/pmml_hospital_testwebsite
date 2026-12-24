import { useState, useEffect, useContext, useCallback } from "react";
import { ArrowRight, Plus, RefreshCw, UserCheck } from "lucide-react";
import { AppContext } from "../context/appContextValue.js";
import { useWebSocket } from "../hooks/useWebSocket.js";
import QueueCard from "../components/QueueCard.jsx";
import Modal from "../components/Modal.jsx";
import * as api from "../api/index.js";

export default function QueueMonitor() {
  const { user, token } = useContext(AppContext);

  const [doctors, setDoctors] = useState([]);
  const [queues, setQueues] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [toast, setToast] = useState(null);

  const today = new Date().toISOString().split("T")[0];

  const [bookOpen, setBookOpen] = useState(false);
  const [bookForm, setBookForm] = useState({
    patient_name: "",
    patient_phone: "",
    doctor_id: "",
    problem_description: "",
    appointment_date: today,
    time_slot: { start: "09:00", end: "09:30" },
  });
  const [bookLoading, setBookLoading] = useState(false);
  const [bookError, setBookError] = useState(null);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  }, []);

  const loadQueues = useCallback(async () => {
    try {
      const data = await api.getDoctors();
      const docList = data.doctors || [];
      setDoctors(docList);

      const results = {};
      await Promise.all(
        docList.map(async (doc) => {
          try {
            results[doc._id] = await api.getQueue(doc._id, token, today);
          } catch {
            results[doc._id] = null;
          }
        })
      );
      setQueues(results);
      setError(null);
    } catch {
      setError("Could not load queues.");
    } finally {
      setLoading(false);
    }
  }, [token, today]);

  useEffect(() => {
    let active = true;
    api
      .getDoctors()
      .then(async (data) => {
        const docList = data.doctors || [];
        const results = {};
        await Promise.all(
          docList.map(async (doc) => {
            try {
              results[doc._id] = await api.getQueue(doc._id, token, today);
            } catch {
              results[doc._id] = null;
            }
          })
        );
        if (active) {
          setDoctors(docList);
          setQueues(results);
          setError(null);
        }
      })
      .catch(() => {
        if (active) setError("Could not load queues.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, today]);

  const refreshQueue = useCallback(
    async (doctorId) => {
      try {
        const q = await api.getQueue(doctorId, token, today);
        setQueues((prev) => ({ ...prev, [doctorId]: q }));
      } catch {
        // ignore
      }
    },
    [token, today]
  );

  const handleWsMessage = useCallback(
    (msg) => {
      if (msg.event === "queue.updated" && msg.doctor_id) {
        refreshQueue(msg.doctor_id);
      }
    },
    [refreshQueue]
  );

  const { send, connected } = useWebSocket(handleWsMessage);

  useEffect(() => {
    if (connected && token) {
      send({ event: "subscribe.staff", token });
    }
  }, [connected, token, send]);

  useEffect(() => {
    if (connected) return;
    const timer = setInterval(loadQueues, 15000);
    return () => clearInterval(timer);
  }, [connected, loadQueues]);

  const handleNext = async (doctorId) => {
    try {
      await api.advanceQueue(doctorId, token, { date: today });
      refreshQueue(doctorId);
      showToast("Queue advanced.");
    } catch (err) {
      showToast(err?.error || "Could not advance queue.");
    }
  };

  const handleSkip = async (appointmentId, reason) => {
    try {
      await api.skipPatient(appointmentId, reason, token);
      showToast("Patient skipped.");
      loadQueues();
    } catch (err) {
      showToast(err?.error || "Could not skip patient.");
    }
  };

  const handleBook = async () => {
    setBookError(null);
    if (!bookForm.patient_name.trim()) {
      setBookError("Please enter the patient's full name.");
      return;
    }
    if (!bookForm.problem_description.trim()) {
      setBookError("Please describe the patient's problem.");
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
          booking_type: "walk_in",
          patient_name: bookForm.patient_name.trim(),
          patient_phone: bookForm.patient_phone.trim(),
          problem_description: bookForm.problem_description.trim(),
          appointment_date: bookForm.appointment_date,
          time_slot: bookForm.time_slot,
          doctor_id: bookForm.doctor_id || null,
        },
        token
      );
      setBookOpen(false);
      setBookForm({
        patient_name: "",
        patient_phone: "",
        doctor_id: "",
        problem_description: "",
        appointment_date: today,
        time_slot: { start: "09:00", end: "09:30" },
      });
      loadQueues();
      showToast("Walk-in appointment booked!");
    } catch (err) {
      setBookError(err?.error || "Booking failed. No available doctor may be found.");
    } finally {
      setBookLoading(false);
    }
  };

  const canManageQueue = ["queue_manager", "front_desk"].includes(user.role);

  return (
    <div className="page-shell">
      {toast && <div className="toast-banner">{toast}</div>}

      <div className="page-header">
        <div>
          <h1 className="page-title">Live Queue Monitor</h1>
          <div className="page-subtitle">
            <span>{today}</span>
            <span className={`live-pill ${connected ? "" : "polling"}`}>
              {connected ? (
                <>
                  <span className="live-dot" /> Live feed active
                </>
              ) : (
                <>
                  <RefreshCw size={11} /> Auto-refreshing every 15s
                </>
              )}
            </span>
          </div>
        </div>
        <div style={{ display: "flex", gap: "10px" }}>
          <button className="btn btn-secondary" onClick={loadQueues}>
            <RefreshCw size={14} /> Refresh
          </button>
          <button className="btn btn-primary" onClick={() => setBookOpen(true)}>
            <Plus size={15} /> Walk-in Booking
          </button>
        </div>
      </div>

      {loading && <p style={{ color: "var(--ink-500)" }}>Loading queues...</p>}
      {error && <div className="alert-error">{error}</div>}

      {doctors.map((doc) => {
        const queue = queues[doc._id];
        const queueList = queue?.queue_list || [];
        const current = queue?.current_position || 0;
        const currentAppt = queue?.current_appointment || null;
        const waitingItems = queueList.filter((item) => item.status === "waiting");
        const total = waitingItems.length;

        return (
          <div key={doc._id} className="card">
            <div className="card-header">
              <div>
                <h2 style={{ fontSize: "17px", fontWeight: 700, color: "var(--ink-900)" }}>{doc.name}</h2>
                <p style={{ fontSize: "13px", color: "var(--ink-500)" }}>
                  {doc.specialization} &nbsp;·&nbsp; {doc.department}
                </p>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                <span
                  className="badge"
                  style={{
                    background:
                      doc.status === "on_duty"
                        ? "var(--emerald-50)"
                        : doc.status === "in_consultation"
                        ? "var(--amber-50)"
                        : "var(--rose-50)",
                    color:
                      doc.status === "on_duty"
                        ? "var(--emerald-700)"
                        : doc.status === "in_consultation"
                        ? "var(--amber-700)"
                        : "var(--rose-700)",
                    textTransform: "capitalize",
                  }}
                >
                  {doc.status?.replace("_", " ")}
                </span>
                <span className="tabular" style={{ fontSize: "13px", color: "var(--ink-500)" }}>
                  Serving: <strong>{current > 0 ? `Token #${current}` : "None"}</strong> &nbsp;|&nbsp; Waiting:{" "}
                  <strong>{total}</strong>
                </span>
                {canManageQueue && (total > 0 || currentAppt) && (
                  <button className="btn btn-emerald btn-sm" onClick={() => handleNext(doc._id)}>
                    {currentAppt && total === 0 ? "Finish Current" : "Next Patient"} <ArrowRight size={14} />
                  </button>
                )}
              </div>
            </div>

            {currentAppt && (
              <div
                style={{
                  background: "var(--emerald-50)",
                  border: "1px solid #a7f3d0",
                  borderRadius: "var(--radius-sm)",
                  padding: "11px 14px",
                  marginBottom: "12px",
                  fontSize: "13.5px",
                  color: "var(--emerald-700)",
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                }}
              >
                <UserCheck size={16} />
                <span>
                  <strong>In Consultation:</strong> {currentAppt.patient_name} (Token #{currentAppt.appointment_number}) —{" "}
                  {currentAppt.problem_description}
                </span>
              </div>
            )}

            {waitingItems.length === 0 ? (
              <p style={{ color: "var(--ink-400)", fontSize: "13px" }}>No patients waiting in queue.</p>
            ) : (
              waitingItems.map((item) => (
                <QueueCard
                  key={item.appointment_id}
                  position={item.position}
                  appointmentNumber={item.appointment_number}
                  patientName={item.patient_name}
                  patientPhone={item.patient_phone}
                  problem={item.problem_description}
                  timeSlot={item.time_slot}
                  bookingType={item.booking_type}
                  status={item.status}
                  appointmentId={item.appointment_id}
                  showActions={canManageQueue}
                  onSkip={canManageQueue ? handleSkip : null}
                  onNext={null}
                />
              ))
            )}
          </div>
        );
      })}

      {/* Walk-in Booking Modal */}
      <Modal
        isOpen={bookOpen}
        onClose={() => {
          setBookOpen(false);
          setBookError(null);
        }}
        title="Walk-in Appointment"
        size="md"
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div className="form-grid-2">
            <div>
              <label className="field-label">Patient Name</label>
              <input
                className="input"
                value={bookForm.patient_name}
                onChange={(e) => setBookForm((p) => ({ ...p, patient_name: e.target.value }))}
                placeholder="e.g. Suresh Verma"
              />
            </div>
            <div>
              <label className="field-label">Phone (optional)</label>
              <input
                className="input"
                value={bookForm.patient_phone}
                onChange={(e) => setBookForm((p) => ({ ...p, patient_phone: e.target.value }))}
                placeholder="+91..."
              />
            </div>
          </div>

          <div>
            <label className="field-label">Assign Doctor (optional)</label>
            <select
              className="select"
              value={bookForm.doctor_id}
              onChange={(e) => setBookForm((p) => ({ ...p, doctor_id: e.target.value }))}
            >
              <option value="">Auto-assign based on symptoms</option>
              {doctors
                .filter((d) => d.status !== "off_duty")
                .map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.name} — {d.specialization}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="field-label">Patient&apos;s Problem / Symptoms</label>
            <textarea
              className="textarea"
              value={bookForm.problem_description}
              onChange={(e) => setBookForm((p) => ({ ...p, problem_description: e.target.value }))}
              rows={3}
              placeholder="e.g. Fever, joint pain, chest discomfort..."
            />
          </div>

          <div>
            <label className="field-label">Date</label>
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
            {bookLoading ? "Booking..." : "Book Walk-in"}
          </button>
        </div>
      </Modal>
    </div>
  );
}
