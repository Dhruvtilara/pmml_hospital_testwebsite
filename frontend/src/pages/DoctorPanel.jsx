import { useState, useEffect, useContext, useCallback } from "react";
import { ArrowRight, CheckCircle2, Eye, FileUp, RefreshCw, Stethoscope } from "lucide-react";
import { AppContext } from "../context/appContextValue.js";
import { useWebSocket } from "../hooks/useWebSocket.js";
import QueueCard from "../components/QueueCard.jsx";
import * as api from "../api/index.js";

const STATUSES = ["on_duty", "off_duty", "in_consultation"];

const statusConfig = {
  on_duty:         { bg: "var(--emerald-50)", color: "var(--emerald-700)", label: "On Duty" },
  off_duty:        { bg: "var(--rose-50)", color: "var(--rose-700)", label: "Off Duty" },
  in_consultation: { bg: "var(--amber-50)", color: "var(--amber-700)", label: "In Consultation" },
};

export default function DoctorPanel() {
  const { user, token } = useContext(AppContext);

  const [myDoctor, setMyDoctor] = useState(null);
  const [queue, setQueue] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [statusLoading, setStatusLoading] = useState(false);

  const [notes, setNotes] = useState("");
  const [prescription, setPrescription] = useState("");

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
      if (mine) await refreshQueue(mine._id);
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

  const queueList = queue?.queue_list || [];
  const waitingList = queueList.filter((item) => item.status === "waiting");
  const currentPos = queue?.current_position || 0;
  const currentEntry = queue?.current_appointment || null;

  if (loading) {
    return (
      <div className="page-shell-narrow" style={{ textAlign: "center", color: "var(--ink-500)" }}>
        Loading your clinical panel...
      </div>
    );
  }

  if (!myDoctor) {
    return (
      <div className="page-shell-narrow" style={{ textAlign: "center", color: "var(--ink-500)" }}>
        Doctor profile not found. Please contact the admin.
      </div>
    );
  }

  const status = statusConfig[myDoctor.status] || statusConfig.off_duty;

  return (
    <div className="page-shell-narrow">
      {toast && <div className="toast-banner">{toast}</div>}

      {/* Profile & Duty Header */}
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "18px" }}>
          <div style={{ display: "flex", gap: "14px", alignItems: "center" }}>
            <div
              style={{
                width: "54px",
                height: "54px",
                borderRadius: "14px",
                background: "linear-gradient(135deg, var(--brand-900), var(--brand-600))",
                color: "#fff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "20px",
                fontWeight: 800,
              }}
            >
              <Stethoscope size={24} />
            </div>
            <div>
              <h1 style={{ fontSize: "21px", fontWeight: 800, color: "var(--ink-900)" }}>{myDoctor.name}</h1>
              <p style={{ color: "var(--ink-500)", fontSize: "13.5px" }}>
                {myDoctor.specialization} &nbsp;·&nbsp; {myDoctor.department}
              </p>
              <div style={{ display: "flex", gap: "8px", alignItems: "center", marginTop: "6px" }}>
                <span className="badge" style={{ background: status.bg, color: status.color }}>
                  {status.label}
                </span>
                <span className={`live-pill ${connected ? "" : "polling"}`}>
                  {connected ? (
                    <>
                      <span className="live-dot" /> Live
                    </>
                  ) : (
                    <>
                      <RefreshCw size={11} /> Auto-sync
                    </>
                  )}
                </span>
              </div>
            </div>
          </div>

          <div>
            <p className="field-label">Duty Status</p>
            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
              {STATUSES.map((s) => {
                const active = myDoctor.status === s;
                return (
                  <button
                    key={s}
                    onClick={() => handleStatusChange(s)}
                    disabled={statusLoading || active}
                    className="btn btn-sm"
                    style={{
                      background: active ? statusConfig[s].bg : "var(--bg-muted)",
                      color: active ? statusConfig[s].color : "var(--ink-500)",
                      borderColor: active ? statusConfig[s].color : "var(--border)",
                      textTransform: "capitalize",
                    }}
                  >
                    {s.replace(/_/g, " ")}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Active Patient Consultation Desk */}
      {currentEntry ? (
        <div
          className="card"
          style={{ borderLeft: "4px solid var(--emerald-600)", background: "#fcfffe" }}
        >
          <div className="card-header">
            <h2 className="card-title">
              <CheckCircle2 size={18} color="var(--emerald-600)" />
              In Consultation — Token #{currentEntry.appointment_number}
            </h2>
            <span className="badge" style={{ background: "var(--emerald-50)", color: "var(--emerald-700)" }}>
              Active
            </span>
          </div>

          <div style={{ fontSize: "14px", color: "var(--ink-700)", marginBottom: "14px", display: "flex", flexDirection: "column", gap: "4px" }}>
            <div>
              <strong>Patient:</strong> {currentEntry.patient_name}
              {currentEntry.patient_phone ? ` (${currentEntry.patient_phone})` : ""}
            </div>
            <div>
              <strong>Symptoms:</strong> {currentEntry.problem_description}
            </div>
          </div>

          <div className="form-grid-2" style={{ marginBottom: "14px" }}>
            <div>
              <label className="field-label">Consultation Notes</label>
              <textarea
                className="textarea"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                placeholder="Clinical observations..."
              />
            </div>
            <div>
              <label className="field-label">Prescription / Advice</label>
              <textarea
                className="textarea"
                value={prescription}
                onChange={(e) => setPrescription(e.target.value)}
                rows={2}
                placeholder="Medications & follow-up..."
              />
            </div>
          </div>

          <button className="btn btn-emerald btn-lg" onClick={handleNext}>
            {waitingList.length > 0 ? "Complete & Call Next Patient" : "Complete Consultation"}{" "}
            <ArrowRight size={16} />
          </button>
        </div>
      ) : (
        waitingList.length > 0 && (
          <div
            className="card"
            style={{
              borderLeft: "4px solid var(--brand-600)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "12px",
            }}
          >
            <div>
              <h2 className="card-title">Ready to Start Queue</h2>
              <p style={{ fontSize: "13.5px", color: "var(--ink-500)", marginTop: "3px" }}>
                <strong>{waitingList[0].patient_name}</strong> is waiting at position #1.
              </p>
            </div>
            <button className="btn btn-primary btn-lg" onClick={handleNext}>
              Call First Patient →
            </button>
          </div>
        )
      )}

      {/* Waiting Queue */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">My Queue Today ({today})</h2>
          <span className="tabular" style={{ fontSize: "13px", color: "var(--ink-500)" }}>
            <strong>{waitingList.length}</strong> waiting &nbsp;·&nbsp; Current Token: <strong>#{currentPos}</strong>
          </span>
        </div>

        {waitingList.length === 0 ? (
          <p style={{ color: "var(--ink-400)", fontSize: "13.5px" }}>No patients waiting.</p>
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

      {/* Degree Certificates */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <FileUp size={17} color="var(--brand-600)" /> Degree Certificates
          </h2>
        </div>

        <div style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
          <input
            className="input"
            type="file"
            accept=".pdf,.jpg,.jpeg,.png"
            onChange={(e) => {
              setCertFile(e.target.files[0] || null);
              setCertError(null);
            }}
            style={{ flex: 1 }}
          />
          <button
            className="btn btn-primary"
            onClick={handleCertUpload}
            disabled={!certFile || certLoading}
          >
            {certLoading ? "Uploading..." : "Upload"}
          </button>
        </div>

        {certError && (
          <div className="alert-error" style={{ marginTop: "10px" }}>
            {certError}
          </div>
        )}
        <p style={{ fontSize: "12px", color: "var(--ink-400)", marginTop: "8px" }}>
          Accepted formats: PDF, JPG, PNG (max 5 MB). Admin will verify after upload.
        </p>

        {myDoctor.certificates?.length > 0 && (
          <div style={{ marginTop: "16px", display: "flex", flexDirection: "column", gap: "8px" }}>
            {myDoctor.certificates.map((cert, i) => (
              <div
                key={i}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  background: "var(--bg-subtle)",
                  border: "1px solid var(--border)",
                  borderRadius: "var(--radius-sm)",
                  padding: "10px 14px",
                  fontSize: "13px",
                }}
              >
                <span style={{ fontWeight: 500 }}>{cert.original_name}</span>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <button className="btn btn-ghost btn-sm" onClick={() => handleViewCert(cert.filename)}>
                    <Eye size={13} /> View
                  </button>
                  <span
                    className="badge"
                    style={{
                      background: cert.verified ? "var(--emerald-50)" : "var(--amber-50)",
                      color: cert.verified ? "var(--emerald-700)" : "var(--amber-700)",
                    }}
                  >
                    {cert.verified ? "✓ Verified" : "Pending"}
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
