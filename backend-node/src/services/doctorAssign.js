import Doctor from '../models/Doctor.js';
import Queue from '../models/Queue.js';
import { dateToUtc } from '../utils/validators.js';

const KEYWORD_MAP = {
  heart: 'Cardiology',
  chest: 'Cardiology',
  cardiac: 'Cardiology',
  bp: 'Cardiology',
  pressure: 'Cardiology',
  skin: 'Dermatology',
  rash: 'Dermatology',
  acne: 'Dermatology',
  itch: 'Dermatology',
  bone: 'Orthopedics',
  joint: 'Orthopedics',
  fracture: 'Orthopedics',
  knee: 'Orthopedics',
  back: 'Orthopedics',
  brain: 'Neurology',
  headache: 'Neurology',
  migraine: 'Neurology',
  seizure: 'Neurology',
  nerve: 'Neurology',
  child: 'Pediatrics',
  baby: 'Pediatrics',
  infant: 'Pediatrics',
  pediatric: 'Pediatrics',
  eye: 'Ophthalmology',
  vision: 'Ophthalmology',
  teeth: 'Dentistry',
  tooth: 'Dentistry',
  dental: 'Dentistry',
  mental: 'Psychiatry',
  anxiety: 'Psychiatry',
  depress: 'Psychiatry',
  pregnancy: 'Gynecology',
  gynec: 'Gynecology',
  kidney: 'Nephrology',
  urine: 'Nephrology',
  sugar: 'Endocrinology',
  diabet: 'Endocrinology',
  thyroid: 'Endocrinology',
  ear: 'ENT',
  nose: 'ENT',
  throat: 'ENT',
};

export const detectSpecialization = (problem = '') => {
  const words = String(problem).toLowerCase().trim().split(/\s+/);

  for (const rawWord of words) {
    const word = rawWord.replace(/[^a-z]/g, '');
    if (!word) continue;
    if (KEYWORD_MAP[word]) return KEYWORD_MAP[word];

    for (const [keyword, spec] of Object.entries(KEYWORD_MAP)) {
      if (keyword.length >= 4 && word.startsWith(keyword)) {
        return spec;
      }
    }
  }

  return 'General Medicine';
};

export const slotMatchesDoctor = (availableSlots = [], requestedSlot = null) => {
  if (!requestedSlot || !availableSlots || availableSlots.length === 0) return true;
  const { start, end } = requestedSlot;
  if (!start || !end) return true;
  return availableSlots.some((s) => s.start <= start && s.end >= end);
};

export const findBestDoctor = async (specialization, dateStr, timeSlot = null) => {
  const dateObj = dateToUtc(dateStr);
  const query = { status: 'on_duty' };
  if (specialization !== null) {
    query.specialization = specialization;
  }

  const doctors = await Doctor.find(query).lean();
  let best = null;
  let bestLoad = Number.MAX_SAFE_INTEGER;
  let fallback = null;
  let fallbackLoad = Number.MAX_SAFE_INTEGER;

  for (const doc of doctors) {
    const queue = await Queue.findOne({ doctor_id: doc._id, date: dateObj }).lean();
    const load = queue ? Number(queue.total_active || 0) : 0;

    const candidate = {
      doctor_id: String(doc._id),
      name: doc.name,
      specialization: doc.specialization,
      department: doc.department || '',
      current_queue_length: load,
    };

    if (slotMatchesDoctor(doc.available_slots, timeSlot)) {
      if (load < bestLoad) {
        bestLoad = load;
        best = candidate;
      }
    } else if (load < fallbackLoad) {
      fallbackLoad = load;
      fallback = candidate;
    }
  }

  return best || fallback;
};

export const assignBestDoctor = async (problemDescription, dateStr, timeSlot = null) => {
  const specialization = detectSpecialization(problemDescription);
  let result = await findBestDoctor(specialization, dateStr, timeSlot);

  if (!result && specialization !== 'General Medicine') {
    result = await findBestDoctor('General Medicine', dateStr, timeSlot);
  }

  if (!result) {
    result = await findBestDoctor(null, dateStr, timeSlot);
  }

  return result;
};
