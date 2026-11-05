import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db, logAudit } from '../db.ts';
import { generateToken, requireAuth, AuthenticatedRequest } from '../auth.ts';
import { isMongoConnected } from '../mongodb.ts';
import { User, Hospital, Department, AuditLog, Resource } from '../models/index.ts';

export const authRouter = Router();

// Helper to generate the next unique Hospital Code (e.g. HOSP-701, HOSP-702, ...)
async function generateNextHospitalCode(): Promise<string> {
  const codeRegex = /^HOSP-(\d+)$/i;
  let maxNum = 700;

  if (isMongoConnected()) {
    try {
      const hospitals = await Hospital.find({}, { code: 1 }).lean();
      for (const h of hospitals) {
        const match = h.code ? h.code.trim().toUpperCase().match(codeRegex) : null;
        if (match && match[1]) {
          const num = parseInt(match[1], 10);
          if (!isNaN(num) && num > maxNum) {
            maxNum = num;
          }
        }
      }
    } catch (e) {
      console.warn('Error reading mongo hospital codes:', e);
    }
  }

  // Also check SQLite
  try {
    const rows = db.prepare('SELECT code FROM hospitals').all() as { code: string }[];
    for (const r of rows) {
      const match = r.code ? r.code.trim().toUpperCase().match(codeRegex) : null;
      if (match && match[1]) {
        const num = parseInt(match[1], 10);
        if (!isNaN(num) && num > maxNum) {
          maxNum = num;
        }
      }
    }
  } catch (e) {
    console.warn('Error reading sqlite hospital codes:', e);
  }

  return `HOSP-${maxNum + 1}`;
}

