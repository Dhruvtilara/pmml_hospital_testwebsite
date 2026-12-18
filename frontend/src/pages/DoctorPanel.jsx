import { useState, useEffect, useContext, useCallback } from "react";
import { AppContext } from "../context/appContextValue.js";
import { useWebSocket } from "../hooks/useWebSocket.js";
import QueueCard from "../components/QueueCard.jsx";
import * as api from "../api/index.js";

const STATUSES = ["on_duty", "off_duty", "in_consultation"];

const statusConfig = {
  on_duty:         { bg: "#f0fff4", color: "#276749", label: "On Duty" },
  off_duty:        { bg: "#fff5f5", color: "#c53030", label: "Off Duty" },
  in_consultation: { bg: "#fefcbf", color: "#744210", label: "In Consultation" },
};

export default function DoctorPanel() {
  const { user, token } = useContext(AppContext);

  const [myDoctor, setMyDoctor] = useState(null);
  const [queue, setQueue] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [statusLoading, setStatusLoading] = useState(false);

  // Consultation notes for current patient
  const [notes, setNotes] = useState("");
  const [prescription, setPrescription] = useState("");

  // Certificate upload
  const [certFile, setCertFile] = useState(null);
  const [certLoading, setCertLoading] = useState(false);
  const [certError, setCertError] = useState(null);

  const today = new Date().toISOString().split("T")[0];

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  }, []);

  const refreshQueue = useCallback(
    async (docId) => {
      try {
        const q = await api.getQueue(docId, token, today);
        setQueue(q);
      } catch {
        // ignore
      }
    },
    [token, today]
  );

  const loadData = useCallback(async () => {
    try {
      const data = await api.getDoctors();
      const allDocs = data.doctors || [];
      const mine = allDocs.find((d) => d.user_id === user._id);
      setMyDoctor(mine || null);

      if (mine) {
        await refreshQueue(mine._id);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [user._id, refreshQueue]);

  useEffect(() => {
    let active = true;
    api
      .getDoctors()
      .then(async (data) => {
        const allDocs = data.doctors || [];
        const mine = allDocs.find((d) => d.user_id === user._id) || null;
        if (!active) return;
        setMyDoctor(mine);
        if (mine) {
          const q = await api.getQueue(mine._id, token, today);
          if (active) setQueue(q);
        }
      })
      .catch((err) => console.error(err))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user._id, token, today]);

  const handleWsMessage = useCallback(
    (msg) => {
      if (msg.event === "queue.updated" && myDoctor && msg.doctor_id === myDoctor._id) {
        refreshQueue(myDoctor._id);
      }
    },
    [myDoctor, refreshQueue]
  );

  const { send, connected } = useWebSocket(handleWsMessage);

  useEffect(() => {
    if (connected && token) {
      send({ event: "subscribe.staff", token });
    }
  }, [connected, token, send]);

  // Polling fallback when WS is unavailable
  useEffect(() => {
    if (connected || !myDoctor?._id) return;
    const timer = setInterval(() => refreshQueue(myDoctor._id), 15000);
    return () => clearInterval(timer);
  }, [connected, myDoctor?._id, refreshQueue]);

  const handleStatusChange = async (newStatus) => {
    if (!myDoctor) return;
    setStatusLoading(true);
    try {
      await api.updateDoctor(myDoctor._id, { status: newStatus }, token);
      setMyDoctor((prev) => ({ ...prev, status: newStatus }));
      showToast(`Status updated to "${newStatus.replace("_", " ")}"`);
    } catch (err) {
      showToast(err?.error || "Could not update status.");
    } finally {
      setStatusLoading(false);
    }
  };

  const handleNext = async () => {
    if (!myDoctor) return;
    try {
      const payload = { date: today };
      if (queue?.current_appointment) {
        payload.consultation_notes = notes.trim();
        payload.prescription = prescription.trim();
      }
      await api.advanceQueue(myDoctor._id, token, payload);
      setNotes("");
      setPrescription("");
      await refreshQueue(myDoctor._id);
      showToast("Queue updated.");
    } catch (err) {
      showToast(err?.error || "Could not advance queue.");
    }
  };

  const handleSkip = async (appointmentId, reason) => {
    if (!myDoctor) return;
    try {
      await api.skipPatient(appointmentId, reason, token);
      await refreshQueue(myDoctor._id);
      showToast("Patient skipped.");
    } catch (err) {
      showToast(err?.error || "Could not skip patient.");
    }
  };

  const handleCertUpload = async () => {
    if (!certFile || !myDoctor) return;
    setCertError(null);
    setCertLoading(true);
    try {
      await api.uploadDoctorCert(myDoctor._id, certFile, token);
      setCertFile(null);
      loadData();
      showToast("Certificate uploaded! Waiting for admin verification.");
    } catch (err) {
      setCertError(err?.error || "Upload failed.");
    } finally {
      setCertLoading(false);
    }
  };

  const handleViewCert = async (filename) => {
    try {
      const url = await api.fetchUploadedFileUrl(filename, token);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err) {
      showToast(err?.error || "Could not open file.");
    }
  };

  const cardStyle = {
    background: "#fff",
    border: "1px solid #e2e8f0",
    borderRadius: "12px",
    padding: "24px",
    marginBottom: "20px",
    boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
  };

  const queueList = queue?.queue_list || [];
  const waitingList = queueList.filter((item) => item.status === "waiting");
  const currentPos = queue?.current_position || 0;
  const currentEntry = queue?.current_appointment || null;

  if (loading) {
    return (
      <div style={{ padding: "40px 24px", textAlign: "center", color: "#718096" }}>
        Loading your panel...
      </div>
    );
  }

  if (!myDoctor) {
    return (
      <div style={{ padding: "40px 24px", textAlign: "center", color: "#718096" }}>
        Doctor profile not found. Please contact the admin.
      </div>
    );
  }

  const status = statusConfig[myDoctor.status] || statusConfig.off_duty;

  return (
    <div style={{ padding: "28px 24px", maxWidth: "880px", margin: "0 auto" }}>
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
            fontSize: "14px",
          }}
        >
          {toast}
        </div>
      )}

      <div style={cardStyle}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px" }}>
          <div style={{ display: "flex", gap: "16px", alignItems: "center" }}>
            <div
              style={{
                width: "56px",
                height: "56px",
                borderRadius: "50%",
                background: "#1e3a5f",
                color: "#fff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "22px",
                fontWeight: 700,
              }}
            >
              {myDoctor.name?.charAt(0)}
            </div>
            <div>
              <h1 style={{ fontSize: "20px", fontWeight: 700, color: "#1a202c" }}>{myDoctor.name}</h1>
              <p style={{ color: "#718096", fontSize: "13px" }}>
                {myDoctor.specialization} &nbsp;·&nbsp; {myDoctor.department}
              </p>
              <span
                style={{
                  display: "inline-block",
                  marginTop: "6px",
                  background: status.bg,
                  color: status.color,
                  padding: "3px 12px",
                  borderRadius: "14px",
                  fontSize: "12px",
                  fontWeight: 600,
                }}
              >
                {status.label}
              </span>
            </div>
          </div>

          <div>
            <p style={{ fontSize: "12px", fontWeight: 600, color: "#718096", marginBottom: "6px" }}>
              Change Status · {connected ? "🟢 Live" : "🔄 Auto-refresh"}
            </p>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              {STATUSES.map((s) => (
                <button
                  key={s}
                  onClick={() => handleStatusChange(s)}
                  disabled={statusLoading || myDoctor.status === s}
                  style={{
                    background: myDoctor.status === s ? statusConfig[s].bg : "#edf2f7",
                    color: myDoctor.status === s ? statusConfig[s].color : "#4a5568",
                    border: myDoctor.status === s ? `1px solid ${statusConfig[s].color}` : "1px solid #e2e8f0",
                    borderRadius: "6px",
                    padding: "6px 12px",
                    fontSize: "12px",
                    fontWeight: 600,
                    cursor: myDoctor.status === s ? "default" : "pointer",
                  }}
                >
                  {s.replace(/_/g, " ")}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Current Patient Card */}
      {currentEntry ? (
        <div style={{ ...cardStyle, borderLeft: "4px solid #38a169" }}>
          <h2 style={{ fontSize: "16px", fontWeight: 700, marginBottom: "10px", color: "#1a202c" }}>
            Currently In Consultation — Token #{currentEntry.appointment_number}
          </h2>
          <div style={{ fontSize: "14px", color: "#2d3748", marginBottom: "12px" }}>
            <div>
              <strong>Patient:</strong> {currentEntry.patient_name}
              {currentEntry.patient_phone ? ` (${currentEntry.patient_phone})` : ""}
            </div>
            <div style={{ marginTop: "4px" }}>
              <strong>Problem:</strong> {currentEntry.problem_description}
            </div>
          </div>

          <div style={{ display: "grid", gap: "10px", marginBottom: "14px" }}>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="Consultation notes (optional)..."
              style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: "6px", padding: "8px 10px", fontSize: "13px" }}
            />
            <textarea
              value={prescription}
              onChange={(e) => setPrescription(e.target.value)}
              rows={2}
              placeholder="Prescription / advice (optional)..."
              style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: "6px", padding: "8px 10px", fontSize: "13px" }}
            />
          </div>

          <button
            onClick={handleNext}
            style={{
              background: "#38a169",
              color: "#fff",
              border: "none",
              borderRadius: "7px",
              padding: "10px 20px",
              fontWeight: 600,
              fontSize: "14px",
            }}
          >
            {waitingList.length > 0 ? "Complete & Call Next Patient →" : "Complete Consultation"}
          </button>
        </div>
      ) : (
        waitingList.length > 0 && (
          <div style={{ ...cardStyle, borderLeft: "4px solid #3b82f6", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
            <div>
              <h2 style={{ fontSize: "16px", fontWeight: 700, color: "#1a202c" }}>
                Ready to Start Queue
              </h2>
              <p style={{ fontSize: "13px", color: "#718096", marginTop: "2px" }}>
                {waitingList[0].patient_name} is waiting at position #1.
              </p>
            </div>
            <button
              onClick={handleNext}
              style={{
                background: "#1e3a5f",
                color: "#fff",
                border: "none",
                borderRadius: "7px",
                padding: "10px 20px",
                fontWeight: 600,
                fontSize: "14px",
              }}
            >
              Call First Patient →
            </button>
          </div>
        )
      )}

      {/* Live Queue */}
      <div style={cardStyle}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
          <h2 style={{ fontSize: "16px", fontWeight: 700, color: "#1a202c" }}>My Queue Today ({today})</h2>
          <span style={{ fontSize: "13px", color: "#718096" }}>
            {waitingList.length} waiting &nbsp;·&nbsp; Current Token: #{currentPos}
          </span>
        </div>

        {waitingList.length === 0 ? (
          <p style={{ color: "#a0aec0", fontSize: "14px" }}>No patients waiting.</p>
        ) : (
          waitingList.map((item) => (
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
              showActions={true}
              onSkip={handleSkip}
            />
          ))
        )}
      </div>

      {/* Certificate Upload */}
      <div style={cardStyle}>
        <h2 style={{ fontSize: "16px", fontWeight: 700, color: "#1a202c", marginBottom: "14px" }}>
          Upload Degree Certificate
        </h2>
        <div style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
          <input
            type="file"
            accept=".pdf,.jpg,.jpeg,.png"
            onChange={(e) => {
              setCertFile(e.target.files[0] || null);
              setCertError(null);
            }}
            style={{ flex: 1, fontSize: "14px" }}
          />
          <button
            onClick={handleCertUpload}
            disabled={!certFile || certLoading}
            style={{
              background: !certFile || certLoading ? "#a0aec0" : "#1e3a5f",
              color: "#fff",
              border: "none",
              borderRadius: "7px",
              padding: "10px 20px",
              fontWeight: 600,
              fontSize: "13px",
              cursor: !certFile || certLoading ? "not-allowed" : "pointer",
            }}
          >
            {certLoading ? "Uploading..." : "Upload"}
          </button>
        </div>
        {certError && (
          <p style={{ color: "#e53e3e", fontSize: "13px", marginTop: "8px" }}>{certError}</p>
        )}
        <p style={{ fontSize: "12px", color: "#a0aec0", marginTop: "8px" }}>
          Accepted formats: PDF, JPG, PNG (max 5 MB). Admin will verify after upload.
        </p>

        {myDoctor.certificates?.length > 0 && (
          <div style={{ marginTop: "16px" }}>
            <p style={{ fontSize: "12px", fontWeight: 600, color: "#718096", marginBottom: "8px" }}>
              Uploaded Certificates
            </p>
            {myDoctor.certificates.map((cert, i) => (
              <div
                key={i}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  background: "#f7fafc",
                  border: "1px solid #e2e8f0",
                  borderRadius: "7px",
                  padding: "9px 14px",
                  marginBottom: "6px",
                  fontSize: "13px",
                }}
              >
                <span>{cert.original_name}</span>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <button
                    onClick={() => handleViewCert(cert.filename)}
                    style={{
                      background: "#edf2f7",
                      color: "#2d3748",
                      border: "none",
                      borderRadius: "5px",
                      padding: "3px 10px",
                      fontSize: "12px",
                    }}
                  >
                    View
                  </button>
                  <span style={{ color: cert.verified ? "#276749" : "#c05621", fontWeight: 600 }}>
                    {cert.verified ? "✓ Verified" : "Pending Verification"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
