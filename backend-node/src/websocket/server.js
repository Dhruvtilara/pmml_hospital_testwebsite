import { WebSocketServer } from 'ws';
import jwt from 'jsonwebtoken';
import Appointment from '../models/Appointment.js';
import { getJwtSecret } from '../middleware/auth.js';
import { isValidObjectId } from '../utils/validators.js';

// Map: appointmentId -> Set<WebSocket>
const patientSubs = new Map();
// Set<WebSocket>
const staffSubs = new Set();

const STAFF_ROLES = new Set(['admin', 'queue_manager', 'front_desk', 'doctor']);

const safeSend = (ws, payload) => {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(payload));
  }
};

const handleClientConnection = (ws) => {
  ws.on('message', async (raw) => {
    let data;
    try {
      data = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (!data || !data.event) return;

    if (data.event === 'subscribe') {
      const apptId = data.appointment_id;
      const token = data.token || '';

      if (!apptId || !isValidObjectId(String(apptId))) {
        return safeSend(ws, { event: 'error', message: 'Valid appointment_id required' });
      }
      if (!token) {
        return safeSend(ws, { event: 'error', message: 'Authentication token required' });
      }

      try {
        const decoded = jwt.verify(token, getJwtSecret());
        const userId = String(decoded.sub || decoded.id || '');
        const appt = await Appointment.findById(apptId).select('patient_id').lean();
        if (!appt) {
          return safeSend(ws, { event: 'error', message: 'Appointment not found' });
        }

        const isStaff = STAFF_ROLES.has(decoded.role);
        const isOwner = appt.patient_id && String(appt.patient_id) === userId;
        if (!isStaff && !isOwner) {
          return safeSend(ws, { event: 'error', message: 'Forbidden appointment subscription' });
        }

        if (!patientSubs.has(apptId)) {
          patientSubs.set(apptId, new Set());
        }
        patientSubs.get(apptId).add(ws);
        safeSend(ws, { event: 'subscribed', appointment_id: apptId });
      } catch {
        safeSend(ws, { event: 'error', message: 'Invalid token' });
      }
    } else if (data.event === 'subscribe.staff') {
      const token = data.token || '';
      try {
        const decoded = jwt.verify(token, getJwtSecret());
        if (STAFF_ROLES.has(decoded.role)) {
          staffSubs.add(ws);
          safeSend(ws, { event: 'subscribed.staff' });
        } else {
          safeSend(ws, { event: 'error', message: 'Insufficient permissions' });
        }
      } catch {
        safeSend(ws, { event: 'error', message: 'Invalid token' });
      }
    }
  });

  ws.on('close', () => {
    staffSubs.delete(ws);
    for (const [apptId, set] of patientSubs.entries()) {
      set.delete(ws);
      if (set.size === 0) patientSubs.delete(apptId);
    }
  });
};

export const sendToAppointment = (appointmentId, payload) => {
  const subs = patientSubs.get(String(appointmentId));
  if (!subs) return;
  for (const ws of subs) {
    safeSend(ws, payload);
  }
};

export const sendToStaff = (payload) => {
  for (const ws of staffSubs) {
    safeSend(ws, payload);
  }
};

export const initializeWebSocket = (httpServer, wsPort = null, httpPort = null) => {
  const servers = [];

  // Attach native WebSocket server to main HTTP server (works on Render single-port)
  const mainWss = new WebSocketServer({ server: httpServer });
  mainWss.on('connection', handleClientConnection);
  servers.push(mainWss);

  // Also bind dedicated WS_PORT (e.g. 8001) if configured and distinct from HTTP PORT
  const parsedWsPort = wsPort ? Number(wsPort) : null;
  const parsedHttpPort = httpPort ? Number(httpPort) : null;
  if (parsedWsPort && parsedWsPort !== parsedHttpPort) {
    const dedicatedWss = new WebSocketServer({ port: parsedWsPort, host: '0.0.0.0' });
    dedicatedWss.on('connection', handleClientConnection);
    dedicatedWss.on('error', (err) => {
      console.warn(`Dedicated WS port ${parsedWsPort} warning:`, err.message);
    });
    servers.push(dedicatedWss);
  }

  return servers;
};
