import mongoose from 'mongoose';

const queueItemSchema = new mongoose.Schema(
  {
    position: Number,
    appointment_number: Number,
    appointment_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Appointment',
      required: true,
    },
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
    problem_description: {
      type: String,
      default: '',
    },
    time_slot: {
      start: { type: String, default: '' },
      end: { type: String, default: '' },
    },
    booking_type: {
      type: String,
      default: 'online',
    },
    status: {
      type: String,
      enum: ['waiting', 'in_consultation', 'completed', 'skipped'],
      default: 'waiting',
    },
  },
  { _id: false }
);

const queueSchema = new mongoose.Schema(
  {
    doctor_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Doctor',
      required: true,
    },
    date: {
      type: Date,
      required: true,
    },
    current_position: {
      type: Number,
      default: 0,
    },
    total_active: {
      type: Number,
      default: 0,
    },
    queue_list: {
      type: [queueItemSchema],
      default: [],
    },
    last_updated: {
      type: Date,
      default: Date.now,
    },
  },
  {
    collection: 'queues',
  }
);

queueSchema.index({ doctor_id: 1, date: 1 }, { unique: true });

export default mongoose.model('Queue', queueSchema);
