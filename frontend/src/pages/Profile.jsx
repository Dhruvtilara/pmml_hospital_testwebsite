import { useState, useContext } from "react";
import { AppContext } from "../context/appContextValue.js";
import * as api from "../api/index.js";

export default function Profile() {
  const { user, token, updateUser } = useContext(AppContext);

  const [name, setName] = useState(user?.name || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(null);

  const handleSave = async (e) => {
    e.preventDefault();
    setMessage(null);
    setLoading(true);
    try {
      const payload = { name: name.trim(), phone: phone.trim() };
      if (newPassword) {
        payload.current_password = currentPassword;
        payload.new_password = newPassword;
      }
      const res = await api.updateProfile(payload, token);
      updateUser(res.user);
      setCurrentPassword("");
      setNewPassword("");
      setMessage({ type: "success", text: "Profile updated successfully." });
    } catch (err) {
      setMessage({ type: "error", text: err?.error || "Could not update profile." });
    } finally {
      setLoading(false);
    }
  };

  const inputStyle = {
    width: "100%",
    border: "1px solid #e2e8f0",
    borderRadius: "8px",
    padding: "10px 12px",
    fontSize: "14px",
  };
  const labelStyle = {
    display: "block",
    fontSize: "13px",
    fontWeight: 600,
    color: "#4a5568",
    marginBottom: "6px",
  };

  return (
    <div style={{ padding: "28px 24px", maxWidth: "600px", margin: "0 auto" }}>
      <div
        style={{
          background: "#fff",
          border: "1px solid #e2e8f0",
          borderRadius: "12px",
          padding: "28px",
          boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
        }}
      >
        <h1 style={{ fontSize: "22px", fontWeight: 700, color: "#1a202c", marginBottom: "4px" }}>
          My Profile
        </h1>
        <p style={{ fontSize: "13px", color: "#718096", marginBottom: "20px" }}>
          {user?.email} · Role: <strong>{user?.role?.replace("_", " ")}</strong>
        </p>

        {message && (
          <div
            style={{
              padding: "10px 14px",
              borderRadius: "8px",
              marginBottom: "16px",
              fontSize: "13px",
              background: message.type === "success" ? "#f0fff4" : "#fff5f5",
              color: message.type === "success" ? "#276749" : "#c53030",
              border: `1px solid ${message.type === "success" ? "#9ae6b4" : "#feb2b2"}`,
            }}
          >
            {message.text}
          </div>
        )}

        <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div>
            <label style={labelStyle}>Full Name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} required style={inputStyle} />
          </div>
          <div>
            <label style={labelStyle}>Phone</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} style={inputStyle} />
          </div>

          <hr style={{ border: "none", borderTop: "1px solid #edf2f7", margin: "4px 0" }} />
          <p style={{ fontSize: "13px", fontWeight: 600, color: "#2d3748" }}>
            Change Password (optional)
          </p>

          <div>
            <label style={labelStyle}>Current Password</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              style={inputStyle}
            />
          </div>
          <div>
            <label style={labelStyle}>New Password (min 6 chars)</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              style={inputStyle}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            style={{
              background: loading ? "#a0aec0" : "#1e3a5f",
              color: "#fff",
              border: "none",
              borderRadius: "8px",
              padding: "12px",
              fontWeight: 600,
              fontSize: "15px",
              marginTop: "6px",
            }}
          >
            {loading ? "Saving..." : "Save Profile"}
          </button>
        </form>
      </div>
    </div>
  );
}
