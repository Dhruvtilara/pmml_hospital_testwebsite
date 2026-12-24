import { useState, useEffect, useContext, useCallback } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  RefreshCw,
  Stethoscope,
  Users,
} from "lucide-react";
import { AppContext } from "../context/appContextValue.js";
import * as api from "../api/index.js";

function StatCard({ label, value, color = "var(--brand-800)", icon: Icon }) {
  return (
    <div className="stat-card">
      <div className="stat-label">
        <span>{label}</span>
        {Icon && <Icon size={15} color={color} />}
      </div>
      <div className="stat-value" style={{ color }}>
        {value ?? "—"}
      </div>
    </div>
  );
}

export default function HospitalDashboard() {
  const { token } = useContext(AppContext);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastRefresh, setLastRefresh] = useState(null);

  const today = new Date().toISOString().split("T")[0];

  const load = useCallback(async () => {
    try {
      const res = await api.getDashboard(token, today);
      setData(res);
      setLastRefresh(new Date().toLocaleTimeString());
      setError(null);
    } catch (err) {
      setError(err?.error || "Could not load dashboard.");
    } finally {
      setLoading(false);
    }
  }, [token, today]);

  useEffect(() => {
    let active = true;
    api
      .getDashboard(token, today)
      .then((res) => {
        if (active) {
          setData(res);
          setLastRefresh(new Date().toLocaleTimeString());
          setError(null);
        }
      })
      .catch((err) => {
        if (active) setError(err?.error || "Could not load dashboard.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    const interval = setInterval(load, 60000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [token, today, load]);

  return (
    <div className="page-shell">
      <div className="page-header">
        <div>
          <h1 className="page-title">Hospital Operations Dashboard</h1>
          <p className="page-subtitle">
            Date: {today}
            {lastRefresh && ` · Last updated: ${lastRefresh} · Auto-refreshes every 60s`}
          </p>
        </div>
        <button className="btn btn-secondary" onClick={load}>
          <RefreshCw size={14} /> Refresh Now
        </button>
      </div>

      {loading && <p style={{ color: "var(--ink-500)" }}>Loading dashboard metrics...</p>}
      {error && <div className="alert-error">{error}</div>}

      {data && (
        <>
          <div className="stat-grid">
            <StatCard label="Total Patients Today" value={data.total_patients_today} color="var(--brand-800)" icon={Users} />
            <StatCard label="Online Bookings" value={data.online_bookings} color="var(--brand-600)" icon={Activity} />
            <StatCard label="Walk-in Bookings" value={data.walkin_bookings} color="var(--emerald-600)" icon={Users} />
            <StatCard label="Waiting Now" value={data.waiting_today} color="var(--amber-700)" icon={Clock} />
            <StatCard label="Completed Today" value={data.completed_today} color="var(--emerald-700)" icon={CheckCircle2} />
          </div>

          <div className="stat-grid">
            <StatCard label="Total Doctors" value={data.doctors?.total} color="var(--ink-900)" icon={Stethoscope} />
            <StatCard label="On Duty" value={data.doctors?.on_duty} color="var(--emerald-600)" icon={Stethoscope} />
            <StatCard label="In Consultation" value={data.doctors?.in_consultation ?? 0} color="var(--amber-700)" icon={Activity} />
            <StatCard label="Off Duty" value={data.doctors?.off_duty} color="var(--rose-600)" icon={Stethoscope} />
          </div>

          <div className="form-grid-2" style={{ alignItems: "start" }}>
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">
                  <BarChart3 size={17} color="var(--brand-600)" /> Department Queue Load
                </h2>
              </div>
              {data.departments?.length === 0 && (
                <p style={{ color: "var(--ink-400)", fontSize: "13.5px" }}>No department data.</p>
              )}
              {data.departments?.map((dept) => {
                const max = Math.max(...(data.departments.map((d) => d.queue_load) || [1]), 1);
                const pct = Math.round((dept.queue_load / max) * 100);
                return (
                  <div key={dept.name} style={{ marginBottom: "14px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", marginBottom: "5px", color: "var(--ink-700)" }}>
                      <span style={{ fontWeight: 600 }}>{dept.name}</span>
                      <span className="tabular" style={{ fontWeight: 700 }}>{dept.queue_load} patients</span>
                    </div>
                    <div style={{ height: "9px", background: "var(--bg-muted)", borderRadius: "999px", overflow: "hidden" }}>
                      <div
                        style={{
                          height: "100%",
                          width: `${pct}%`,
                          background: pct > 75 ? "var(--rose-600)" : pct > 40 ? "var(--amber-700)" : "var(--emerald-600)",
                          borderRadius: "999px",
                          transition: "width 0.4s ease",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="card">
              <div className="card-header">
                <h2 className="card-title">
                  <AlertTriangle size={17} color="var(--amber-700)" /> Active Alerts
                </h2>
              </div>
              {data.alerts?.length === 0 && (
                <div className="alert-success">No active queue bottlenecks right now.</div>
              )}
              {data.alerts?.map((alert, idx) => (
                <div
                  key={idx}
                  className="alert-error"
                  style={{ marginBottom: "8px", display: "flex", alignItems: "center", gap: "10px" }}
                >
                  <AlertTriangle size={16} />
                  <div>
                    <strong>{alert.type?.replace("_", " ").toUpperCase()}</strong>
                    <span style={{ marginLeft: "8px" }}>{alert.message}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Booking Channel Split</h2>
            </div>
            <div style={{ display: "flex", gap: "24px", alignItems: "center", flexWrap: "wrap" }}>
              {[
                { label: "Online Bookings", value: data.online_bookings, color: "var(--brand-600)" },
                { label: "Walk-in Bookings", value: data.walkin_bookings, color: "var(--emerald-600)" },
              ].map((item) => {
                const total = (data.online_bookings || 0) + (data.walkin_bookings || 0);
                const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
                return (
                  <div key={item.label} style={{ flex: 1, minWidth: "200px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", marginBottom: "6px", color: "var(--ink-700)" }}>
                      <span style={{ fontWeight: 700, color: item.color }}>{item.label}</span>
                      <span className="tabular">
                        {item.value} ({pct}%)
                      </span>
                    </div>
                    <div style={{ height: "10px", background: "var(--bg-muted)", borderRadius: "999px", overflow: "hidden" }}>
                      <div style={{ height: "100%", width: `${pct}%`, background: item.color, borderRadius: "999px" }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
