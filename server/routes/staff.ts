import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { requireAuth, requireRole, AuthenticatedRequest } from '../auth.ts';
import { db, logAudit } from '../db.ts';
import { isMongoConnected } from '../mongodb.ts';
import { User, Department, AuditLog } from '../models/index.ts';

export const staffRouter = Router();

staffRouter.use(requireAuth);
staffRouter.use(requireRole(['admin']));

// GET /api/staff - List all staff for the admin's hospital
staffRouter.get('/', async (req: AuthenticatedRequest, res) => {
  const hospitalId = req.user!.hospital_id;

  try {
    if (isMongoConnected()) {
      const staffList = await User.find({
        hospital_id: hospitalId,
        role: { $in: ['receptionist', 'doctor'] },
      })
        .sort({ createdAt: -1 })
        .lean();

      // Fetch departments for department name lookup
      const departments = await Department.find({ hospital_id: hospitalId }).lean();
      const deptMap = new Map(departments.map((d) => [d.id, d]));

      const formatted = staffList.map((s) => {
        const dept = s.department_id ? deptMap.get(s.department_id) : null;
        return {
          id: s.id,
          hospital_id: s.hospital_id,
          username: s.username,
          full_name: s.full_name,
          role: s.role,
          department_id: s.department_id || null,
          department_name: dept ? dept.name : null,
          department_code: dept ? dept.code : null,
          is_active: s.is_active !== false,
          createdAt: s.createdAt,
        };
      });

      return res.json({ staff: formatted });
    }

    // Fallback SQLite
    const staffList = db.prepare(`
      SELECT u.id, u.hospital_id, u.username, u.full_name, u.role, u.department_id,
             COALESCE(u.is_active, 1) as is_active, u.created_at as createdAt,
             d.name as department_name, d.code as department_code
      FROM users u
      LEFT JOIN departments d ON u.department_id = d.id
      WHERE u.hospital_id = ? AND u.role IN ('receptionist', 'doctor')
      ORDER BY u.created_at DESC
    `).all(hospitalId) as any[];

    const formatted = staffList.map((s) => ({
      ...s,
      is_active: Boolean(s.is_active),
    }));

    return res.json({ staff: formatted });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to fetch staff members: ' + err.message });
  }
});

