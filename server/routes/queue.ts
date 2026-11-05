import { Router } from 'express';
import { db, logAudit } from '../db.ts';
import { requireAuth, AuthenticatedRequest } from '../auth.ts';
import { generateNextQueueNumber } from './patients.ts';
import { getQueueRecommendation } from '../gemini.ts';
import { isMongoConnected } from '../mongodb.ts';
import { Queue, Patient, Department, Triage, AuditLog } from '../models/index.ts';

export const queueRouter = Router();

// Get active or filtered queue entries
queueRouter.get('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  const hospitalId = req.user!.hospital_id;
  const { department_id, status } = req.query;

  try {
    if (isMongoConnected()) {
      let filter: any = { hospital_id: hospitalId };

      if (req.user!.role === 'doctor') {
        const doctorDeptId = req.user!.department_id;
        if (!doctorDeptId) {
          return res.status(403).json({ error: 'Doctor account has no assigned department.' });
        }
        filter.department_id = doctorDeptId;
      } else if (department_id) {
        filter.department_id = department_id;
      }

      if (status) {
        filter.status = status;
      } else {
        filter.status = { $in: ['WAITING', 'IN_CONSULTATION'] };
      }

      const queues = await Queue.find(filter).sort({ createdAt: 1 }).lean();

      const formatted = await Promise.all(
        queues.map(async (q) => {
          const patient = await Patient.findOne({ id: q.patient_id }).lean();
          const dept = await Department.findOne({ id: q.department_id }).lean();
          let prevDeptName = null;
          if (q.previous_queue_id) {
            const prevQ = await Queue.findOne({ id: q.previous_queue_id }).lean();
            if (prevQ) {
              const pd = await Department.findOne({ id: prevQ.department_id }).lean();
              prevDeptName = pd?.name || null;
            }
          }

          const triage = await Triage.findOne({
            hospital_id: hospitalId,
            $or: [{ queue_id: q.id }, { patient_id: q.patient_id }],
          }).sort({ createdAt: -1 }).lean();

          return {
            id: q.id,
            hospital_id: q.hospital_id,
            patient_id: q.patient_id,
            department_id: q.department_id,
            queue_number: q.queue_number,
            status: q.status,
            previous_queue_id: q.previous_queue_id || null,
            transfer_reason: q.transfer_reason || null,
            created_at: q.createdAt,
            patient_name: patient?.full_name || 'Patient',
            patient_code: patient?.patient_id || 'MED-0000',
            age: patient?.age || 0,
            gender: patient?.gender || 'Other',
            phone: patient?.phone || 'N/A',
            department_name: dept?.name || 'Department',
            department_code: dept?.code || 'DEP',
            previous_department_name: prevDeptName,
            triage_level: triage?.triage_level || 'Moderate',
            symptoms: triage?.symptoms || null,
            systolic_bp: triage?.systolic_bp || null,
            diastolic_bp: triage?.diastolic_bp || null,
            heart_rate: triage?.heart_rate || null,
            temperature: triage?.temperature || null,
            oxygen_saturation: triage?.oxygen_saturation || null,
          };
        })
      );

      // Sort with priority: In Consultation first, then Critical, High, Moderate, Low
      const tierRank: Record<string, number> = { Critical: 1, High: 2, Moderate: 3, Low: 4 };
      formatted.sort((a, b) => {
        if (a.status === 'IN_CONSULTATION' && b.status !== 'IN_CONSULTATION') return -1;
        if (b.status === 'IN_CONSULTATION' && a.status !== 'IN_CONSULTATION') return 1;

        const rankA = tierRank[a.triage_level || ''] || 5;
        const rankB = tierRank[b.triage_level || ''] || 5;
        if (rankA !== rankB) return rankA - rankB;

        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      });

      return res.json({ queues: formatted });
    }

    // Fallback if Mongo is disconnected
    let query = `
      SELECT q.*,
             p.full_name as patient_name, p.patient_id as patient_code, p.age, p.gender, p.phone,
             d.name as department_name, d.code as department_code,
             t.triage_level, t.symptoms, t.systolic_bp, t.diastolic_bp, t.heart_rate, t.temperature, t.oxygen_saturation,
             prev_d.name as previous_department_name
      FROM queues q
      JOIN patients p ON q.patient_id = p.id
      JOIN departments d ON q.department_id = d.id
      LEFT JOIN (
        SELECT patient_id, queue_id, triage_level, symptoms, systolic_bp, diastolic_bp, heart_rate, temperature, oxygen_saturation,
               ROW_NUMBER() OVER (PARTITION BY patient_id ORDER BY created_at DESC) as rn
        FROM triage
      ) t ON t.patient_id = p.id AND (t.queue_id = q.id OR t.rn = 1)
      LEFT JOIN queues prev_q ON q.previous_queue_id = prev_q.id
      LEFT JOIN departments prev_d ON prev_q.department_id = prev_d.id
      WHERE q.hospital_id = ?
    `;

    const params: any[] = [hospitalId];

    if (req.user!.role === 'doctor') {
      const doctorDeptId = req.user!.department_id;
      if (!doctorDeptId) {
        return res.status(403).json({ error: 'Doctor account has no assigned department.' });
      }
      query += ` AND q.department_id = ?`;
      params.push(doctorDeptId);
    } else if (department_id) {
      query += ` AND q.department_id = ?`;
      params.push(department_id);
    }

    if (status) {
      query += ` AND q.status = ?`;
      params.push(status);
    } else {
      query += ` AND q.status IN ('WAITING', 'IN_CONSULTATION')`;
    }

    query += `
      ORDER BY
        CASE q.status
          WHEN 'IN_CONSULTATION' THEN 1
          WHEN 'WAITING' THEN 2
          ELSE 3
        END ASC,
        CASE t.triage_level
          WHEN 'Critical' THEN 1
          WHEN 'High' THEN 2
          WHEN 'Moderate' THEN 3
          WHEN 'Low' THEN 4
          ELSE 5
        END ASC,
        q.created_at ASC
    `;

    const queues = db.prepare(query).all(...params);
    return res.json({ queues });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to query queues: ' + err.message });
  }
});

