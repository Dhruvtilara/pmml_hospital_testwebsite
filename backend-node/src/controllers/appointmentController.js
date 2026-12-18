import Appointment from '../models/Appointment.js';
import Doctor from '../models/Doctor.js';
import User from '../models/User.js';
import { assignBestDoctor } from '../services/doctorAssign.js';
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
  isValidTimeSlot,
  sanitizeString,
  todayUtcStr,
} from '../utils/validators.js';

const formatAppointment = async (a) => {
  let doctorName = '';
  let doctorSpec = '';
  if (a.doctor_id) {
    const doc = await Doctor.findById(a.doctor_id).select('name specialization').lean();
    if (doc) {
      doctorName = doc.name || '';
      doctorSpec = doc.specialization || '';
    }
  }

  let patientName = a.patient_name || '';
  let patientPhone = a.patient_phone || '';
  if (!patientName && a.patient_id) {
    const pat = await User.findById(a.patient_id).select('name phone').lean();
    if (pat) {
      patientName = pat.name || '';
      patientPhone = pat.phone || '';
    }
  }

  return {
    _id: String(a._id),
    patient_id: a.patient_id ? String(a.patient_id) : null,
    patient_name: patientName || 'Patient',
    patient_phone: patientPhone,
    doctor_id: String(a.doctor_id),
    doctor_name: doctorName,
    doctor_specialization: doctorSpec,
    appointment_number: Number(a.appointment_number || 0),
    queue_position: Number(a.queue_position || 0),
    booking_type: a.booking_type || 'online',
    problem_description: a.problem_description || '',
    appointment_date: formatUtcDate(a.appointment_date),
    time_slot: {
      start: a.time_slot?.start || '',
      end: a.time_slot?.end || '',
    },
    status: a.status,
    confirmed_by_patient: Boolean(a.confirmed_by_patient),
    skip_reason: a.skip_reason ?? null,
    consultation_notes: a.consultation_notes ?? null,
    prescription: a.prescription ?? null,
    notifications_sent: Array.isArray(a.notifications_sent) ? a.notifications_sent : [],
    created_at: new Date(a.created_at).toISOString(),
  };
};

export const bookAppointment = async (req, res) => {
  const bookingType = req.body?.booking_type === 'walk_in' ? 'walk_in' : 'online';
  const problemDescription = sanitizeString(req.body?.problem_description || req.body?.reason || '');
  const appointmentDate = String(req.body?.appointment_date || req.body?.date || '').trim();
  const timeSlot = req.body?.time_slot || { start: '09:00', end: '09:30' };
  let doctorId = req.body?.doctor_id || null;

  if (!appointmentDate || !problemDescription) {
    return res.status(422).json({ error: 'appointment_date and problem_description are required' });
  }
  if (!isValidDate(appointmentDate)) {
    return res.status(422).json({ error: 'Invalid appointment_date format (expected YYYY-MM-DD)' });
  }
  if (appointmentDate < todayUtcStr()) {
    return res.status(422).json({ error: 'Cannot book appointments in the past' });
  }
  if (!isValidTimeSlot(timeSlot)) {
    return res.status(422).json({ error: 'Invalid time_slot (start must be before end in HH:MM format)' });
  }

  let patientId = null;
  let patientName = 'Walk-in Patient';
  let patientPhone = '';

  if (req.user.role === 'patient') {
    patientId = req.user.sub;
    patientName = req.user.name;
    patientPhone = req.user.phone || '';
  } else {
    const reqPatientId = req.body?.patient_id;
    if (reqPatientId && isValidObjectId(String(reqPatientId))) {
      const pDoc = await User.findById(reqPatientId).select('name phone').lean();
      patientId = reqPatientId;
      patientName = sanitizeString(req.body?.patient_name || pDoc?.name || 'Walk-in Patient');
      patientPhone = sanitizeString(req.body?.patient_phone || pDoc?.phone || '');
    } else {
      patientName = sanitizeString(req.body?.patient_name || '') || 'Walk-in Patient';
      patientPhone = sanitizeString(req.body?.patient_phone || '');
    }
  }

  if (!doctorId) {
    const assigned = await assignBestDoctor(problemDescription, appointmentDate, timeSlot);
    if (!assigned) {
      return res.status(404).json({ error: 'No available on-duty doctor found for this problem' });
    }
    doctorId = assigned.doctor_id;
  } else {
    if (!isValidObjectId(String(doctorId))) {
      return res.status(422).json({ error: 'Invalid doctor_id format' });
    }
    const doctor = await Doctor.findById(doctorId).lean();
    if (!doctor) {
      return res.status(404).json({ error: 'Selected doctor not found' });
    }
    if ((doctor.status || 'off_duty') === 'off_duty') {
      return res.status(422).json({ error: 'Selected doctor is currently off duty' });
    }
    if (bookingType === 'online' && Array.isArray(doctor.available_slots) && doctor.available_slots.length > 0) {
      const fits = doctor.available_slots.some(
        (s) => s.start <= timeSlot.start && s.end >= timeSlot.end
      );
      if (!fits) {
        return res.status(422).json({ error: "Selected time slot is outside the doctor's available hours" });
      }
    }
  }

  const dateObj = dateToUtc(appointmentDate);

  if (patientId) {
    const dup = await Appointment.findOne({
      patient_id: patientId,
      doctor_id: doctorId,
      appointment_date: dateObj,
      status: { $in: ['pending', 'confirmed', 'in_queue', 'in_consultation'] },
      'time_slot.start': timeSlot.start,
      'time_slot.end': timeSlot.end,
    }).lean();
    if (dup) {
      return res.status(409).json({ error: 'You already have an active appointment in this slot with this doctor' });
    }
  }

  const count = await Appointment.countDocuments({ doctor_id: doctorId, appointment_date: dateObj });
  const appointmentNumber = count + 1;

  const waitingCount = await Appointment.countDocuments({
    doctor_id: doctorId,
    appointment_date: dateObj,
    status: { $in: ['pending', 'confirmed', 'in_queue'] },
  });
  const queuePosition = waitingCount + 1;

  const slotStartMs = Date.parse(`${appointmentDate}T${timeSlot.start}:00.000Z`);
  const deadlineMs =
    bookingType === 'walk_in'
      ? Date.now() + 3600 * 1000
      : Math.max(Date.now() + 900 * 1000, slotStartMs - 900 * 1000);

  const created = await Appointment.create({
    patient_id: patientId,
    patient_name: patientName,
    patient_phone: patientPhone,
    booked_by: req.user.sub,
    doctor_id: doctorId,
    appointment_number: appointmentNumber,
    queue_position: queuePosition,
    booking_type: bookingType,
    problem_description: problemDescription,
    appointment_date: dateObj,
    time_slot: { start: timeSlot.start, end: timeSlot.end },
    status: 'pending',
    confirmed_by_patient: false,
    confirmation_deadline: new Date(deadlineMs),
  });

  await reorderQueue(doctorId, appointmentDate);
  await broadcastQueueUpdated(doctorId, appointmentDate);

  const fresh = await Appointment.findById(created._id).lean();
  res.status(201).json({ appointment: await formatAppointment(fresh) });
};

