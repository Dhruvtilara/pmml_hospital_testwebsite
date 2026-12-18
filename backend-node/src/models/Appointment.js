import mongoose from 'mongoose';

const appointmentSchema = new mongoose.Schema(
  {
    patient_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    patient_name: {
      type: String,
      default: 'Patient',
    },
    patient_phone: {
      type: String,
      default: '',
    },
    booked_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    doctor_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Doctor',
      required: true,
    },
    appointment_number: {
      type: Number,
      required: true,
    },
    queue_position: {
      type: Number,
      default: 0,
    },
    booking_type: {
      type: String,
      enum: ['online', 'walk_in'],
      default: 'online',
    },
    problem_description: {
      type: String,
      required: true,
    },
    appointment_date: {
      type: Date,
      required: true,
    },
    time_slot: {
      start: { type: String, default: '09:00' },
      end: { type: String, default: '09:30' },
    },
    status: {
      type: String,
      enum: [
        'pending',
        'confirmed',
        'in_queue',
        'in_consultation',
        'completed',
        'cancelled',
        'skipped',
        'rescheduled',
      ],
      default: 'pending',
    },
    confirmed_by_patient: {
      type: Boolean,
      default: false,
    },
    confirmation_deadline: {
      type: Date,
    },
    skip_reason: {
      type: String,
      default: null,
    },
    consultation_notes: {
      type: String,
      default: null,
    },
    prescription: {
      type: String,
      default: null,
    },
    notifications_sent: {
      type: [String],
      default: [],
    },
  },
  {
    collection: 'appointments',
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  }
);

appointmentSchema.index({ patient_id: 1 });
appointmentSchema.index({ doctor_id: 1, appointment_date: 1 });

export default mongoose.model('Appointment', appointmentSchema);
