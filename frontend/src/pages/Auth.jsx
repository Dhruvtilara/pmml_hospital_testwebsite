import { useState, useContext } from "react";
import { useNavigate } from "react-router-dom";
import { Activity, ArrowRight, Lock, Mail, Phone, ShieldCheck, User } from "lucide-react";
import { AppContext } from "../context/appContextValue.js";
import * as api from "../api/index.js";

const roleHome = {
  patient: "/patient",
  front_desk: "/queue",
  queue_manager: "/queue",
  doctor: "/doctor/panel",
  admin: "/dashboard",
};

const DEMO_ACCOUNTS = [
  { label: "Patient", email: "patient1@pmml.local", pass: "patient123" },
  { label: "Doctor", email: "doctor1@pmml.local", pass: "doctor123" },
  { label: "Front Desk", email: "staff@pmml.local", pass: "staff123" },
  { label: "Queue Mgr", email: "manager@pmml.local", pass: "manager123" },
  { label: "Admin", email: "admin@pmml.local", pass: "admin123" },
];

export default function Auth() {
  const { login } = useContext(AppContext);
  const navigate = useNavigate();

  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", password: "", phone: "" });
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    setError(null);
  };

  const handleDemoFill = (acct) => {
    setMode("login");
    setForm({ name: "", email: acct.email, password: acct.pass, phone: "" });
    setError(null);
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      let data;
      if (mode === "login") {
        data = await api.login({ email: form.email, password: form.password });
      } else {
        if (!form.name.trim()) {
          setError("Name is required.");
          setLoading(false);
          return;
        }
        data = await api.register({
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
          phone: form.phone.trim(),
        });
      }
      login(data.user, data.token);
      navigate(roleHome[data.user.role] || "/");
    } catch (err) {
      setError(err?.error || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-split">
      {/* Left Brand / Clinical Context Panel */}
      <aside
        className="auth-aside"
        style={{
          background: "linear-gradient(155deg, var(--brand-900) 0%, var(--brand-800) 55%, var(--brand-600) 100%)",
          color: "#fff",
          padding: "48px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px", fontWeight: 800, fontSize: "19px" }}>
          <span
            style={{
              width: "38px",
              height: "38px",
              borderRadius: "10px",
              background: "rgba(255,255,255,0.16)",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Activity size={20} color="#5eead4" />
          </span>
          PMML Hospital
        </div>

        <div style={{ maxWidth: "430px" }}>
          <h2 style={{ fontSize: "34px", fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1.15, marginBottom: "14px" }}>
            Coordinate care without waiting-room guesswork.
          </h2>
          <p style={{ fontSize: "15px", opacity: 0.85, lineHeight: 1.65, marginBottom: "28px" }}>
            Unified access for patients, front desk coordinators, queue managers, physicians, and hospital administrators.
          </p>

          <div
            style={{
              background: "rgba(255,255,255,0.1)",
              border: "1px solid rgba(255,255,255,0.16)",
              borderRadius: "var(--radius-md)",
              padding: "16px 18px",
            }}
          >
            <div style={{ fontSize: "11.5px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", opacity: 0.78, marginBottom: "10px" }}>
              Quick-Fill Seeded Demo Accounts
            </div>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              {DEMO_ACCOUNTS.map((acct) => (
                <button
                  key={acct.label}
                  type="button"
                  onClick={() => handleDemoFill(acct)}
                  style={{
                    background: "rgba(255,255,255,0.15)",
                    color: "#fff",
                    border: "1px solid rgba(255,255,255,0.22)",
                    borderRadius: "999px",
                    padding: "5px 12px",
                    fontSize: "12px",
                    fontWeight: 600,
                  }}
                >
                  {acct.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12.5px", opacity: 0.8 }}>
          <ShieldCheck size={15} color="#5eead4" />
          Protected by JWT authentication &amp; role-based access control
        </div>
      </aside>

      {/* Right Auth Form */}
      <main
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "32px 24px",
          background: "var(--bg-canvas)",
        }}
      >
        <div
          style={{
            background: "var(--bg-surface)",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-xl)",
            padding: "36px 32px",
            width: "100%",
            maxWidth: "430px",
            boxShadow: "var(--shadow-md)",
          }}
        >
          <div style={{ marginBottom: "24px" }}>
            <h1 style={{ fontSize: "24px", fontWeight: 800, color: "var(--ink-900)", letterSpacing: "-0.02em" }}>
              PMML Hospital
            </h1>
            <p style={{ color: "var(--ink-500)", fontSize: "13.5px", marginTop: "4px" }}>
              {mode === "login" ? "Sign in to access your portal" : "Register a new patient account"}
            </p>
          </div>

          {/* Toggle Tabs */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              background: "var(--bg-muted)",
              borderRadius: "var(--radius-sm)",
              padding: "4px",
              marginBottom: "22px",
            }}
          >
            {["login", "register"].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMode(m);
                  setError(null);
                }}
                style={{
                  padding: "8px",
                  border: "none",
                  borderRadius: "6px",
                  background: mode === m ? "var(--bg-surface)" : "transparent",
                  fontWeight: mode === m ? 700 : 500,
                  fontSize: "13.5px",
                  color: mode === m ? "var(--ink-900)" : "var(--ink-500)",
                  boxShadow: mode === m ? "var(--shadow-xs)" : "none",
                }}
              >
                {m === "login" ? "Login" : "Register"}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "15px" }}>
            {mode === "register" && (
              <div>
                <label className="field-label">Full Name</label>
                <div style={{ position: "relative" }}>
                  <User size={15} color="var(--ink-400)" style={{ position: "absolute", left: "12px", top: "13px" }} />
                  <input
                    className="input"
                    name="name"
                    value={form.name}
                    onChange={handleChange}
                    placeholder="Rahul Sharma"
                    style={{ paddingLeft: "36px" }}
                  />
                </div>
              </div>
            )}

            <div>
              <label className="field-label">Email Address</label>
              <div style={{ position: "relative" }}>
                <Mail size={15} color="var(--ink-400)" style={{ position: "absolute", left: "12px", top: "13px" }} />
                <input
                  className="input"
                  name="email"
                  type="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="you@pmml.local"
                  style={{ paddingLeft: "36px" }}
                />
              </div>
            </div>

            <div>
              <label className="field-label">Password</label>
              <div style={{ position: "relative" }}>
                <Lock size={15} color="var(--ink-400)" style={{ position: "absolute", left: "12px", top: "13px" }} />
                <input
                  className="input"
                  name="password"
                  type="password"
                  value={form.password}
                  onChange={handleChange}
                  placeholder="••••••••"
                  style={{ paddingLeft: "36px" }}
                />
              </div>
            </div>

            {mode === "register" && (
              <div>
                <label className="field-label">Phone (optional)</label>
                <div style={{ position: "relative" }}>
                  <Phone size={15} color="var(--ink-400)" style={{ position: "absolute", left: "12px", top: "13px" }} />
                  <input
                    className="input"
                    name="phone"
                    value={form.phone}
                    onChange={handleChange}
                    placeholder="+91 9876543210"
                    style={{ paddingLeft: "36px" }}
                  />
                </div>
              </div>
            )}

            {error && <div className="alert-error">{error}</div>}

            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary btn-lg"
              style={{ width: "100%", marginTop: "6px" }}
            >
              {loading ? "Please wait..." : mode === "login" ? "Sign In" : "Create Account"}
              {!loading && <ArrowRight size={16} />}
            </button>
          </form>

          {mode === "register" && (
            <p style={{ textAlign: "center", fontSize: "12px", color: "var(--ink-400)", marginTop: "14px" }}>
              Staff and doctor accounts are provisioned by the system Admin.
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
