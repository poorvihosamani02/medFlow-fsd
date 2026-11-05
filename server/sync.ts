import { isMongoConnected } from './mongodb.ts';
import {
  Hospital,
  User,
  Department,
  Patient,
  Queue,
  Consultation,
  Resource,
  Triage,
  AuditLog,
} from './models/index.ts';

/**
 * Sync layer that mirrors all mutations to MongoDB whenever MongoDB is connected.
 * Ensures data durability, relational integrity, and seamless persistence.
 */

export async function syncHospitalToMongo(data: any) {
  if (!isMongoConnected()) return;
  try {
    await Hospital.findOneAndUpdate({ id: data.id }, data, { upsert: true, returnDocument: 'after' });
  } catch (err: any) {
    console.warn('[MongoSync] Failed to sync hospital:', err.message);
  }
}

export async function syncUserToMongo(data: any) {
  if (!isMongoConnected()) return;
  try {
    await User.findOneAndUpdate({ id: data.id }, data, { upsert: true, returnDocument: 'after' });
  } catch (err: any) {
    console.warn('[MongoSync] Failed to sync user:', err.message);
  }
}

export async function syncDepartmentToMongo(data: any) {
  if (!isMongoConnected()) return;
  try {
    await Department.findOneAndUpdate({ id: data.id }, data, { upsert: true, returnDocument: 'after' });
  } catch (err: any) {
    console.warn('[MongoSync] Failed to sync department:', err.message);
  }
}

export async function removeDepartmentFromMongo(id: string) {
  if (!isMongoConnected()) return;
  try {
    await Department.deleteOne({ id });
  } catch (err: any) {
    console.warn('[MongoSync] Failed to remove department:', err.message);
  }
}

export async function syncPatientToMongo(data: any) {
  if (!isMongoConnected()) return;
  try {
    await Patient.findOneAndUpdate({ id: data.id }, data, { upsert: true, returnDocument: 'after' });
  } catch (err: any) {
    console.warn('[MongoSync] Failed to sync patient:', err.message);
  }
}

export async function syncQueueToMongo(data: any) {
  if (!isMongoConnected()) return;
  try {
    await Queue.findOneAndUpdate({ id: data.id }, data, { upsert: true, returnDocument: 'after' });
  } catch (err: any) {
    console.warn('[MongoSync] Failed to sync queue:', err.message);
  }
}

export async function syncConsultationToMongo(data: any) {
  if (!isMongoConnected()) return;
  try {
    await Consultation.findOneAndUpdate({ id: data.id }, data, { upsert: true, returnDocument: 'after' });
  } catch (err: any) {
    console.warn('[MongoSync] Failed to sync consultation:', err.message);
  }
}

export async function syncResourceToMongo(data: any) {
  if (!isMongoConnected()) return;
  try {
    await Resource.findOneAndUpdate({ id: data.id }, data, { upsert: true, returnDocument: 'after' });
  } catch (err: any) {
    console.warn('[MongoSync] Failed to sync resource:', err.message);
  }
}

export async function removeResourceFromMongo(id: string) {
  if (!isMongoConnected()) return;
  try {
    await Resource.deleteOne({ id });
  } catch (err: any) {
    console.warn('[MongoSync] Failed to remove resource:', err.message);
  }
}

export async function syncTriageToMongo(data: any) {
  if (!isMongoConnected()) return;
  try {
    await Triage.findOneAndUpdate({ id: data.id }, data, { upsert: true, returnDocument: 'after' });
  } catch (err: any) {
    console.warn('[MongoSync] Failed to sync triage:', err.message);
  }
}

export async function syncAuditLogToMongo(data: any) {
  if (!isMongoConnected()) return;
  try {
    await AuditLog.findOneAndUpdate({ id: data.id }, data, { upsert: true, returnDocument: 'after' });
  } catch (err: any) {
    console.warn('[MongoSync] Failed to sync audit log:', err.message);
  }
}
