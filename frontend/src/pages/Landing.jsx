import { useNavigate } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  Clock,
  FileCheck2,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";

const HIGHLIGHTS = [
  {
    icon: Stethoscope,
    title: "Smart Specialist Triage",
    desc: "Auto-matches symptoms to on-duty specialists or lets patients pick preferred hours.",
  },
  {
    icon: Activity,
    title: "Live Queue Telemetry",
    desc: "Instant WebSocket token alerts when you are 5, 3, 2, or 1 patient away.",
  },
  {
    icon: FileCheck2,
    title: "Clinical Notes & Rx",
    desc: "Digital consultation summaries, prescriptions, and verified doctor credentials.",
  },
];

const Landing = () => {
  const navigate = useNavigate();

  return (
    <div className="landing-hero">
      {/* Top Header */}
      <header
        style={{
          maxWidth: "1140px",
          width: "100%",
          margin: "0 auto",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px", fontWeight: 800, fontSize: "18px", color: "var(--brand-900)" }}>
          <span
            style={{
              width: "36px",
              height: "36px",
              borderRadius: "10px",
              background: "linear-gradient(135deg, var(--brand-800), var(--brand-600))",
              color: "#fff",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Activity size={20} />
          </span>
          PMML Hospital
        </div>

        <button className="btn btn-secondary" onClick={() => navigate("/auth")}>
          Sign In
        </button>
      </header>

      {/* Main Split Hero */}
      <main className="landing-grid" style={{ padding: "36px 0" }}>
        <div>
          <div
            className="badge"
            style={{
              background: "var(--brand-50)",
              color: "var(--brand-800)",
              border: "1px solid var(--brand-100)",
              marginBottom: "18px",
              padding: "5px 12px",
            }}
          >
            <span className="live-dot" />
            Real-Time Queue &amp; Outpatient Coordination
          </div>

          <h1
            style={{
              fontSize: "clamp(34px, 4.4vw, 52px)",
              fontWeight: 800,
              color: "var(--ink-900)",
              letterSpacing: "-0.035em",
              lineHeight: 1.08,
              marginBottom: "16px",
            }}
          >
            Welcome to PMML Hospital
          </h1>

          <p
            style={{
              fontSize: "17px",
              color: "var(--ink-500)",
              lineHeight: 1.65,
              maxWidth: "540px",
              marginBottom: "28px",
            }}
          >
            Precision appointment scheduling, live queue visibility for front desk and doctors, and instant turn notifications for every patient.
          </p>

          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", marginBottom: "36px" }}>
            <button className="btn btn-primary btn-lg" onClick={() => navigate("/auth")}>
              Get Started <ArrowRight size={17} />
            </button>
            <button className="btn btn-secondary btn-lg" onClick={() => navigate("/auth")}>
              Staff &amp; Doctor Sign In
            </button>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))", gap: "14px" }}>
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  style={{
                    background: "rgba(255,255,255,0.8)",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius-md)",
                    padding: "14px 16px",
                  }}
                >
                  <div
                    style={{
                      width: "32px",
                      height: "32px",
                      borderRadius: "8px",
                      background: "var(--brand-50)",
                      color: "var(--brand-800)",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      marginBottom: "8px",
                    }}
                  >
                    <Icon size={17} />
                  </div>
                  <div style={{ fontSize: "13.5px", fontWeight: 700, color: "var(--ink-900)", marginBottom: "4px" }}>
                    {item.title}
                  </div>
                  <div style={{ fontSize: "12.5px", color: "var(--ink-500)", lineHeight: 1.45 }}>
                    {item.desc}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Clinical Queue Board Preview Card */}
        <div
          style={{
            background: "var(--bg-surface)",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-xl)",
            padding: "24px",
            boxShadow: "var(--shadow-lg)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "18px" }}>
            <div>
              <div style={{ fontSize: "11.5px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ink-400)" }}>
                OPD Live Board
              </div>
              <div style={{ fontSize: "16px", fontWeight: 700, color: "var(--ink-900)" }}>
                Cardiology Wing · Room 204
              </div>
            </div>
            <span className="live-pill">
              <span className="live-dot" /> Live
            </span>
          </div>

          <div
            style={{
              background: "linear-gradient(135deg, var(--brand-900) 0%, var(--brand-800) 100%)",
              color: "#fff",
              borderRadius: "var(--radius-md)",
              padding: "18px 20px",
              marginBottom: "16px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <div>
              <div style={{ fontSize: "11.5px", opacity: 0.78, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                Now In Consultation
              </div>
              <div style={{ fontSize: "20px", fontWeight: 800, marginTop: "2px" }}>
                Dr. Sarah Johnson
              </div>
              <div style={{ fontSize: "12.5px", opacity: 0.85, marginTop: "2px" }}>
                Slot 10:00 – 10:30 · On Duty
              </div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div className="mono tabular" style={{ fontSize: "30px", fontWeight: 700, color: "#5eead4" }}>
                #04
              </div>
              <div style={{ fontSize: "11px", opacity: 0.75 }}>ACTIVE TOKEN</div>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {[
              { pos: "1", name: "Rahul Mehta", tag: "Next Up", bg: "var(--emerald-50)", fg: "var(--emerald-700)", time: "10:30" },
              { pos: "2", name: "Sneha Kapoor", tag: "Proceed to waiting", bg: "var(--amber-50)", fg: "var(--amber-700)", time: "11:00" },
              { pos: "3", name: "Walk-in Guest", tag: "Waiting", bg: "var(--bg-muted)", fg: "var(--ink-500)", time: "11:30" },
            ].map((row) => (
              <div
                key={row.pos}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "11px 14px",
                  borderRadius: "var(--radius-sm)",
                  border: "1px solid var(--border)",
                  background: "var(--bg-subtle)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <span
                    className="mono tabular"
                    style={{
                      width: "28px",
                      height: "28px",
                      borderRadius: "7px",
                      background: "var(--bg-surface)",
                      border: "1px solid var(--border-strong)",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "12px",
                      fontWeight: 700,
                    }}
                  >
                    #{row.pos}
                  </span>
                  <div>
                    <div style={{ fontSize: "13.5px", fontWeight: 600, color: "var(--ink-900)" }}>{row.name}</div>
                    <div style={{ fontSize: "11.5px", color: "var(--ink-400)", display: "flex", alignItems: "center", gap: "4px" }}>
                      <Clock size={11} /> {row.time}
                    </div>
                  </div>
                </div>
                <span className="badge" style={{ background: row.bg, color: row.fg }}>
                  {row.tag}
                </span>
              </div>
            ))}
          </div>

          <div
            style={{
              marginTop: "16px",
              paddingTop: "14px",
              borderTop: "1px solid var(--border)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              fontSize: "12px",
              color: "var(--ink-500)",
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
              <ShieldCheck size={14} color="var(--emerald-600)" /> Role-based clinical access
            </span>
            <span>5 portal views included</span>
          </div>
        </div>
      </main>

      <footer style={{ maxWidth: "1140px", width: "100%", margin: "0 auto", fontSize: "12.5px", color: "var(--ink-400)" }}>
        PMML Hospital Management System · Real-time outpatient coordination
      </footer>
    </div>
  );
};

export default Landing;
