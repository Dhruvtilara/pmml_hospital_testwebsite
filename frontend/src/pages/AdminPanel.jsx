import { useState, useEffect, useContext, useCallback } from "react";
import { Eye, FileText, Search, Shield, ShieldCheck, Stethoscope, Trash2, UserPlus, Users } from "lucide-react";
import { AppContext } from "../context/appContextValue.js";
import {
  getAdminUsers,
  updateAdminUser,
  deleteAdminUser,
  addDoctor,
  addAdminUser,
  getDoctors,
  deleteDoctor,
  updateDoctor,
  fetchUploadedFileUrl,
} from "../api/index.js";

export default function AdminPanel() {
  const { user, token } = useContext(AppContext);
  const [users, setUsers] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [activeTab, setActiveTab] = useState("manage");
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");

  const [docForm, setDocForm] = useState({
    name: "",
    email: "",
    specialization: "",
    department: "",
    slotStart: "09:00",
    slotEnd: "17:00",
    certificate: null,
  });
  const [staffForm, setStaffForm] = useState({
    name: "",
    email: "",
    role: "front_desk",
    document: null,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState(null);

  const loadUsers = useCallback(async () => {
    try {
      const res = await getAdminUsers(token);
      setUsers(res.users || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [token]);

  const loadDoctors = useCallback(async () => {
    try {
      const res = await getDoctors();
      setDoctors(res.doctors || []);
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getAdminUsers(token)
      .then((res) => {
        if (active) setUsers(res.users || []);
      })
      .catch((err) => console.error(err))
      .finally(() => {
        if (active) setLoading(false);
      });

    getDoctors()
      .then((res) => {
        if (active) setDoctors(res.doctors || []);
      })
      .catch((err) => console.error(err));

    return () => {
      active = false;
    };
  }, [token]);

  const handleDeleteDoctor = async (doctorId, doctorName) => {
    if (!window.confirm(`Permanently delete ${doctorName}? This removes their profile and user account.`)) return;
    try {
      await deleteDoctor(doctorId, token);
      setMessage({ type: "success", text: `${doctorName} has been removed.` });
      loadDoctors();
      loadUsers();
    } catch (err) {
      setMessage({ type: "error", text: err?.error || "Failed to delete doctor." });
    }
  };

  const handleDeleteUser = async (userId, userName) => {
    if (!window.confirm(`Delete user ${userName}?`)) return;
    try {
      await deleteAdminUser(userId, token);
      setUsers((prev) => prev.filter((u) => u._id !== userId));
      loadDoctors();
      setMessage({ type: "success", text: `${userName} deleted.` });
    } catch (err) {
      setMessage({ type: "error", text: err?.error || "Failed to delete user." });
    }
  };

  const handleRoleChange = async (userId, newRole) => {
    try {
      const res = await updateAdminUser(userId, { role: newRole }, token);
      setUsers((prev) => prev.map((u) => (u._id === userId ? res.user : u)));
      if (newRole === "doctor") loadDoctors();
    } catch (err) {
      alert(err?.error || "Failed to update role");
    }
  };

  const handleActiveToggle = async (userId, currentState) => {
    try {
      const res = await updateAdminUser(userId, { is_active: !currentState }, token);
      setUsers((prev) => prev.map((u) => (u._id === userId ? res.user : u)));
    } catch (err) {
      alert(err?.error || "Failed to update status");
    }
  };

  const handleVerifyCert = async (docId, filename) => {
    try {
      await updateDoctor(docId, { action: "verify", certificate_filename: filename }, token);
      loadDoctors();
      setMessage({ type: "success", text: "Certificate verified." });
    } catch (err) {
      setMessage({ type: "error", text: err?.error || "Could not verify certificate." });
    }
  };

  const handleViewFile = async (filename) => {
    try {
      const url = await fetchUploadedFileUrl(filename, token);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setMessage({ type: "error", text: err?.error || "Could not open file." });
    }
  };

  const handleAddDoctor = async (e) => {
    e.preventDefault();
    if (docForm.slotStart >= docForm.slotEnd) {
      setMessage({ type: "error", text: "Available slot end time must be after start time." });
      return;
    }
    setIsSubmitting(true);
    setMessage(null);

    const fd = new FormData();
    fd.append("name", docForm.name);
    fd.append("email", docForm.email);
    fd.append("specialization", docForm.specialization);
    fd.append("department", docForm.department);
    fd.append("available_slots", JSON.stringify([{ start: docForm.slotStart, end: docForm.slotEnd }]));
    if (docForm.certificate) fd.append("certificate", docForm.certificate);

    try {
      const res = await addDoctor(fd, token);
      setMessage({
        type: "success",
        text: "Doctor added successfully!",
        credentials: { email: docForm.email, password: res.default_password },
      });
      setDocForm({
        name: "",
        email: "",
        specialization: "",
        department: "",
        slotStart: "09:00",
        slotEnd: "17:00",
        certificate: null,
      });
      if (document.getElementById("docFile")) document.getElementById("docFile").value = null;
      loadUsers();
      loadDoctors();
    } catch (err) {
      setMessage({ type: "error", text: err?.error || "Failed to add doctor." });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddStaff = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setMessage(null);

    const fd = new FormData();
    fd.append("name", staffForm.name);
    fd.append("email", staffForm.email);
    fd.append("role", staffForm.role);
    if (staffForm.document) fd.append("document", staffForm.document);

    try {
      const res = await addAdminUser(fd, token);
      setMessage({
        type: "success",
        text: "Staff user created successfully!",
        credentials: { email: staffForm.email, password: res.default_password },
      });
      setStaffForm({ name: "", email: "", role: "front_desk", document: null });
      if (document.getElementById("staffFile")) document.getElementById("staffFile").value = null;
      loadUsers();
    } catch (err) {
      setMessage({ type: "error", text: err?.error || "Failed to create staff." });
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredUsers = users.filter((u) => {
    const matchesRole = roleFilter === "all" || u.role === roleFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q || u.name?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q);
    return matchesRole && matchesSearch;
  });

  return (
    <div className="page-shell">
      <div className="page-header">
        <div>
          <h1 className="page-title" style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <Shield size={24} color="var(--brand-800)" /> System Administration
          </h1>
          <p className="page-subtitle">Manage user roles, active status, physicians, and credential verification</p>
        </div>
      </div>

      <div style={{ display: "flex", gap: "8px", marginBottom: "20px", flexWrap: "wrap" }}>
        <TabButton active={activeTab === "manage"} onClick={() => { setActiveTab("manage"); setMessage(null); }} icon={<Users size={16} />} label="Manage Users" />
        <TabButton active={activeTab === "doctors"} onClick={() => { setActiveTab("doctors"); setMessage(null); loadDoctors(); }} icon={<Stethoscope size={16} />} label="Manage Doctors" />
        <TabButton active={activeTab === "doctor"} onClick={() => { setActiveTab("doctor"); setMessage(null); }} icon={<UserPlus size={16} />} label="Add Doctor" />
        <TabButton active={activeTab === "staff"} onClick={() => { setActiveTab("staff"); setMessage(null); }} icon={<UserPlus size={16} />} label="Add Staff" />
      </div>

      {message && (
        <div className={message.type === "success" ? "alert-success" : "alert-error"} style={{ marginBottom: "18px", padding: "14px 16px" }}>
          <div>{message.text}</div>
          {message.credentials && (
            <div style={{ marginTop: "12px", padding: "14px", background: "#fff", border: "1px solid #a7f3d0", borderRadius: "var(--radius-sm)", color: "var(--ink-900)" }}>
              <p style={{ fontWeight: 700, fontSize: "13.5px", marginBottom: "8px" }}>
                Generated Login Credentials (shown once)
              </p>
              <div style={{ display: "flex", gap: "28px", flexWrap: "wrap" }}>
                <div>
                  <div style={{ fontSize: "11px", color: "var(--ink-400)", textTransform: "uppercase" }}>Email</div>
                  <div className="mono" style={{ fontWeight: 700, fontSize: "14px" }}>{message.credentials.email}</div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", color: "var(--ink-400)", textTransform: "uppercase" }}>Password</div>
                  <div className="mono" style={{ fontWeight: 700, fontSize: "14px" }}>{message.credentials.password}</div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === "manage" && (
        <div className="card">
          <div style={{ display: "flex", gap: "12px", marginBottom: "16px", flexWrap: "wrap" }}>
            <div style={{ position: "relative", flex: "1 1 240px" }}>
              <Search size={15} color="var(--ink-400)" style={{ position: "absolute", left: "12px", top: "13px" }} />
              <input
                className="input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name or email..."
                style={{ paddingLeft: "36px" }}
              />
            </div>
            <select
              className="select"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              style={{ width: "auto", minWidth: "170px" }}
            >
              <option value="all">All Roles</option>
              <option value="patient">Patient</option>
              <option value="front_desk">Front Desk</option>
              <option value="queue_manager">Queue Manager</option>
              <option value="doctor">Doctor</option>
              <option value="admin">Admin</option>
            </select>
          </div>

          {loading ? (
            <p style={{ color: "var(--ink-500)" }}>Loading users...</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th style={{ textAlign: "center" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u) => (
                    <tr key={u._id}>
                      <td style={{ fontWeight: 600 }}>{u.name}</td>
                      <td style={{ color: "var(--ink-500)" }}>{u.email}</td>
                      <td>
                        <select
                          className="select"
                          value={u.role}
                          onChange={(e) => handleRoleChange(u._id, e.target.value)}
                          style={{ padding: "5px 8px", fontSize: "13px", width: "auto" }}
                        >
                          <option value="patient">Patient</option>
                          <option value="front_desk">Front Desk</option>
                          <option value="queue_manager">Queue Manager</option>
                          <option value="doctor">Doctor</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>
                      <td>
                        <button
                          className="btn btn-sm"
                          onClick={() => handleActiveToggle(u._id, u.is_active)}
                          style={{
                            background: u.is_active ? "var(--emerald-50)" : "var(--rose-50)",
                            color: u.is_active ? "var(--emerald-700)" : "var(--rose-700)",
                            borderColor: u.is_active ? "#a7f3d0" : "#fecdd3",
                          }}
                        >
                          {u.is_active ? "Active" : "Inactive"}
                        </button>
                      </td>
                      <td style={{ textAlign: "center" }}>
                        {u._id !== user._id && (
                          <button className="btn btn-danger btn-sm" onClick={() => handleDeleteUser(u._id, u.name)}>
                            <Trash2 size={13} /> Delete
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === "doctors" && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">All Physicians</h2>
          </div>
          {doctors.length === 0 ? (
            <p style={{ color: "var(--ink-500)" }}>No doctors found.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Specialization</th>
                    <th>Department</th>
                    <th>Status</th>
                    <th>Certificates</th>
                    <th style={{ textAlign: "center" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {doctors.map((d) => (
                    <tr key={d._id}>
                      <td style={{ fontWeight: 600 }}>{d.name}</td>
                      <td>{d.specialization}</td>
                      <td>{d.department}</td>
                      <td>
                        <span
                          className="badge"
                          style={{
                            background:
                              d.status === "on_duty"
                                ? "var(--emerald-50)"
                                : d.status === "in_consultation"
                                ? "var(--amber-50)"
                                : "var(--rose-50)",
                            color:
                              d.status === "on_duty"
                                ? "var(--emerald-700)"
                                : d.status === "in_consultation"
                                ? "var(--amber-700)"
                                : "var(--rose-700)",
                            textTransform: "capitalize",
                          }}
                        >
                          {d.status?.replace("_", " ")}
                        </span>
                      </td>
                      <td>
                        {d.certificates?.length ? (
                          <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                            {d.certificates.map((c, idx) => (
                              <div key={idx} style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px" }}>
                                <span>{c.original_name}</span>
                                <button className="btn btn-ghost btn-sm" style={{ padding: "2px 7px", fontSize: "11.5px" }} onClick={() => handleViewFile(c.filename)}>
                                  <Eye size={12} /> View
                                </button>
                                {!c.verified ? (
                                  <button className="btn btn-secondary btn-sm" style={{ padding: "2px 7px", fontSize: "11.5px" }} onClick={() => handleVerifyCert(d._id, c.filename)}>
                                    Verify
                                  </button>
                                ) : (
                                  <ShieldCheck size={14} color="var(--emerald-600)" />
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <span style={{ color: "var(--ink-400)", fontSize: "12.5px" }}>None</span>
                        )}
                      </td>
                      <td style={{ textAlign: "center" }}>
                        <button className="btn btn-danger btn-sm" onClick={() => handleDeleteDoctor(d._id, d.name)}>
                          <Trash2 size={13} /> Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === "doctor" && (
        <div className="card" style={{ maxWidth: "740px" }}>
          <div className="card-header">
            <h2 className="card-title">Register New Doctor</h2>
          </div>
          <form onSubmit={handleAddDoctor} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div className="form-grid-2">
              <div>
                <label className="field-label">Doctor Name</label>
                <input className="input" required value={docForm.name} onChange={(e) => setDocForm({ ...docForm, name: e.target.value })} />
              </div>
              <div>
                <label className="field-label">Email Address</label>
                <input className="input" type="email" required value={docForm.email} onChange={(e) => setDocForm({ ...docForm, email: e.target.value })} />
              </div>
            </div>
            <div className="form-grid-2">
              <div>
                <label className="field-label">Specialization (e.g. Cardiology)</label>
                <input className="input" required value={docForm.specialization} onChange={(e) => setDocForm({ ...docForm, specialization: e.target.value })} />
              </div>
              <div>
                <label className="field-label">Department (e.g. Cardiology Wing)</label>
                <input className="input" required value={docForm.department} onChange={(e) => setDocForm({ ...docForm, department: e.target.value })} />
              </div>
            </div>
            <div className="form-grid-2">
              <div>
                <label className="field-label">Available Slot Start</label>
                <input className="input" type="time" required value={docForm.slotStart} onChange={(e) => setDocForm({ ...docForm, slotStart: e.target.value })} />
              </div>
              <div>
                <label className="field-label">Available Slot End</label>
                <input className="input" type="time" required value={docForm.slotEnd} onChange={(e) => setDocForm({ ...docForm, slotEnd: e.target.value })} />
              </div>
            </div>
            <FileInput label="Medical Certificate (JPG, PNG, PDF)" id="docFile" onChange={(e) => setDocForm({ ...docForm, certificate: e.target.files[0] })} />
            <button disabled={isSubmitting} type="submit" className="btn btn-primary btn-lg">
              {isSubmitting ? "Adding..." : "Add Doctor & Upload File"}
            </button>
          </form>
        </div>
      )}

      {activeTab === "staff" && (
        <div className="card" style={{ maxWidth: "740px" }}>
          <div className="card-header">
            <h2 className="card-title">Register Staff Member</h2>
          </div>
          <form onSubmit={handleAddStaff} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div className="form-grid-2">
              <div>
                <label className="field-label">Staff Name</label>
                <input className="input" required value={staffForm.name} onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })} />
              </div>
              <div>
                <label className="field-label">Email Address</label>
                <input className="input" type="email" required value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="field-label">Staff Role</label>
              <select className="select" value={staffForm.role} onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value })}>
                <option value="front_desk">Front Desk</option>
                <option value="queue_manager">Queue Manager</option>
                <option value="admin">System Admin</option>
              </select>
            </div>
            <FileInput label="ID Document or Qualifications (JPG, PNG, PDF)" id="staffFile" onChange={(e) => setStaffForm({ ...staffForm, document: e.target.files[0] })} />
            <button disabled={isSubmitting} type="submit" className="btn btn-primary btn-lg">
              {isSubmitting ? "Adding..." : "Add Staff & Upload Info"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

function TabButton({ active, label, icon, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`btn ${active ? "btn-primary" : "btn-secondary"}`}
    >
      {icon} {label}
    </button>
  );
}

function FileInput({ label, id, onChange }) {
  return (
    <div
      style={{
        border: "2px dashed var(--border-strong)",
        background: "var(--bg-subtle)",
        padding: "20px",
        borderRadius: "var(--radius-md)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "8px",
      }}
    >
      <FileText size={28} color="var(--brand-600)" />
      <label htmlFor={id} style={{ fontWeight: 600, cursor: "pointer", color: "var(--brand-800)", fontSize: "13.5px" }}>
        {label}
      </label>
      <input id={id} type="file" accept="image/jpeg, image/png, application/pdf" onChange={onChange} style={{ color: "var(--ink-500)", fontSize: "13px" }} />
    </div>
  );
}