// POST /api/staff/receptionist - Add a new receptionist
staffRouter.post('/receptionist', async (req: AuthenticatedRequest, res) => {
  const hospitalId = req.user!.hospital_id;
  const { full_name, password } = req.body;

  if (!full_name || !password) {
    return res.status(400).json({ error: 'Full name and password are required.' });
  }

  if (password.length < 4) {
    return res.status(400).json({ error: 'Password must be at least 4 characters.' });
  }

  const staffId = 'usr_rec_' + Math.random().toString(36).substring(2, 9);
  const username = `rec_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`;
  const passwordHash = bcrypt.hashSync(password, 10);
  const cleanName = full_name.trim();

  try {
    if (isMongoConnected()) {
      await User.create({
        id: staffId,
        hospital_id: hospitalId,
        username,
        password_hash: passwordHash,
        role: 'receptionist',
        full_name: cleanName,
        department_id: null,
        is_active: true,
      });

      await AuditLog.create({
        id: 'aud_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
        hospital_id: hospitalId,
        user_id: req.user!.id,
        user_name: req.user!.full_name,
        action: 'CREATE_STAFF',
        entity_type: 'USER',
        entity_id: staffId,
        details: `Created receptionist staff account for "${cleanName}"`,
      }).catch(() => {});
    }

    // SQLite Mirror
    db.prepare(`
      INSERT INTO users (id, hospital_id, username, password_hash, role, full_name, is_active)
      VALUES (?, ?, ?, ?, 'receptionist', ?, 1)
    `).run(staffId, hospitalId, username, passwordHash, cleanName);

    logAudit(hospitalId, req.user!.id, req.user!.full_name, 'CREATE_STAFF', 'USER', staffId, `Created receptionist "${cleanName}"`);

    return res.status(201).json({
      success: true,
      staff: {
        id: staffId,
        hospital_id: hospitalId,
        username,
        full_name: cleanName,
        role: 'receptionist',
        department_id: null,
        is_active: true,
        createdAt: new Date().toISOString(),
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to create receptionist: ' + err.message });
  }
});

// POST /api/staff/doctor - Add a new doctor
staffRouter.post('/doctor', async (req: AuthenticatedRequest, res) => {
  const hospitalId = req.user!.hospital_id;
  const { full_name, department_id, password } = req.body;

  if (!full_name || !department_id || !password) {
    return res.status(400).json({ error: 'Full name, department, and password are required.' });
  }

  if (password.length < 4) {
    return res.status(400).json({ error: 'Password must be at least 4 characters.' });
  }

  const staffId = 'usr_doc_' + Math.random().toString(36).substring(2, 9);
  const username = `dr_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`;
  const passwordHash = bcrypt.hashSync(password, 10);
  const cleanName = full_name.trim();

  try {
    let deptName = 'Assigned Department';
    let deptCode = 'DEPT';

    if (isMongoConnected()) {
      const dept = await Department.findOne({ id: department_id, hospital_id: hospitalId }).lean();
      if (!dept) {
        return res.status(400).json({ error: 'Specified department does not exist in your hospital.' });
      }
      deptName = dept.name;
      deptCode = dept.code;

      await User.create({
        id: staffId,
        hospital_id: hospitalId,
        username,
        password_hash: passwordHash,
        role: 'doctor',
        full_name: cleanName,
        department_id: dept.id,
        is_active: true,
      });

      await AuditLog.create({
        id: 'aud_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
        hospital_id: hospitalId,
        user_id: req.user!.id,
        user_name: req.user!.full_name,
        action: 'CREATE_STAFF',
        entity_type: 'USER',
        entity_id: staffId,
        details: `Created doctor staff account for "Dr. ${cleanName}" in department ${deptName}`,
      }).catch(() => {});
    }

    // SQLite Mirror
    const dept = db.prepare('SELECT id, name, code FROM departments WHERE id = ? AND hospital_id = ?').get(department_id, hospitalId) as any;
    if (dept) {
      deptName = dept.name;
      deptCode = dept.code;
    }

    db.prepare(`
      INSERT INTO users (id, hospital_id, username, password_hash, role, full_name, department_id, is_active)
      VALUES (?, ?, ?, ?, 'doctor', ?, ?, 1)
    `).run(staffId, hospitalId, username, passwordHash, cleanName, department_id);

    logAudit(hospitalId, req.user!.id, req.user!.full_name, 'CREATE_STAFF', 'USER', staffId, `Created doctor "${cleanName}" in department ${deptName}`);

    return res.status(201).json({
      success: true,
      staff: {
        id: staffId,
        hospital_id: hospitalId,
        username,
        full_name: cleanName,
        role: 'doctor',
        department_id,
        department_name: deptName,
        department_code: deptCode,
        is_active: true,
        createdAt: new Date().toISOString(),
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to create doctor: ' + err.message });
  }
});

// PATCH /api/staff/:id/password - Reset staff password
staffRouter.patch('/:id/password', async (req: AuthenticatedRequest, res) => {
  const hospitalId = req.user!.hospital_id;
  const { id } = req.params;
  const { new_password } = req.body;

  if (!new_password || new_password.length < 4) {
    return res.status(400).json({ error: 'New password must be at least 4 characters long.' });
  }

  const newHash = bcrypt.hashSync(new_password, 10);

  try {
    if (isMongoConnected()) {
      const user = await User.findOne({ id, hospital_id: hospitalId });
      if (!user) {
        return res.status(404).json({ error: 'Staff account not found in this hospital.' });
      }
      user.password_hash = newHash;
      await user.save();

      await AuditLog.create({
        id: 'aud_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
        hospital_id: hospitalId,
        user_id: req.user!.id,
        user_name: req.user!.full_name,
        action: 'UPDATE_STAFF',
        entity_type: 'USER',
        entity_id: id,
        details: `Reset password for staff member "${user.full_name}"`,
      }).catch(() => {});
    }

    db.prepare('UPDATE users SET password_hash = ? WHERE id = ? AND hospital_id = ?').run(newHash, id, hospitalId);
    logAudit(hospitalId, req.user!.id, req.user!.full_name, 'UPDATE_STAFF', 'USER', id, 'Reset password for staff member');

    return res.json({ success: true, message: 'Password updated successfully.' });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to reset password: ' + err.message });
  }
});

// PATCH /api/staff/:id/status - Toggle active/inactive
staffRouter.patch('/:id/status', async (req: AuthenticatedRequest, res) => {
  const hospitalId = req.user!.hospital_id;
  const { id } = req.params;
  const { is_active } = req.body;

  if (typeof is_active !== 'boolean') {
    return res.status(400).json({ error: 'is_active boolean flag is required.' });
  }

  try {
    if (isMongoConnected()) {
      const user = await User.findOne({ id, hospital_id: hospitalId });
      if (!user) {
        return res.status(404).json({ error: 'Staff account not found.' });
      }
      user.is_active = is_active;
      await user.save();

      await AuditLog.create({
        id: 'aud_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
        hospital_id: hospitalId,
        user_id: req.user!.id,
        user_name: req.user!.full_name,
        action: 'UPDATE_STAFF',
        entity_type: 'USER',
        entity_id: id,
        details: `${is_active ? 'Activated' : 'Deactivated'} staff member "${user.full_name}"`,
      }).catch(() => {});
    }

    db.prepare('UPDATE users SET is_active = ? WHERE id = ? AND hospital_id = ?').run(is_active ? 1 : 0, id, hospitalId);
    logAudit(hospitalId, req.user!.id, req.user!.full_name, 'UPDATE_STAFF', 'USER', id, `${is_active ? 'Activated' : 'Deactivated'} staff account`);

    return res.json({ success: true, is_active });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to update staff status: ' + err.message });
  }
});

// PATCH /api/staff/:id/department - Change doctor department
staffRouter.patch('/:id/department', async (req: AuthenticatedRequest, res) => {
  const hospitalId = req.user!.hospital_id;
  const { id } = req.params;
  const { department_id } = req.body;

  if (!department_id) {
    return res.status(400).json({ error: 'department_id is required.' });
  }

  try {
    let deptName = '';

    if (isMongoConnected()) {
      const dept = await Department.findOne({ id: department_id, hospital_id: hospitalId }).lean();
      if (!dept) {
        return res.status(400).json({ error: 'Department does not exist in your hospital.' });
      }
      deptName = dept.name;

      const user = await User.findOne({ id, hospital_id: hospitalId, role: 'doctor' });
      if (!user) {
        return res.status(404).json({ error: 'Doctor account not found.' });
      }
      user.department_id = department_id;
      await user.save();

      await AuditLog.create({
        id: 'aud_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
        hospital_id: hospitalId,
        user_id: req.user!.id,
        user_name: req.user!.full_name,
        action: 'UPDATE_STAFF',
        entity_type: 'USER',
        entity_id: id,
        details: `Reassigned doctor "${user.full_name}" to department ${deptName}`,
      }).catch(() => {});
    }

    db.prepare('UPDATE users SET department_id = ? WHERE id = ? AND hospital_id = ? AND role = "doctor"').run(department_id, id, hospitalId);
    logAudit(hospitalId, req.user!.id, req.user!.full_name, 'UPDATE_STAFF', 'USER', id, `Reassigned doctor to department ${deptName}`);

    return res.json({ success: true, department_id, department_name: deptName });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to reassign department: ' + err.message });
  }
});

// DELETE /api/staff/:id - Remove staff member
staffRouter.delete('/:id', async (req: AuthenticatedRequest, res) => {
  const hospitalId = req.user!.hospital_id;
  const { id } = req.params;

  if (id === req.user!.id) {
    return res.status(400).json({ error: 'Cannot delete the active administrator account.' });
  }

  try {
    let targetName = 'Staff member';
    if (isMongoConnected()) {
      const user = await User.findOne({ id, hospital_id: hospitalId });
      if (!user) {
        return res.status(404).json({ error: 'Staff account not found.' });
      }
      if (user.role === 'admin') {
        return res.status(403).json({ error: 'Cannot delete administrative accounts.' });
      }
      targetName = user.full_name;
      await User.deleteOne({ id, hospital_id: hospitalId });

      await AuditLog.create({
        id: 'aud_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
        hospital_id: hospitalId,
        user_id: req.user!.id,
        user_name: req.user!.full_name,
        action: 'DELETE_STAFF',
        entity_type: 'USER',
        entity_id: id,
        details: `Removed staff account "${targetName}" (${user.role})`,
      }).catch(() => {});
    }

    db.prepare('DELETE FROM users WHERE id = ? AND hospital_id = ? AND role != "admin"').run(id, hospitalId);
    logAudit(hospitalId, req.user!.id, req.user!.full_name, 'DELETE_STAFF', 'USER', id, `Removed staff account "${targetName}"`);

    return res.json({ success: true, message: 'Staff member removed successfully.' });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to delete staff account: ' + err.message });
  }
});
