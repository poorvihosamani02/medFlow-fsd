import { Router } from 'express';
import { db, logAudit } from '../db.ts';
import { requireAuth, requireRole, AuthenticatedRequest } from '../auth.ts';
import { isMongoConnected } from '../mongodb.ts';
import { Resource, AuditLog } from '../models/index.ts';

export const resourcesRouter = Router();

// List Resources
resourcesRouter.get('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  const hospitalId = req.user!.hospital_id;

  try {
    if (isMongoConnected()) {
      const resources = await Resource.find({ hospital_id: hospitalId }).sort({ category: 1, name: 1 }).lean();
      return res.json({ resources });
    }

    const resources = db.prepare(`
      SELECT * FROM resources
      WHERE hospital_id = ?
      ORDER BY category ASC, name ASC
    `).all(hospitalId);

    return res.json({ resources });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to retrieve resources: ' + err.message });
  }
});

// Add Resource (Admin only)
resourcesRouter.post('/', requireAuth, requireRole(['admin']), async (req: AuthenticatedRequest, res) => {
  const hospitalId = req.user!.hospital_id;
  const { name, category, total_quantity, available_quantity, unit, location } = req.body;

  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Resource name is required.' });
  }
  if (!category || !category.trim()) {
    return res.status(400).json({ error: 'Resource category is required.' });
  }

  const total = parseInt(total_quantity, 10);
  const avail = parseInt(available_quantity, 10);

  if (isNaN(total) || total < 0) {
    return res.status(400).json({ error: 'Total quantity must be a non-negative integer.' });
  }
  if (isNaN(avail) || avail < 0) {
    return res.status(400).json({ error: 'Available quantity must be a non-negative integer.' });
  }
  if (avail > total) {
    return res.status(400).json({ error: 'Available quantity cannot exceed total quantity.' });
  }

  try {
    const id = 'res_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36);
    const cleanUnit = unit ? unit.trim() : 'Units';
    const cleanLocation = location ? location.trim() : 'Central Storage';

    if (isMongoConnected()) {
      await Resource.create({
        id,
        hospital_id: hospitalId,
        name: name.trim(),
        category: category.trim(),
        total_quantity: total,
        available_quantity: avail,
        unit: cleanUnit,
        location: cleanLocation,
      });

      await AuditLog.create({
        id: 'aud_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
        hospital_id: hospitalId,
        user_id: req.user!.id,
        user_name: req.user!.full_name,
        action: 'CREATE_RESOURCE',
        entity_type: 'RESOURCE',
        entity_id: id,
        details: `Added resource "${name.trim()}" (Total: ${total}, Available: ${avail}) to MongoDB Atlas`,
      }).catch(() => {});
    }

    try {
      db.prepare(`
        INSERT INTO resources (id, hospital_id, name, category, total_quantity, available_quantity, unit, location)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, hospitalId, name.trim(), category.trim(), total, avail, cleanUnit, cleanLocation);
    } catch {}

    logAudit(
      hospitalId,
      req.user!.id,
      req.user!.full_name,
      'CREATE_RESOURCE',
      'RESOURCE',
      id,
      `Added resource "${name.trim()}" (Total: ${total}, Available: ${avail})`
    );

    return res.status(201).json({ message: 'Resource created successfully in MongoDB Atlas.', id });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to create resource: ' + err.message });
  }
});

// Update Resource (Admin only)
resourcesRouter.put('/:id', requireAuth, requireRole(['admin']), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const hospitalId = req.user!.hospital_id;
  const { name, category, total_quantity, available_quantity, unit, location } = req.body;

  try {
    let existing: any = null;

    if (isMongoConnected()) {
      existing = await Resource.findOne({ id, hospital_id: hospitalId }).lean();
    } else {
      existing = db.prepare('SELECT * FROM resources WHERE id = ? AND hospital_id = ?').get(id, hospitalId) as any;
    }

    if (!existing) {
      return res.status(404).json({ error: 'Resource not found.' });
    }

    const total = total_quantity !== undefined ? parseInt(total_quantity, 10) : existing.total_quantity;
    const avail = available_quantity !== undefined ? parseInt(available_quantity, 10) : existing.available_quantity;

    if (isNaN(total) || total < 0) {
      return res.status(400).json({ error: 'Total quantity must be a non-negative integer.' });
    }
    if (isNaN(avail) || avail < 0) {
      return res.status(400).json({ error: 'Available quantity must be a non-negative integer.' });
    }
    if (avail > total) {
      return res.status(400).json({ error: 'Available quantity cannot exceed total quantity.' });
    }

    const cleanName = name ? name.trim() : existing.name;
    const cleanCategory = category ? category.trim() : existing.category;
    const cleanUnit = unit ? unit.trim() : existing.unit;
    const cleanLoc = location !== undefined ? location.trim() : existing.location;

    if (isMongoConnected()) {
      await Resource.updateOne(
        { id, hospital_id: hospitalId },
        {
          name: cleanName,
          category: cleanCategory,
          total_quantity: total,
          available_quantity: avail,
          unit: cleanUnit,
          location: cleanLoc,
        }
      );

      await AuditLog.create({
        id: 'aud_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
        hospital_id: hospitalId,
        user_id: req.user!.id,
        user_name: req.user!.full_name,
        action: 'UPDATE_RESOURCE',
        entity_type: 'RESOURCE',
        entity_id: id,
        details: `Updated resource "${cleanName}" (Total: ${total}, Avail: ${avail}) in MongoDB Atlas`,
      }).catch(() => {});
    }

    try {
      db.prepare(`
        UPDATE resources
        SET name = ?, category = ?, total_quantity = ?, available_quantity = ?, unit = ?, location = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND hospital_id = ?
      `).run(cleanName, cleanCategory, total, avail, cleanUnit, cleanLoc, id, hospitalId);
    } catch {}

    logAudit(
      hospitalId,
      req.user!.id,
      req.user!.full_name,
      'UPDATE_RESOURCE',
      'RESOURCE',
      id,
      `Updated resource "${cleanName}" (Total: ${total}, Avail: ${avail})`
    );

    return res.json({ message: 'Resource updated successfully in MongoDB Atlas.' });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to update resource: ' + err.message });
  }
});

// Delete Resource (Admin only)
resourcesRouter.delete('/:id', requireAuth, requireRole(['admin']), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const hospitalId = req.user!.hospital_id;

  try {
    let existing: any = null;

    if (isMongoConnected()) {
      existing = await Resource.findOne({ id, hospital_id: hospitalId }).lean();
      if (!existing) {
        return res.status(404).json({ error: 'Resource not found.' });
      }

      await Resource.deleteOne({ id, hospital_id: hospitalId });

      await AuditLog.create({
        id: 'aud_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
        hospital_id: hospitalId,
        user_id: req.user!.id,
        user_name: req.user!.full_name,
        action: 'DELETE_RESOURCE',
        entity_type: 'RESOURCE',
        entity_id: id,
        details: `Deleted resource "${existing.name}" (${existing.category}) from MongoDB Atlas`,
      }).catch(() => {});
    } else {
      existing = db.prepare('SELECT * FROM resources WHERE id = ? AND hospital_id = ?').get(id, hospitalId) as any;
      if (!existing) {
        return res.status(404).json({ error: 'Resource not found.' });
      }
    }

    try {
      db.prepare('DELETE FROM resources WHERE id = ? AND hospital_id = ?').run(id, hospitalId);
    } catch {}

    logAudit(
      hospitalId,
      req.user!.id,
      req.user!.full_name,
      'DELETE_RESOURCE',
      'RESOURCE',
      id,
      `Deleted resource "${existing.name}" (${existing.category})`
    );

    return res.json({ message: `Resource "${existing.name}" deleted successfully.` });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to delete resource: ' + err.message });
  }
});
