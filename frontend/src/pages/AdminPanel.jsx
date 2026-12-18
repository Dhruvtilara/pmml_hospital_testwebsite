import { useState, useEffect, useContext, useCallback } from "react";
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
import { Shield, Stethoscope, Users, UserPlus, FileText, Trash2 } from "lucide-react";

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
    setLoading(true);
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
    <div style={{ padding: "2rem", maxWidth: "1050px", margin: "0 auto" }}>
      <h1 style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "2rem" }}>
        <Shield /> System Administration
      </h1>

      <div style={{ display: "flex", gap: "1rem", marginBottom: "2rem", flexWrap: "wrap" }}>
        <TabButton active={activeTab === "manage"} onClick={() => { setActiveTab("manage"); setMessage(null); }} icon={<Users size={18} />} label="Manage Users" />
        <TabButton active={activeTab === "doctors"} onClick={() => { setActiveTab("doctors"); setMessage(null); loadDoctors(); }} icon={<Stethoscope size={18} />} label="Manage Doctors" />
        <TabButton active={activeTab === "doctor"} onClick={() => { setActiveTab("doctor"); setMessage(null); }} icon={<UserPlus size={18} />} label="Add Doctor" />
        <TabButton active={activeTab === "staff"} onClick={() => { setActiveTab("staff"); setMessage(null); }} icon={<UserPlus size={18} />} label="Add Staff" />
      </div>

      {message && (
        <div style={{ padding: "1rem", borderRadius: "8px", marginBottom: "1rem", backgroundColor: message.type === "success" ? "#d1fae5" : "#fee2e2", color: message.type === "success" ? "#065f46" : "#991b1b" }}>
          {message.text}
          {message.credentials && (
            <div style={{ marginTop: "1rem", padding: "1rem", background: "#f0fdf4", border: "2px solid #22c55e", borderRadius: "8px", color: "#166534" }}>
              <p style={{ margin: 0, fontWeight: 700, fontSize: "1rem" }}>🔑 Login Credentials (share with the user)</p>
              <div style={{ display: "flex", gap: "2rem", marginTop: "0.75rem", flexWrap: "wrap" }}>
                <div>
                  <span style={{ fontSize: "0.8rem", opacity: 0.7 }}>Email</span>
                  <p style={{ margin: 0, fontWeight: 600, fontFamily: "monospace", fontSize: "1.05rem" }}>{message.credentials.email}</p>
                </div>
                <div>
                  <span style={{ fontSize: "0.8rem", opacity: 0.7 }}>Password</span>
                  <p style={{ margin: 0, fontWeight: 600, fontFamily: "monospace", fontSize: "1.05rem" }}>{message.credentials.password}</p>
                </div>
              </div>
              <p style={{ margin: "0.75rem 0 0", fontSize: "0.8rem", opacity: 0.7 }}>⚠️ This password is shown only once. Please copy it now.</p>
            </div>
          )}
        </div>
      )}

      {activeTab === "manage" && (
        <div style={{ background: "#fff", padding: "1.5rem", borderRadius: "12px", boxShadow: "0 4px 6px rgba(0,0,0,0.05)" }}>
          <div style={{ display: "flex", gap: "12px", marginBottom: "1rem", flexWrap: "wrap" }}>
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name or email..."
              style={{ flex: "1 1 220px", padding: "0.6rem 0.8rem", borderRadius: "6px", border: "1px solid #d1d5db" }}
            />
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              style={{ padding: "0.6rem 0.8rem", borderRadius: "6px", border: "1px solid #d1d5db" }}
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
            <p>Loading users...</p>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
              <thead>
                <tr style={{ borderBottom: "2px solid #e5e7eb" }}>
                  <th style={{ padding: "1rem 0" }}>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th style={{ textAlign: "center" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((u) => (
                  <tr key={u._id} style={{ borderBottom: "1px solid #f3f4f6" }}>
                    <td style={{ padding: "1rem 0", fontWeight: 500 }}>{u.name}</td>
                    <td style={{ color: "#6b7280" }}>{u.email}</td>
                    <td>
                      <select
                        value={u.role}
                        onChange={(e) => handleRoleChange(u._id, e.target.value)}
                        style={{ padding: "0.25rem", borderRadius: "4px", border: "1px solid #d1d5db" }}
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
                        onClick={() => handleActiveToggle(u._id, u.is_active)}
                        style={{
                          padding: "4px 8px",
                          borderRadius: "4px",
                          background: u.is_active ? "#d1fae5" : "#fee2e2",
                          color: u.is_active ? "#065f46" : "#991b1b",
                          border: "none",
                        }}
                      >
                        {u.is_active ? "Active" : "Inactive"}
                      </button>
                    </td>
                    <td style={{ textAlign: "center" }}>
                      {u._id !== user._id && (
                        <button
                          onClick={() => handleDeleteUser(u._id, u.name)}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                            padding: "4px 10px",
                            borderRadius: "6px",
                            background: "#fef2f2",
                            color: "#dc2626",
                            border: "1px solid #fecaca",
                            fontSize: "0.8rem",
                          }}
                        >
                          <Trash2 size={13} /> Delete
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {activeTab === "doctors" && (
        <div style={{ background: "#fff", padding: "1.5rem", borderRadius: "12px", boxShadow: "0 4px 6px rgba(0,0,0,0.05)" }}>
          <h3 style={{ marginTop: 0, marginBottom: "1rem" }}>All Doctors</h3>
          {doctors.length === 0 ? (
            <p style={{ color: "#6b7280" }}>No doctors found.</p>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
              <thead>
                <tr style={{ borderBottom: "2px solid #e5e7eb" }}>
                  <th style={{ padding: "1rem 0" }}>Name</th>
                  <th>Specialization</th>
                  <th>Department</th>
                  <th>Status</th>
                  <th>Certificates</th>
                  <th style={{ textAlign: "center" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {doctors.map((d) => (
                  <tr key={d._id} style={{ borderBottom: "1px solid #f3f4f6" }}>
                    <td style={{ padding: "1rem 0", fontWeight: 500 }}>{d.name}</td>
                    <td>{d.specialization}</td>
                    <td>{d.department}</td>
                    <td>
                      <span
                        style={{
                          padding: "4px 10px",
                          borderRadius: "12px",
                          fontSize: "0.8rem",
                          fontWeight: 600,
                          background: d.status === "on_duty" ? "#d1fae5" : d.status === "in_consultation" ? "#dbeafe" : "#fee2e2",
                          color: d.status === "on_duty" ? "#065f46" : d.status === "in_consultation" ? "#1e40af" : "#991b1b",
                        }}
                      >
                        {d.status?.replace("_", " ")}
                      </span>
                    </td>
                    <td>
                      {d.certificates?.length ? (
                        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                          {d.certificates.map((c, idx) => (
                            <div key={idx} style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.8rem" }}>
                              <span>{c.original_name}</span>
                              <button
                                onClick={() => handleViewFile(c.filename)}
                                style={{ padding: "2px 6px", fontSize: "0.75rem", background: "#edf2f7", border: "none", borderRadius: "4px" }}
                              >
                                View
                              </button>
                              {!c.verified ? (
                                <button
                                  onClick={() => handleVerifyCert(d._id, c.filename)}
                                  style={{ padding: "2px 6px", fontSize: "0.75rem", background: "#dbeafe", color: "#1e40af", border: "none", borderRadius: "4px" }}
                                >
                                  Verify
                                </button>
                              ) : (
                                <span style={{ color: "#065f46", fontWeight: 600 }}>✓</span>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span style={{ color: "#9ca3af", fontSize: "0.85rem" }}>None</span>
                      )}
                    </td>
                    <td style={{ textAlign: "center" }}>
                      <button
                        onClick={() => handleDeleteDoctor(d._id, d.name)}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          padding: "6px 14px",
                          borderRadius: "6px",
                          background: "#fef2f2",
                          color: "#dc2626",
                          border: "1px solid #fecaca",
                          fontWeight: 600,
                          cursor: "pointer",
                          fontSize: "0.85rem",
                        }}
                      >
                        <Trash2 size={14} /> Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {activeTab === "doctor" && (
        <FormCard title="Register New Doctor">
          <form onSubmit={handleAddDoctor} style={{ display: "flex", flexDirection: "column", gap: "1.2rem" }}>
            <div style={gridStyle}>
              <Input label="Doctor Name" required value={docForm.name} onChange={(e) => setDocForm({ ...docForm, name: e.target.value })} />
              <Input label="Email Address" type="email" required value={docForm.email} onChange={(e) => setDocForm({ ...docForm, email: e.target.value })} />
            </div>
            <div style={gridStyle}>
              <Input label="Specialization (e.g. Cardiology)" required value={docForm.specialization} onChange={(e) => setDocForm({ ...docForm, specialization: e.target.value })} />
              <Input label="Department (e.g. Cardiology Wing)" required value={docForm.department} onChange={(e) => setDocForm({ ...docForm, department: e.target.value })} />
            </div>
            <div style={gridStyle}>
              <Input label="Available Slot Start" type="time" required value={docForm.slotStart} onChange={(e) => setDocForm({ ...docForm, slotStart: e.target.value })} />
              <Input label="Available Slot End" type="time" required value={docForm.slotEnd} onChange={(e) => setDocForm({ ...docForm, slotEnd: e.target.value })} />
            </div>
            <FileInput label="Medical Certificate (JPG, PNG, PDF)" id="docFile" onChange={(e) => setDocForm({ ...docForm, certificate: e.target.files[0] })} />

            <button disabled={isSubmitting} type="submit" style={btnStyle}>
              {isSubmitting ? "Adding..." : "Add Doctor & Upload File"}
            </button>
          </form>
        </FormCard>
      )}

      {activeTab === "staff" && (
        <FormCard title="Register Staff Member">
          <form onSubmit={handleAddStaff} style={{ display: "flex", flexDirection: "column", gap: "1.2rem" }}>
            <div style={gridStyle}>
              <Input label="Staff Name" required value={staffForm.name} onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })} />
              <Input label="Email Address" type="email" required value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} />
            </div>
            <div>
              <label style={labelStyle}>Staff Role</label>
              <select value={staffForm.role} onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value })} style={inputStyle}>
                <option value="front_desk">Front Desk</option>
                <option value="queue_manager">Queue Manager</option>
                <option value="admin">System Admin</option>
              </select>
            </div>
            <FileInput label="ID Document or Qualifications (JPG, PNG, PDF)" id="staffFile" onChange={(e) => setStaffForm({ ...staffForm, document: e.target.files[0] })} />

            <button disabled={isSubmitting} type="submit" style={btnStyle}>
              {isSubmitting ? "Adding..." : "Add Staff & Upload Info"}
            </button>
          </form>
        </FormCard>
      )}
    </div>
  );
}

function TabButton({ active, label, icon, onClick }) {
  return (
    <button
      onClick={onClick}
      style={{
        display: "flex",
        alignItems: "center",
        gap: "8px",
        padding: "0.75rem 1.5rem",
        borderRadius: "8px",
        fontWeight: "600",
        background: active ? "#312e81" : "#e0e7ff",
        color: active ? "#fff" : "#3730a3",
        border: "none",
        cursor: "pointer",
        transition: "0.2s",
      }}
    >
      {icon} {label}
    </button>
  );
}

function FormCard({ title, children }) {
  return (
    <div style={{ background: "#fff", padding: "2rem", borderRadius: "12px", boxShadow: "0 4px 12px rgba(0,0,0,0.05)", border: "1px solid #f3f4f6" }}>
      <h3 style={{ marginTop: 0, marginBottom: "1.5rem", borderBottom: "1px solid #e5e7eb", paddingBottom: "1rem" }}>{title}</h3>
      {children}
    </div>
  );
}

function Input({ label, type = "text", ...handlers }) {
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <label style={labelStyle}>{label}</label>
      <input type={type} style={inputStyle} {...handlers} />
    </div>
  );
}

function FileInput({ label, id, onChange }) {
  return (
    <div
      style={{
        border: "2px dashed #d1d5db",
        padding: "1.5rem",
        borderRadius: "8px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "0.5rem",
      }}
    >
      <FileText size={32} color="#9ca3af" />
      <label htmlFor={id} style={{ fontWeight: 500, cursor: "pointer", color: "#4f46e5" }}>
        {label}
      </label>
      <input id={id} type="file" accept="image/jpeg, image/png, application/pdf" onChange={onChange} style={{ color: "#6b7280", marginTop: "0.5rem" }} />
    </div>
  );
}

const gridStyle = { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.5rem" };
const labelStyle = { fontWeight: 500, marginBottom: "0.5rem", color: "#374151", fontSize: "0.9rem" };
const inputStyle = { padding: "0.75rem", borderRadius: "6px", border: "1px solid #d1d5db", width: "100%", outline: "none" };
const btnStyle = { padding: "1rem", borderRadius: "8px", background: "#4f46e5", color: "#fff", fontWeight: "bold", border: "none", cursor: "pointer", marginTop: "1rem", fontSize: "1rem" };
