import { Router } from 'express';
import { db, logAudit } from '../db.ts';
import { requireAuth, requireRole, AuthenticatedRequest } from '../auth.ts';
import { isMongoConnected } from '../mongodb.ts';
import { Consultation, Queue, Patient, Department, User, AuditLog } from '../models/index.ts';

export const consultationsRouter = Router();

// List consultations (Admin: all, Doctor: their department, Receptionist: all)
consultationsRouter.get('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  const hospitalId = req.user!.hospital_id;
  const { department_id, patient_id } = req.query;

  try {
    if (isMongoConnected()) {
      let filter: any = { hospital_id: hospitalId };

      if (req.user!.role === 'doctor') {
        const doctorDeptId = req.user!.department_id;
        filter.department_id = doctorDeptId;
      } else if (department_id) {
        filter.department_id = department_id;
      }

      if (patient_id) {
        filter.patient_id = patient_id;
      }

      const consults = await Consultation.find(filter).sort({ createdAt: -1 }).lean();

      const formatted = await Promise.all(
        consults.map(async (c) => {
          const patient = await Patient.findOne({ id: c.patient_id }).lean();
          const dept = await Department.findOne({ id: c.department_id }).lean();
          const doc = await User.findOne({ id: c.doctor_id }).lean();

          return {
            id: c.id,
            hospital_id: c.hospital_id,
            patient_id: c.patient_id,
            doctor_id: c.doctor_id,
            department_id: c.department_id,
            queue_id: c.queue_id,
            symptoms: c.symptoms,
            diagnosis: c.diagnosis,
            prescription: c.prescription,
            notes: c.notes || null,
            follow_up_date: c.follow_up_date || null,
            created_at: c.createdAt,
            patient_name: patient?.full_name || 'Patient',
            patient_code: patient?.patient_id || 'MED-0000',
            age: patient?.age || 0,
            gender: patient?.gender || 'Other',
            department_name: dept?.name || 'Department',
            department_code: dept?.code || 'DEP',
            doctor_name: doc?.full_name || 'Attending Physician',
          };
        })
      );

      return res.json({ consultations: formatted });
    }

    // Fallback if Mongo is disconnected
    let query = `
      SELECT c.*,
             p.patient_id as patient_code, p.full_name as patient_name, p.age, p.gender,
             d.name as department_name, d.code as department_code,
             u.full_name as doctor_name
      FROM consultations c
      JOIN patients p ON c.patient_id = p.id
      JOIN departments d ON c.department_id = d.id
      JOIN users u ON c.doctor_id = u.id
      WHERE c.hospital_id = ?
    `;

    const params: any[] = [hospitalId];

    if (req.user!.role === 'doctor') {
      const doctorDeptId = req.user!.department_id;
      query += ` AND c.department_id = ?`;
      params.push(doctorDeptId);
    } else if (department_id) {
      query += ` AND c.department_id = ?`;
      params.push(department_id);
    }

    if (patient_id) {
      query += ` AND (c.patient_id = ? OR p.patient_id = ?)`;
      params.push(patient_id, patient_id);
    }

    query += ` ORDER BY c.created_at DESC`;

    const consultations = db.prepare(query).all(...params);
    return res.json({ consultations });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to query consultations: ' + err.message });
  }
});

