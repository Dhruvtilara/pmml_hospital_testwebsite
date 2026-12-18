import Appointment from '../models/Appointment.js';
import Doctor from '../models/Doctor.js';
import Queue from '../models/Queue.js';
import {
  broadcastQueueUpdated,
  broadcastToPatient,
  reorderQueue,
  saveNotification,
  triggerNotifications,
} from '../services/queueService.js';
import {
  dateToUtc,
  formatUtcDate,
  isValidDate,
  isValidObjectId,
  sanitizeString,
  todayUtcStr,
} from '../utils/validators.js';

export const getDoctorQueue = async (req, res) => {
  const { doctorId } = req.params;
  if (!isValidObjectId(doctorId)) {
    return res.status(422).json({ error: 'Invalid doctor ID' });
  }

  const today = String(req.query.date || todayUtcStr()).trim();
  if (!isValidDate(today)) {
    return res.status(422).json({ error: 'Invalid date format (expected YYYY-MM-DD)' });
  }
  const dateObj = dateToUtc(today);

  const queue = await Queue.findOne({ doctor_id: doctorId, date: dateObj }).lean();

  if (!queue) {
    return res.json({
      doctor_id: doctorId,
      date: today,
      current_position: 0,
      current_appointment: null,
      total_active: 0,
      queue_list: [],
      my_position: null,
    });
  }

  let currentAppointment = null;
  const list = (queue.queue_list || []).map((item) => {
    const entry = {
      position: Number(item.position || 0),
      appointment_number: Number(item.appointment_number ?? item.position ?? 0),
      appointment_id: String(item.appointment_id),
      patient_id: item.patient_id ? String(item.patient_id) : null,
      patient_name: item.patient_name || 'Patient',
      patient_phone: item.patient_phone || '',
      problem_description: item.problem_description || '',
      time_slot: item.time_slot || { start: '', end: '' },
      booking_type: item.booking_type || 'online',
      status: item.status || 'waiting',
    };
    if (entry.status === 'in_consultation') {
      currentAppointment = entry;
    }
    return entry;
  });

  let myPosition = null;
  if (req.user.role === 'patient') {
    const myAppt = await Appointment.findOne({
      patient_id: req.user.sub,
      doctor_id: doctorId,
      appointment_date: dateObj,
      status: { $in: ['pending', 'confirmed', 'in_queue', 'in_consultation'] },
    }).lean();
    if (myAppt) {
      myPosition = myAppt.status === 'in_consultation' ? 0 : Number(myAppt.queue_position || 0);
    }
  }

  res.json({
    doctor_id: doctorId,
    date: today,
    current_position: Number(queue.current_position || 0),
    current_appointment: currentAppointment,
    total_active: Number(queue.total_active || 0),
    queue_list: list,
    my_position: myPosition,
  });
};

export const moveToNextPatient = async (req, res) => {
  const doctorId = String(req.body?.doctor_id || req.body?.doctorId || '').trim();
  if (!doctorId || !isValidObjectId(doctorId)) {
    return res.status(422).json({ error: 'Valid doctor_id is required' });
  }

  if (req.user.role === 'doctor') {
    const docProfile = await Doctor.findOne({ user_id: req.user.sub }).lean();
    if (!docProfile || String(docProfile._id) !== doctorId) {
      return res.status(403).json({ error: 'You can only advance your own queue' });
    }
  }

  const today = String(req.body?.date || todayUtcStr()).trim();
  if (!isValidDate(today)) {
    return res.status(422).json({ error: 'Invalid date format' });
  }
  const dateObj = dateToUtc(today);

  const queue = await Queue.findOne({ doctor_id: doctorId, date: dateObj }).lean();
  const prevPosition = queue ? Number(queue.current_position || 0) : 0;

  const currentAppt = await Appointment.findOne({
    doctor_id: doctorId,
    appointment_date: dateObj,
    status: 'in_consultation',
  });

  if (currentAppt) {
    currentAppt.status = 'completed';
    if (req.body?.consultation_notes !== undefined) {
      currentAppt.consultation_notes = sanitizeString(req.body.consultation_notes);
    }
    if (req.body?.prescription !== undefined) {
      currentAppt.prescription = sanitizeString(req.body.prescription);
    }
    await currentAppt.save();
  }

  const nextAppt = await Appointment.findOne({
    doctor_id: doctorId,
    appointment_date: dateObj,
    status: { $in: ['pending', 'confirmed', 'in_queue'] },
  }).sort({ queue_position: 1, appointment_number: 1 });

  if (!currentAppt && !nextAppt) {
    return res.status(404).json({ error: 'No active or waiting patients in queue' });
  }

  let nextPatient = null;
  if (nextAppt) {
    nextAppt.status = 'in_consultation';
    nextAppt.queue_position = 0;
    await nextAppt.save();

    nextPatient = {
      appointment_id: String(nextAppt._id),
      appointment_number: Number(nextAppt.appointment_number || 1),
      patient_id: nextAppt.patient_id ? String(nextAppt.patient_id) : null,
      patient_name: nextAppt.patient_name || 'Patient',
    };

    const turnMsg = "🔔 It's your turn! Please proceed to the doctor now.";
    broadcastToPatient(String(nextAppt._id), 'queue.your_turn', {
      appointment_id: String(nextAppt._id),
      message: turnMsg,
    });
    await saveNotification(nextAppt.patient_id, String(nextAppt._id), 'queue.your_turn', turnMsg);
  }

  await reorderQueue(doctorId, today);
  await broadcastQueueUpdated(doctorId, today);
  await triggerNotifications(doctorId, today);

  const updatedQueue = await Queue.findOne({ doctor_id: doctorId, date: dateObj }).lean();
  res.json({
    previous_position: prevPosition,
    current_position: Number(updatedQueue?.current_position || 0),
    next_patient: nextPatient,
  });
};

export const skipPatient = async (req, res) => {
  const { appointmentId } = req.params;
  if (!isValidObjectId(appointmentId)) {
    return res.status(422).json({ error: 'Invalid appointment ID' });
  }

  const reason = sanitizeString(req.body?.reason || '') || 'Skipped by staff';
  const appt = await Appointment.findById(appointmentId);
  if (!appt) {
    return res.status(404).json({ error: 'Appointment not found' });
  }

  if (req.user.role === 'doctor') {
    const docProfile = await Doctor.findOne({ user_id: req.user.sub }).lean();
    if (!docProfile || String(docProfile._id) !== String(appt.doctor_id)) {
      return res.status(403).json({ error: 'You can only skip patients in your own queue' });
    }
  }

  if (['completed', 'cancelled', 'rescheduled'].includes(appt.status)) {
    return res.status(422).json({ error: `Cannot skip an appointment that is already ${appt.status}` });
  }

  appt.status = 'skipped';
  appt.skip_reason = reason;
  await appt.save();

  const skipMsg = `You were skipped (${reason}). Please contact the front desk.`;
  broadcastToPatient(appointmentId, 'queue.skipped', {
    appointment_id: appointmentId,
    reason,
    message: skipMsg,
  });
  await saveNotification(appt.patient_id, appointmentId, 'queue.skipped', skipMsg);

  const dateStr = formatUtcDate(appt.appointment_date);
  const doctorId = String(appt.doctor_id);

  await reorderQueue(doctorId, dateStr);
  await triggerNotifications(doctorId, dateStr);
  await broadcastQueueUpdated(doctorId, dateStr);

  res.json({
    skipped_appointment_id: appointmentId,
    queue_reordered: true,
  });
};