// 1. GET /api/auth/departments?hospitalCode=...
// Dynamic department query for entered Hospital ID (used by Doctor login)
authRouter.get('/departments', async (req, res) => {
  const hospitalCode = (req.query.hospitalCode as string || '').trim();
  if (!hospitalCode) {
    return res.status(400).json({ error: 'hospitalCode query parameter is required.' });
  }

  try {
    if (isMongoConnected()) {
      const hospital = await Hospital.findOne({ code: { $regex: new RegExp(`^${hospitalCode}$`, 'i') } }).lean();
      if (!hospital) {
        return res.status(404).json({ error: `Hospital with code "${hospitalCode}" was not found.` });
      }

      const departments = await Department.find({ hospital_id: hospital.id }).sort({ name: 1 }).lean();
      return res.json({
        hospital: {
          id: hospital.id,
          code: hospital.code,
          name: hospital.name,
        },
        departments: departments.map((d) => ({
          id: d.id,
          name: d.name,
          code: d.code,
          capacity: d.capacity,
          is_general: Boolean(d.is_general),
        })),
      });
    }

    // SQLite fallback
    const hospital = db.prepare('SELECT id, code, name FROM hospitals WHERE code = ? COLLATE NOCASE').get(hospitalCode) as any;
    if (!hospital) {
      return res.status(404).json({ error: `Hospital with code "${hospitalCode}" was not found.` });
    }

    const departments = db.prepare('SELECT id, name, code, capacity, is_general FROM departments WHERE hospital_id = ? ORDER BY name ASC').all(hospital.id) as any[];
    return res.json({
      hospital,
      departments: departments.map((d) => ({
        ...d,
        is_general: Boolean(d.is_general),
      })),
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to fetch departments: ' + err.message });
  }
});

// 2. POST /api/auth/register-hospital
// Multi-Hospital registration: Section A (Hospital & Admin) + Section B (Initial Staff Builder)
authRouter.post('/register-hospital', async (req, res) => {
  const {
    hospital_name,
    address,
    phone,
    admin_name,
    admin_email,
    admin_password,
    initial_staff,
  } = req.body;

  if (!hospital_name || !admin_name || !admin_email || !admin_password) {
    return res.status(400).json({
      error: 'Hospital name, admin full name, admin email, and admin password are required.',
    });
  }

  if (admin_password.length < 5) {
    return res.status(400).json({ error: 'Admin password must be at least 5 characters long.' });
  }

  const cleanHospitalName = hospital_name.trim();
  const cleanAdminName = admin_name.trim();
  const cleanAdminEmail = admin_email.trim().toLowerCase();
  const cleanAddress = (address || 'Metro Clinical District').trim();
  const cleanPhone = (phone || '+1 (555) 010-0000').trim();

  try {
    const hospitalCode = await generateNextHospitalCode();
    const hospitalId = 'hosp_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36);
    const adminId = 'usr_adm_' + Math.random().toString(36).substring(2, 9);
    const adminUsername = `adm_${hospitalCode.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
    const adminPasswordHash = bcrypt.hashSync(admin_password, 10);

    // 5 Standard Core Departments
    const coreDepts = [
      { id: 'dept_gen_' + Math.random().toString(36).substring(2, 8), name: 'General Medicine', code: 'GEN', capacity: 12, is_general: true, location: 'Wing A - Ground Floor' },
      { id: 'dept_card_' + Math.random().toString(36).substring(2, 8), name: 'Cardiology', code: 'CARD', capacity: 8, is_general: false, location: 'Wing B - 2nd Floor' },
      { id: 'dept_orth_' + Math.random().toString(36).substring(2, 8), name: 'Orthopedics', code: 'ORTH', capacity: 8, is_general: false, location: 'Wing C - 1st Floor' },
      { id: 'dept_ped_' + Math.random().toString(36).substring(2, 8), name: 'Pediatrics', code: 'PED', capacity: 6, is_general: false, location: 'Wing D - 3rd Floor' },
      { id: 'dept_emrg_' + Math.random().toString(36).substring(2, 8), name: 'Emergency / Triage', code: 'EMRG', capacity: 10, is_general: false, location: 'Wing E - Ground Floor' },
    ];

    // Standard medical resources
    const coreResources = [
      { name: 'ICU Critical Care Beds', category: 'BEDS', total: 6, available: 6, unit: 'units', location: 'ICU Station 1' },
      { name: 'Inpatient Ward Beds', category: 'BEDS', total: 20, available: 20, unit: 'beds', location: 'General Ward' },
      { name: 'Portable Oxygen Cylinders (O2)', category: 'EQUIPMENT', total: 15, available: 15, unit: 'cylinders', location: 'Supply Depot' },
      { name: 'Mechanical Ventilators', category: 'EQUIPMENT', total: 4, available: 4, unit: 'units', location: 'Critical Care' },
      { name: 'Patient Wheelchairs', category: 'MOBILITY', total: 12, available: 12, unit: 'units', location: 'Main Lobby' },
    ];

    // 1. Save Hospital in MongoDB
    if (isMongoConnected()) {
      await Hospital.create({
        id: hospitalId,
        code: hospitalCode,
        name: cleanHospitalName,
        address: cleanAddress,
        phone: cleanPhone,
        config: {
          allowEmergencyOverflow: false,
          timezone: 'UTC',
        },
      });

      // Save Core Departments
      for (const d of coreDepts) {
        await Department.create({
          id: d.id,
          hospital_id: hospitalId,
          name: d.name,
          code: d.code,
          capacity: d.capacity,
          is_general: d.is_general,
          location: d.location,
        });
      }

      // Save Admin
      await User.create({
        id: adminId,
        hospital_id: hospitalId,
        username: adminUsername,
        password_hash: adminPasswordHash,
        role: 'admin',
        full_name: cleanAdminName,
        email: cleanAdminEmail,
        is_active: true,
      });

      // Save Resources
      for (const r of coreResources) {
        await Resource.create({
          id: 'res_' + Math.random().toString(36).substring(2, 9),
          hospital_id: hospitalId,
          name: r.name,
          category: r.category,
          total_quantity: r.total,
          available_quantity: r.available,
          unit: r.unit,
          location: r.location,
        });
      }
    }

    // SQLite Mirror
    db.prepare(`
      INSERT INTO hospitals (id, code, name, address, phone)
      VALUES (?, ?, ?, ?, ?)
    `).run(hospitalId, hospitalCode, cleanHospitalName, cleanAddress, cleanPhone);

    for (const d of coreDepts) {
      db.prepare(`
        INSERT INTO departments (id, hospital_id, name, code, capacity, is_general, location)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(d.id, hospitalId, d.name, d.code, d.capacity, d.is_general ? 1 : 0, d.location);
    }

    db.prepare(`
      INSERT INTO users (id, hospital_id, username, password_hash, role, full_name, email, is_active)
      VALUES (?, ?, ?, ?, 'admin', ?, ?, 1)
    `).run(adminId, hospitalId, adminUsername, adminPasswordHash, cleanAdminName, cleanAdminEmail);

    for (const r of coreResources) {
      const resId = 'res_' + Math.random().toString(36).substring(2, 9);
      db.prepare(`
        INSERT INTO resources (id, hospital_id, name, category, total_quantity, available_quantity, unit, location)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(resId, hospitalId, r.name, r.category, r.total, r.available, r.unit, r.location);
    }

    // Process Initial Staff Member builder rows (Section B)
    const createdStaffList: Array<{ full_name: string; role: string; department?: string }> = [];

    if (Array.isArray(initial_staff) && initial_staff.length > 0) {
      for (const staff of initial_staff) {
        if (!staff.full_name || !staff.password) continue;

        const sRole = staff.role === 'doctor' ? 'doctor' : 'receptionist';
        const sId = 'usr_' + (sRole === 'doctor' ? 'doc_' : 'rec_') + Math.random().toString(36).substring(2, 9);
        const sUsername = `${sRole === 'doctor' ? 'dr' : 'rec'}_${Math.random().toString(36).substring(2, 8)}`;
        const sHash = bcrypt.hashSync(staff.password, 10);
        let sDeptId: string | null = null;
        let sDeptName: string | undefined = undefined;

        if (sRole === 'doctor') {
          // Match specified department id or default to core General Medicine
          const matchedDept = coreDepts.find((cd) => cd.id === staff.department_id || cd.name.toLowerCase() === (staff.department_name || '').toLowerCase()) || coreDepts[0];
          sDeptId = matchedDept.id;
          sDeptName = matchedDept.name;
        }

        if (isMongoConnected()) {
          await User.create({
            id: sId,
            hospital_id: hospitalId,
            username: sUsername,
            password_hash: sHash,
            role: sRole,
            full_name: staff.full_name.trim(),
            department_id: sDeptId,
            is_active: true,
          });
        }

        db.prepare(`
          INSERT INTO users (id, hospital_id, username, password_hash, role, full_name, department_id, is_active)
          VALUES (?, ?, ?, ?, ?, ?, ?, 1)
        `).run(sId, hospitalId, sUsername, sHash, sRole, staff.full_name.trim(), sDeptId);

        createdStaffList.push({
          full_name: staff.full_name.trim(),
          role: sRole,
          department: sDeptName,
        });
      }
    } else {
      // If no initial staff specified, provision 1 default receptionist so the hospital desk is operational immediately
      const defaultRecId = 'usr_rec_' + Math.random().toString(36).substring(2, 9);
      const defaultRecPass = 'recept123';
      const defaultRecHash = bcrypt.hashSync(defaultRecPass, 10);

      if (isMongoConnected()) {
        await User.create({
          id: defaultRecId,
          hospital_id: hospitalId,
          username: `rec_${hospitalCode.toLowerCase()}`,
          password_hash: defaultRecHash,
          role: 'receptionist',
          full_name: `${cleanHospitalName} Reception Team`,
          is_active: true,
        });
      }

      db.prepare(`
        INSERT INTO users (id, hospital_id, username, password_hash, role, full_name, is_active)
        VALUES (?, ?, ?, ?, 'receptionist', ?, 1)
      `).run(defaultRecId, hospitalId, `rec_${hospitalCode.toLowerCase()}`, defaultRecHash, `${cleanHospitalName} Reception Team`);

      createdStaffList.push({
        full_name: `${cleanHospitalName} Reception Team`,
        role: 'receptionist',
      });
    }

    logAudit(hospitalId, adminId, cleanAdminName, 'REGISTER_HOSPITAL', 'HOSPITAL', hospitalId, `Provisioned new hospital tenant ${hospitalCode} ("${cleanHospitalName}")`);

    return res.status(201).json({
      success: true,
      message: 'Hospital registered successfully! Your unique Hospital ID has been provisioned.',
      hospital: {
        id: hospitalId,
        code: hospitalCode,
        name: cleanHospitalName,
        address: cleanAddress,
        phone: cleanPhone,
        admin_email: cleanAdminEmail,
        staff_count: createdStaffList.length,
        initial_staff: createdStaffList,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Registration failed: ' + err.message });
  }
});

// 3. POST /api/auth/login-admin
// Requires: Hospital ID + Admin Email + Admin Password
authRouter.post('/login-admin', async (req, res) => {
  const { hospitalCode, email, username, password } = req.body;

  if (!password) {
    return res.status(400).json({ error: 'Password is required.' });
  }

  try {
    // Branch A: Standard multi-hospital login (Hospital ID + Email)
    if (hospitalCode && (email || username)) {
      const cleanCode = hospitalCode.trim();
      const identifier = (email || username).trim().toLowerCase();

      if (isMongoConnected()) {
        const hospital = await Hospital.findOne({ code: { $regex: new RegExp(`^${cleanCode}$`, 'i') } }).lean();
        if (!hospital) {
          return res.status(401).json({ error: `Hospital ID "${cleanCode}" not found. Verify your Hospital ID.` });
        }

        const user = await User.findOne({
          hospital_id: hospital.id,
          role: 'admin',
          $or: [
            { email: { $regex: new RegExp(`^${identifier}$`, 'i') } },
            { username: { $regex: new RegExp(`^${identifier}$`, 'i') } },
          ],
        }).lean();

        if (!user || !bcrypt.compareSync(password, user.password_hash)) {
          return res.status(401).json({ error: 'Invalid admin credentials for this hospital.' });
        }

        if (user.is_active === false) {
          return res.status(403).json({ error: 'This administrative account has been deactivated.' });
        }

        const token = generateToken({
          id: user.id,
          hospital_id: user.hospital_id,
          username: user.username,
          role: user.role,
          full_name: user.full_name,
          department_id: null,
          hospital_code: hospital.code,
          hospital_name: hospital.name,
        });

        logAudit(user.hospital_id, user.id, user.full_name, 'LOGIN', 'USER', user.id, `Admin signed in for ${hospital.code}`);

        return res.json({
          token,
          user: {
            id: user.id,
            username: user.username,
            email: user.email,
            role: user.role,
            full_name: user.full_name,
            department_id: null,
            hospital_code: hospital.code,
            hospital_name: hospital.name,
          },
        });
      }

      // SQLite Fallback
      const hospital = db.prepare('SELECT id, code, name FROM hospitals WHERE code = ? COLLATE NOCASE').get(cleanCode) as any;
      if (!hospital) {
        return res.status(401).json({ error: `Hospital ID "${cleanCode}" not found.` });
      }

      const user = db.prepare(`
        SELECT u.*, h.code as hospital_code, h.name as hospital_name
        FROM users u
        JOIN hospitals h ON u.hospital_id = h.id
        WHERE u.hospital_id = ? AND u.role = 'admin' AND (LOWER(u.email) = ? OR LOWER(u.username) = ?)
      `).get(hospital.id, identifier, identifier) as any;

      if (!user || !bcrypt.compareSync(password, user.password_hash)) {
        return res.status(401).json({ error: 'Invalid admin credentials for this hospital.' });
      }

      const token = generateToken({
        id: user.id,
        hospital_id: user.hospital_id,
        username: user.username,
        role: user.role,
        full_name: user.full_name,
        department_id: null,
        hospital_code: user.hospital_code,
        hospital_name: user.hospital_name,
      });

      logAudit(user.hospital_id, user.id, user.full_name, 'LOGIN', 'USER', user.id, `Admin signed in for ${user.hospital_code}`);

      return res.json({
        token,
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          role: user.role,
          full_name: user.full_name,
          department_id: null,
          hospital_code: user.hospital_code,
          hospital_name: user.hospital_name,
        },
      });
    }

    // Branch B: Direct username fallback (e.g. legacy 'admin')
    if (username) {
      const cleanUser = username.trim().toLowerCase();

      if (isMongoConnected()) {
        const user = await User.findOne({ username: cleanUser, role: 'admin' }).lean();
        if (!user || !bcrypt.compareSync(password, user.password_hash)) {
          return res.status(401).json({ error: 'Invalid admin credentials.' });
        }

        const hospital = await Hospital.findOne({ id: user.hospital_id }).lean();
        const token = generateToken({
          id: user.id,
          hospital_id: user.hospital_id,
          username: user.username,
          role: user.role,
          full_name: user.full_name,
          department_id: null,
          hospital_code: hospital?.code || 'HOSP-701',
          hospital_name: hospital?.name || 'Medical Center',
        });

        return res.json({
          token,
          user: {
            id: user.id,
            username: user.username,
            role: user.role,
            full_name: user.full_name,
            department_id: null,
            hospital_code: hospital?.code || 'HOSP-701',
            hospital_name: hospital?.name || 'Medical Center',
          },
        });
      }

      const user = db.prepare(`
        SELECT u.*, h.code as hospital_code, h.name as hospital_name
        FROM users u
        JOIN hospitals h ON u.hospital_id = h.id
        WHERE LOWER(u.username) = ? AND u.role = 'admin'
      `).get(cleanUser) as any;

      if (!user || !bcrypt.compareSync(password, user.password_hash)) {
        return res.status(401).json({ error: 'Invalid admin credentials.' });
      }

      const token = generateToken({
        id: user.id,
        hospital_id: user.hospital_id,
        username: user.username,
        role: user.role,
        full_name: user.full_name,
        department_id: null,
        hospital_code: user.hospital_code,
        hospital_name: user.hospital_name,
      });

      return res.json({
        token,
        user: {
          id: user.id,
          username: user.username,
          role: user.role,
          full_name: user.full_name,
          department_id: null,
          hospital_code: user.hospital_code,
          hospital_name: user.hospital_name,
        },
      });
    }

    return res.status(400).json({ error: 'Hospital ID, Admin Email, and Password are required.' });
  } catch (err: any) {
    return res.status(500).json({ error: 'Admin authentication failed: ' + err.message });
  }
});

// 4. POST /api/auth/login-receptionist
// NO username field required! Accepts: Hospital ID + Password
authRouter.post('/login-receptionist', async (req, res) => {
  const { hospitalCode, password, username } = req.body;

  if (!hospitalCode || !password) {
    return res.status(400).json({ error: 'Hospital ID and Receptionist Password are required.' });
  }

  const cleanCode = hospitalCode.trim();

  try {
    if (isMongoConnected()) {
      const hospital = await Hospital.findOne({ code: { $regex: new RegExp(`^${cleanCode}$`, 'i') } }).lean();
      if (!hospital) {
        return res.status(401).json({ error: `Hospital ID "${cleanCode}" not found. Verify your Hospital ID.` });
      }

      // If a specific username was passed (optional), query that user first
      if (username && username.trim()) {
        const specificUser = await User.findOne({
          hospital_id: hospital.id,
          role: 'receptionist',
          username: username.trim().toLowerCase(),
        }).lean();

        if (specificUser && bcrypt.compareSync(password, specificUser.password_hash)) {
          if (specificUser.is_active === false) {
            return res.status(403).json({ error: 'This receptionist account has been deactivated.' });
          }

          const token = generateToken({
            id: specificUser.id,
            hospital_id: hospital.id,
            username: specificUser.username,
            role: 'receptionist',
            full_name: specificUser.full_name,
            department_id: null,
            hospital_code: hospital.code,
            hospital_name: hospital.name,
          });

          return res.json({
            token,
            user: {
              id: specificUser.id,
              username: specificUser.username,
              role: 'receptionist',
              full_name: specificUser.full_name,
              department_id: null,
              hospital_code: hospital.code,
              hospital_name: hospital.name,
            },
          });
        }
      }

      // Resolution without username: check all active receptionists in this hospital
      const receptionists = await User.find({
        hospital_id: hospital.id,
        role: 'receptionist',
        is_active: { $ne: false },
      }).lean();

      let matchedUser: any = null;
      for (const rec of receptionists) {
        if (bcrypt.compareSync(password, rec.password_hash)) {
          matchedUser = rec;
          break;
        }
      }

      if (!matchedUser) {
        return res.status(401).json({ error: `Invalid receptionist password for Hospital ${hospital.code}.` });
      }

      const token = generateToken({
        id: matchedUser.id,
        hospital_id: hospital.id,
        username: matchedUser.username,
        role: 'receptionist',
        full_name: matchedUser.full_name,
        department_id: null,
        hospital_code: hospital.code,
        hospital_name: hospital.name,
      });

      logAudit(hospital.id, matchedUser.id, matchedUser.full_name, 'LOGIN', 'USER', matchedUser.id, `Receptionist "${matchedUser.full_name}" authenticated for ${hospital.code}`);

      return res.json({
        token,
        user: {
          id: matchedUser.id,
          username: matchedUser.username,
          role: 'receptionist',
          full_name: matchedUser.full_name,
          department_id: null,
          hospital_code: hospital.code,
          hospital_name: hospital.name,
        },
      });
    }

    // SQLite Fallback
    const hospital = db.prepare('SELECT id, code, name FROM hospitals WHERE code = ? COLLATE NOCASE').get(cleanCode) as any;
    if (!hospital) {
      return res.status(401).json({ error: `Hospital ID "${cleanCode}" not found.` });
    }

    const receptionists = db.prepare(`
      SELECT * FROM users
      WHERE hospital_id = ? AND role = 'receptionist' AND COALESCE(is_active, 1) = 1
    `).all(hospital.id) as any[];

    let matchedUser: any = null;
    for (const rec of receptionists) {
      if (bcrypt.compareSync(password, rec.password_hash)) {
        matchedUser = rec;
        break;
      }
    }

    if (!matchedUser) {
      return res.status(401).json({ error: `Invalid receptionist credentials for Hospital ${hospital.code}.` });
    }

    const token = generateToken({
      id: matchedUser.id,
      hospital_id: hospital.id,
      username: matchedUser.username,
      role: 'receptionist',
      full_name: matchedUser.full_name,
      department_id: null,
      hospital_code: hospital.code,
      hospital_name: hospital.name,
    });

    return res.json({
      token,
      user: {
        id: matchedUser.id,
        username: matchedUser.username,
        role: 'receptionist',
        full_name: matchedUser.full_name,
        department_id: null,
        hospital_code: hospital.code,
        hospital_name: hospital.name,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Receptionist login failed: ' + err.message });
  }
});

// 5. POST /api/auth/login-doctor
// NO username field required! Accepts: Hospital ID + Department ID + Doctor Password
authRouter.post('/login-doctor', async (req, res) => {
  const { hospitalCode, departmentId, department_id, password, username } = req.body;
  const targetDeptId = departmentId || department_id;

  if (!password) {
    return res.status(400).json({ error: 'Doctor password is required.' });
  }

  try {
    // Standard flow: Hospital ID + Department Selection + Password
    if (hospitalCode && targetDeptId) {
      const cleanCode = hospitalCode.trim();

      if (isMongoConnected()) {
        const hospital = await Hospital.findOne({ code: { $regex: new RegExp(`^${cleanCode}$`, 'i') } }).lean();
        if (!hospital) {
          return res.status(401).json({ error: `Hospital ID "${cleanCode}" not found.` });
        }

        const dept = await Department.findOne({
          hospital_id: hospital.id,
          $or: [{ id: targetDeptId }, { code: targetDeptId.toUpperCase() }],
        }).lean();

        if (!dept) {
          return res.status(401).json({ error: 'Selected department not found in this hospital.' });
        }

        // Query active doctors assigned to this department
        const doctors = await User.find({
          hospital_id: hospital.id,
          department_id: dept.id,
          role: 'doctor',
          is_active: { $ne: false },
        }).lean();

        let matchedDoctor: any = null;
        for (const doc of doctors) {
          if (bcrypt.compareSync(password, doc.password_hash)) {
            matchedDoctor = doc;
            break;
          }
        }

        if (!matchedDoctor) {
          return res.status(401).json({ error: `Invalid doctor password for ${dept.name} department at ${hospital.code}.` });
        }

        const token = generateToken({
          id: matchedDoctor.id,
          hospital_id: hospital.id,
          username: matchedDoctor.username,
          role: 'doctor',
          full_name: matchedDoctor.full_name,
          department_id: dept.id,
          hospital_code: hospital.code,
          hospital_name: hospital.name,
        });

        logAudit(hospital.id, matchedDoctor.id, matchedDoctor.full_name, 'LOGIN', 'USER', matchedDoctor.id, `Doctor ${matchedDoctor.full_name} logged into ${dept.name} for ${hospital.code}`);

        return res.json({
          token,
          user: {
            id: matchedDoctor.id,
            username: matchedDoctor.username,
            role: 'doctor',
            full_name: matchedDoctor.full_name,
            department_id: dept.id,
            department_name: dept.name,
            department_code: dept.code,
            hospital_code: hospital.code,
            hospital_name: hospital.name,
          },
        });
      }

      // SQLite Fallback
      const hospital = db.prepare('SELECT id, code, name FROM hospitals WHERE code = ? COLLATE NOCASE').get(cleanCode) as any;
      if (!hospital) {
        return res.status(401).json({ error: `Hospital ID "${cleanCode}" not found.` });
      }

      const dept = db.prepare('SELECT id, name, code FROM departments WHERE hospital_id = ? AND (id = ? OR code = ?)').get(hospital.id, targetDeptId, targetDeptId.toUpperCase()) as any;
      if (!dept) {
        return res.status(401).json({ error: 'Selected department not found in this hospital.' });
      }

      const doctors = db.prepare(`
        SELECT * FROM users
        WHERE hospital_id = ? AND department_id = ? AND role = 'doctor' AND COALESCE(is_active, 1) = 1
      `).all(hospital.id, dept.id) as any[];

      let matchedDoctor: any = null;
      for (const doc of doctors) {
        if (bcrypt.compareSync(password, doc.password_hash)) {
          matchedDoctor = doc;
          break;
        }
      }

      if (!matchedDoctor) {
        return res.status(401).json({ error: `Invalid doctor password for ${dept.name} department.` });
      }

      const token = generateToken({
        id: matchedDoctor.id,
        hospital_id: hospital.id,
        username: matchedDoctor.username,
        role: 'doctor',
        full_name: matchedDoctor.full_name,
        department_id: dept.id,
        hospital_code: hospital.code,
        hospital_name: hospital.name,
      });

      return res.json({
        token,
        user: {
          id: matchedDoctor.id,
          username: matchedDoctor.username,
          role: 'doctor',
          full_name: matchedDoctor.full_name,
          department_id: dept.id,
          department_name: dept.name,
          department_code: dept.code,
          hospital_code: hospital.code,
          hospital_name: hospital.name,
        },
      });
    }

    // Fallback: Legacy username + password (e.g. dr.cardio)
    if (username) {
      const cleanUser = username.trim().toLowerCase();

      if (isMongoConnected()) {
        const user = await User.findOne({ username: cleanUser, role: 'doctor' }).lean();
        if (!user || !bcrypt.compareSync(password, user.password_hash)) {
          return res.status(401).json({ error: 'Invalid doctor credentials.' });
        }

        const hospital = await Hospital.findOne({ id: user.hospital_id }).lean();
        let deptName = 'General';
        let deptCode = 'GEN';

        if (user.department_id) {
          const dept = await Department.findOne({ id: user.department_id }).lean();
          if (dept) {
            deptName = dept.name;
            deptCode = dept.code;
          }
        }

        const token = generateToken({
          id: user.id,
          hospital_id: user.hospital_id,
          username: user.username,
          role: user.role,
          full_name: user.full_name,
          department_id: user.department_id || null,
          hospital_code: hospital?.code || 'HOSP-701',
          hospital_name: hospital?.name || 'Medical Center',
        });

        return res.json({
          token,
          user: {
            id: user.id,
            username: user.username,
            role: user.role,
            full_name: user.full_name,
            department_id: user.department_id,
            department_name: deptName,
            department_code: deptCode,
            hospital_code: hospital?.code || 'HOSP-701',
            hospital_name: hospital?.name || 'Medical Center',
          },
        });
      }

      const user = db.prepare(`
        SELECT u.*, h.code as hospital_code, h.name as hospital_name, d.name as department_name, d.code as department_code
        FROM users u
        JOIN hospitals h ON u.hospital_id = h.id
        LEFT JOIN departments d ON u.department_id = d.id
        WHERE LOWER(u.username) = ? AND u.role = 'doctor'
      `).get(cleanUser) as any;

      if (!user || !bcrypt.compareSync(password, user.password_hash)) {
        return res.status(401).json({ error: 'Invalid doctor credentials.' });
      }

      const token = generateToken({
        id: user.id,
        hospital_id: user.hospital_id,
        username: user.username,
        role: user.role,
        full_name: user.full_name,
        department_id: user.department_id,
        hospital_code: user.hospital_code,
        hospital_name: user.hospital_name,
      });

      return res.json({
        token,
        user: {
          id: user.id,
          username: user.username,
          role: user.role,
          full_name: user.full_name,
          department_id: user.department_id,
          department_name: user.department_name,
          department_code: user.department_code,
          hospital_code: user.hospital_code,
          hospital_name: user.hospital_name,
        },
      });
    }

    return res.status(400).json({ error: 'Hospital ID, Department, and Password are required.' });
  } catch (err: any) {
    return res.status(500).json({ error: 'Doctor login failed: ' + err.message });
  }
});

// 6. GET /api/auth/me - Current user profile
authRouter.get('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (isMongoConnected()) {
      const user = await User.findOne({ id: req.user!.id }).lean();
      if (!user) {
        return res.status(404).json({ error: 'User record not found.' });
      }

      const hospital = await Hospital.findOne({ id: user.hospital_id }).lean();
      let departmentName = null;
      let departmentCode = null;

      if (user.department_id) {
        const dept = await Department.findOne({ id: user.department_id }).lean();
        if (dept) {
          departmentName = dept.name;
          departmentCode = dept.code;
        }
      }

      return res.json({
        user: {
          id: user.id,
          hospital_id: user.hospital_id,
          username: user.username,
          role: user.role,
          full_name: user.full_name,
          email: user.email || null,
          department_id: user.department_id || null,
          department_name: departmentName,
          department_code: departmentCode,
          hospital_code: hospital?.code || req.user!.hospital_code,
          hospital_name: hospital?.name || req.user!.hospital_name,
        },
      });
    }

    const user = db.prepare(`
      SELECT u.id, u.hospital_id, u.username, u.role, u.full_name, u.department_id, u.email,
             h.code as hospital_code, h.name as hospital_name,
             d.name as department_name, d.code as department_code
      FROM users u
      JOIN hospitals h ON u.hospital_id = h.id
      LEFT JOIN departments d ON u.department_id = d.id
      WHERE u.id = ?
    `).get(req.user!.id) as any;

    if (!user) {
      return res.status(404).json({ error: 'User record not found.' });
    }

    return res.json({ user });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to retrieve profile: ' + err.message });
  }
});
