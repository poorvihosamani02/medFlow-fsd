import { Router } from 'express';
import { db, logAudit } from '../db.ts';
import { requireAuth, AuthenticatedRequest } from '../auth.ts';
import { isMongoConnected } from '../mongodb.ts';
import { Triage, Patient, Queue, Department, AuditLog } from '../models/index.ts';

export const triageRouter = Router();

// Get triage records
triageRouter.get('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  const hospitalId = req.user!.hospital_id;
  const { patient_id, triage_level } = req.query;

  try {
    if (isMongoConnected()) {
      let filter: any = { hospital_id: hospitalId };

      if (patient_id) {
        filter.patient_id = patient_id;
      }

      if (triage_level) {
        filter.triage_level = triage_level;
      }

      const records = await Triage.find(filter).sort({ createdAt: -1 }).lean();

      const formatted = await Promise.all(
        records.map(async (t) => {
          const patient = await Patient.findOne({ id: t.patient_id }).lean();
          let queueNum = null;
          let queueStatus = null;
          let deptName = null;
          let deptCode = null;

          if (t.queue_id) {
            const q = await Queue.findOne({ id: t.queue_id }).lean();
            if (q) {
              queueNum = q.queue_number;
              queueStatus = q.status;
              const d = await Department.findOne({ id: q.department_id }).lean();
              deptName = d?.name || null;
              deptCode = d?.code || null;
            }
          }

          return {
            id: t.id,
            hospital_id: t.hospital_id,
            patient_id: t.patient_id,
            queue_id: t.queue_id || null,
            triage_level: t.triage_level,
            symptoms: t.symptoms,
            systolic_bp: t.systolic_bp || null,
            diastolic_bp: t.diastolic_bp || null,
            heart_rate: t.heart_rate || null,
            temperature: t.temperature || null,
            oxygen_saturation: t.oxygen_saturation || null,
            notes: t.notes || null,
            created_by: t.created_by,
            created_at: t.createdAt,
            patient_name: patient?.full_name || 'Patient',
            patient_code: patient?.patient_id || 'MED-0000',
            age: patient?.age || 0,
            gender: patient?.gender || 'Other',
            queue_number: queueNum,
            queue_status: queueStatus,
            department_name: deptName,
            department_code: deptCode,
          };
        })
      );

      return res.json({ triageRecords: formatted });
    }

    // Fallback if Mongo is disconnected
    let query = `
      SELECT t.*,
             p.full_name as patient_name, p.patient_id as patient_code, p.age, p.gender,
             q.queue_number, q.status as queue_status,
             d.name as department_name, d.code as department_code
      FROM triage t
      JOIN patients p ON t.patient_id = p.id
      LEFT JOIN queues q ON t.queue_id = q.id
      LEFT JOIN departments d ON q.department_id = d.id
      WHERE t.hospital_id = ?
    `;

    const params: any[] = [hospitalId];

    if (patient_id) {
      query += ` AND (t.patient_id = ? OR p.patient_id = ?)`;
      params.push(patient_id, patient_id);
    }

    if (triage_level) {
      query += ` AND t.triage_level = ?`;
      params.push(triage_level);
    }

    query += ` ORDER BY t.created_at DESC`;

    const records = db.prepare(query).all(...params);
    return res.json({ triageRecords: records });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to query triage records: ' + err.message });
  }
});

