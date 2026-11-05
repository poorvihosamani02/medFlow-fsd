import { Router } from 'express';
import { db, logAudit } from '../db.ts';
import { requireAuth, AuthenticatedRequest } from '../auth.ts';
import { PDFParse } from 'pdf-parse';
import { isMongoConnected } from '../mongodb.ts';
import { Patient, Department, Queue, Triage, Consultation, AuditLog } from '../models/index.ts';

export const patientsRouter = Router();

// Helper to generate next unique MED-XXXX ID in MongoDB Atlas or SQLite
export async function generateNextPatientId(hospitalId: string): Promise<string> {
  if (isMongoConnected()) {
    const latestPatient = await Patient.findOne({ hospitalId, patient_id: /^MED-/ })
      .sort({ createdAt: -1 })
      .lean();

    let nextNum = 1;
    if (latestPatient && latestPatient.patient_id) {
      const parsed = parseInt(latestPatient.patient_id.replace('MED-', ''), 10);
      if (!isNaN(parsed)) {
        nextNum = parsed + 1;
      }
    }

    while (true) {
      const candidate = `MED-${nextNum.toString().padStart(4, '0')}`;
      const exists = await Patient.findOne({ hospital_id: hospitalId, patient_id: candidate }).lean();
      if (!exists) {
        return candidate;
      }
      nextNum++;
    }
  }

  const row = db.prepare(`
    SELECT patient_id FROM patients
    WHERE hospital_id = ?
    ORDER BY created_at DESC, rowid DESC
    LIMIT 1
  `).get(hospitalId) as { patient_id: string } | undefined;

  let nextNum = 1;
  if (row && row.patient_id.startsWith('MED-')) {
    const parsed = parseInt(row.patient_id.replace('MED-', ''), 10);
    if (!isNaN(parsed)) {
      nextNum = parsed + 1;
    }
  }

  while (true) {
    const candidate = `MED-${nextNum.toString().padStart(4, '0')}`;
    const exists = db.prepare('SELECT id FROM patients WHERE hospital_id = ? AND patient_id = ?').get(hospitalId, candidate);
    if (!exists) {
      return candidate;
    }
    nextNum++;
  }
}

// Helper to generate next queue number for a department (e.g. CARD-02)
export async function generateNextQueueNumber(hospitalId: string, departmentId: string, deptCode: string): Promise<string> {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  if (isMongoConnected()) {
    const count = await Queue.countDocuments({
      hospital_id: hospitalId,
      department_id: departmentId,
      createdAt: { $gte: startOfDay },
    });
    return `${deptCode}-${(count + 1).toString().padStart(2, '0')}`;
  }

  const todayPrefix = new Date().toISOString().split('T')[0];
  const countRow = db.prepare(`
    SELECT COUNT(*) as count
    FROM queues
    WHERE hospital_id = ?
      AND department_id = ?
      AND DATE(created_at) = DATE(?)
  `).get(hospitalId, departmentId, todayPrefix) as { count: number };

  const num = (countRow ? countRow.count : 0) + 1;
  return `${deptCode}-${num.toString().padStart(2, '0')}`;
}

