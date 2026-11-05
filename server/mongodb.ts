import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { db } from './db.ts';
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

dotenv.config();

let mongoConnected = false;
let lastConnectionAttempt = '';
let connectionError: string | null = null;
let lastErrorType: 'AUTH_FAILED' | 'SSL_BLOCKED' | 'NETWORK_TIMEOUT' | 'UNKNOWN' | null = null;

export function isMongoConnected(): boolean {
  return mongoConnected && mongoose.connection.readyState === 1;
}

export async function getMongoStatus() {
  let docCounts: Record<string, number> | null = null;
  if (isMongoConnected()) {
    try {
      const [hosp, depts, users, pats, queues, consults, triage, res, logs] = await Promise.all([
        Hospital.countDocuments(),
        Department.countDocuments(),
        User.countDocuments(),
        Patient.countDocuments(),
        Queue.countDocuments(),
        Consultation.countDocuments(),
        Triage.countDocuments(),
        Resource.countDocuments(),
        AuditLog.countDocuments(),
      ]);
      docCounts = {
        hospitals: hosp,
        departments: depts,
        users,
        patients: pats,
        queues,
        consultations: consults,
        triage,
        resources: res,
        audit_logs: logs,
      };
    } catch {
      // ignore count error
    }
  }

  // Mask URI for display (hide password)
  const currentUri = process.env.MONGODB_URI || '';
  const maskedUri = currentUri.replace(/:\s*([^@]+)@/, ':••••••@');

  let statusCode: 'NOT_CONFIGURED' | 'CONNECTING' | 'CONNECTED' | 'AUTH_FAILED' | 'NETWORK_ERROR' | 'SYNCING' | 'SYNC_FAILED' = 'NOT_CONFIGURED';
  if (!currentUri) {
    statusCode = 'NOT_CONFIGURED';
  } else if (mongoose.connection.readyState === 2) {
    statusCode = 'CONNECTING';
  } else if (isMongoConnected()) {
    statusCode = 'CONNECTED';
  } else if (lastErrorType === 'AUTH_FAILED') {
    statusCode = 'AUTH_FAILED';
  } else if (lastErrorType === 'SSL_BLOCKED' || lastErrorType === 'NETWORK_TIMEOUT') {
    statusCode = 'NETWORK_ERROR';
  }

  return {
    connected: isMongoConnected(),
    statusCode,
    readyState: mongoose.connection.readyState,
    lastAttempt: lastConnectionAttempt,
    error: connectionError,
    errorType: lastErrorType,
    maskedUri: maskedUri || null,
    target_cluster: 'medflow.hpy3gdc.mongodb.net',
    database_name: 'medflow',
    documentCounts: docCounts,
    diagnostics: isMongoConnected()
      ? 'MongoDB Atlas is active and synchronized in real time with MedFlow.'
      : lastErrorType === 'AUTH_FAILED'
      ? 'Network & TLS connected to Atlas successfully! However, Atlas rejected the database username or password. Check "Database Access" in MongoDB Atlas to verify or edit user credentials.'
      : lastErrorType === 'SSL_BLOCKED'
      ? 'MongoDB Atlas rejected TLS SNI handshake. Add 0.0.0.0/0 to Network Access in Atlas.'
      : connectionError
      ? `Connection issue: ${connectionError}`
      : 'Awaiting connection attempt.',
  };
}

export function sanitizeMongoUri(rawUri: string): string {
  let uri = rawUri.trim();
  // Strip angle brackets if present: mongodb+srv://user:<pass>@... -> user:pass@...
  uri = uri.replace(/:\s*<([^>]+)>\s*@/, ':$1@');

  // If no database specified in path (e.g. .mongodb.net/ or .mongodb.net/?...), add /medflow
  if (uri.includes('.mongodb.net/') && !uri.match(/\.mongodb\.net\/[a-zA-Z0-9_-]+/)) {
    uri = uri.replace('.mongodb.net/', '.mongodb.net/medflow?');
  } else if (!uri.includes('medflow') && uri.includes('.mongodb.net')) {
    if (uri.includes('?')) {
      uri = uri.replace('.mongodb.net/?', '.mongodb.net/medflow?');
    } else {
      uri = uri.replace('.mongodb.net', '.mongodb.net/medflow');
    }
  }

  // Ensure retryWrites and w=majority
  if (!uri.includes('retryWrites=')) {
    const separator = uri.includes('?') ? '&' : '?';
    uri = `${uri}${separator}retryWrites=true&w=majority`;
  }

  return uri;
}

