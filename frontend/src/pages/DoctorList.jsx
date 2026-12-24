import { useState, useEffect, useContext } from "react";
import { ChevronDown, ChevronUp, Eye, Search, ShieldCheck } from "lucide-react";
import { AppContext } from "../context/appContextValue.js";
import * as api from "../api/index.js";

const statusConfig = {
  on_duty:         { bg: "var(--emerald-50)", color: "var(--emerald-700)", label: "On Duty" },
  off_duty:        { bg: "var(--rose-50)", color: "var(--rose-700)", label: "Off Duty" },
  in_consultation: { bg: "var(--amber-50)", color: "var(--amber-700)", label: "In Consultation" },
};

export default function DoctorList() {
  const { user, token } = useContext(AppContext);

  const [doctors, setDoctors] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [toast, setToast] = useState(null);

  const [expandedId, setExpandedId] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState(null);

  const isAdmin = user?.role === "admin";

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadDoctors = async () => {
    try {
      const data = await api.getDoctors();
      setDoctors(data.doctors || []);
    } catch {
      setError("Could not load doctors.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    api
      .getDoctors()
      .then((data) => {
        if (active) setDoctors(data.doctors || []);
      })
      .catch(() => {
        if (active) setError("Could not load doctors.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleExpand = (doc) => {
    if (expandedId === doc._id) {
      setExpandedId(null);
      return;
    }
    const firstSlot = doc.available_slots?.[0] || { start: "09:00", end: "17:00" };
    setExpandedId(doc._id);
    setEditForm({
      name: doc.name,
      specialization: doc.specialization,
      department: doc.department,
      slotStart: firstSlot.start,
      slotEnd: firstSlot.end,
    });
    setEditError(null);
  };

  const handleEditSave = async (docId) => {
    setEditError(null);
    if (editForm.slotStart >= editForm.slotEnd) {
      setEditError("Slot end time must be after start time.");
      return;
    }
    setEditLoading(true);
    try {
      await api.updateDoctor(
        docId,
        {
          name: editForm.name,
          specialization: editForm.specialization,
          department: editForm.department,
          available_slots: [{ start: editForm.slotStart, end: editForm.slotEnd }],
        },
        token
      );
      setExpandedId(null);
      loadDoctors();
      showToast("Doctor profile updated.");
    } catch (err) {
      setEditError(err?.error || "Update failed.");
    } finally {
      setEditLoading(false);
    }
  };

  const handleVerifyCert = async (docId, filename) => {
    try {
      await api.updateDoctor(docId, { action: "verify", certificate_filename: filename }, token);
      loadDoctors();
      showToast("Certificate verified.");
    } catch (err) {
      showToast(err?.error || "Could not verify.");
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

  const filtered = doctors.filter((d) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      d.name?.toLowerCase().includes(q) ||
      d.specialization?.toLowerCase().includes(q) ||
      d.department?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="page-shell-narrow">
      {toast && <div className="toast-banner">{toast}</div>}

      <div className="page-header">
        <div>
          <h1 className="page-title">Doctors Directory</h1>
          <p className="page-subtitle">
            {filtered.length} physician{filtered.length !== 1 ? "s" : ""} listed
            {isAdmin && " · Click any row to edit details or verify credentials"}
          </p>
        </div>

        <div style={{ position: "relative", minWidth: "260px" }}>
          <Search size={15} color="var(--ink-400)" style={{ position: "absolute", left: "12px", top: "13px" }} />
          <input
            className="input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, specialty, department..."
            style={{ paddingLeft: "36px" }}
          />
        </div>
      </div>

      {loading && <p style={{ color: "var(--ink-500)" }}>Loading doctors...</p>}
      {error && <div className="alert-error">{error}</div>}

      {filtered.map((doc) => {
        const status = statusConfig[doc.status] || statusConfig.off_duty;
        const isExpanded = expandedId === doc._id;
        const certs = doc.certificates || [];

        return (
          <div
            key={doc._id}
            className="card"
            style={{ padding: 0, overflow: "hidden", marginBottom: "12px" }}
          >
            <div
              onClick={() => isAdmin && handleExpand(doc)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "16px",
                padding: "16px 20px",
                cursor: isAdmin ? "pointer" : "default",
                background: isExpanded ? "var(--bg-subtle)" : "var(--bg-surface)",
                flexWrap: "wrap",
              }}
            >
              <div
                style={{
                  width: "44px",
                  height: "44px",
                  borderRadius: "12px",
                  background: "var(--brand-800)",
                  color: "#fff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontWeight: 800,
                  fontSize: "16px",
                  flexShrink: 0,
                }}
              >
                {doc.name?.charAt(0) || "D"}
              </div>

              <div style={{ flex: "1 1 200px" }}>
                <div style={{ fontWeight: 700, fontSize: "15px", color: "var(--ink-900)" }}>{doc.name}</div>
                <div style={{ fontSize: "13px", color: "var(--ink-500)", marginTop: "2px" }}>
                  {doc.specialization} &nbsp;·&nbsp; {doc.department}
                </div>
              </div>

              <div style={{ fontSize: "12px", color: "var(--ink-400)", textAlign: "center" }}>
                <div className="tabular" style={{ fontWeight: 700, color: "var(--ink-700)" }}>
                  {certs.filter((c) => c.verified).length}/{certs.length}
                </div>
                <div>certs verified</div>
              </div>

              <div className="mono tabular" style={{ fontSize: "12px", color: "var(--ink-500)", textAlign: "center" }}>
                {doc.available_slots?.map((s, i) => (
                  <div key={i}>
                    {s.start}–{s.end}
                  </div>
                ))}
              </div>

              <span className="badge" style={{ background: status.bg, color: status.color }}>
                {status.label}
              </span>

              {isAdmin && (
                <span style={{ color: "var(--ink-400)" }}>
                  {isExpanded ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
                </span>
              )}
            </div>

            {isAdmin && isExpanded && (
              <div style={{ borderTop: "1px solid var(--border)", padding: "20px 24px", background: "var(--bg-subtle)" }}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "14px", marginBottom: "16px" }}>
                  <div>
                    <label className="field-label">Name</label>
                    <input
                      className="input"
                      value={editForm.name || ""}
                      onChange={(e) => setEditForm((p) => ({ ...p, name: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="field-label">Specialization</label>
                    <input
                      className="input"
                      value={editForm.specialization || ""}
                      onChange={(e) => setEditForm((p) => ({ ...p, specialization: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="field-label">Department</label>
                    <input
                      className="input"
                      value={editForm.department || ""}
                      onChange={(e) => setEditForm((p) => ({ ...p, department: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="field-label">Slot Start</label>
                    <input
                      className="input"
                      type="time"
                      value={editForm.slotStart || "09:00"}
                      onChange={(e) => setEditForm((p) => ({ ...p, slotStart: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="field-label">Slot End</label>
                    <input
                      className="input"
                      type="time"
                      value={editForm.slotEnd || "17:00"}
                      onChange={(e) => setEditForm((p) => ({ ...p, slotEnd: e.target.value }))}
                    />
                  </div>
                </div>

                {editError && <div className="alert-error" style={{ marginBottom: "12px" }}>{editError}</div>}

                <div style={{ display: "flex", gap: "10px", marginBottom: certs.length ? "20px" : 0 }}>
                  <button className="btn btn-primary btn-sm" onClick={() => handleEditSave(doc._id)} disabled={editLoading}>
                    {editLoading ? "Saving..." : "Save Changes"}
                  </button>
                  <button className="btn btn-ghost btn-sm" onClick={() => setExpandedId(null)}>
                    Cancel
                  </button>
                </div>

                {certs.length > 0 && (
                  <div>
                    <div style={{ fontSize: "11.5px", fontWeight: 700, color: "var(--ink-500)", marginBottom: "8px", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                      Certificates
                    </div>
                    {certs.map((cert, i) => (
                      <div
                        key={i}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          background: "var(--bg-surface)",
                          border: "1px solid var(--border)",
                          borderRadius: "var(--radius-sm)",
                          padding: "10px 14px",
                          marginBottom: "6px",
                          fontSize: "13px",
                        }}
                      >
                        <div>
                          <span style={{ fontWeight: 600 }}>{cert.original_name}</span>
                          <span style={{ color: "var(--ink-400)", marginLeft: "8px", fontSize: "12px" }}>
                            {cert.uploaded_at ? new Date(cert.uploaded_at).toLocaleDateString() : ""}
                          </span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <button className="btn btn-ghost btn-sm" onClick={() => handleViewCert(cert.filename)}>
                            <Eye size={13} /> View
                          </button>
                          {cert.verified ? (
                            <span className="badge" style={{ background: "var(--emerald-50)", color: "var(--emerald-700)" }}>
                              <ShieldCheck size={13} /> Verified
                            </span>
                          ) : (
                            <button className="btn btn-secondary btn-sm" onClick={() => handleVerifyCert(doc._id, cert.filename)}>
                              Verify
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