export const getMyAppointments = async (req, res) => {
  const appts = await Appointment.find({ patient_id: req.user.sub })
    .sort({ appointment_date: -1, created_at: -1 })
    .lean();

  const formatted = await Promise.all(appts.map(formatAppointment));
  res.json({ appointments: formatted });
};

export const updateAppointmentStatus = async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    return res.status(422).json({ error: 'Invalid appointment ID' });
  }

  const status = String(req.body?.status || '');
  const allowed = ['confirmed', 'cancelled', 'skipped', 'completed', 'in_consultation'];
  if (!allowed.includes(status)) {
    return res.status(422).json({ error: `Invalid status. Allowed: ${allowed.join(', ')}` });
  }

  const appt = await Appointment.findById(id);
  if (!appt) {
    return res.status(404).json({ error: 'Appointment not found' });
  }

  if (req.user.role === 'patient') {
    if (!appt.patient_id || String(appt.patient_id) !== req.user.sub) {
      return res.status(403).json({ error: 'Not your appointment' });
    }
    if (!['confirmed', 'cancelled'].includes(status)) {
      return res.status(403).json({ error: 'Patients can only confirm or cancel their appointments' });
    }
  } else if (req.user.role === 'doctor') {
    const docProfile = await Doctor.findOne({ user_id: req.user.sub }).lean();
    if (!docProfile || String(docProfile._id) !== String(appt.doctor_id)) {
      return res.status(403).json({ error: 'You can only update appointments assigned to you' });
    }
  }

  if (['completed', 'cancelled', 'rescheduled'].includes(appt.status)) {
    return res.status(422).json({ error: `Cannot change status of a ${appt.status} appointment` });
  }

  appt.status = status;
  if (status === 'confirmed') appt.confirmed_by_patient = true;
  if (status === 'skipped' && req.body?.reason) appt.skip_reason = sanitizeString(req.body.reason);
  if (req.body?.consultation_notes !== undefined) {
    appt.consultation_notes = sanitizeString(req.body.consultation_notes);
  }
  if (req.body?.prescription !== undefined) {
    appt.prescription = sanitizeString(req.body.prescription);
  }
  await appt.save();

  const queueAffected = ['cancelled', 'skipped', 'completed', 'in_consultation'].includes(status);
  if (queueAffected) {
    const dateStr = formatUtcDate(appt.appointment_date);
    const doctorId = String(appt.doctor_id);
    await reorderQueue(doctorId, dateStr);
    await triggerNotifications(doctorId, dateStr);
    await broadcastQueueUpdated(doctorId, dateStr);

    if (status === 'cancelled') {
      broadcastToPatient(id, 'queue.cancelled', {
        appointment_id: id,
        message: 'Your appointment was cancelled.',
      });
      await saveNotification(appt.patient_id, id, 'queue.cancelled', 'Your appointment was cancelled.');
    }
  }

  res.json({
    appointment: await formatAppointment(appt.toObject()),
    queue_updated: queueAffected,
  });
};

