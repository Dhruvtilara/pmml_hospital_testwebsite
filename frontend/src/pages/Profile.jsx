import { useState, useContext } from "react";
import { KeyRound, UserCheck } from "lucide-react";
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

  return (
    <div className="page-shell-narrow" style={{ maxWidth: "620px" }}>
      <div className="page-header">
        <div>
          <h1 className="page-title" style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <UserCheck size={23} color="var(--brand-800)" /> Account Profile
          </h1>
          <p className="page-subtitle">
            {user?.email} &nbsp;·&nbsp; Role:{" "}
            <strong style={{ textTransform: "capitalize" }}>{user?.role?.replace("_", " ")}</strong>
          </p>
        </div>
      </div>

      <div className="card">
        {message && (
          <div className={message.type === "success" ? "alert-success" : "alert-error"} style={{ marginBottom: "16px" }}>
            {message.text}
          </div>
        )}

        <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div>
            <label className="field-label">Full Name</label>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div>
            <label className="field-label">Phone Number</label>
            <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>

          <hr style={{ border: "none", borderTop: "1px solid var(--border)", margin: "4px 0" }} />
          <div style={{ display: "flex", alignItems: "center", gap: "7px", fontSize: "13.5px", fontWeight: 700, color: "var(--ink-700)" }}>
            <KeyRound size={15} color="var(--brand-600)" /> Change Password (optional)
          </div>

          <div className="form-grid-2">
            <div>
              <label className="field-label">Current Password</label>
              <input
                className="input"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">New Password (min 6 chars)</label>
              <input
                className="input"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
          </div>

          <button type="submit" disabled={loading} className="btn btn-primary btn-lg" style={{ marginTop: "4px" }}>
            {loading ? "Saving..." : "Save Profile"}
          </button>
        </form>
      </div>
    </div>
  );
}
