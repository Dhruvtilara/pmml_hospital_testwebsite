import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import Doctor from '../src/models/Doctor.js';
import Queue from '../src/models/Queue.js';
import {
  assignBestDoctor,
  detectSpecialization,
  slotMatchesDoctor,
} from '../src/services/doctorAssign.js';

const origDoctorFind = Doctor.find;
const origQueueFindOne = Queue.findOne;

const makeChain = (val) => {
  const q = {
    lean: async () => val,
    then: (resolve, reject) => Promise.resolve(val).then(resolve, reject),
  };
  return q;
};

describe('DoctorAssign Service', () => {
  afterEach(() => {
    Doctor.find = origDoctorFind;
    Queue.findOne = origQueueFindOne;
  });

  it('detects specialization from exact and plural/prefix keywords with fallback', () => {
    assert.equal(detectSpecialization('severe chest pain'), 'Cardiology');
    assert.equal(detectSpecialization('chronic headaches and migraine'), 'Neurology');
    assert.equal(detectSpecialization('skin rashes on arm'), 'Dermatology');
    assert.equal(detectSpecialization('general checkup fever'), 'General Medicine');
  });

  it('checks doctor available_slots boundaries', () => {
    const slots = [{ start: '09:00', end: '13:00' }];
    assert.equal(slotMatchesDoctor(slots, { start: '10:00', end: '10:30' }), true);
    assert.equal(slotMatchesDoctor(slots, { start: '14:00', end: '14:30' }), false);
  });

  it('assigns shortest-queue on-duty specialist matching requested slot', async () => {
    const doc1Id = new mongoose.Types.ObjectId();
    const doc2Id = new mongoose.Types.ObjectId();

    Doctor.find = (query) => {
      if (query.specialization === 'Cardiology') {
        return makeChain([
          {
            _id: doc1Id,
            name: 'Dr. Busy',
            specialization: 'Cardiology',
            department: 'Cardiology',
            status: 'on_duty',
            available_slots: [{ start: '09:00', end: '17:00' }],
          },
          {
            _id: doc2Id,
            name: 'Dr. Free',
            specialization: 'Cardiology',
            department: 'Cardiology',
            status: 'on_duty',
            available_slots: [{ start: '09:00', end: '17:00' }],
          },
        ]);
      }
      return makeChain([]);
    };

    Queue.findOne = ({ doctor_id }) => {
      if (String(doctor_id) === String(doc1Id)) return makeChain({ total_active: 5 });
      if (String(doctor_id) === String(doc2Id)) return makeChain({ total_active: 1 });
      return makeChain(null);
    };

    const assigned = await assignBestDoctor('chest pain', '2026-12-20', {
      start: '10:00',
      end: '10:30',
    });

    assert.equal(assigned.doctor_id, String(doc2Id));
    assert.equal(assigned.name, 'Dr. Free');
    assert.equal(assigned.current_queue_length, 1);
  });
});
