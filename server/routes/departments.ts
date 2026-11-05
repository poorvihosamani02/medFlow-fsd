import { Router } from 'express';
import { db, logAudit } from '../db.ts';
import { requireAuth, requireRole, AuthenticatedRequest } from '../auth.ts';
import { isMongoConnected } from '../mongodb.ts';
import { Department, Queue, User, AuditLog } from '../models/index.ts';

export const departmentsRouter = Router();

// Get departments with active occupancy and capacity calculations
departmentsRouter.get('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  const hospitalId = req.user!.hospital_id;

  try {
    if (isMongoConnected()) {
      const depts = await Department.find({ hospital_id: hospitalId }).sort({ name: 1 }).lean();

      const formatted = await Promise.all(
        depts.map(async (d) => {
          const [currentOccupancy, waitingCount, inConsultCount, doctor] = await Promise.all([
            Queue.countDocuments({
              hospital_id: hospitalId,
              department_id: d.id,
              status: { $in: ['WAITING', 'IN_CONSULTATION'] },
            }),
            Queue.countDocuments({
              hospital_id: hospitalId,
              department_id: d.id,
              status: 'WAITING',
            }),
            Queue.countDocuments({
              hospital_id: hospitalId,
              department_id: d.id,
              status: 'IN_CONSULTATION',
            }),
            User.findOne({ hospital_id: hospitalId, department_id: d.id, role: 'doctor' }).lean(),
          ]);

          const availableSlots = Math.max(0, d.capacity - currentOccupancy);
          return {
            id: d.id,
            hospital_id: d.hospital_id,
            name: d.name,
            code: d.code,
            capacity: d.capacity,
            location: d.location || 'Hospital Main Building',
            is_general: d.is_general || d.code === 'GEN',
            current_occupancy: currentOccupancy,
            waiting_count: waitingCount,
            in_consultation_count: inConsultCount,
            assigned_doctor_name: doctor?.full_name || 'Assigned Physician',
            available_slots: availableSlots,
            is_full: availableSlots <= 0,
            utilization_pct: Math.min(100, Math.round((currentOccupancy / (d.capacity || 1)) * 100)),
          };
        })
      );

      return res.json({ departments: formatted });
    }

    // Fallback if Mongo is disconnected
    const departments = db.prepare(`
      SELECT d.id, d.hospital_id, d.name, d.code, d.capacity, d.location,
        (
          SELECT COUNT(*)
          FROM queues q
          WHERE q.department_id = d.id
            AND q.status IN ('WAITING', 'IN_CONSULTATION')
        ) as current_occupancy,
        (
          SELECT COUNT(*)
          FROM queues q
          WHERE q.department_id = d.id
            AND q.status = 'WAITING'
        ) as waiting_count,
        (
          SELECT COUNT(*)
          FROM queues q
          WHERE q.department_id = d.id
            AND q.status = 'IN_CONSULTATION'
        ) as in_consultation_count,
        (
          SELECT u.full_name
          FROM users u
          WHERE u.department_id = d.id AND u.role = 'doctor'
          LIMIT 1
        ) as assigned_doctor_name
      FROM departments d
      WHERE d.hospital_id = ?
      ORDER BY d.name ASC
    `).all(hospitalId) as any[];

    const formatted = departments.map((dept) => {
      const availableSlots = Math.max(0, dept.capacity - dept.current_occupancy);
      return {
        ...dept,
        available_slots: availableSlots,
        is_full: availableSlots <= 0,
        utilization_pct: Math.min(100, Math.round((dept.current_occupancy / (dept.capacity || 1)) * 100)),
      };
    });

    return res.json({ departments: formatted });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to fetch departments: ' + err.message });
  }
});

