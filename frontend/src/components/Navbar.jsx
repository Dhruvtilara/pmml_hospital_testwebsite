import { useContext, useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { Activity, LogOut, Menu, X } from "lucide-react";
import { AppContext } from "../context/appContextValue.js";

const navLinks = {
  patient: [
    { to: "/patient", label: "My Dashboard" },
    { to: "/doctors", label: "Doctors" },
    { to: "/profile", label: "Profile" },
  ],
  front_desk: [
    { to: "/queue", label: "Queue Monitor" },
    { to: "/doctors", label: "Doctors" },
    { to: "/profile", label: "Profile" },
  ],
  queue_manager: [
    { to: "/queue", label: "Queue Monitor" },
    { to: "/dashboard", label: "Hospital Dashboard" },
    { to: "/doctors", label: "Doctors" },
    { to: "/profile", label: "Profile" },
  ],
  doctor: [
    { to: "/doctor/panel", label: "My Queue" },
    { to: "/doctors", label: "All Doctors" },
    { to: "/profile", label: "Profile" },
  ],
  admin: [
    { to: "/dashboard", label: "Dashboard" },
    { to: "/doctors", label: "Doctors" },
    { to: "/admin", label: "Admin Panel" },
    { to: "/profile", label: "Profile" },
  ],
};

export default function Navbar() {
  const { user, logout } = useContext(AppContext);
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  if (!user) return null;

  const links = navLinks[user.role] || [];
  const initials = (user.name || "U")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const handleLogout = () => {
    setMenuOpen(false);
    logout();
    navigate("/auth");
  };

  return (
    <>
      <nav className="topbar">
        <Link to="/" className="topbar-brand">
          <span className="topbar-mark">
            <Activity size={18} />
          </span>
          <span>PMML Hospital</span>
        </Link>

        <div className="topbar-links topbar-links-desktop">
          {links.map((link) => {
            const active = location.pathname === link.to;
            return (
              <Link
                key={link.to}
                to={link.to}
                className={`topbar-link ${active ? "active" : ""}`}
              >
                {link.label}
              </Link>
            );
          })}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span
              style={{
                width: "30px",
                height: "30px",
                borderRadius: "50%",
                background: "rgba(255,255,255,0.18)",
                fontSize: "11.5px",
                fontWeight: 700,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {initials}
            </span>
            <span style={{ fontSize: "13px", fontWeight: 600 }}>{user.name}</span>
            <span
              style={{
                background: "rgba(94, 234, 212, 0.16)",
                color: "#99f6e4",
                border: "1px solid rgba(94, 234, 212, 0.3)",
                padding: "2px 9px",
                borderRadius: "999px",
                fontSize: "11px",
                fontWeight: 600,
                textTransform: "capitalize",
              }}
            >
              {user.role?.replace("_", " ")}
            </span>
          </div>

          <button
            onClick={handleLogout}
            style={{
              background: "rgba(255,255,255,0.12)",
              color: "#fff",
              border: "1px solid rgba(255,255,255,0.22)",
              borderRadius: "8px",
              padding: "6px 12px",
              fontSize: "12.5px",
              fontWeight: 600,
              display: "inline-flex",
              alignItems: "center",
              gap: "5px",
            }}
          >
            <LogOut size={13} /> Logout
          </button>

          <button
            onClick={() => setMenuOpen((o) => !o)}
            aria-label="Toggle navigation"
            className="topbar-menu-btn"
          >
            {menuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </nav>

      {menuOpen && (
        <div
          style={{
            background: "var(--brand-900)",
            padding: "10px 20px 16px",
            display: "flex",
            flexDirection: "column",
            gap: "6px",
            borderBottom: "1px solid rgba(255,255,255,0.12)",
          }}
        >
          {links.map((link) => {
            const active = location.pathname === link.to;
            return (
              <Link
                key={link.to}
                to={link.to}
                onClick={() => setMenuOpen(false)}
                className={`topbar-link ${active ? "active" : ""}`}
              >
                {link.label}
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