// Create Triage Record
triageRouter.post('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  const hospitalId = req.user!.hospital_id;
  const {
    patient_id,
    queue_id,
    triage_level,
    symptoms,
    systolic_bp,
    diastolic_bp,
    heart_rate,
    temperature,
    oxygen_saturation,
    notes,
  } = req.body;

  if (!patient_id) {
    return res.status(400).json({ error: 'Patient ID is required.' });
  }
  if (!symptoms || !symptoms.trim()) {
    return res.status(400).json({ error: 'Patient presented symptoms are required.' });
  }
  if (!['Critical', 'High', 'Moderate', 'Low'].includes(triage_level)) {
    return res.status(400).json({ error: 'Triage level must be one of: Critical, High, Moderate, Low.' });
  }

  try {
    let patient: any = null;

    if (isMongoConnected()) {
      patient = await Patient.findOne({
        hospital_id: hospitalId,
        $or: [{ id: patient_id }, { patient_id: patient_id }],
      }).lean();

      if (!patient) {
        return res.status(404).json({ error: 'Patient not found.' });
      }

      const triageId = 'tri_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36);

      await Triage.create({
        id: triageId,
        hospital_id: hospitalId,
        patient_id: patient.id,
        queue_id: queue_id || null,
        triage_level,
        symptoms: symptoms.trim(),
        systolic_bp: systolic_bp ? parseInt(systolic_bp, 10) : null,
        diastolic_bp: diastolic_bp ? parseInt(diastolic_bp, 10) : null,
        heart_rate: heart_rate ? parseInt(heart_rate, 10) : null,
        temperature: temperature ? parseFloat(temperature) : null,
        oxygen_saturation: oxygen_saturation ? parseInt(oxygen_saturation, 10) : null,
        notes: notes ? notes.trim() : null,
        created_by: req.user!.full_name,
      });

      await AuditLog.create({
        id: 'aud_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
        hospital_id: hospitalId,
        user_id: req.user!.id,
        user_name: req.user!.full_name,
        action: 'CREATE_TRIAGE',
        entity_type: 'TRIAGE',
        entity_id: triageId,
        details: `Triage record recorded for patient ${patient.patient_id} (${patient.full_name}): ${triage_level} level in MongoDB Atlas`,
      }).catch(() => {});

      try {
        db.prepare(`
          INSERT INTO triage (id, hospital_id, patient_id, queue_id, triage_level, symptoms, systolic_bp, diastolic_bp, heart_rate, temperature, oxygen_saturation, notes, created_by)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          triageId,
          hospitalId,
          patient.id,
          queue_id || null,
          triage_level,
          symptoms.trim(),
          systolic_bp ? parseInt(systolic_bp, 10) : null,
          diastolic_bp ? parseInt(diastolic_bp, 10) : null,
          heart_rate ? parseInt(heart_rate, 10) : null,
          temperature ? parseFloat(temperature) : null,
          oxygen_saturation ? parseInt(oxygen_saturation, 10) : null,
          notes ? notes.trim() : null,
          req.user!.full_name
        );
      } catch {}

      return res.status(201).json({
        message: 'Triage assessment logged successfully in MongoDB Atlas.',
        triage_id: triageId,
        patient_id: patient.patient_id,
      });
    }

    patient = db.prepare('SELECT * FROM patients WHERE (id = ? OR patient_id = ?) AND hospital_id = ?').get(patient_id, patient_id, hospitalId) as any;
    if (!patient) {
      return res.status(404).json({ error: 'Patient not found.' });
    }

    const triageId = 'tri_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36);

    db.prepare(`
      INSERT INTO triage (id, hospital_id, patient_id, queue_id, triage_level, symptoms, systolic_bp, diastolic_bp, heart_rate, temperature, oxygen_saturation, notes, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      triageId,
      hospitalId,
      patient.id,
      queue_id || null,
      triage_level,
      symptoms.trim(),
      systolic_bp ? parseInt(systolic_bp, 10) : null,
      diastolic_bp ? parseInt(diastolic_bp, 10) : null,
      heart_rate ? parseInt(heart_rate, 10) : null,
      temperature ? parseFloat(temperature) : null,
      oxygen_saturation ? parseInt(oxygen_saturation, 10) : null,
      notes ? notes.trim() : null,
      req.user!.full_name
    );

    logAudit(
      hospitalId,
      req.user!.id,
      req.user!.full_name,
      'CREATE_TRIAGE',
      'TRIAGE',
      triageId,
      `Triage record recorded for patient ${patient.patient_id} (${patient.full_name}): ${triage_level} level`
    );

    return res.status(201).json({
      message: 'Triage assessment logged successfully.',
      triage_id: triageId,
      patient_id: patient.patient_id,
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to record triage: ' + err.message });
  }
});