// List & Search Patients
patientsRouter.get('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  const hospitalId = req.user!.hospital_id;
  const search = typeof req.query.q === 'string' ? req.query.q.trim() : '';

  try {
    if (isMongoConnected()) {
      let queryFilter: any = { hospital_id: hospitalId };

      if (search) {
        queryFilter.$or = [
          { full_name: { $regex: search, $options: 'i' } },
          { patient_id: { $regex: search, $options: 'i' } },
          { phone: { $regex: search, $options: 'i' } },
        ];
      }

      // Doctor restriction
      if (req.user!.role === 'doctor') {
        const doctorDeptId = req.user!.department_id;
        if (!doctorDeptId) {
          return res.status(403).json({ error: 'Doctor account has no assigned department.' });
        }

        const deptQueues = await Queue.find({ hospital_id: hospitalId, department_id: doctorDeptId }).select('patient_id').lean();
        const deptConsults = await Consultation.find({ hospital_id: hospitalId, department_id: doctorDeptId }).select('patient_id').lean();
        const allowedPatientIds = Array.from(new Set([
          ...deptQueues.map(q => q.patient_id),
          ...deptConsults.map(c => c.patient_id),
        ]));

        queryFilter.id = { $in: allowedPatientIds };
      }

      const patients = await Patient.find(queryFilter).sort({ createdAt: -1 }).lean();

      // Attach active queue and triage info
      const formatted = await Promise.all(
        patients.map(async (p) => {
          const activeQueue = await Queue.findOne({
            hospital_id: hospitalId,
            patient_id: p.id,
            status: { $in: ['WAITING', 'IN_CONSULTATION'] },
          }).lean();

          let activeDeptName = null;
          let activeDeptCode = null;
          if (activeQueue) {
            const dept = await Department.findOne({ id: activeQueue.department_id }).lean();
            activeDeptName = dept?.name || null;
            activeDeptCode = dept?.code || null;
          }

          const latestTriage = await Triage.findOne({ hospital_id: hospitalId, patient_id: p.id })
            .sort({ createdAt: -1 })
            .lean();

          return {
            id: p.id,
            hospital_id: p.hospital_id,
            patient_id: p.patient_id,
            full_name: p.full_name,
            age: p.age,
            gender: p.gender,
            phone: p.phone,
            address: p.address,
            created_at: p.createdAt,
            active_queue_id: activeQueue?.id || null,
            active_queue_number: activeQueue?.queue_number || null,
            active_queue_status: activeQueue?.status || null,
            active_department_id: activeQueue?.department_id || null,
            active_department_name: activeDeptName,
            active_department_code: activeDeptCode,
            latest_triage_level: latestTriage?.triage_level || null,
          };
        })
      );

      return res.json({ patients: formatted });
    }

    // Fallback if Mongo is disconnected
    let query = `
      SELECT p.*,
        q.id as active_queue_id,
        q.queue_number as active_queue_number,
        q.status as active_queue_status,
        q.department_id as active_department_id,
        d.name as active_department_name,
        d.code as active_department_code,
        t.triage_level as latest_triage_level
      FROM patients p
      LEFT JOIN queues q ON q.patient_id = p.id AND q.status IN ('WAITING', 'IN_CONSULTATION')
      LEFT JOIN departments d ON q.department_id = d.id
      LEFT JOIN (
        SELECT patient_id, triage_level, created_at,
               ROW_NUMBER() OVER (PARTITION BY patient_id ORDER BY created_at DESC) as rn
        FROM triage
      ) t ON t.patient_id = p.id AND t.rn = 1
      WHERE p.hospital_id = ?
    `;

    const params: any[] = [hospitalId];

    if (req.user!.role === 'doctor') {
      const doctorDeptId = req.user!.department_id;
      if (!doctorDeptId) {
        return res.status(403).json({ error: 'Doctor account has no assigned department.' });
      }
      query += `
        AND (
          q.department_id = ?
          OR EXISTS (SELECT 1 FROM consultations c WHERE c.patient_id = p.id AND c.department_id = ?)
          OR EXISTS (SELECT 1 FROM queues q2 WHERE q2.patient_id = p.id AND q2.department_id = ?)
        )
      `;
      params.push(doctorDeptId, doctorDeptId, doctorDeptId);
    }

    if (search) {
      query += ` AND (p.full_name LIKE ? OR p.patient_id LIKE ? OR p.phone LIKE ?)`;
      const searchPattern = `%${search}%`;
      params.push(searchPattern, searchPattern, searchPattern);
    }

    query += ` ORDER BY p.created_at DESC`;

    const patients = db.prepare(query).all(...params);
    return res.json({ patients });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to query patients: ' + err.message });
  }
});