export const updateAppointmentNotes = async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    return res.status(422).json({ error: 'Invalid appointment ID' });
  }

  const appt = await Appointment.findById(id);
  if (!appt) {
    return res.status(404).json({ error: 'Appointment not found' });
  }

  if (req.user.role === 'doctor') {
    const docProfile = await Doctor.findOne({ user_id: req.user.sub }).lean();
    if (!docProfile || String(docProfile._id) !== String(appt.doctor_id)) {
      return res.status(403).json({ error: 'You can only update notes for your own appointments' });
    }
  }

  appt.consultation_notes = sanitizeString(req.body?.consultation_notes || '');
  appt.prescription = sanitizeString(req.body?.prescription || '');
  await appt.save();

  res.json({ appointment: await formatAppointment(appt.toObject()) });
};

export const rescheduleAppointment = async (req, res) => {
  const oldId = String(req.body?.appointment_id || req.body?.id || '').trim();
  const newDate = String(req.body?.new_date || req.body?.date || '').trim();
  const newTimeSlot = req.body?.new_time_slot || { start: '09:00', end: '09:30' };

  if (!oldId || !newDate || !newTimeSlot) {
    return res.status(422).json({ error: 'appointment_id, new_date, and new_time_slot are required' });
  }
  if (!isValidObjectId(oldId)) {
    return res.status(422).json({ error: 'Invalid appointment_id' });
  }
  if (!isValidDate(newDate) || newDate < todayUtcStr()) {
    return res.status(422).json({ error: 'new_date must be a valid date today or in the future' });
  }
  if (!isValidTimeSlot(newTimeSlot)) {
    return res.status(422).json({ error: 'Invalid new_time_slot' });
  }

  const appt = await Appointment.findById(oldId);
  if (!appt) {
    return res.status(404).json({ error: 'Appointment not found' });
  }
  if (req.user.role === 'patient' && (!appt.patient_id || String(appt.patient_id) !== req.user.sub)) {
    return res.status(403).json({ error: 'Not your appointment' });
  }
  if (['completed', 'cancelled', 'rescheduled'].includes(appt.status)) {
    return res.status(422).json({ error: `Cannot reschedule a ${appt.status} appointment` });
  }

  appt.status = 'rescheduled';
  await appt.save();

  const oldDateStr = formatUtcDate(appt.appointment_date);
  const doctorId = String(appt.doctor_id);
  await reorderQueue(doctorId, oldDateStr);
  await broadcastQueueUpdated(doctorId, oldDateStr);

  const dateObj = dateToUtc(newDate);
  const count = await Appointment.countDocuments({ doctor_id: doctorId, appointment_date: dateObj });
  const appointmentNumber = count + 1;
  const waitingCount = await Appointment.countDocuments({
    doctor_id: doctorId,
    appointment_date: dateObj,
    status: { $in: ['pending', 'confirmed', 'in_queue'] },
  });
  const queuePosition = waitingCount + 1;

  const slotStartMs = Date.parse(`${newDate}T${newTimeSlot.start}:00.000Z`);
  const deadlineMs = Math.max(Date.now() + 900 * 1000, slotStartMs - 900 * 1000);

  const createdNew = await Appointment.create({
    patient_id: appt.patient_id,
    patient_name: appt.patient_name || 'Patient',
    patient_phone: appt.patient_phone || '',
    booked_by: req.user.sub,
    doctor_id: appt.doctor_id,
    appointment_number: appointmentNumber,
    queue_position: queuePosition,
    booking_type: appt.booking_type || 'online',
    problem_description: appt.problem_description,
    appointment_date: dateObj,
    time_slot: { start: newTimeSlot.start, end: newTimeSlot.end },
    status: 'pending',
    confirmed_by_patient: false,
    confirmation_deadline: new Date(deadlineMs),
  });

  await reorderQueue(doctorId, newDate);
  await broadcastQueueUpdated(doctorId, newDate);

  const fresh = await Appointment.findById(createdNew._id).lean();
  res.status(201).json({
    old_appointment_id: oldId,
    new_appointment: await formatAppointment(fresh),
  });
};

export const getAppointmentsByDate = async (req, res) => {
  const { date } = req.params;
  if (!isValidDate(date)) {
    return res.status(422).json({ error: 'Invalid date format (expected YYYY-MM-DD)' });
  }

  const filter = { appointment_date: dateToUtc(date) };

  if (req.user.role === 'doctor') {
    const docProfile = await Doctor.findOne({ user_id: req.user.sub }).lean();
    if (!docProfile) return res.json({ appointments: [] });
    filter.doctor_id = docProfile._id;
  } else if (req.query.doctor_id) {
    if (!isValidObjectId(String(req.query.doctor_id))) {
      return res.status(422).json({ error: 'Invalid doctor_id' });
    }
    filter.doctor_id = req.query.doctor_id;
  }

  const appts = await Appointment.find(filter)
    .sort({ queue_position: 1, appointment_number: 1 })
    .lean();

  const formatted = await Promise.all(appts.map(formatAppointment));
  res.json({ appointments: formatted });
};