// Create Consultation (Doctor completes consultation)
consultationsRouter.post('/', requireAuth, requireRole(['doctor']), async (req: AuthenticatedRequest, res) => {
  const hospitalId = req.user!.hospital_id;
  const doctorId = req.user!.id;
  const doctorDeptId = req.user!.department_id;

  if (!doctorDeptId) {
    return res.status(403).json({ error: 'Doctor account has no assigned department.' });
  }

  const {
    queue_id,
    patient_id,
    symptoms,
    diagnosis,
    prescription,
    notes,
    follow_up_date,
  } = req.body;

  if (!queue_id || !patient_id) {
    return res.status(400).json({ error: 'Queue ID and Patient ID are required.' });
  }
  if (!symptoms || !symptoms.trim()) {
    return res.status(400).json({ error: 'Clinical symptoms description is required.' });
  }
  if (!diagnosis || !diagnosis.trim()) {
    return res.status(400).json({ error: 'Doctor diagnosis is required.' });
  }
  if (!prescription || !prescription.trim()) {
    return res.status(400).json({ error: 'Prescription/treatment plan is required.' });
  }

  try {
    let queue: any = null;

    if (isMongoConnected()) {
      queue = await Queue.findOne({ id: queue_id, hospital_id: hospitalId }).lean();
      if (!queue) {
        return res.status(404).json({ error: 'Queue record not found.' });
      }

      if (queue.department_id !== doctorDeptId) {
        return res.status(403).json({ error: 'Doctors can only consult on patients queued in their assigned department.' });
      }

      const consultationId = 'con_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36);

      // 1. Insert consultation in MongoDB
      await Consultation.create({
        id: consultationId,
        hospital_id: hospitalId,
        patient_id: queue.patient_id,
        doctor_id: doctorId,
        department_id: doctorDeptId,
        queue_id: queue.id,
        symptoms: symptoms.trim(),
        diagnosis: diagnosis.trim(),
        prescription: prescription.trim(),
        notes: notes ? notes.trim() : null,
        follow_up_date: follow_up_date ? follow_up_date.trim() : null,
      });

      // 2. Mark queue status as COMPLETED in MongoDB
      await Queue.updateOne(
        { id: queue.id, hospital_id: hospitalId },
        { status: 'COMPLETED' }
      );

      const patient = await Patient.findOne({ id: queue.patient_id }).lean();

      // 3. Log audit in MongoDB
      await AuditLog.create({
        id: 'aud_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
        hospital_id: hospitalId,
        user_id: doctorId,
        user_name: req.user!.full_name,
        action: 'COMPLETE_CONSULTATION',
        entity_type: 'CONSULTATION',
        entity_id: consultationId,
        details: `Completed consultation for patient ${patient?.patient_id || 'PAT'} (${patient?.full_name || 'Patient'}) in queue #${queue.queue_number} via MongoDB Atlas`,
      }).catch(() => {});

      try {
        db.prepare(`
          INSERT INTO consultations (id, hospital_id, patient_id, doctor_id, department_id, queue_id, symptoms, diagnosis, prescription, notes, follow_up_date)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          consultationId,
          hospitalId,
          queue.patient_id,
          doctorId,
          doctorDeptId,
          queue.id,
          symptoms.trim(),
          diagnosis.trim(),
          prescription.trim(),
          notes ? notes.trim() : null,
          follow_up_date ? follow_up_date.trim() : null
        );

        db.prepare('UPDATE queues SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run('COMPLETED', queue.id);
      } catch {}

      logAudit(
        hospitalId,
        doctorId,
        req.user!.full_name,
        'COMPLETE_CONSULTATION',
        'CONSULTATION',
        consultationId,
        `Completed consultation for patient ${patient?.patient_id || 'PAT'} in queue #${queue.queue_number}`
      );

      return res.status(201).json({
        message: 'Consultation completed and saved successfully in MongoDB Atlas.',
        consultation_id: consultationId,
      });
    }

    // Fallback if Mongo is disconnected
    queue = db.prepare(`
      SELECT q.*, p.patient_id as patient_code, p.full_name as patient_name
      FROM queues q
      JOIN patients p ON q.patient_id = p.id
      WHERE q.id = ? AND q.hospital_id = ?
    `).get(queue_id, hospitalId) as any;

    if (!queue) {
      return res.status(404).json({ error: 'Queue record not found.' });
    }

    if (queue.department_id !== doctorDeptId) {
      return res.status(403).json({ error: 'Doctors can only consult on patients queued in their assigned department.' });
    }

    const consultationId = 'con_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36);

    db.prepare(`
      INSERT INTO consultations (id, hospital_id, patient_id, doctor_id, department_id, queue_id, symptoms, diagnosis, prescription, notes, follow_up_date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      consultationId,
      hospitalId,
      queue.patient_id,
      doctorId,
      doctorDeptId,
      queue.id,
      symptoms.trim(),
      diagnosis.trim(),
      prescription.trim(),
      notes ? notes.trim() : null,
      follow_up_date ? follow_up_date.trim() : null
    );

    db.prepare('UPDATE queues SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run('COMPLETED', queue.id);

    logAudit(
      hospitalId,
      doctorId,
      req.user!.full_name,
      'COMPLETE_CONSULTATION',
      'CONSULTATION',
      consultationId,
      `Completed consultation for patient ${queue.patient_code} (${queue.patient_name}) in queue #${queue.queue_number}`
    );

    return res.status(201).json({
      message: 'Consultation completed and saved successfully.',
      consultation_id: consultationId,
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to complete consultation: ' + err.message });
  }
});
