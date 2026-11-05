import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import path from 'path';
import fs from 'fs';

const dbPath = path.resolve(process.cwd(), 'medflow.db');
export const db = new Database(dbPath);

// Enable foreign keys and WAL mode for reliability
db.pragma('foreign_keys = ON');
db.pragma('journal_mode = WAL');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS hospitals (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      address TEXT NOT NULL,
      phone TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS departments (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      name TEXT NOT NULL,
      code TEXT NOT NULL,
      capacity INTEGER NOT NULL DEFAULT 10,
      location TEXT,
      is_general INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'receptionist', 'doctor')),
      full_name TEXT NOT NULL,
      department_id TEXT,
      email TEXT,
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE,
      FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS patients (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      patient_id TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      age INTEGER NOT NULL,
      gender TEXT NOT NULL,
      phone TEXT NOT NULL,
      address TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS visits (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      patient_id TEXT NOT NULL,
      department_id TEXT NOT NULL,
      visit_date DATETIME DEFAULT CURRENT_TIMESTAMP,
      reason TEXT,
      status TEXT DEFAULT 'ACTIVE',
      FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE,
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
      FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS queues (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      patient_id TEXT NOT NULL,
      department_id TEXT NOT NULL,
      queue_number TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('WAITING', 'IN_CONSULTATION', 'COMPLETED', 'TRANSFERRED')),
      previous_queue_id TEXT,
      transfer_reason TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE,
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
      FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE CASCADE,
      FOREIGN KEY (previous_queue_id) REFERENCES queues(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS triage (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      patient_id TEXT NOT NULL,
      queue_id TEXT,
      triage_level TEXT NOT NULL CHECK(triage_level IN ('Critical', 'High', 'Moderate', 'Low')),
      symptoms TEXT NOT NULL,
      systolic_bp INTEGER,
      diastolic_bp INTEGER,
      heart_rate INTEGER,
      temperature REAL,
      oxygen_saturation INTEGER,
      notes TEXT,
      created_by TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE,
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
      FOREIGN KEY (queue_id) REFERENCES queues(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS consultations (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      patient_id TEXT NOT NULL,
      doctor_id TEXT NOT NULL,
      department_id TEXT NOT NULL,
      queue_id TEXT NOT NULL,
      symptoms TEXT NOT NULL,
      diagnosis TEXT NOT NULL,
      prescription TEXT NOT NULL,
      notes TEXT,
      follow_up_date TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE,
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
      FOREIGN KEY (doctor_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE CASCADE,
      FOREIGN KEY (queue_id) REFERENCES queues(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS resources (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      total_quantity INTEGER NOT NULL CHECK(total_quantity >= 0),
      available_quantity INTEGER NOT NULL CHECK(available_quantity >= 0 AND available_quantity <= total_quantity),
      unit TEXT NOT NULL,
      location TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL,
      user_id TEXT,
      user_name TEXT,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE
    );
  `);

  try {
    db.exec('ALTER TABLE users ADD COLUMN is_active INTEGER DEFAULT 1');
  } catch (_) {}

  try {
    db.exec('ALTER TABLE departments ADD COLUMN is_general INTEGER DEFAULT 0');
  } catch (_) {}

  seedInitialData();
}

export function logAudit(hospitalId: string, userId: string | null, userName: string | null, action: string, entityType: string, entityId: string | null, details: string) {
  try {
    const id = 'aud_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36);
    db.prepare(`
      INSERT INTO audit_logs (id, hospital_id, user_id, user_name, action, entity_type, entity_id, details)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, hospitalId, userId, userName, action, entityType, entityId, details);
  } catch (err) {
    console.error('Audit log failed:', err);
  }
}

function seedInitialData() {
  const existingHospital = db.prepare('SELECT id FROM hospitals LIMIT 1').get();
  if (existingHospital) {
    return; // already seeded
  }

  console.log('Seeding initial MedFlow database...');

  const hospitalId = 'hosp_st_jude';
  const hospitalCode = 'HOSP-701';

  db.prepare(`
    INSERT INTO hospitals (id, code, name, address, phone)
    VALUES (?, ?, ?, ?, ?)
  `).run(
    hospitalId,
    hospitalCode,
    'St. Jude Regional Medical Center',
    '742 Evergreen Medical Blvd, Metro Health District',
    '+1 (555) 019-4820'
  );

  // 5 Departments
  const departments = [
    { id: 'dept_gen', name: 'General', code: 'GEN', capacity: 8, location: 'Wing A - Ground Floor' },
    { id: 'dept_cardio', name: 'Cardiology', code: 'CARD', capacity: 5, location: 'Wing B - 2nd Floor' },
    { id: 'dept_ortho', name: 'Orthopedics', code: 'ORTH', capacity: 5, location: 'Wing C - 1st Floor' },
    { id: 'dept_pedia', name: 'Pediatrics', code: 'PED', capacity: 4, location: 'Wing D - 3rd Floor' },
    { id: 'dept_derma', name: 'Dermatology', code: 'DERM', capacity: 3, location: 'Wing E - 2nd Floor' },
  ];

  const insertDept = db.prepare(`
    INSERT INTO departments (id, hospital_id, name, code, capacity, location)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  for (const dept of departments) {
    insertDept.run(dept.id, hospitalId, dept.name, dept.code, dept.capacity, dept.location);
  }

  // Users
  const adminPasswordHash = bcrypt.hashSync('admin123', 10);
  const receptionistPasswordHash = bcrypt.hashSync('recept123', 10);
  const doctorPasswordHash = bcrypt.hashSync('doctor123', 10);

  const insertUser = db.prepare(`
    INSERT INTO users (id, hospital_id, username, password_hash, role, full_name, department_id, email)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Admin
  insertUser.run('usr_admin', hospitalId, 'admin', adminPasswordHash, 'admin', 'Dr. Arthur Vance (Chief Admin)', null, 'admin@medflow.org');

  // Shared Receptionist
  insertUser.run('usr_reception', hospitalId, 'reception', receptionistPasswordHash, 'receptionist', 'Main Desk Receptionist Team', null, 'reception@medflow.org');

  // Doctors
  insertUser.run('usr_dr_general', hospitalId, 'dr.general', doctorPasswordHash, 'doctor', 'Dr. Mark Taylor, MD', 'dept_gen', 'dr.taylor@medflow.org');
  insertUser.run('usr_dr_cardio', hospitalId, 'dr.cardio', doctorPasswordHash, 'doctor', 'Dr. Sarah Chen, FACC', 'dept_cardio', 'dr.chen@medflow.org');
  insertUser.run('usr_dr_ortho', hospitalId, 'dr.ortho', doctorPasswordHash, 'doctor', 'Dr. Robert Davis, MS Ortho', 'dept_ortho', 'dr.davis@medflow.org');
  insertUser.run('usr_dr_pedia', hospitalId, 'dr.pedia', doctorPasswordHash, 'doctor', 'Dr. Elena Rostova, MD Peds', 'dept_pedia', 'dr.rostova@medflow.org');
  insertUser.run('usr_dr_derma', hospitalId, 'dr.derma', doctorPasswordHash, 'doctor', 'Dr. Maya Lin, FAAD', 'dept_derma', 'dr.lin@medflow.org');

  // Resources
  const resources = [
    { id: 'res_1', name: 'ICU Beds', category: 'Beds', total: 12, avail: 4, unit: 'Beds', loc: 'Critical Care Unit 4' },
    { id: 'res_2', name: 'General Inpatient Beds', category: 'Beds', total: 40, avail: 18, unit: 'Beds', loc: 'Wards 1 & 2' },
    { id: 'res_3', name: 'Emergency Wheelchairs', category: 'Mobility', total: 15, avail: 9, unit: 'Units', loc: 'ER Entrance & Ground Hub' },
    { id: 'res_4', name: 'Portable Oxygen Concentrators', category: 'Respiratory', total: 10, avail: 6, unit: 'Devices', loc: 'Pulmonology Station' },
    { id: 'res_5', name: 'Automated External Defibrillators', category: 'Cardiac', total: 6, avail: 5, unit: 'Units', loc: 'Floors 1-3 Core Posts' },
    { id: 'res_6', name: '12-Lead ECG Monitors', category: 'Diagnostic', total: 8, avail: 3, unit: 'Machines', loc: 'Cardiology Bay 2' },
    { id: 'res_7', name: 'Pediatric Incubators', category: 'Specialized', total: 4, avail: 2, unit: 'Units', loc: 'Neonatal Care' },
  ];

  const insertRes = db.prepare(`
    INSERT INTO resources (id, hospital_id, name, category, total_quantity, available_quantity, unit, location)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const r of resources) {
    insertRes.run(r.id, hospitalId, r.name, r.category, r.total, r.avail, r.unit, r.loc);
  }

  // Fictional Initial Patients
  const patients = [
    { id: 'pat_0001', code: 'MED-0001', name: 'Eleanor Vance', age: 58, gender: 'Female', phone: '+1 555-0142', address: '12 Oak Ridge Rd, Metro' },
    { id: 'pat_0002', code: 'MED-0002', name: 'Marcus Sterling', age: 44, gender: 'Male', phone: '+1 555-0189', address: '450 Pinecrest Blvd, Metro' },
    { id: 'pat_0003', code: 'MED-0003', name: 'Sophia Gomez', age: 8, gender: 'Female', phone: '+1 555-0201', address: '88 Meadow Lane, Metro' },
    { id: 'pat_0004', code: 'MED-0004', name: 'David Kim', age: 32, gender: 'Male', phone: '+1 555-0233', address: '104 Beacon St, Metro' },
    { id: 'pat_0005', code: 'MED-0005', name: 'Clara Oswald', age: 29, gender: 'Female', phone: '+1 555-0294', address: '77 Starlight Way, Metro' },
    { id: 'pat_0006', code: 'MED-0006', name: 'Jonathan Hayes', age: 67, gender: 'Male', phone: '+1 555-0312', address: '502 Harbor View, Metro' },
  ];

  const insertPat = db.prepare(`
    INSERT INTO patients (id, hospital_id, patient_id, full_name, age, gender, phone, address)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const p of patients) {
    insertPat.run(p.id, hospitalId, p.code, p.name, p.age, p.gender, p.phone, p.address);
  }

  // Queues & Triage & Consultations
  // Eleanor Vance - Waiting in Cardiology
  db.prepare(`
    INSERT INTO queues (id, hospital_id, patient_id, department_id, queue_number, status)
    VALUES ('q_1', ?, 'pat_0001', 'dept_cardio', 'CARD-01', 'WAITING')
  `).run(hospitalId);

  db.prepare(`
    INSERT INTO triage (id, hospital_id, patient_id, queue_id, triage_level, symptoms, systolic_bp, diastolic_bp, heart_rate, temperature, oxygen_saturation, notes, created_by)
    VALUES ('tri_1', ?, 'pat_0001', 'q_1', 'High', 'Recurrent palpitations, chest tightness during exertion, mild dizziness', 148, 92, 104, 37.1, 97, 'Patient has history of mild hypertension. Referred for immediate cardiac evaluation.', 'Main Desk Receptionist')
  `).run(hospitalId);

  // Marcus Sterling - In Consultation in General
  db.prepare(`
    INSERT INTO queues (id, hospital_id, patient_id, department_id, queue_number, status)
    VALUES ('q_2', ?, 'pat_0002', 'dept_gen', 'GEN-01', 'IN_CONSULTATION')
  `).run(hospitalId);

  db.prepare(`
    INSERT INTO triage (id, hospital_id, patient_id, queue_id, triage_level, symptoms, systolic_bp, diastolic_bp, heart_rate, temperature, oxygen_saturation, notes, created_by)
    VALUES ('tri_2', ?, 'pat_0002', 'q_2', 'Moderate', 'Persistent cough for 10 days, low-grade fever, fatigue', 122, 78, 80, 38.2, 98, 'No acute respiratory distress, clear vocal sounds.', 'Main Desk Receptionist')
  `).run(hospitalId);

  // Sophia Gomez - Waiting in Pediatrics
  db.prepare(`
    INSERT INTO queues (id, hospital_id, patient_id, department_id, queue_number, status)
    VALUES ('q_3', ?, 'pat_0003', 'dept_pedia', 'PED-01', 'WAITING')
  `).run(hospitalId);

  db.prepare(`
    INSERT INTO triage (id, hospital_id, patient_id, queue_id, triage_level, symptoms, systolic_bp, diastolic_bp, heart_rate, temperature, oxygen_saturation, notes, created_by)
    VALUES ('tri_3', ?, 'pat_0003', 'q_3', 'Moderate', 'Acute ear pain, crying upon lying down, mild fever', 105, 65, 96, 38.0, 99, 'Accompanied by mother. Suspected acute otitis media.', 'Main Desk Receptionist')
  `).run(hospitalId);

  // David Kim - Waiting in Orthopedics
  db.prepare(`
    INSERT INTO queues (id, hospital_id, patient_id, department_id, queue_number, status)
    VALUES ('q_4', ?, 'pat_0004', 'dept_ortho', 'ORTH-01', 'WAITING')
  `).run(hospitalId);

  db.prepare(`
    INSERT INTO triage (id, hospital_id, patient_id, queue_id, triage_level, symptoms, systolic_bp, diastolic_bp, heart_rate, temperature, oxygen_saturation, notes, created_by)
    VALUES ('tri_4', ?, 'pat_0004', 'q_4', 'Low', 'Right ankle inversion sprain sustained during basketball game, swelling', 120, 80, 72, 36.8, 99, 'Can bear partial weight. Needs X-ray triage.', 'Main Desk Receptionist')
  `).run(hospitalId);

  // Jonathan Hayes - Completed in Cardiology earlier today
  db.prepare(`
    INSERT INTO queues (id, hospital_id, patient_id, department_id, queue_number, status)
    VALUES ('q_5', ?, 'pat_0006', 'dept_cardio', 'CARD-00', 'COMPLETED')
  `).run(hospitalId);

  db.prepare(`
    INSERT INTO triage (id, hospital_id, patient_id, queue_id, triage_level, symptoms, systolic_bp, diastolic_bp, heart_rate, temperature, oxygen_saturation, notes, created_by)
    VALUES ('tri_5', ?, 'pat_0006', 'q_5', 'Moderate', 'Follow-up for post-angioplasty and medication review', 130, 82, 70, 36.6, 98, 'Routine 6-month checkup.', 'Main Desk Receptionist')
  `).run(hospitalId);

  db.prepare(`
    INSERT INTO consultations (id, hospital_id, patient_id, doctor_id, department_id, queue_id, symptoms, diagnosis, prescription, notes, follow_up_date)
    VALUES ('con_1', ?, 'pat_0006', 'usr_dr_cardio', 'dept_cardio', 'q_5',
      'Mild exertional fatigue, stable resting ECG.',
      'Stable Coronary Artery Disease - Good hemodynamic compensation',
      '1. Atorvastatin 20mg OD at night\\n2. Aspirin 75mg OD after breakfast\\n3. Metoprolol Tartrate 25mg BD',
      'Blood pressure well managed. Continue current dosage. Scheduled for lipid profile next month.',
      '2026-12-05')
  `).run(hospitalId);

  // Initial audit log
  logAudit(hospitalId, 'usr_admin', 'Dr. Arthur Vance (Chief Admin)', 'SYSTEM_INIT', 'SYSTEM', hospitalId, 'MedFlow system initialized with standard clinical protocols and departmental quotas.');

  console.log('Seed completed successfully.');
}
