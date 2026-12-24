import { useState } from "react";
import { ArrowRight, Clock, Phone, SkipForward } from "lucide-react";
import Modal from "./Modal.jsx";

const statusColors = {
  waiting:         { bg: "var(--brand-50)", color: "var(--brand-800)", label: "Waiting" },
  in_consultation: { bg: "var(--emerald-50)", color: "var(--emerald-700)", label: "In Consultation" },
  skipped:         { bg: "var(--rose-50)", color: "var(--rose-700)", label: "Skipped" },
  completed:       { bg: "var(--bg-muted)", color: "var(--ink-700)", label: "Completed" },
};

export default function QueueCard({
  position,
  appointmentNumber,
  patientName,
  patientPhone,
  problem,
  timeSlot,
  bookingType,
  status,
  appointmentId,
  onSkip,
  onNext,
  showActions = false,
}) {
  const [skipModalOpen, setSkipModalOpen] = useState(false);
  const [skipReason, setSkipReason] = useState("");
  const [skipError, setSkipError] = useState("");

  const badge = statusColors[status] || statusColors.waiting;

  const handleSkipSubmit = () => {
    if (!skipReason.trim()) {
      setSkipError("Please enter a reason before skipping.");
      return;
    }
    onSkip(appointmentId, skipReason.trim());
    setSkipModalOpen(false);
    setSkipReason("");
    setSkipError("");
  };

  return (
    <>
      <div
        style={{
          background: "var(--bg-subtle)",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius-md)",
          padding: "14px 16px",
          display: "flex",
          alignItems: "center",
          gap: "14px",
          marginBottom: "10px",
          flexWrap: "wrap",
          transition: "border-color 0.15s ease",
        }}
      >
        <div
          className="mono tabular"
          style={{
            minWidth: "44px",
            height: "44px",
            borderRadius: "10px",
            background: "var(--brand-800)",
            color: "#fff",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontWeight: 700,
            fontSize: "14px",
          }}
          title="Queue Position"
        >
          #{position}
        </div>

        <div style={{ flex: "1 1 220px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <span style={{ fontWeight: 700, fontSize: "14.5px", color: "var(--ink-900)" }}>
              {patientName || "Patient"}
            </span>
            {bookingType && (
              <span
                className="badge"
                style={{
                  background: bookingType === "walk_in" ? "var(--amber-100)" : "var(--bg-surface)",
                  color: bookingType === "walk_in" ? "var(--amber-700)" : "var(--ink-500)",
                  border: "1px solid var(--border)",
                }}
              >
                {bookingType === "walk_in" ? "Walk-in" : "Online"}
              </span>
            )}
            {appointmentNumber ? (
              <span className="mono tabular" style={{ fontSize: "11.5px", color: "var(--ink-400)" }}>
                Token #{appointmentNumber}
              </span>
            ) : null}
          </div>

          <div
            style={{
              fontSize: "13px",
              color: "var(--ink-500)",
              marginTop: "4px",
              display: "flex",
              alignItems: "center",
              gap: "12px",
              flexWrap: "wrap",
            }}
          >
            <span>{problem || "General consultation"}</span>
            {timeSlot?.start && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <Clock size={12} /> {timeSlot.start}–{timeSlot.end}
              </span>
            )}
            {patientPhone && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <Phone size={12} /> {patientPhone}
              </span>
            )}
          </div>
        </div>

        <span className="badge" style={{ background: badge.bg, color: badge.color }}>
          {badge.label}
        </span>

        {showActions && (
          <div style={{ display: "flex", gap: "8px" }}>
            {onNext && (
              <button className="btn btn-emerald btn-sm" onClick={onNext}>
                Next <ArrowRight size={13} />
              </button>
            )}
            {onSkip && status === "waiting" && (
              <button className="btn btn-danger btn-sm" onClick={() => setSkipModalOpen(true)}>
                <SkipForward size={13} /> Skip
              </button>
            )}
          </div>
        )}
      </div>

      <Modal
        isOpen={skipModalOpen}
        onClose={() => {
          setSkipModalOpen(false);
          setSkipReason("");
          setSkipError("");
        }}
        title="Skip Patient"
        size="sm"
      >
        <p style={{ fontSize: "14px", color: "var(--ink-500)", marginBottom: "12px" }}>
          Please provide a reason for skipping <strong>{patientName || "this patient"}</strong>.
        </p>
        <textarea
          className="textarea"
          value={skipReason}
          onChange={(e) => {
            setSkipReason(e.target.value);
            setSkipError("");
          }}
          placeholder="e.g. Patient not responding..."
          rows={3}
        />
        {skipError && (
          <p style={{ color: "var(--rose-600)", fontSize: "12.5px", marginTop: "6px", fontWeight: 500 }}>
            {skipError}
          </p>
        )}
        <div style={{ display: "flex", gap: "10px", marginTop: "16px" }}>
          <button className="btn btn-danger-solid" style={{ flex: 1 }} onClick={handleSkipSubmit}>
            Confirm Skip
          </button>
          <button
            className="btn btn-ghost"
            style={{ flex: 1 }}
            onClick={() => {
              setSkipModalOpen(false);
              setSkipReason("");
              setSkipError("");
            }}
          >
            Cancel
          </button>
        </div>
      </Modal>
    </>
  );
}
