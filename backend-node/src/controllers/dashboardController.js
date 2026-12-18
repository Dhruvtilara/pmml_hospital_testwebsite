import Appointment from '../models/Appointment.js';
import Doctor from '../models/Doctor.js';
import Queue from '../models/Queue.js';
import { dateToUtc, isValidDate, todayUtcStr } from '../utils/validators.js';

export const getDashboard = async (req, res) => {
  const today = String(req.query.date || todayUtcStr()).trim();
  if (!isValidDate(today)) {
    return res.status(422).json({ error: 'Invalid date format' });
  }
  const dateObj = dateToUtc(today);

  const [
    totalToday,
    onlineCount,
    walkinCount,
    completedToday,
    waitingToday,
    totalDoctors,
    onDutyDoctors,
    inConsultDoctors,
    offDutyDoctors,
    doctorsList,
  ] = await Promise.all([
    Appointment.countDocuments({ appointment_date: dateObj }),
    Appointment.countDocuments({ appointment_date: dateObj, booking_type: 'online' }),
    Appointment.countDocuments({ appointment_date: dateObj, booking_type: 'walk_in' }),
    Appointment.countDocuments({ appointment_date: dateObj, status: 'completed' }),
    Appointment.countDocuments({
      appointment_date: dateObj,
      status: { $in: ['pending', 'confirmed', 'in_queue'] },
    }),
    Doctor.countDocuments({}),
    Doctor.countDocuments({ status: 'on_duty' }),
    Doctor.countDocuments({ status: 'in_consultation' }),
    Doctor.countDocuments({ status: 'off_duty' }),
    Doctor.find({}).lean(),
  ]);

  const deptMap = {};
  const alerts = [];

  for (const doc of doctorsList) {
    const dept = doc.department || 'General';
    const queue = await Queue.findOne({ doctor_id: doc._id, date: dateObj }).lean();
    const load = queue ? Number(queue.total_active || 0) : 0;

    deptMap[dept] = (deptMap[dept] || 0) + load;

    if (load > 15) {
      alerts.push({
        type: 'long_queue',
        doctor_id: String(doc._id),
        message: `${doc.name || 'Doctor'} queue > 15 patients`,
      });
    }
  }

  const departments = Object.entries(deptMap).map(([name, queue_load]) => ({
    name,
    queue_load,
  }));

  res.json({
    date: today,
    total_patients_today: totalToday,
    online_bookings: onlineCount,
    walkin_bookings: walkinCount,
    completed_today: completedToday,
    waiting_today: waitingToday,
    doctors: {
      total: totalDoctors,
      on_duty: onDutyDoctors,
      in_consultation: inConsultDoctors,
      off_duty: offDutyDoctors,
    },
    departments,
    alerts,
  });
};
