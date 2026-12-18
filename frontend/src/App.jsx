import { useContext } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";
import { AppContext } from "./context/appContextValue.js";
import Navbar from "./components/Navbar.jsx";
import Landing from "./pages/Landing.jsx";
import Auth from "./pages/Auth.jsx";
import PatientDashboard from "./pages/PatientDashboard.jsx";
import QueueMonitor from "./pages/QueueMonitor.jsx";
import HospitalDashboard from "./pages/HospitalDashboard.jsx";
import DoctorList from "./pages/DoctorList.jsx";
import DoctorPanel from "./pages/DoctorPanel.jsx";
import AdminPanel from "./pages/AdminPanel.jsx";
import Profile from "./pages/Profile.jsx";

const roleHome = {
  patient: "/patient",
  front_desk: "/queue",
  queue_manager: "/queue",
  doctor: "/doctor/panel",
  admin: "/dashboard",
};

function PrivateRoute({ children, roles }) {
  const { user } = useContext(AppContext);
  const location = useLocation();

  if (!user) return <Navigate to="/auth" state={{ from: location }} replace />;
  if (roles && !roles.includes(user.role)) {
    const home = roleHome[user.role] || "/auth";
    return <Navigate to={home} replace />;
  }
  return children;
}

function RootEntry() {
  const { user } = useContext(AppContext);
  if (!user) return <Landing />;
  return <Navigate to={roleHome[user.role] || "/auth"} replace />;
}

export default function App() {
  const { user } = useContext(AppContext);

  return (
    <BrowserRouter>
      {user && <Navbar />}
      <Routes>
        <Route
          path="/auth"
          element={
            user ? <Navigate to={roleHome[user.role] || "/"} replace /> : <Auth />
          }
        />

        <Route path="/" element={<RootEntry />} />

        <Route
          path="/patient"
          element={
            <PrivateRoute roles={["patient"]}>
              <PatientDashboard />
            </PrivateRoute>
          }
        />

        <Route
          path="/queue"
          element={
            <PrivateRoute roles={["front_desk", "queue_manager"]}>
              <QueueMonitor />
            </PrivateRoute>
          }
        />

        <Route
          path="/dashboard"
          element={
            <PrivateRoute roles={["admin", "queue_manager"]}>
              <HospitalDashboard />
            </PrivateRoute>
          }
        />

        <Route
          path="/doctors"
          element={
            <PrivateRoute roles={["patient", "front_desk", "queue_manager", "doctor", "admin"]}>
              <DoctorList />
            </PrivateRoute>
          }
        />

        <Route
          path="/doctor/panel"
          element={
            <PrivateRoute roles={["doctor"]}>
              <DoctorPanel />
            </PrivateRoute>
          }
        />

        <Route
          path="/admin"
          element={
            <PrivateRoute roles={["admin"]}>
              <AdminPanel />
            </PrivateRoute>
          }
        />

        <Route
          path="/profile"
          element={
            <PrivateRoute roles={["patient", "front_desk", "queue_manager", "doctor", "admin"]}>
              <Profile />
            </PrivateRoute>
          }
        />

        <Route path="*" element={<RootEntry />} />
      </Routes>
    </BrowserRouter>
  );
}