// Add patient to queue (from existing registered patient)
queueRouter.post('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  const hospitalId = req.user!.hospital_id;
  const { patient_id, department_id } = req.body;

  if (!patient_id || !department_id) {
    return res.status(400).json({ error: 'Patient ID and Department ID are required.' });
  }

  try {
    let patient: any = null;
    let dept: any = null;
    let currentOccupancy = 0;

    if (isMongoConnected()) {
      patient = await Patient.findOne({
        hospital_id: hospitalId,
        $or: [{ id: patient_id }, { patient_id: patient_id }],
      }).lean();

      if (!patient) {
        return res.status(404).json({ error: 'Patient not found in this hospital.' });
      }

      dept = await Department.findOne({ id: department_id, hospital_id: hospitalId }).lean();
      if (!dept) {
        return res.status(404).json({ error: 'Department not found.' });
      }

      // Check: Prevent duplicate active queues
      const existingActive = await Queue.findOne({
        hospital_id: hospitalId,
        patient_id: patient.id,
        status: { $in: ['WAITING', 'IN_CONSULTATION'] },
      }).lean();

      if (existingActive) {
        const activeDept = await Department.findOne({ id: existingActive.department_id }).lean();
        return res.status(409).json({
          error: 'DUPLICATE_ACTIVE_QUEUE',
          message: `Patient is already queued in ${activeDept?.name || 'Department'} with ticket #${existingActive.queue_number} (${existingActive.status}).`,
          active_queue: existingActive,
        });
      }

      // Check capacity
      currentOccupancy = await Queue.countDocuments({
        hospital_id: hospitalId,
        department_id: dept.id,
        status: { $in: ['WAITING', 'IN_CONSULTATION'] },
      });

      if (currentOccupancy >= dept.capacity) {
        return res.status(409).json({
          error: 'DEPARTMENT_FULL',
          message: `Department ${dept.name} is at maximum capacity (${currentOccupancy}/${dept.capacity}).`,
          department: {
            id: dept.id,
            name: dept.name,
            code: dept.code,
            capacity: dept.capacity,
            current_occupancy: currentOccupancy,
          },
        });
      }

      const queueNumber = await generateNextQueueNumber(hospitalId, dept.id, dept.code);
      const queueId = 'q_' + Math.random().toString(36).substring(2, 9);

      await Queue.create({
        id: queueId,
        hospital_id: hospitalId,
        patient_id: patient.id,
        department_id: dept.id,
        queue_number: queueNumber,
        status: 'WAITING',
      });

      await AuditLog.create({
        id: 'aud_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
        hospital_id: hospitalId,
        user_id: req.user!.id,
        user_name: req.user!.full_name,
        action: 'QUEUE_ADD',
        entity_type: 'QUEUE',
        entity_id: queueId,
        details: `Added patient ${patient.patient_id} (${patient.full_name}) to ${dept.name} queue (#${queueNumber}) in MongoDB Atlas`,
      }).catch(() => {});

      try {
        db.prepare(`
          INSERT INTO queues (id, hospital_id, patient_id, department_id, queue_number, status)
          VALUES (?, ?, ?, ?, ?, 'WAITING')
        `).run(queueId, hospitalId, patient.id, dept.id, queueNumber);
      } catch {}

      logAudit(
        hospitalId,
        req.user!.id,
        req.user!.full_name,
        'QUEUE_ADD',
        'QUEUE',
        queueId,
        `Added patient ${patient.patient_id} (${patient.full_name}) to ${dept.name} queue (#${queueNumber})`
      );

      return res.status(201).json({
        message: 'Added to queue successfully in MongoDB Atlas.',
        queue_id: queueId,
        queue_number: queueNumber,
        department_name: dept.name,
      });
    }

    // Fallback if Mongo is disconnected
    patient = db.prepare('SELECT * FROM patients WHERE (id = ? OR patient_id = ?) AND hospital_id = ?').get(patient_id, patient_id, hospitalId) as any;
    if (!patient) {
      return res.status(404).json({ error: 'Patient not found in this hospital.' });
    }

    dept = db.prepare('SELECT * FROM departments WHERE id = ? AND hospital_id = ?').get(department_id, hospitalId) as any;
    if (!dept) {
      return res.status(404).json({ error: 'Department not found.' });
    }

    const existingActive = db.prepare(`
      SELECT q.*, d.name as department_name
      FROM queues q
      JOIN departments d ON q.department_id = d.id
      WHERE q.patient_id = ? AND q.status IN ('WAITING', 'IN_CONSULTATION')
    `).get(patient.id) as any;

    if (existingActive) {
      return res.status(409).json({
        error: 'DUPLICATE_ACTIVE_QUEUE',
        message: `Patient is already queued in ${existingActive.department_name} with ticket #${existingActive.queue_number} (${existingActive.status}).`,
        active_queue: existingActive,
      });
    }

    const activeCountRow = db.prepare(`
      SELECT COUNT(*) as count
      FROM queues
      WHERE department_id = ? AND status IN ('WAITING', 'IN_CONSULTATION')
    `).get(dept.id) as { count: number };

    if (activeCountRow.count >= dept.capacity) {
      return res.status(409).json({
        error: 'DEPARTMENT_FULL',
        message: `Department ${dept.name} is at maximum capacity (${activeCountRow.count}/${dept.capacity}).`,
        department: {
          id: dept.id,
          name: dept.name,
          code: dept.code,
          capacity: dept.capacity,
          current_occupancy: activeCountRow.count,
        },
      });
    }

    const queueNumber = await generateNextQueueNumber(hospitalId, dept.id, dept.code);
    const queueId = 'q_' + Math.random().toString(36).substring(2, 9);

    db.prepare(`
      INSERT INTO queues (id, hospital_id, patient_id, department_id, queue_number, status)
      VALUES (?, ?, ?, ?, ?, 'WAITING')
    `).run(queueId, hospitalId, patient.id, dept.id, queueNumber);

    logAudit(
      hospitalId,
      req.user!.id,
      req.user!.full_name,
      'QUEUE_ADD',
      'QUEUE',
      queueId,
      `Added patient ${patient.patient_id} (${patient.full_name}) to ${dept.name} queue (#${queueNumber})`
    );

    return res.status(201).json({
      message: 'Added to queue successfully.',
      queue_id: queueId,
      queue_number: queueNumber,
      department_name: dept.name,
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to add to queue: ' + err.message });
  }
});

// Transfer Patient Between Departments
queueRouter.post('/transfer', requireAuth, async (req: AuthenticatedRequest, res) => {
  const hospitalId = req.user!.hospital_id;
  const { queue_id, target_department_id, transfer_reason } = req.body;

  if (!queue_id || !target_department_id) {
    return res.status(400).json({ error: 'Current queue ID and target department ID are required.' });
  }

  try {
    let currentQueue: any = null;
    let targetDept: any = null;
    let targetActiveCount = 0;

    if (isMongoConnected()) {
      currentQueue = await Queue.findOne({ id: queue_id, hospital_id: hospitalId }).lean();
      if (!currentQueue) {
        return res.status(404).json({ error: 'Queue entry not found.' });
      }

      if (currentQueue.status === 'COMPLETED' || currentQueue.status === 'TRANSFERRED') {
        return res.status(400).json({ error: `Cannot transfer a queue entry with status ${currentQueue.status}.` });
      }

      if (currentQueue.department_id === target_department_id) {
        return res.status(400).json({ error: 'Target department must be different from current department.' });
      }

      targetDept = await Department.findOne({ id: target_department_id, hospital_id: hospitalId }).lean();
      if (!targetDept) {
        return res.status(404).json({ error: 'Target department not found.' });
      }

      // Block transfer to full departments
      targetActiveCount = await Queue.countDocuments({
        hospital_id: hospitalId,
        department_id: targetDept.id,
        status: { $in: ['WAITING', 'IN_CONSULTATION'] },
      });

      if (targetActiveCount >= targetDept.capacity) {
        return res.status(409).json({
          error: 'TARGET_DEPARTMENT_FULL',
          message: `Cannot transfer: Target department ${targetDept.name} is at maximum capacity (${targetActiveCount}/${targetDept.capacity}).`,
          department: targetDept,
        });
      }

      const newQueueNumber = await generateNextQueueNumber(hospitalId, targetDept.id, targetDept.code);
      const newQueueId = 'q_' + Math.random().toString(36).substring(2, 9);
      const reason = transfer_reason || 'Inter-departmental clinical referral';

      // 1. Mark previous as TRANSFERRED (preserves history)
      await Queue.updateOne(
        { id: currentQueue.id, hospital_id: hospitalId },
        { status: 'TRANSFERRED', transfer_reason: reason }
      );

      // 2. Create new queue entry in target department
      await Queue.create({
        id: newQueueId,
        hospital_id: hospitalId,
        patient_id: currentQueue.patient_id,
        department_id: targetDept.id,
        queue_number: newQueueNumber,
        status: 'WAITING',
        previous_queue_id: currentQueue.id,
        transfer_reason: reason,
      });

      const patient = await Patient.findOne({ id: currentQueue.patient_id }).lean();
      const sourceDept = await Department.findOne({ id: currentQueue.department_id }).lean();

      await AuditLog.create({
        id: 'aud_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
        hospital_id: hospitalId,
        user_id: req.user!.id,
        user_name: req.user!.full_name,
        action: 'TRANSFER_PATIENT',
        entity_type: 'QUEUE',
        entity_id: newQueueId,
        details: `Transferred patient ${patient?.patient_id || 'PAT'} from ${sourceDept?.name || 'Department'} (#${currentQueue.queue_number}) to ${targetDept.name} (#${newQueueNumber}) in MongoDB Atlas. Reason: ${reason}`,
      }).catch(() => {});

      try {
        db.prepare(`
          UPDATE queues SET status = 'TRANSFERRED', transfer_reason = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
        `).run(reason, currentQueue.id);

        db.prepare(`
          INSERT INTO queues (id, hospital_id, patient_id, department_id, queue_number, status, previous_queue_id, transfer_reason)
          VALUES (?, ?, ?, ?, ?, 'WAITING', ?, ?)
        `).run(newQueueId, hospitalId, currentQueue.patient_id, targetDept.id, newQueueNumber, currentQueue.id, reason);
      } catch {}

      return res.json({
        message: `Patient transferred to ${targetDept.name} with queue ticket #${newQueueNumber} in MongoDB Atlas.`,
        new_queue_id: newQueueId,
        new_queue_number: newQueueNumber,
        previous_queue_id: currentQueue.id,
      });
    }

    // Fallback if Mongo is disconnected
    currentQueue = db.prepare(`
      SELECT q.*, p.patient_id as patient_code, p.full_name as patient_name, d.name as source_dept_name
      FROM queues q
      JOIN patients p ON q.patient_id = p.id
      JOIN departments d ON q.department_id = d.id
      WHERE q.id = ? AND q.hospital_id = ?
    `).get(queue_id, hospitalId) as any;

    if (!currentQueue) {
      return res.status(404).json({ error: 'Queue entry not found.' });
    }

    if (currentQueue.status === 'COMPLETED' || currentQueue.status === 'TRANSFERRED') {
      return res.status(400).json({ error: `Cannot transfer a queue entry with status ${currentQueue.status}.` });
    }

    if (currentQueue.department_id === target_department_id) {
      return res.status(400).json({ error: 'Target department must be different from current department.' });
    }

    targetDept = db.prepare('SELECT * FROM departments WHERE id = ? AND hospital_id = ?').get(target_department_id, hospitalId) as any;
    if (!targetDept) {
      return res.status(404).json({ error: 'Target department not found.' });
    }

    const targetActive = db.prepare(`
      SELECT COUNT(*) as count
      FROM queues
      WHERE department_id = ? AND status IN ('WAITING', 'IN_CONSULTATION')
    `).get(targetDept.id) as { count: number };

    if (targetActive.count >= targetDept.capacity) {
      return res.status(409).json({
        error: 'TARGET_DEPARTMENT_FULL',
        message: `Cannot transfer: Target department ${targetDept.name} is at maximum capacity (${targetActive.count}/${targetDept.capacity}).`,
        department: targetDept,
      });
    }

    const newQueueNumber = await generateNextQueueNumber(hospitalId, targetDept.id, targetDept.code);
    const newQueueId = 'q_' + Math.random().toString(36).substring(2, 9);
    const reason = transfer_reason || 'Inter-departmental clinical referral';

    db.prepare(`
      UPDATE queues SET status = 'TRANSFERRED', transfer_reason = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).run(reason, currentQueue.id);

    db.prepare(`
      INSERT INTO queues (id, hospital_id, patient_id, department_id, queue_number, status, previous_queue_id, transfer_reason)
      VALUES (?, ?, ?, ?, ?, 'WAITING', ?, ?)
    `).run(newQueueId, hospitalId, currentQueue.patient_id, targetDept.id, newQueueNumber, currentQueue.id, reason);

    logAudit(
      hospitalId,
      req.user!.id,
      req.user!.full_name,
      'TRANSFER_PATIENT',
      'QUEUE',
      newQueueId,
      `Transferred patient ${currentQueue.patient_code} from ${currentQueue.source_dept_name} (#${currentQueue.queue_number}) to ${targetDept.name} (#${newQueueNumber}). Reason: ${reason}`
    );

    return res.json({
      message: `Patient transferred to ${targetDept.name} with queue ticket #${newQueueNumber}.`,
      new_queue_id: newQueueId,
      new_queue_number: newQueueNumber,
      previous_queue_id: currentQueue.id,
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to transfer patient: ' + err.message });
  }
});

// Update Queue Status (e.g. IN_CONSULTATION or CANCELLED)
queueRouter.patch('/:id/status', requireAuth, async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const { status } = req.body;
  const hospitalId = req.user!.hospital_id;

  if (!['WAITING', 'IN_CONSULTATION', 'COMPLETED', 'TRANSFERRED'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status code.' });
  }

  try {
    let queue: any = null;

    if (isMongoConnected()) {
      queue = await Queue.findOne({ id, hospital_id: hospitalId }).lean();
      if (!queue) {
        return res.status(404).json({ error: 'Queue entry not found.' });
      }

      if (req.user!.role === 'doctor' && req.user!.department_id !== queue.department_id) {
        return res.status(403).json({ error: 'Doctors can only update queues in their assigned department.' });
      }

      await Queue.updateOne({ id, hospital_id: hospitalId }, { status });

      await AuditLog.create({
        id: 'aud_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
        hospital_id: hospitalId,
        user_id: req.user!.id,
        user_name: req.user!.full_name,
        action: 'QUEUE_STATUS_CHANGE',
        entity_type: 'QUEUE',
        entity_id: id,
        details: `Queue #${queue.queue_number} status changed from ${queue.status} to ${status} in MongoDB Atlas`,
      }).catch(() => {});

      try {
        db.prepare('UPDATE queues SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(status, id);
      } catch {}

      return res.json({ message: `Queue status updated to ${status} in MongoDB Atlas.`, queue_id: id, status });
    }

    queue = db.prepare(`
      SELECT q.*, p.patient_id as patient_code, p.full_name as patient_name, d.name as department_name
      FROM queues q
      JOIN patients p ON q.patient_id = p.id
      JOIN departments d ON q.department_id = d.id
      WHERE q.id = ? AND q.hospital_id = ?
    `).get(id, hospitalId) as any;

    if (!queue) {
      return res.status(404).json({ error: 'Queue entry not found.' });
    }

    if (req.user!.role === 'doctor' && req.user!.department_id !== queue.department_id) {
      return res.status(403).json({ error: 'Doctors can only update queues in their assigned department.' });
    }

    db.prepare('UPDATE queues SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(status, id);

    logAudit(
      hospitalId,
      req.user!.id,
      req.user!.full_name,
      'QUEUE_STATUS_CHANGE',
      'QUEUE',
      id,
      `Queue #${queue.queue_number} status changed from ${queue.status} to ${status}`
    );

    return res.json({ message: `Queue status updated to ${status}.`, queue_id: id, status });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to update queue status: ' + err.message });
  }
});

// Gemini AI Queue Recommendation (when a department is full)
queueRouter.post('/recommend', requireAuth, async (req: AuthenticatedRequest, res) => {
  const hospitalId = req.user!.hospital_id;
  const { patient_id, full_department_id, symptoms, triage_level, age, gender, patient_name } = req.body;

  try {
    let fullDeptName = 'Requested Department';
    let candidateDepts: any[] = [];

    if (isMongoConnected()) {
      const fullDept = await Department.findOne({ id: full_department_id, hospital_id: hospitalId }).lean();
      if (fullDept) fullDeptName = fullDept.name;

      const allDepts = await Department.find({
        hospital_id: hospitalId,
        id: { $ne: full_department_id || '' },
      }).lean();

      candidateDepts = await Promise.all(
        allDepts.map(async (d) => {
          const occ = await Queue.countDocuments({
            hospital_id: hospitalId,
            department_id: d.id,
            status: { $in: ['WAITING', 'IN_CONSULTATION'] },
          });
          return {
            id: d.id,
            name: d.name,
            code: d.code,
            capacity: d.capacity,
            current_occupancy: occ,
            available_slots: Math.max(0, d.capacity - occ),
          };
        })
      );
    } else {
      const fullDept = db.prepare('SELECT * FROM departments WHERE id = ? AND hospital_id = ?').get(full_department_id, hospitalId) as any;
      if (fullDept) fullDeptName = fullDept.name;

      const allDepts = db.prepare(`
        SELECT d.id, d.name, d.code, d.capacity,
          (
            SELECT COUNT(*)
            FROM queues q
            WHERE q.department_id = d.id AND q.status IN ('WAITING', 'IN_CONSULTATION')
          ) as current_occupancy
        FROM departments d
        WHERE d.hospital_id = ? AND d.id != ?
        ORDER BY d.name ASC
      `).all(hospitalId, full_department_id || '') as any[];

      candidateDepts = allDepts.map((d) => ({
        id: d.id,
        name: d.name,
        code: d.code,
        capacity: d.capacity,
        current_occupancy: d.current_occupancy,
        available_slots: Math.max(0, d.capacity - d.current_occupancy),
      }));
    }

    let patName = patient_name || 'Patient';
    let patAge = age || 35;
    let patGender = gender || 'Unknown';
    let symp = symptoms || 'Unspecified acute symptoms';
    let triLev = triage_level || 'Moderate';

    if (patient_id) {
      if (isMongoConnected()) {
        const pat = await Patient.findOne({
          hospital_id: hospitalId,
          $or: [{ id: patient_id }, { patient_id }],
        }).lean();
        if (pat) {
          patName = pat.full_name;
          patAge = pat.age;
          patGender = pat.gender;
        }
      } else {
        const pat = db.prepare('SELECT * FROM patients WHERE (id = ? OR patient_id = ?) AND hospital_id = ?').get(patient_id, patient_id, hospitalId) as any;
        if (pat) {
          patName = pat.full_name;
          patAge = pat.age;
          patGender = pat.gender;
        }
      }
    }

    const recommendation = await getQueueRecommendation({
      patientName: patName,
      age: patAge,
      gender: patGender,
      symptoms: symp,
      triageLevel: triLev,
      fullDepartmentName: fullDeptName,
      availableDepartments: candidateDepts,
    });

    return res.json(recommendation);
  } catch (err: any) {
    return res.status(500).json({ error: 'Recommendation failed: ' + err.message });
  }
});
