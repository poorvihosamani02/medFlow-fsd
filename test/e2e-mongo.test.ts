import assert from 'node:assert';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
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
} from '../server/models/index.ts';

dotenv.config();

async function runMongoE2ETest() {
  console.log('=== STARTING REAL MONGODB ATLAS E2E TEST ===');

  const uri = process.env.MONGODB_URI;
  assert(uri, 'MONGODB_URI must be defined in .env');

  console.log('1. Connecting to MongoDB Atlas cluster...');
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
  console.log('✓ Successfully connected to MongoDB Atlas database:', mongoose.connection.db?.databaseName);

  // Verify Database Name
  assert.strictEqual(mongoose.connection.db?.databaseName, 'medflow', 'Target database must be medflow');

  // Verify Hospital in MongoDB
  const hospital = await Hospital.findOne({ code: 'HOSP-701' }).lean();
  assert(hospital, 'Hospital HOSP-701 must exist in MongoDB Atlas');
  console.log(`✓ Hospital found in MongoDB: ${hospital.name} (${hospital.code})`);

  // Verify 5 Departments in MongoDB
  const depts = await Department.find({ hospital_id: hospital.id }).lean();
  assert.strictEqual(depts.length, 5, 'Must have 5 clinical departments seeded in MongoDB');
  console.log(`✓ Departments in MongoDB: ${depts.map(d => d.code).join(', ')}`);

  // Verify Users in MongoDB
  const adminUser = await User.findOne({ hospital_id: hospital.id, role: 'admin' }).lean();
  assert(adminUser, 'Admin user must exist in MongoDB Atlas');
  const receptionistUser = await User.findOne({ hospital_id: hospital.id, role: 'receptionist' }).lean();
  assert(receptionistUser, 'Receptionist user must exist in MongoDB Atlas');
  const doctorUsers = await User.find({ hospital_id: hospital.id, role: 'doctor' }).lean();
  assert.strictEqual(doctorUsers.length, 5, 'Must have 5 doctors in MongoDB Atlas');
  console.log(`✓ Users verified in MongoDB: Admin (${adminUser.username}), Receptionist (${receptionistUser.username}), Doctors: ${doctorUsers.length}`);

  // Test Real Patient Creation in MongoDB
  const testPatientId = 'MED-E2E-99';
  const testUuid = 'pat_e2e_' + Date.now();
  await Patient.create({
    id: testUuid,
    hospital_id: hospital.id,
    patient_id: testPatientId,
    full_name: 'E2E Atlas Patient',
    age: 42,
    gender: 'Female',
    phone: '+1 555-0999',
    address: '99 Cloud Atlas Way',
  });

  const verifiedPatient = await Patient.findOne({ id: testUuid }).lean();
  assert(verifiedPatient, 'Newly created patient must exist in MongoDB Atlas');
  assert.strictEqual(verifiedPatient.patient_id, testPatientId);
  console.log(`✓ Patient created and directly read from MongoDB Atlas: ${verifiedPatient.full_name} (${verifiedPatient.patient_id})`);

  // Test Queue Insertion in MongoDB
  const testQueueId = 'q_e2e_' + Date.now();
  await Queue.create({
    id: testQueueId,
    hospital_id: hospital.id,
    patient_id: testUuid,
    department_id: depts[0].id,
    queue_number: 'GEN-E2E-01',
    status: 'WAITING',
  });

  const verifiedQueue = await Queue.findOne({ id: testQueueId }).lean();
  assert(verifiedQueue, 'Queue document must exist in MongoDB Atlas');
  assert.strictEqual(verifiedQueue.status, 'WAITING');
  console.log(`✓ Queue ticket created in MongoDB Atlas: #${verifiedQueue.queue_number} (${verifiedQueue.status})`);

  // Test Queue Status Transition to IN_CONSULTATION
  await Queue.updateOne({ id: testQueueId }, { status: 'IN_CONSULTATION' });
  const updatedQueue = await Queue.findOne({ id: testQueueId }).lean();
  assert.strictEqual(updatedQueue?.status, 'IN_CONSULTATION');
  console.log('✓ Queue status updated in MongoDB Atlas to IN_CONSULTATION');

  // Test Consultation Creation in MongoDB
  const testConsultId = 'con_e2e_' + Date.now();
  await Consultation.create({
    id: testConsultId,
    hospital_id: hospital.id,
    patient_id: testUuid,
    doctor_id: doctorUsers[0].id,
    department_id: depts[0].id,
    queue_id: testQueueId,
    symptoms: 'Mild headaches, persistent stress',
    diagnosis: 'Tension Headache - Grade 1',
    prescription: 'Acetaminophen 500mg, rest, hydration',
    notes: 'Patient advised to follow regular sleep schedule.',
  });

  const verifiedConsult = await Consultation.findOne({ id: testConsultId }).lean();
  assert(verifiedConsult, 'Consultation document must exist in MongoDB Atlas');
  console.log(`✓ Consultation recorded in MongoDB Atlas for doctor ${doctorUsers[0].username}: "${verifiedConsult.diagnosis}"`);

  // Mark Queue Completed
  await Queue.updateOne({ id: testQueueId }, { status: 'COMPLETED' });
  const completedQueue = await Queue.findOne({ id: testQueueId }).lean();
  assert.strictEqual(completedQueue?.status, 'COMPLETED');
  console.log('✓ Queue marked COMPLETED in MongoDB Atlas');

  // Clean up test records
  await Consultation.deleteOne({ id: testConsultId });
  await Queue.deleteOne({ id: testQueueId });
  await Patient.deleteOne({ id: testUuid });
  console.log('✓ Test records cleaned up successfully.');

  // Collections list
  const cols = await mongoose.connection.db?.listCollections().toArray();
  console.log('✓ Active collections in MongoDB Atlas "medflow":', cols?.map(c => c.name));

  await mongoose.disconnect();
  console.log('=== ALL REAL MONGODB ATLAS E2E TESTS PASSED WITH 100% SUCCESS! ===');
}

runMongoE2ETest().catch((err) => {
  console.error('Mongo E2E Test Failed:', err);
  process.exit(1);
});
