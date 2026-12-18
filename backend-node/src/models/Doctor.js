import mongoose from 'mongoose';

const certificateSchema = new mongoose.Schema(
  {
    filename: String,
    original_name: String,
    mime_type: String,
    size: Number,
    uploaded_at: { type: Date, default: Date.now },
    verified: { type: Boolean, default: false },
    verified_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    verified_at: { type: Date, default: null },
  },
  { _id: false }
);

const slotSchema = new mongoose.Schema(
  {
    start: { type: String, required: true },
    end: { type: String, required: true },
  },
  { _id: false }
);

const doctorSchema = new mongoose.Schema(
  {
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    specialization: {
      type: String,
      required: true,
      trim: true,
    },
    department: {
      type: String,
      default: 'General',
      trim: true,
    },
    license_number: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['on_duty', 'off_duty', 'in_consultation'],
      default: 'off_duty',
    },
    available_slots: {
      type: [slotSchema],
      default: [{ start: '09:00', end: '17:00' }],
    },
    certificates: {
      type: [certificateSchema],
      default: [],
    },
  },
  {
    collection: 'doctors',
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  }
);

export default mongoose.model('Doctor', doctorSchema);