// Create new department (Admin only)
departmentsRouter.post('/', requireAuth, requireRole(['admin']), async (req: AuthenticatedRequest, res) => {
  const hospitalId = req.user!.hospital_id;
  const { name, code, capacity, location } = req.body;

  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Department name is required.' });
  }
  if (!code || !code.trim()) {
    return res.status(400).json({ error: 'Department code is required (e.g. NEURO).' });
  }

  const cleanCode = code.trim().toUpperCase();
  const cleanCapacity = parseInt(capacity, 10);
  if (isNaN(cleanCapacity) || cleanCapacity < 1) {
    return res.status(400).json({ error: 'Capacity must be a positive integer greater than zero.' });
  }

  try {
    const deptId = 'dept_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36);
    const cleanLocation = location ? location.trim() : 'Hospital Main Building';

    if (isMongoConnected()) {
      const existingCode = await Department.findOne({ hospital_id: hospitalId, code: cleanCode }).lean();
      if (existingCode) {
        return res.status(409).json({ error: `A department with code "${cleanCode}" already exists in this hospital.` });
      }

      await Department.create({
        id: deptId,
        hospital_id: hospitalId,
        name: name.trim(),
        code: cleanCode,
        capacity: cleanCapacity,
        location: cleanLocation,
        is_general: cleanCode === 'GEN',
      });

      await AuditLog.create({
        id: 'aud_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
        hospital_id: hospitalId,
        user_id: req.user!.id,
        user_name: req.user!.full_name,
        action: 'CREATE_DEPARTMENT',
        entity_type: 'DEPARTMENT',
        entity_id: deptId,
        details: `Created department "${name.trim()}" (${cleanCode}) with quota ${cleanCapacity} in MongoDB Atlas.`,
      }).catch(() => {});
    }

    // Mirror to SQLite
    try {
      db.prepare(`
        INSERT INTO departments (id, hospital_id, name, code, capacity, location)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(deptId, hospitalId, name.trim(), cleanCode, cleanCapacity, cleanLocation);
    } catch {}

    logAudit(
      hospitalId,
      req.user!.id,
      req.user!.full_name,
      'CREATE_DEPARTMENT',
      'DEPARTMENT',
      deptId,
      `Created department "${name.trim()}" (${cleanCode}) with quota ${cleanCapacity}.`
    );

    return res.status(201).json({
      message: `Department ${name.trim()} (${cleanCode}) created successfully.`,
      department: {
        id: deptId,
        hospital_id: hospitalId,
        name: name.trim(),
        code: cleanCode,
        capacity: cleanCapacity,
        location: cleanLocation,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to create department: ' + err.message });
  }
});

// Edit department details (Admin only)
departmentsRouter.put('/:id', requireAuth, requireRole(['admin']), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const hospitalId = req.user!.hospital_id;
  const { name, capacity, location } = req.body;

  try {
    let existingDept: any = null;

    if (isMongoConnected()) {
      existingDept = await Department.findOne({ id, hospital_id: hospitalId }).lean();
    } else {
      existingDept = db.prepare('SELECT * FROM departments WHERE id = ? AND hospital_id = ?').get(id, hospitalId);
    }

    if (!existingDept) {
      return res.status(404).json({ error: 'Department not found in this hospital.' });
    }

    const cleanCapacity = capacity !== undefined ? parseInt(capacity, 10) : existingDept.capacity;
    if (isNaN(cleanCapacity) || cleanCapacity < 1) {
      return res.status(400).json({ error: 'Capacity must be a positive integer greater than zero.' });
    }

    const cleanName = name ? name.trim() : existingDept.name;
    const cleanLocation = location !== undefined ? location.trim() : existingDept.location;

    if (isMongoConnected()) {
      await Department.updateOne(
        { id, hospital_id: hospitalId },
        { name: cleanName, capacity: cleanCapacity, location: cleanLocation }
      );

      await AuditLog.create({
        id: 'aud_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
        hospital_id: hospitalId,
        user_id: req.user!.id,
        user_name: req.user!.full_name,
        action: 'UPDATE_DEPARTMENT',
        entity_type: 'DEPARTMENT',
        entity_id: id,
        details: `Updated department ${cleanName}: Capacity ${cleanCapacity}, Location: ${cleanLocation} in MongoDB Atlas.`,
      }).catch(() => {});
    }

    try {
      db.prepare(`
        UPDATE departments
        SET name = ?, capacity = ?, location = ?
        WHERE id = ? AND hospital_id = ?
      `).run(cleanName, cleanCapacity, cleanLocation, id, hospitalId);
    } catch {}

    logAudit(
      hospitalId,
      req.user!.id,
      req.user!.full_name,
      'UPDATE_DEPARTMENT',
      'DEPARTMENT',
      id,
      `Updated department ${cleanName}: Capacity ${cleanCapacity}, Location: ${cleanLocation}.`
    );

    return res.json({
      message: `Department ${cleanName} updated successfully.`,
      department: {
        ...existingDept,
        name: cleanName,
        capacity: cleanCapacity,
        location: cleanLocation,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to update department: ' + err.message });
  }
});

// Delete department (Admin only)
departmentsRouter.delete('/:id', requireAuth, requireRole(['admin']), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const hospitalId = req.user!.hospital_id;

  try {
    let existingDept: any = null;
    let activeCount = 0;

    if (isMongoConnected()) {
      existingDept = await Department.findOne({ id, hospital_id: hospitalId }).lean();
      if (!existingDept) {
        return res.status(404).json({ error: 'Department not found.' });
      }

      activeCount = await Queue.countDocuments({
        hospital_id: hospitalId,
        department_id: id,
        status: { $in: ['WAITING', 'IN_CONSULTATION'] },
      });

      if (activeCount > 0) {
        return res.status(409).json({
          error: `Cannot delete department: There are currently ${activeCount} active patient(s) in queue. Transfer or complete them first.`,
        });
      }

      await Department.deleteOne({ id, hospital_id: hospitalId });

      await AuditLog.create({
        id: 'aud_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
        hospital_id: hospitalId,
        user_id: req.user!.id,
        user_name: req.user!.full_name,
        action: 'DELETE_DEPARTMENT',
        entity_type: 'DEPARTMENT',
        entity_id: id,
        details: `Deleted department "${existingDept.name}" (${existingDept.code}) from MongoDB Atlas.`,
      }).catch(() => {});
    } else {
      existingDept = db.prepare('SELECT * FROM departments WHERE id = ? AND hospital_id = ?').get(id, hospitalId) as any;
      if (!existingDept) {
        return res.status(404).json({ error: 'Department not found.' });
      }

      const activeRow = db.prepare(`
        SELECT COUNT(*) as count FROM queues
        WHERE department_id = ? AND status IN ('WAITING', 'IN_CONSULTATION')
      `).get(id) as { count: number };
      activeCount = activeRow?.count || 0;

      if (activeCount > 0) {
        return res.status(409).json({
          error: `Cannot delete department: There are currently ${activeCount} active patient(s) in queue. Transfer or complete them first.`,
        });
      }
    }

    try {
      db.prepare('DELETE FROM departments WHERE id = ? AND hospital_id = ?').run(id, hospitalId);
    } catch {}

    logAudit(
      hospitalId,
      req.user!.id,
      req.user!.full_name,
      'DELETE_DEPARTMENT',
      'DEPARTMENT',
      id,
      `Deleted department "${existingDept.name}" (${existingDept.code}).`
    );

    return res.json({ message: `Department "${existingDept.name}" deleted successfully.` });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to delete department: ' + err.message });
  }
});

// Update department capacity shortcut (Admin only)
departmentsRouter.patch('/:id/capacity', requireAuth, requireRole(['admin']), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const { capacity } = req.body;
  const hospitalId = req.user!.hospital_id;

  const newCapacity = parseInt(capacity, 10);
  if (isNaN(newCapacity) || newCapacity < 1) {
    return res.status(400).json({ error: 'Capacity must be a positive integer greater than zero.' });
  }

  try {
    let existingDept: any = null;
    let activeOccupancy = 0;

    if (isMongoConnected()) {
      existingDept = await Department.findOne({ id, hospital_id: hospitalId }).lean();
      if (!existingDept) {
        return res.status(404).json({ error: 'Department not found.' });
      }

      activeOccupancy = await Queue.countDocuments({
        hospital_id: hospitalId,
        department_id: id,
        status: { $in: ['WAITING', 'IN_CONSULTATION'] },
      });

      await Department.updateOne(
        { id, hospital_id: hospitalId },
        { capacity: newCapacity }
      );

      await AuditLog.create({
        id: 'aud_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
        hospital_id: hospitalId,
        user_id: req.user!.id,
        user_name: req.user!.full_name,
        action: 'UPDATE_CAPACITY',
        entity_type: 'DEPARTMENT',
        entity_id: id,
        details: `Capacity for ${existingDept.name} modified from ${existingDept.capacity} to ${newCapacity} in MongoDB Atlas. Current active queues: ${activeOccupancy}.`,
      }).catch(() => {});
    } else {
      existingDept = db.prepare('SELECT * FROM departments WHERE id = ? AND hospital_id = ?').get(id, hospitalId) as any;
      if (!existingDept) {
        return res.status(404).json({ error: 'Department not found.' });
      }

      const activeRow = db.prepare(`
        SELECT COUNT(*) as count FROM queues
        WHERE department_id = ? AND status IN ('WAITING', 'IN_CONSULTATION')
      `).get(id) as { count: number };
      activeOccupancy = activeRow?.count || 0;
    }

    try {
      db.prepare(`
        UPDATE departments SET capacity = ? WHERE id = ? AND hospital_id = ?
      `).run(newCapacity, id, hospitalId);
    } catch {}

    logAudit(
      hospitalId,
      req.user!.id,
      req.user!.full_name,
      'UPDATE_CAPACITY',
      'DEPARTMENT',
      id,
      `Capacity for ${existingDept.name} modified from ${existingDept.capacity} to ${newCapacity}. Current active queues: ${activeOccupancy}.`
    );

    return res.json({
      message: `Capacity for ${existingDept.name} updated to ${newCapacity}.`,
      department_id: id,
      capacity: newCapacity,
      active_occupancy: activeOccupancy,
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to update capacity: ' + err.message });
  }
});
