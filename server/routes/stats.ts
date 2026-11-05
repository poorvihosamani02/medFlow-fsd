import { Router } from 'express';
import { db } from '../db.ts';
import { requireAuth, AuthenticatedRequest } from '../auth.ts';
import { isMongoConnected } from '../mongodb.ts';
import { Patient, Queue, Consultation, Triage, Resource, Department } from '../models/index.ts';

export const statsRouter = Router();

statsRouter.get('/overview', requireAuth, async (req: AuthenticatedRequest, res) => {
  const hospitalId = req.user!.hospital_id;

  try {
    if (isMongoConnected()) {
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);

      const [
        totalPatients,
        activeQueues,
        waitingQueues,
        inConsultationQueues,
        completedToday,
        criticalTriageCount,
        allResources,
        allDepts,
      ] = await Promise.all([
        Patient.countDocuments({ hospital_id: hospitalId }),
        Queue.countDocuments({ hospital_id: hospitalId, status: { $in: ['WAITING', 'IN_CONSULTATION'] } }),
        Queue.countDocuments({ hospital_id: hospitalId, status: 'WAITING' }),
        Queue.countDocuments({ hospital_id: hospitalId, status: 'IN_CONSULTATION' }),
        Consultation.countDocuments({ hospital_id: hospitalId, createdAt: { $gte: startOfDay } }),
        Triage.countDocuments({ hospital_id: hospitalId, triage_level: { $in: ['Critical', 'High'] } }),
        Resource.find({ hospital_id: hospitalId }).lean(),
        Department.find({ hospital_id: hospitalId }).sort({ name: 1 }).lean(),
      ]);

      const resTotal = allResources.reduce((sum, r) => sum + (r.total_quantity || 0), 0);
      const resAvail = allResources.reduce((sum, r) => sum + (r.available_quantity || 0), 0);

      const departmentMetrics = await Promise.all(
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
            available: Math.max(0, d.capacity - occ),
            utilization_rate: Math.min(100, Math.round((occ / (d.capacity || 1)) * 100)),
          };
        })
      );

      return res.json({
        metrics: {
          totalPatients,
          activeQueues,
          waitingQueues,
          inConsultationQueues,
          completedToday,
          criticalTriageCount,
          resources: {
            total: resTotal,
            available: resAvail,
            utilized: resTotal - resAvail,
          },
          departments: departmentMetrics,
        },
      });
    }

    // Fallback if Mongo is disconnected
    const totalPatients = (db.prepare('SELECT COUNT(*) as count FROM patients WHERE hospital_id = ?').get(hospitalId) as any).count;

    const activeQueues = (db.prepare(`
      SELECT COUNT(*) as count FROM queues
      WHERE hospital_id = ? AND status IN ('WAITING', 'IN_CONSULTATION')
    `).get(hospitalId) as any).count;

    const waitingQueues = (db.prepare(`
      SELECT COUNT(*) as count FROM queues
      WHERE hospital_id = ? AND status = 'WAITING'
    `).get(hospitalId) as any).count;

    const inConsultationQueues = (db.prepare(`
      SELECT COUNT(*) as count FROM queues
      WHERE hospital_id = ? AND status = 'IN_CONSULTATION'
    `).get(hospitalId) as any).count;

    const completedToday = (db.prepare(`
      SELECT COUNT(*) as count FROM consultations
      WHERE hospital_id = ? AND DATE(created_at) = DATE('now')
    `).get(hospitalId) as any).count;

    const criticalTriageCount = (db.prepare(`
      SELECT COUNT(DISTINCT t.patient_id) as count
      FROM triage t
      JOIN queues q ON t.queue_id = q.id
      WHERE t.hospital_id = ? AND t.triage_level IN ('Critical', 'High') AND q.status IN ('WAITING', 'IN_CONSULTATION')
    `).get(hospitalId) as any).count;

    const resourcesOverview = db.prepare(`
      SELECT
        SUM(total_quantity) as total_units,
        SUM(available_quantity) as available_units
      FROM resources
      WHERE hospital_id = ?
    `).get(hospitalId) as any;

    const departmentMetrics = db.prepare(`
      SELECT d.id, d.name, d.code, d.capacity,
        (
          SELECT COUNT(*)
          FROM queues q
          WHERE q.department_id = d.id AND q.status IN ('WAITING', 'IN_CONSULTATION')
        ) as current_occupancy
      FROM departments d
      WHERE d.hospital_id = ?
      ORDER BY d.name ASC
    `).all(hospitalId) as any[];

    return res.json({
      metrics: {
        totalPatients,
        activeQueues,
        waitingQueues,
        inConsultationQueues,
        completedToday,
        criticalTriageCount,
        resources: {
          total: resourcesOverview?.total_units || 0,
          available: resourcesOverview?.available_units || 0,
          utilized: (resourcesOverview?.total_units || 0) - (resourcesOverview?.available_units || 0),
        },
        departments: departmentMetrics.map(d => ({
          ...d,
          available: Math.max(0, d.capacity - d.current_occupancy),
          utilization_rate: Math.min(100, Math.round((d.current_occupancy / (d.capacity || 1)) * 100)),
        })),
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to compute stats overview: ' + err.message });
  }
});