// Get Single Patient Full Medical Record
patientsRouter.get('/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const hospitalId = req.user!.hospital_id;

  try {
    if (isMongoConnected()) {
      const patient = await Patient.findOne({
        hospital_id: hospitalId,
        $or: [{ id }, { patient_id: id }],
      }).lean();

      if (!patient) {
        return res.status(404).json({ error: 'Patient not found in this hospital.' });
      }

      // Doctor access control
      if (req.user!.role === 'doctor') {
        const doctorDeptId = req.user!.department_id;
        const hasDeptQueue = await Queue.findOne({ hospital_id: hospitalId, patient_id: patient.id, department_id: doctorDeptId }).lean();
        const hasDeptConsult = await Consultation.findOne({ hospital_id: hospitalId, patient_id: patient.id, department_id: doctorDeptId }).lean();

        if (!hasDeptQueue && !hasDeptConsult) {
          return res.status(403).json({ error: 'Access denied: You can only view patients within your assigned department.' });
        }
      }

      const [triageDocs, consultDocs, queueDocs] = await Promise.all([
        Triage.find({ hospital_id: hospitalId, patient_id: patient.id }).sort({ createdAt: -1 }).lean(),
        Consultation.find({ hospital_id: hospitalId, patient_id: patient.id }).sort({ createdAt: -1 }).lean(),
        Queue.find({ hospital_id: hospitalId, patient_id: patient.id }).sort({ createdAt: -1 }).lean(),
      ]);

      const triageRecords = await Promise.all(
        triageDocs.map(async (t) => {
          let queueNum = null;
          let deptName = null;
          if (t.queue_id) {
            const q = await Queue.findOne({ id: t.queue_id }).lean();
            if (q) {
              queueNum = q.queue_number;
              const d = await Department.findOne({ id: q.department_id }).lean();
              deptName = d?.name || null;
            }
          }
          return {
            ...t,
            created_at: t.createdAt,
            queue_number: queueNum,
            department_name: deptName,
          };
        })
      );

      const consultations = await Promise.all(
        consultDocs.map(async (c) => {
          const dept = await Department.findOne({ id: c.department_id }).lean();
          const doc = await Department.findOne({ id: c.doctor_id }).lean();
          return {
            ...c,
            created_at: c.createdAt,
            department_name: dept?.name || 'Department',
            department_code: dept?.code || 'DEP',
            doctor_name: doc?.name || 'Physician',
          };
        })
      );

      const queueHistory = await Promise.all(
        queueDocs.map(async (q) => {
          const dept = await Department.findOne({ id: q.department_id }).lean();
          return {
            ...q,
            created_at: q.createdAt,
            department_name: dept?.name || 'Department',
            department_code: dept?.code || 'DEP',
          };
        })
      );

      return res.json({
        patient: {
          ...patient,
          created_at: patient.createdAt,
        },
        triageRecords,
        consultations,
        queueHistory,
      });
    }

    // Fallback if Mongo is disconnected
    const patient = db.prepare(`
      SELECT * FROM patients WHERE (id = ? OR patient_id = ?) AND hospital_id = ?
    `).get(id, id, hospitalId) as any;

    if (!patient) {
      return res.status(404).json({ error: 'Patient not found in this hospital.' });
    }

    if (req.user!.role === 'doctor') {
      const doctorDeptId = req.user!.department_id;
      const hasDeptHistory = db.prepare(`
        SELECT 1 FROM queues WHERE patient_id = ? AND department_id = ?
        UNION
        SELECT 1 FROM consultations WHERE patient_id = ? AND department_id = ?
        LIMIT 1
      `).get(patient.id, doctorDeptId, patient.id, doctorDeptId);

      if (!hasDeptHistory) {
        return res.status(403).json({ error: 'Access denied: You can only view patients within your assigned department.' });
      }
    }

    const triageRecords = db.prepare(`
      SELECT t.*, q.queue_number, d.name as department_name
      FROM triage t
      LEFT JOIN queues q ON t.queue_id = q.id
      LEFT JOIN departments d ON q.department_id = d.id
      WHERE t.patient_id = ? AND t.hospital_id = ?
      ORDER BY t.created_at DESC
    `).all(patient.id, hospitalId);

    const consultations = db.prepare(`
      SELECT c.*, d.name as department_name, d.code as department_code, u.full_name as doctor_name
      FROM consultations c
      JOIN departments d ON c.department_id = d.id
      JOIN users u ON c.doctor_id = u.id
      WHERE c.patient_id = ? AND c.hospital_id = ?
      ORDER BY c.created_at DESC
    `).all(patient.id, hospitalId);

    const queueHistory = db.prepare(`
      SELECT q.*, d.name as department_name, d.code as department_code
      FROM queues q
      JOIN departments d ON q.department_id = d.id
      WHERE q.patient_id = ? AND q.hospital_id = ?
      ORDER BY q.created_at DESC
    `).all(patient.id, hospitalId);

    return res.json({
      patient,
      triageRecords,
      consultations,
      queueHistory,
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to retrieve patient record: ' + err.message });
  }
});

// Register New Patient with Triage and Initial Queue
patientsRouter.post('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  const hospitalId = req.user!.hospital_id;
  const {
    full_name,
    age,
    gender,
    phone,
    address,
    department_id,
    symptoms,
    triage_level,
    systolic_bp,
    diastolic_bp,
    heart_rate,
    temperature,
    oxygen_saturation,
    triage_notes,
  } = req.body;

  if (!full_name || !full_name.trim()) {
    return res.status(400).json({ error: 'Patient full name is required.' });
  }
  const parsedAge = parseInt(age, 10);
  if (isNaN(parsedAge) || parsedAge < 0 || parsedAge > 130) {
    return res.status(400).json({ error: 'A valid age between 0 and 130 is required.' });
  }
  if (!gender || !['Male', 'Female', 'Other'].includes(gender)) {
    return res.status(400).json({ error: 'Valid gender (Male, Female, or Other) is required.' });
  }
  if (!phone || !phone.trim()) {
    return res.status(400).json({ error: 'Contact phone number is required.' });
  }
  if (!address || !address.trim()) {
    return res.status(400).json({ error: 'Residential address is required.' });
  }
  if (!department_id) {
    return res.status(400).json({ error: 'Target clinical department is required.' });
  }

  try {
    let dept: any = null;
    let currentOccupancy = 0;

    if (isMongoConnected()) {
      dept = await Department.findOne({ id: department_id, hospital_id: hospitalId }).lean();
      if (!dept) {
        return res.status(400).json({ error: 'Selected department does not exist in this hospital.' });
      }

      currentOccupancy = await Queue.countDocuments({
        hospital_id: hospitalId,
        department_id: dept.id,
        status: { $in: ['WAITING', 'IN_CONSULTATION'] },
      });

      if (currentOccupancy >= dept.capacity) {
        return res.status(409).json({
          error: 'DEPARTMENT_FULL',
          message: `Department ${dept.name} is currently at full capacity (${currentOccupancy}/${dept.capacity}).`,
          department: {
            id: dept.id,
            name: dept.name,
            code: dept.code,
            capacity: dept.capacity,
            current_occupancy: currentOccupancy,
          },
        });
      }

      const patientUuid = 'pat_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36);
      const patientIdCode = await generateNextPatientId(hospitalId);
      const queueNumber = await generateNextQueueNumber(hospitalId, dept.id, dept.code);
      const queueId = 'q_' + Math.random().toString(36).substring(2, 9);

      // 1. Insert patient into MongoDB
      await Patient.create({
        id: patientUuid,
        hospital_id: hospitalId,
        patient_id: patientIdCode,
        full_name: full_name.trim(),
        age: parsedAge,
        gender,
        phone: phone.trim(),
        address: address.trim(),
      });

      // 2. Insert queue ticket into MongoDB
      await Queue.create({
        id: queueId,
        hospital_id: hospitalId,
        patient_id: patientUuid,
        department_id: dept.id,
        queue_number: queueNumber,
        status: 'WAITING',
      });

      // 3. Insert triage if provided
      if (triage_level || symptoms) {
        const triageId = 'tri_' + Math.random().toString(36).substring(2, 9);
        await Triage.create({
          id: triageId,
          hospital_id: hospitalId,
          patient_id: patientUuid,
          queue_id: queueId,
          triage_level: triage_level || 'Moderate',
          symptoms: symptoms ? symptoms.trim() : 'General intake triage',
          systolic_bp: systolic_bp ? parseInt(systolic_bp, 10) : null,
          diastolic_bp: diastolic_bp ? parseInt(diastolic_bp, 10) : null,
          heart_rate: heart_rate ? parseInt(heart_rate, 10) : null,
          temperature: temperature ? parseFloat(temperature) : null,
          oxygen_saturation: oxygen_saturation ? parseInt(oxygen_saturation, 10) : null,
          notes: triage_notes ? triage_notes.trim() : null,
          created_by: req.user!.full_name,
        });

        // Mirror triage to SQLite
        try {
          db.prepare(`
            INSERT INTO triage (id, hospital_id, patient_id, queue_id, triage_level, symptoms, systolic_bp, diastolic_bp, heart_rate, temperature, oxygen_saturation, notes, created_by)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            triageId,
            hospitalId,
            patientUuid,
            queueId,
            triage_level || 'Moderate',
            symptoms ? symptoms.trim() : 'General intake triage',
            systolic_bp ? parseInt(systolic_bp, 10) : null,
            diastolic_bp ? parseInt(diastolic_bp, 10) : null,
            heart_rate ? parseInt(heart_rate, 10) : null,
            temperature ? parseFloat(temperature) : null,
            oxygen_saturation ? parseInt(oxygen_saturation, 10) : null,
            triage_notes ? triage_notes.trim() : null,
            req.user!.full_name
          );
        } catch {}
      }

      // 4. Audit Log in MongoDB
      await AuditLog.create({
        id: 'aud_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
        hospital_id: hospitalId,
        user_id: req.user!.id,
        user_name: req.user!.full_name,
        action: 'REGISTER_PATIENT',
        entity_type: 'PATIENT',
        entity_id: patientUuid,
        details: `Registered patient ${full_name} (${patientIdCode}) to ${dept.name} with ticket #${queueNumber} in MongoDB Atlas.`,
      }).catch(() => {});

      // Mirror to SQLite
      try {
        db.prepare(`
          INSERT INTO patients (id, hospital_id, patient_id, full_name, age, gender, phone, address)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(patientUuid, hospitalId, patientIdCode, full_name.trim(), parsedAge, gender, phone.trim(), address.trim());

        db.prepare(`
          INSERT INTO queues (id, hospital_id, patient_id, department_id, queue_number, status)
          VALUES (?, ?, ?, ?, ?, 'WAITING')
        `).run(queueId, hospitalId, patientUuid, dept.id, queueNumber);
      } catch {}

      logAudit(
        hospitalId,
        req.user!.id,
        req.user!.full_name,
        'REGISTER_PATIENT',
        'PATIENT',
        patientUuid,
        `Registered patient ${full_name} (${patientIdCode}) to ${dept.name} with ticket #${queueNumber}.`
      );

      return res.status(201).json({
        message: 'Patient registered successfully in MongoDB Atlas.',
        patient_id: patientIdCode,
        queue_number: queueNumber,
        queue_id: queueId,
        id: patientUuid,
      });
    }

    // Fallback if Mongo is disconnected
    dept = db.prepare('SELECT * FROM departments WHERE id = ? AND hospital_id = ?').get(department_id, hospitalId) as any;
    if (!dept) {
      return res.status(400).json({ error: 'Selected department does not exist in this hospital.' });
    }

    const activeCountRow = db.prepare(`
      SELECT COUNT(*) as count
      FROM queues
      WHERE department_id = ? AND status IN ('WAITING', 'IN_CONSULTATION')
    `).get(dept.id) as { count: number };

    currentOccupancy = activeCountRow.count;
    if (currentOccupancy >= dept.capacity) {
      return res.status(409).json({
        error: 'DEPARTMENT_FULL',
        message: `Department ${dept.name} is currently at full capacity (${currentOccupancy}/${dept.capacity}).`,
        department: {
          id: dept.id,
          name: dept.name,
          code: dept.code,
          capacity: dept.capacity,
          current_occupancy: currentOccupancy,
        },
      });
    }

    const patientUuid = 'pat_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36);
    const patientIdCode = await generateNextPatientId(hospitalId);
    const queueNumber = await generateNextQueueNumber(hospitalId, dept.id, dept.code);
    const queueId = 'q_' + Math.random().toString(36).substring(2, 9);

    db.prepare(`
      INSERT INTO patients (id, hospital_id, patient_id, full_name, age, gender, phone, address)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(patientUuid, hospitalId, patientIdCode, full_name.trim(), parsedAge, gender, phone.trim(), address.trim());

    db.prepare(`
      INSERT INTO queues (id, hospital_id, patient_id, department_id, queue_number, status)
      VALUES (?, ?, ?, ?, ?, 'WAITING')
    `).run(queueId, hospitalId, patientUuid, dept.id, queueNumber);

    logAudit(
      hospitalId,
      req.user!.id,
      req.user!.full_name,
      'REGISTER_PATIENT',
      'PATIENT',
      patientUuid,
      `Registered patient ${full_name} (${patientIdCode}) to ${dept.name} with ticket #${queueNumber}.`
    );

    return res.status(201).json({
      message: 'Patient registered successfully.',
      patient_id: patientIdCode,
      queue_number: queueNumber,
      queue_id: queueId,
      id: patientUuid,
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to register patient: ' + err.message });
  }
});

// Update Patient Details
patientsRouter.put('/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const hospitalId = req.user!.hospital_id;
  const { full_name, age, gender, phone, address } = req.body;

  try {
    let patient: any = null;

    if (isMongoConnected()) {
      patient = await Patient.findOne({ id, hospital_id: hospitalId }).lean();
      if (!patient) {
        return res.status(404).json({ error: 'Patient not found in this hospital.' });
      }

      const parsedAge = parseInt(age, 10);
      if (isNaN(parsedAge) || parsedAge < 0) {
        return res.status(400).json({ error: 'Invalid age value.' });
      }

      const cleanName = full_name ? full_name.trim() : patient.full_name;
      const cleanPhone = phone ? phone.trim() : patient.phone;
      const cleanAddress = address ? address.trim() : patient.address;
      const cleanGender = gender || patient.gender;

      await Patient.updateOne(
        { id, hospital_id: hospitalId },
        { full_name: cleanName, age: parsedAge, gender: cleanGender, phone: cleanPhone, address: cleanAddress }
      );

      await AuditLog.create({
        id: 'aud_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
        hospital_id: hospitalId,
        user_id: req.user!.id,
        user_name: req.user!.full_name,
        action: 'UPDATE_PATIENT',
        entity_type: 'PATIENT',
        entity_id: id,
        details: `Updated demographics for patient ${patient.patient_id} (${cleanName}) in MongoDB Atlas`,
      }).catch(() => {});

      try {
        db.prepare(`
          UPDATE patients
          SET full_name = ?, age = ?, gender = ?, phone = ?, address = ?
          WHERE id = ? AND hospital_id = ?
        `).run(cleanName, parsedAge, cleanGender, cleanPhone, cleanAddress, id, hospitalId);
      } catch {}

      return res.json({ message: 'Patient information updated successfully in MongoDB Atlas.' });
    }

    patient = db.prepare('SELECT * FROM patients WHERE id = ? AND hospital_id = ?').get(id, hospitalId) as any;
    if (!patient) {
      return res.status(404).json({ error: 'Patient not found in this hospital.' });
    }

    const parsedAge = parseInt(age, 10);
    if (isNaN(parsedAge) || parsedAge < 0) {
      return res.status(400).json({ error: 'Invalid age value.' });
    }

    const cleanName = full_name ? full_name.trim() : patient.full_name;
    const cleanPhone = phone ? phone.trim() : patient.phone;
    const cleanAddress = address ? address.trim() : patient.address;
    const cleanGender = gender || patient.gender;

    db.prepare(`
      UPDATE patients
      SET full_name = ?, age = ?, gender = ?, phone = ?, address = ?
      WHERE id = ? AND hospital_id = ?
    `).run(cleanName, parsedAge, cleanGender, cleanPhone, cleanAddress, id, hospitalId);

    return res.json({ message: 'Patient information updated successfully.' });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to update patient: ' + err.message });
  }
});

// Parse Dataset from PDF, CSV, or text
patientsRouter.post('/parse-file', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { base64, fileType, text } = req.body;
    let parsedRows: any[] = [];

    if (fileType === 'pdf' && base64) {
      const buffer = Buffer.from(base64, 'base64');
      let extractedText = '';
      try {
        const parser = new PDFParse({ data: buffer });
        const textResult = await parser.getText();
        extractedText = textResult.text || '';
        await parser.destroy();
      } catch {
        extractedText = buffer.toString('utf-8');
      }
      const lines = extractedText.split('\n').map((l: string) => l.trim()).filter(Boolean);

      lines.forEach((line: string) => {
        const parts = line.split(/[,;\t|]/).map(p => p.trim());
        if (parts.length >= 2) {
          const name = parts[0];
          const ageNum = parseInt(parts[1], 10);
          if (name && !isNaN(ageNum)) {
            parsedRows.push({
              full_name: name,
              age: ageNum,
              gender: parts[2] || 'Other',
              phone: parts[3] || 'N/A',
              address: parts[4] || 'Hospital District',
              department: parts[5] || 'General',
            });
          }
        }
      });
    } else if (text) {
      const lines = text.split('\n').map((l: string) => l.trim()).filter(Boolean);
      lines.forEach((line: string) => {
        const parts = line.split(/[,;\t|]/).map(p => p.trim());
        if (parts.length >= 2) {
          const name = parts[0];
          const ageNum = parseInt(parts[1], 10);
          if (name && !isNaN(ageNum)) {
            parsedRows.push({
              full_name: name,
              age: ageNum,
              gender: parts[2] || 'Other',
              phone: parts[3] || 'N/A',
              address: parts[4] || 'Hospital District',
              department: parts[5] || 'General',
            });
          }
        }
      });
    }

    return res.json({
      rows: parsedRows,
      extracted_count: parsedRows.length,
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to parse document: ' + err.message });
  }
});

// Import Patients from Excel/CSV/PDF dataset
patientsRouter.post('/import', requireAuth, async (req: AuthenticatedRequest, res) => {
  const hospitalId = req.user!.hospital_id;
  const { patients: rawRows } = req.body;

  if (!rawRows || !Array.isArray(rawRows) || rawRows.length === 0) {
    return res.status(400).json({ error: 'No patient records found in import payload.' });
  }

  try {
    let depts: any[] = [];
    if (isMongoConnected()) {
      depts = await Department.find({ hospital_id: hospitalId }).lean();
    } else {
      depts = db.prepare('SELECT * FROM departments WHERE hospital_id = ?').all(hospitalId) as any[];
    }

    const importedList: any[] = [];
    const errors: Array<{ row: number; name?: string; error: string }> = [];

    for (let idx = 0; idx < rawRows.length; idx++) {
      const row = rawRows[idx];
      const rowNum = idx + 1;
      const fullName = (row.full_name || row['Full Name'] || row.name || '').toString().trim();
      const ageVal = parseInt(row.age || row['Age'] || 0, 10);
      const gender = (row.gender || row['Gender'] || 'Other').toString().trim();
      const phone = (row.phone || row['Phone'] || row['Contact'] || 'N/A').toString().trim();
      const address = (row.address || row['Address'] || 'Unknown').toString().trim();
      const deptTarget = (row.department || row['Department'] || row.department_id || 'General').toString().trim();

      if (!fullName) {
        errors.push({ row: rowNum, error: 'Missing patient full name.' });
        continue;
      }
      if (isNaN(ageVal) || ageVal < 0 || ageVal > 130) {
        errors.push({ row: rowNum, name: fullName, error: `Invalid age "${row.age}". Must be 0-130.` });
        continue;
      }

      const matchedDept = depts.find(
        (d) =>
          d.id === deptTarget ||
          d.code.toLowerCase() === deptTarget.toLowerCase() ||
          d.name.toLowerCase() === deptTarget.toLowerCase()
      ) || depts.find((d) => d.name.toLowerCase().includes('general')) || depts[0];

      const patientUuid = 'pat_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36);
      const patientIdCode = await generateNextPatientId(hospitalId);

      if (isMongoConnected()) {
        await Patient.create({
          id: patientUuid,
          hospital_id: hospitalId,
          patient_id: patientIdCode,
          full_name: fullName,
          age: ageVal,
          gender,
          phone,
          address,
        });
      }

      try {
        db.prepare(`
          INSERT INTO patients (id, hospital_id, patient_id, full_name, age, gender, phone, address)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(patientUuid, hospitalId, patientIdCode, fullName, ageVal, gender, phone, address);
      } catch {}

      importedList.push({
        id: patientUuid,
        patient_id: patientIdCode,
        full_name: fullName,
        department: matchedDept?.name || 'General',
      });
    }

    if (isMongoConnected()) {
      await AuditLog.create({
        id: 'aud_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
        hospital_id: hospitalId,
        user_id: req.user!.id,
        user_name: req.user!.full_name,
        action: 'IMPORT_PATIENTS',
        entity_type: 'PATIENT',
        entity_id: null,
        details: `Imported ${importedList.length} patients from hospital dataset to MongoDB Atlas. ${errors.length} rows encountered errors.`,
      }).catch(() => {});
    }

    logAudit(
      hospitalId,
      req.user!.id,
      req.user!.full_name,
      'IMPORT_PATIENTS',
      'PATIENT',
      null,
      `Imported ${importedList.length} patients from hospital dataset. ${errors.length} rows encountered errors.`
    );

    return res.json({
      message: `Successfully imported ${importedList.length} patients to MongoDB Atlas.`,
      imported_count: importedList.length,
      imported_patients: importedList,
      errors,
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to process import: ' + err.message });
  }
});
