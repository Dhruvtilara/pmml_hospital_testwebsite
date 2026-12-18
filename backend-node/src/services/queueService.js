import Appointment from '../models/Appointment.js';
import Queue from '../models/Queue.js';
import User from '../models/User.js';
import Notification from '../models/Notification.js';
import { dateToUtc, isValidObjectId } from '../utils/validators.js';
import { sendToAppointment, sendToStaff } from '../websocket/server.js';

const POSITION_MESSAGES = {
  5: '5 patients ahead — start heading over',
  3: '3 patients ahead — please be ready',
  2: '2 patients ahead — proceed to waiting area',
  1: 'You are next!',
};

const NOTIFY_KEYS = {
  5: 'pos_5',
  3: 'pos_3',
  2: 'pos_2',
  1: 'pos_1',
};

export const saveNotification = async (userId, appointmentId, event, message) => {
  if (!userId || !isValidObjectId(String(userId))) return;
  try {
    await Notification.create({
      user_id: userId,
      appointment_id: appointmentId && isValidObjectId(String(appointmentId)) ? appointmentId : null,
      event,
      message,
      read: false,
    });
  } catch {
    // Do not interrupt primary flow
  }
};

const buildQueueItem = async (appt, position, queueStatus) => {
  let patientName = appt.patient_name || '';
  let patientPhone = appt.patient_phone || '';

  if (!patientName && appt.patient_id) {
    const patient = await User.findById(appt.patient_id).select('name phone').lean();
    if (patient) {
      patientName = patient.name || 'Patient';
      patientPhone = patient.phone || '';
    }
  }

  return {
    position,
    appointment_number: Number(appt.appointment_number || position),
    appointment_id: appt._id,
    patient_id: appt.patient_id || null,
    patient_name: patientName || 'Patient',
    patient_phone: patientPhone,
    problem_description: appt.problem_description || '',
    time_slot: {
      start: appt.time_slot?.start || '',
      end: appt.time_slot?.end || '',
    },
    booking_type: appt.booking_type || 'online',
    status: queueStatus,
  };
};

export const reorderQueue = async (doctorId, dateStr) => {
  const dateObj = dateToUtc(dateStr);

  const activeAppt = await Appointment.findOne({
    doctor_id: doctorId,
    appointment_date: dateObj,
    status: 'in_consultation',
  }).lean();

  const waitingAppts = await Appointment.find({
    doctor_id: doctorId,
    appointment_date: dateObj,
    status: { $in: ['pending', 'confirmed', 'in_queue'] },
  })
    .sort({ queue_position: 1, appointment_number: 1 })
    .lean();

  const newQueueList = [];
  if (activeAppt) {
    newQueueList.push(
      await buildQueueItem(activeAppt, Number(activeAppt.appointment_number || 1), 'in_consultation')
    );
  }

  let newPosition = 1;
  for (const appt of waitingAppts) {
    await Appointment.updateOne(
      { _id: appt._id },
      { $set: { queue_position: newPosition, updated_at: new Date() } }
    );
    newQueueList.push(await buildQueueItem(appt, newPosition, 'waiting'));
    newPosition++;
  }

  const waitingCount = newPosition - 1;
  const currentPosition = activeAppt ? Number(activeAppt.appointment_number || 1) : 0;

  await Queue.updateOne(
    { doctor_id: doctorId, date: dateObj },
    {
      $set: {
        current_position: currentPosition,
        queue_list: newQueueList,
        total_active: waitingCount,
        last_updated: new Date(),
      },
    },
    { upsert: true }
  );
};

export const triggerNotifications = async (doctorId, dateStr) => {
  const dateObj = dateToUtc(dateStr);
  const appts = await Appointment.find({
    doctor_id: doctorId,
    appointment_date: dateObj,
    status: { $in: ['pending', 'confirmed', 'in_queue'] },
  }).lean();

  for (const appt of appts) {
    const pos = Number(appt.queue_position || 0);
    const key = NOTIFY_KEYS[pos];
    if (!key) continue;

    const sent = Array.isArray(appt.notifications_sent) ? appt.notifications_sent : [];
    if (sent.includes(key)) continue;

    const message = POSITION_MESSAGES[pos] || `You are at position ${pos}`;
    const apptIdStr = String(appt._id);

    sendToAppointment(apptIdStr, {
      event: 'queue.position',
      appointment_id: apptIdStr,
      position: pos,
      message,
    });

    await saveNotification(appt.patient_id, apptIdStr, 'queue.position', message);

    await Appointment.updateOne(
      { _id: appt._id },
      { $push: { notifications_sent: key } }
    );
  }
};

export const broadcastToPatient = (appointmentId, event, payload) => {
  sendToAppointment(String(appointmentId), { ...payload, event });
};

export const broadcastQueueUpdated = async (doctorId, dateStr) => {
  const dateObj = dateToUtc(dateStr);
  const queue = await Queue.findOne({ doctor_id: doctorId, date: dateObj }).lean();

  const queueList = (queue?.queue_list || []).map((item) => ({
    position: item.position,
    appointment_number: item.appointment_number ?? item.position,
    appointment_id: String(item.appointment_id),
    patient_id: item.patient_id ? String(item.patient_id) : null,
    patient_name: item.patient_name || 'Patient',
    problem_description: item.problem_description || '',
    time_slot: item.time_slot || null,
    status: item.status,
  }));

  sendToStaff({
    event: 'queue.updated',
    doctor_id: String(doctorId),
    date: dateStr,
    queue_list: queueList,
    current_position: Number(queue?.current_position || 0),
    total_active: Number(queue?.total_active || 0),
  });
};
