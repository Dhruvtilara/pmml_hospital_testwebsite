import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import App from "../App.jsx";
import { AppProvider } from "../context/AppContext.jsx";
import QueueCard from "../components/QueueCard.jsx";
import DoctorPanel from "../pages/DoctorPanel.jsx";

describe("PMML Hospital Frontend", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders PMML Hospital Landing page with live OPD preview at root when logged out", () => {
    window.history.pushState({}, "", "/");
    render(
      <AppProvider>
        <App />
      </AppProvider>
    );

    expect(screen.getByText(/Welcome to PMML Hospital/i)).toBeInTheDocument();
    expect(screen.getByText(/OPD Live Board/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Get Started/i })).toBeInTheDocument();
  });

  it("handles corrupted localStorage safely and supports quick-fill demo accounts on /auth", () => {
    localStorage.setItem("pmml_user", "{broken-json");
    window.history.pushState({}, "", "/auth");
    render(
      <AppProvider>
        <App />
      </AppProvider>
    );

    expect(screen.getByRole("heading", { name: /PMML Hospital/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Patient" }));
    expect(screen.getByPlaceholderText(/you@pmml\.local/i)).toHaveValue("patient1@pmml.local");
    expect(screen.getByRole("button", { name: /Sign In/i })).toBeInTheDocument();
  });

  it("renders patient name, problem, and skip modal on QueueCard", () => {
    const onSkip = vi.fn();
    render(
      <QueueCard
        position={2}
        appointmentNumber={5}
        patientName="Aarav Nair"
        problem="Fever and cough"
        bookingType="walk_in"
        status="waiting"
        appointmentId="appt123"
        showActions={true}
        onSkip={onSkip}
      />
    );

    expect(screen.getByText("Aarav Nair")).toBeInTheDocument();
    expect(screen.getByText(/Fever and cough/)).toBeInTheDocument();
    expect(screen.getByText("Walk-in")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm Skip" }));
    expect(screen.getByText(/Please enter a reason/i)).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/Patient not responding/i), {
      target: { value: "No show" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirm Skip" }));
    expect(onSkip).toHaveBeenCalledWith("appt123", "No show");
  });

  it("shows Call First Patient button on DoctorPanel when queue is at position 0 with waiting patients", async () => {
    const doctorUser = {
      _id: "user_doc_1",
      name: "Dr. Sarah Johnson",
      email: "doctor1@pmml.local",
      role: "doctor",
    };
    localStorage.setItem("pmml_user", JSON.stringify(doctorUser));
    localStorage.setItem("pmml_token", "fake-jwt");

    const fetchMock = vi.fn(async (url) => {
      if (String(url).endsWith("/auth/me")) {
        return new Response(JSON.stringify(doctorUser), { status: 200 });
      }
      if (String(url).endsWith("/doctors")) {
        return new Response(
          JSON.stringify({
            doctors: [
              {
                _id: "doc_1",
                user_id: "user_doc_1",
                name: "Dr. Sarah Johnson",
                specialization: "Cardiology",
                department: "Cardiology Wing",
                status: "on_duty",
                certificates: [],
                available_slots: [{ start: "09:00", end: "17:00" }],
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (String(url).includes("/queue/doc_1")) {
        return new Response(
          JSON.stringify({
            doctor_id: "doc_1",
            current_position: 0,
            current_appointment: null,
            total_active: 1,
            queue_list: [
              {
                position: 1,
                appointment_number: 1,
                appointment_id: "appt_1",
                patient_name: "Rahul Mehta",
                problem_description: "Chest pain",
                time_slot: { start: "10:00", end: "10:30" },
                booking_type: "online",
                status: "waiting",
              },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response("{}", { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AppProvider>
        <DoctorPanel />
      </AppProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Call First Patient/i })).toBeInTheDocument();
    });
    expect(screen.getAllByText(/Rahul Mehta/i).length).toBeGreaterThanOrEqual(2);
  });
});
