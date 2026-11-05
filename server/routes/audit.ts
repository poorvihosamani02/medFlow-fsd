import { Router } from 'express';
import { db } from '../db.ts';
import { requireAuth, requireRole, AuthenticatedRequest } from '../auth.ts';
import { isMongoConnected } from '../mongodb.ts';
import { AuditLog } from '../models/index.ts';

export const auditRouter = Router();

// Get audit logs (Admin only)
auditRouter.get('/', requireAuth, requireRole(['admin']), async (req: AuthenticatedRequest, res) => {
  const hospitalId = req.user!.hospital_id;
  const limit = Math.min(100, parseInt(req.query.limit as string, 10) || 50);

  try {
    if (isMongoConnected()) {
      const logs = await AuditLog.find({ hospital_id: hospitalId })
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean();

      const formatted = logs.map(l => ({
        id: l.id,
        hospital_id: l.hospital_id,
        user_id: l.user_id,
        user_name: l.user_name,
        action: l.action,
        entity_type: l.entity_type,
        entity_id: l.entity_id,
        details: l.details,
        created_at: l.createdAt,
      }));

      return res.json({ logs: formatted });
    }

    const logs = db.prepare(`
      SELECT * FROM audit_logs
      WHERE hospital_id = ?
      ORDER BY created_at DESC
      LIMIT ?
    `).all(hospitalId, limit);

    return res.json({ logs });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to retrieve audit logs: ' + err.message });
  }
});
