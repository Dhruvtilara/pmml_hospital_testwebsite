import { useState, useEffect, useContext, useCallback } from "react";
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

  // Walk-in booking modal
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
            const q = await api.getQueue(doc._id, token, today);
            results[doc._id] = q;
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

  // Polling fallback when WS is disconnected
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
    <div style={{ padding: "28px 24px", maxWidth: "960px", margin: "0 auto" }}>
      {toast && (
        <div
          style={{
            position: "fixed",
            top: "72px",
            right: "24px",
            background: "#1e3a5f",
            color: "#fff",
            padding: "14px 20px",
            borderRadius: "10px",
            boxShadow: "0 8px 24px rgba(0,0,0,0.2)",
            zIndex: 999,
            maxWidth: "300px",
            fontSize: "14px",
          }}
        >
          {toast}
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "24px", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h1 style={{ fontSize: "24px", fontWeight: 700, color: "#1a202c" }}>Queue Monitor</h1>
          <p style={{ color: "#718096", fontSize: "13px", marginTop: "2px" }}>
            {today} · {connected ? "🟢 Live feed active" : "🔄 Auto-refreshing every 15s"}
          </p>
        </div>
        <div style={{ display: "flex", gap: "10px" }}>
          <button
            onClick={loadQueues}
            style={{
              background: "#edf2f7",
              color: "#4a5568",
              border: "none",
              borderRadius: "8px",
              padding: "9px 16px",
              fontSize: "13px",
              fontWeight: 500,
            }}
          >
            Refresh
          </button>
          <button
            onClick={() => setBookOpen(true)}
            style={{
              background: "#1e3a5f",
              color: "#fff",
              border: "none",
              borderRadius: "8px",
              padding: "9px 18px",
              fontSize: "13px",
              fontWeight: 600,
            }}
          >
            + Walk-in Booking
          </button>
        </div>
      </div>

      {loading && <p style={{ color: "#718096" }}>Loading queues...</p>}
      {error && <p style={{ color: "#e53e3e" }}>{error}</p>}

      {doctors.map((doc) => {
        const queue = queues[doc._id];
        const queueList = queue?.queue_list || [];
        const current = queue?.current_position || 0;
        const currentAppt = queue?.current_appointment || null;
        const waitingItems = queueList.filter((item) => item.status === "waiting");
        const total = waitingItems.length;

        return (
          <div
            key={doc._id}
            style={{
              background: "#fff",
              border: "1px solid #e2e8f0",
              borderRadius: "12px",
              padding: "20px 24px",
              marginBottom: "20px",
              boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "12px" }}>
              <div>
                <h2 style={{ fontSize: "16px", fontWeight: 700, color: "#1a202c" }}>{doc.name}</h2>
                <p style={{ fontSize: "13px", color: "#718096" }}>
                  {doc.specialization} &nbsp;·&nbsp; {doc.department}
                </p>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                <span
                  style={{
                    background:
                      doc.status === "on_duty"
                        ? "#f0fff4"
                        : doc.status === "in_consultation"
                        ? "#fefcbf"
                        : "#fff5f5",
                    color:
                      doc.status === "on_duty"
                        ? "#276749"
                        : doc.status === "in_consultation"
                        ? "#744210"
                        : "#c53030",
                    padding: "4px 12px",
                    borderRadius: "20px",
                    fontSize: "12px",
                    fontWeight: 600,
                  }}
                >
                  {doc.status?.replace("_", " ")}
                </span>
                <span style={{ fontSize: "13px", color: "#718096" }}>
                  Serving: <strong>{current > 0 ? `Token #${current}` : "None"}</strong> &nbsp;|&nbsp; Waiting:{" "}
                  <strong>{total}</strong>
                </span>
                {canManageQueue && (total > 0 || currentAppt) && (
                  <button
                    onClick={() => handleNext(doc._id)}
                    style={{
                      background: "#38a169",
                      color: "#fff",
                      border: "none",
                      borderRadius: "7px",
                      padding: "8px 14px",
                      fontSize: "13px",
                      fontWeight: 600,
                    }}
                  >
                    {currentAppt && total === 0 ? "Finish Current" : "Next Patient →"}
                  </button>
                )}
              </div>
            </div>

            {currentAppt && (
              <div
                style={{
                  background: "#f0fff4",
                  border: "1px solid #9ae6b4",
                  borderRadius: "8px",
                  padding: "10px 14px",
                  marginBottom: "12px",
                  fontSize: "13px",
                  color: "#22543d",
                }}
              >
                <strong>Currently In Consultation:</strong> {currentAppt.patient_name} (Token #{currentAppt.appointment_number}) —{" "}
                {currentAppt.problem_description}
              </div>
            )}

            {waitingItems.length === 0 ? (
              <p style={{ color: "#a0aec0", fontSize: "13px" }}>No patients waiting in queue.</p>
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
          <div style={{ display: "flex", gap: "12px" }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#4a5568", marginBottom: "6px" }}>
                Patient Name
              </label>
              <input
                value={bookForm.patient_name}
                onChange={(e) => setBookForm((p) => ({ ...p, patient_name: e.target.value }))}
                placeholder="e.g. Suresh Verma"
                style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: "7px", padding: "10px", fontSize: "14px" }}
              />
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#4a5568", marginBottom: "6px" }}>
                Phone (optional)
              </label>
              <input
                value={bookForm.patient_phone}
                onChange={(e) => setBookForm((p) => ({ ...p, patient_phone: e.target.value }))}
                placeholder="+91..."
                style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: "7px", padding: "10px", fontSize: "14px" }}
              />
            </div>
          </div>

          <div>
            <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#4a5568", marginBottom: "6px" }}>
              Assign Doctor (optional)
            </label>
            <select
              value={bookForm.doctor_id}
              onChange={(e) => setBookForm((p) => ({ ...p, doctor_id: e.target.value }))}
              style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: "7px", padding: "10px", fontSize: "14px", background: "#fff" }}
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
            <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#4a5568", marginBottom: "6px" }}>
              Patient&apos;s Problem / Symptoms
            </label>
            <textarea
              value={bookForm.problem_description}
              onChange={(e) => setBookForm((p) => ({ ...p, problem_description: e.target.value }))}
              rows={3}
              placeholder="e.g. Fever, joint pain, chest discomfort..."
              style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: "7px", padding: "10px", fontSize: "14px", resize: "vertical" }}
            />
          </div>

          <div>
            <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#4a5568", marginBottom: "6px" }}>
              Date
            </label>
            <input
              type="date"
              value={bookForm.appointment_date}
              min={today}
              onChange={(e) => setBookForm((p) => ({ ...p, appointment_date: e.target.value }))}
              style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: "7px", padding: "10px", fontSize: "14px" }}
            />
          </div>

          <div style={{ display: "flex", gap: "12px" }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#4a5568", marginBottom: "6px" }}>
                Start Time
              </label>
              <input
                type="time"
                value={bookForm.time_slot.start}
                onChange={(e) =>
                  setBookForm((p) => ({ ...p, time_slot: { ...p.time_slot, start: e.target.value } }))
                }
                style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: "7px", padding: "10px", fontSize: "14px" }}
              />
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#4a5568", marginBottom: "6px" }}>
                End Time
              </label>
              <input
                type="time"
                value={bookForm.time_slot.end}
                onChange={(e) =>
                  setBookForm((p) => ({ ...p, time_slot: { ...p.time_slot, end: e.target.value } }))
                }
                style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: "7px", padding: "10px", fontSize: "14px" }}
              />
            </div>
          </div>

          {bookError && (
            <div style={{ background: "#fff5f5", border: "1px solid #fed7d7", borderRadius: "7px", padding: "10px", fontSize: "13px", color: "#c53030" }}>
              {bookError}
            </div>
          )}

          <button
            onClick={handleBook}
            disabled={bookLoading}
            style={{
              background: bookLoading ? "#a0aec0" : "#1e3a5f",
              color: "#fff",
              border: "none",
              borderRadius: "8px",
              padding: "12px",
              fontWeight: 600,
              fontSize: "15px",
            }}
          >
            {bookLoading ? "Booking..." : "Book Walk-in"}
          </button>
        </div>
      </Modal>
    </div>
  );
}
