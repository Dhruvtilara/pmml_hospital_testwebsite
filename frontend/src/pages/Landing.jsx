import { useNavigate } from "react-router-dom";

const Landing = () => {
  const navigate = useNavigate();

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "linear-gradient(135deg, #F8F9FB 0%, #EEF2F7 50%, #FFFFFF 100%)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "20px",
        fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        overflow: "hidden",
        position: "relative",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          opacity: 0.03,
          backgroundImage:
            "radial-gradient(circle at 20% 50%, #1e3a5f 0%, transparent 50%), radial-gradient(circle at 80% 80%, #2d6a9f 0%, transparent 50%)",
          pointerEvents: "none",
        }}
      />

      <div style={{ position: "relative", zIndex: 1, textAlign: "center", maxWidth: "740px" }}>
        <div
          style={{
            marginBottom: "32px",
            animation: "logoDrop 0.8s cubic-bezier(0.34, 1.56, 0.64, 1)",
          }}
        >
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: "112px",
              height: "112px",
              background: "linear-gradient(135deg, #1e3a5f 0%, #2d6a9f 100%)",
              borderRadius: "26px",
              boxShadow: "0 24px 60px rgba(30, 58, 95, 0.25)",
            }}
          >
            <span style={{ fontSize: "52px" }}>🏥</span>
          </div>
        </div>

        <h1
          style={{
            fontSize: "48px",
            fontWeight: 800,
            color: "#1a202c",
            margin: "0 0 14px 0",
            animation: "textFadeIn 0.7s ease-out 0.1s both",
            letterSpacing: "-1px",
            lineHeight: 1.15,
          }}
        >
          Welcome to PMML Hospital
        </h1>
        <p
          style={{
            fontSize: "19px",
            color: "#4a5568",
            margin: "0 0 36px 0",
            animation: "textFadeIn 0.7s ease-out 0.2s both",
            lineHeight: 1.6,
            fontWeight: 500,
          }}
        >
          Smart appointment booking, live queue tracking, and seamless clinical coordination.
        </p>

        <div style={{ animation: "slideUpFade 0.5s ease-out 0.3s both" }}>
          <button
            onClick={() => navigate("/auth")}
            style={{
              padding: "14px 48px",
              fontSize: "16px",
              fontWeight: 700,
              color: "#FFFFFF",
              background: "#1e3a5f",
              border: "none",
              borderRadius: "10px",
              cursor: "pointer",
              transition: "all 0.2s ease",
              boxShadow: "0 8px 24px rgba(30, 58, 95, 0.25)",
            }}
          >
            Get Started →
          </button>
        </div>
      </div>

      <style>{`
        @keyframes logoDrop {
          0% { transform: translateY(-80px); opacity: 0; }
          60% { transform: translateY(8px); }
          100% { transform: translateY(0); opacity: 1; }
        }
        @keyframes textFadeIn {
          from { opacity: 0; transform: translateY(15px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes slideUpFade {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
};

export default Landing;