export function saveUriToEnv(uri: string) {
  try {
    const envPath = path.resolve(process.cwd(), '.env');
    let content = '';
    if (fs.existsSync(envPath)) {
      content = fs.readFileSync(envPath, 'utf8');
      if (content.includes('MONGODB_URI=')) {
        content = content.replace(/MONGODB_URI=.*/, `MONGODB_URI="${uri}"`);
      } else {
        content += `\nMONGODB_URI="${uri}"\n`;
      }
    } else {
      content = `MONGODB_URI="${uri}"\n`;
    }
    fs.writeFileSync(envPath, content, 'utf8');
    process.env.MONGODB_URI = uri;
  } catch (err: any) {
    console.warn('[MongoDB] Could not persist URI to .env:', err.message);
  }
}

export async function connectMongoDB(overrideUri?: string): Promise<boolean> {
  const rawUri = overrideUri || process.env.MONGODB_URI;
  if (!rawUri) {
    connectionError = 'MONGODB_URI environment variable is not set.';
    lastErrorType = 'UNKNOWN';
    console.log('[MongoDB] Notice: MONGODB_URI not provided. Running on primary persistent storage.');
    return false;
  }

  const sanitizedUri = sanitizeMongoUri(rawUri);
  lastConnectionAttempt = new Date().toISOString();

  try {
    console.log('[MongoDB] Initiating connection to MongoDB Atlas...');
    // Disconnect previous connection if active or failed
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect().catch(() => {});
    }

    await mongoose.connect(sanitizedUri, {
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
    });

    mongoConnected = true;
    connectionError = null;
    lastErrorType = null;
    console.log('[MongoDB] Successfully established connection with MongoDB database "medflow".');

    // Ensure multi-tenant index sanity: drop legacy global unique indexes on departments if present
    try {
      const deptColl = mongoose.connection.collection('departments');
      const indexes = await deptColl.indexes();
      for (const idx of indexes) {
        if (idx.name && ['name_1', 'departmentId_1', 'code_1'].includes(idx.name)) {
          await deptColl.dropIndex(idx.name).catch(() => {});
          console.log(`[MongoDB] Dropped legacy index ${idx.name} on departments collection.`);
        }
      }
    } catch (idxErr: any) {
      // index might already be dropped or not present
    }

    // Drop legacy non-sparse email_1 index on users so multiple staff members with null email can exist
    try {
      const userColl = mongoose.connection.collection('users');
      const userIndexes = await userColl.indexes();
      for (const idx of userIndexes) {
        if (idx.name === 'email_1') {
          await userColl.dropIndex('email_1').catch(() => {});
          console.log('[MongoDB] Dropped legacy non-sparse email_1 index on users collection.');
        }
      }
    } catch (uErr: any) {
      // ignore
    }

    // Save URI if override was provided
    if (overrideUri) {
      saveUriToEnv(sanitizedUri);
    }

    // Synchronize all existing SQLite data into MongoDB Atlas
    await syncAllSQLiteToMongo();

    return true;
  } catch (err: any) {
    mongoConnected = false;
    connectionError = err.message || 'Unknown connection error';

    if (connectionError?.toLowerCase().includes('bad auth') || connectionError?.toLowerCase().includes('authentication failed')) {
      lastErrorType = 'AUTH_FAILED';
      console.log('[MongoDB] Notice: Cluster medflow.hpy3gdc.mongodb.net reached successfully, but rejected credentials (bad auth). Primary SQLite storage is active with zero downtime.');
    } else if (connectionError?.includes('alert number 80') || connectionError?.includes('alert internal error')) {
      lastErrorType = 'SSL_BLOCKED';
      console.log('[MongoDB] Notice: TLS connection blocked. Ensure 0.0.0.0/0 is whitelisted in MongoDB Atlas Network Access.');
    } else if (connectionError?.toLowerCase().includes('timeout') || connectionError?.includes('serverSelectionTimeoutMS')) {
      lastErrorType = 'NETWORK_TIMEOUT';
      console.log('[MongoDB] Notice: Connection timed out. Check network availability.');
    } else {
      lastErrorType = 'UNKNOWN';
      console.log('[MongoDB] Notice: Connection attempt completed with result:', connectionError);
    }
    return false;
  }
}

/**
 * Synchronizes all records from SQLite into MongoDB Atlas collections.
 * Uses upserts by unique 'id' to guarantee idempotency and avoid duplicates.
 */
export async function syncAllSQLiteToMongo() {
  if (!isMongoConnected()) return;

  try {
    console.log('[MongoSync] Synchronizing all local records into MongoDB Atlas collections...');

    // 1. Hospitals
    const hospitals = db.prepare('SELECT * FROM hospitals').all() as any[];
    for (const h of hospitals) {
      await Hospital.findOneAndUpdate(
        { id: h.id },
        {
          id: h.id,
          code: h.code,
          name: h.name,
          address: h.address,
          phone: h.phone,
          config: { allowEmergencyOverflow: false, timezone: 'UTC' },
        },
        { upsert: true, returnDocument: 'after' }
      );
    }

    // 2. Departments
    const departments = db.prepare('SELECT * FROM departments').all() as any[];
    for (const d of departments) {
      await Department.findOneAndUpdate(
        { id: d.id },
        {
          id: d.id,
          hospital_id: d.hospital_id,
          name: d.name,
          code: d.code,
          capacity: d.capacity,
          location: d.location,
          is_general: d.code === 'GEN',
        },
        { upsert: true, returnDocument: 'after' }
      );
    }

    // 3. Users
    const users = db.prepare('SELECT * FROM users').all() as any[];
    for (const u of users) {
      await User.findOneAndUpdate(
        { id: u.id },
        {
          id: u.id,
          hospital_id: u.hospital_id,
          username: u.username,
          password_hash: u.password_hash,
          role: u.role,
          full_name: u.full_name,
          department_id: u.department_id,
          email: u.email,
        },
        { upsert: true, returnDocument: 'after' }
      );
    }

    // 4. Patients
    const patients = db.prepare('SELECT * FROM patients').all() as any[];
    for (const p of patients) {
      await Patient.findOneAndUpdate(
        { id: p.id },
        {
          id: p.id,
          hospital_id: p.hospital_id,
          patient_id: p.patient_id,
          full_name: p.full_name,
          age: p.age,
          gender: p.gender,
          phone: p.phone,
          address: p.address,
        },
        { upsert: true, returnDocument: 'after' }
      );
    }

    // 5. Queues
    const queues = db.prepare('SELECT * FROM queues').all() as any[];
    for (const q of queues) {
      await Queue.findOneAndUpdate(
        { id: q.id },
        {
          id: q.id,
          hospital_id: q.hospital_id,
          patient_id: q.patient_id,
          department_id: q.department_id,
          queue_number: q.queue_number,
          status: q.status,
          previous_queue_id: q.previous_queue_id,
          transfer_reason: q.transfer_reason,
        },
        { upsert: true, returnDocument: 'after' }
      );
    }

    // 6. Consultations
    const consultations = db.prepare('SELECT * FROM consultations').all() as any[];
    for (const c of consultations) {
      await Consultation.findOneAndUpdate(
        { id: c.id },
        {
          id: c.id,
          hospital_id: c.hospital_id,
          patient_id: c.patient_id,
          doctor_id: c.doctor_id,
          department_id: c.department_id,
          queue_id: c.queue_id,
          symptoms: c.symptoms,
          diagnosis: c.diagnosis,
          prescription: c.prescription,
          notes: c.notes,
          follow_up_date: c.follow_up_date,
        },
        { upsert: true, returnDocument: 'after' }
      );
    }

    // 7. Triage
    const triageRecords = db.prepare('SELECT * FROM triage').all() as any[];
    for (const t of triageRecords) {
      await Triage.findOneAndUpdate(
        { id: t.id },
        {
          id: t.id,
          hospital_id: t.hospital_id,
          patient_id: t.patient_id,
          queue_id: t.queue_id,
          triage_level: t.triage_level,
          symptoms: t.symptoms,
          systolic_bp: t.systolic_bp,
          diastolic_bp: t.diastolic_bp,
          heart_rate: t.heart_rate,
          temperature: t.temperature,
          oxygen_saturation: t.oxygen_saturation,
          notes: t.notes,
          created_by: t.created_by,
        },
        { upsert: true, returnDocument: 'after' }
      );
    }

    // 8. Resources
    const resources = db.prepare('SELECT * FROM resources').all() as any[];
    for (const r of resources) {
      await Resource.findOneAndUpdate(
        { id: r.id },
        {
          id: r.id,
          hospital_id: r.hospital_id,
          name: r.name,
          category: r.category,
          total_quantity: r.total_quantity,
          available_quantity: r.available_quantity,
          unit: r.unit,
          location: r.location,
        },
        { upsert: true, returnDocument: 'after' }
      );
    }

    // 9. Audit Logs
    const auditLogs = db.prepare('SELECT * FROM audit_logs').all() as any[];
    for (const a of auditLogs) {
      await AuditLog.findOneAndUpdate(
        { id: a.id },
        {
          id: a.id,
          hospital_id: a.hospital_id,
          user_id: a.user_id,
          user_name: a.user_name,
          action: a.action,
          entity_type: a.entity_type,
          entity_id: a.entity_id,
          details: a.details,
        },
        { upsert: true, returnDocument: 'after' }
      );
    }

    console.log('[MongoSync] Full synchronization into MongoDB Atlas completed successfully.');
  } catch (syncErr: any) {
    console.error('[MongoSync] Error during database synchronization:', syncErr.message);
  }
}
