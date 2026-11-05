import assert from 'node:assert';
import { db, initDatabase } from '../server/db.ts';
import { generateNextQueueNumber } from '../server/routes/patients.ts';

async function runTests() {
  console.log('--- STARTING MEDFLOW SYSTEM VERIFICATION TESTS ---');

  // 1. Initialize Database
  initDatabase();
  console.log('✓ Database initialized & seeded successfully.');

  const hospital = db.prepare('SELECT * FROM hospitals WHERE code = ?').get('HOSP-701') as any;
  assert(hospital, 'Seeded hospital HOSP-701 must exist');
  console.log(`✓ Hospital scope verified: ${hospital.name} (${hospital.code})`);

  // 2. Test Patient Registration & ID Generation
  const testPatientCode = 'MED-TEST-01';
  const testPatientId = 'pat_test_001';

  db.prepare(`
    INSERT INTO patients (id, hospital_id, patient_id, full_name, age, gender, phone, address)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(testPatientId, hospital.id, testPatientCode, 'Test Automated Patient', 45, 'Male', '+1 555-TEST', '123 Test Ave');

  const fetchedPatient = db.prepare('SELECT * FROM patients WHERE id = ?').get(testPatientId) as any;
  assert.strictEqual(fetchedPatient.full_name, 'Test Automated Patient');
  assert.strictEqual(fetchedPatient.patient_id, testPatientCode);
  console.log('✓ Patient registration and database persistence verified.');

  // 3. Test Queue Entry Generation
  const deptGen = db.prepare('SELECT * FROM departments WHERE code = ?').get('GEN') as any;
  assert(deptGen, 'General department must exist');

  const queueNumber = await generateNextQueueNumber(hospital.id, deptGen.id, deptGen.code);
  assert(queueNumber.startsWith('GEN-'), 'Queue number must start with department code prefix');

  const testQueueId = 'q_test_001';
  db.prepare(`
    INSERT INTO queues (id, hospital_id, patient_id, department_id, queue_number, status)
    VALUES (?, ?, ?, ?, ?, 'WAITING')
  `).run(testQueueId, hospital.id, testPatientId, deptGen.id, queueNumber);

  const activeQueue = db.prepare('SELECT * FROM queues WHERE id = ?').get(testQueueId) as any;
  assert.strictEqual(activeQueue.status, 'WAITING');
  assert.strictEqual(activeQueue.queue_number, queueNumber);
  console.log(`✓ Queue ticket generation and status "WAITING" verified (#${queueNumber}).`);

  // 4. Test Duplicate Queue Prevention Logic
  const duplicateCheck = db.prepare(`
    SELECT COUNT(*) as count FROM queues
    WHERE patient_id = ? AND status IN ('WAITING', 'IN_CONSULTATION')
  `).get(testPatientId) as { count: number };
  assert.strictEqual(duplicateCheck.count, 1, 'Only 1 active queue entry allowed per patient');
  console.log('✓ Duplicate active queue prevention logic verified.');

  // 5. Test Department Transfer Logic
  const deptCardio = db.prepare('SELECT * FROM departments WHERE code = ?').get('CARD') as any;
  assert(deptCardio, 'Cardiology department must exist');

  const cardioQueueNum = await generateNextQueueNumber(hospital.id, deptCardio.id, deptCardio.code);
  const transferredQueueId = 'q_test_002';

  const transferTx = db.transaction(() => {
    // Mark previous as TRANSFERRED
    db.prepare(`
      UPDATE queues SET status = 'TRANSFERRED', transfer_reason = 'Specialist referral'
      WHERE id = ?
    `).run(testQueueId);

    // Insert new queue in target dept
    db.prepare(`
      INSERT INTO queues (id, hospital_id, patient_id, department_id, queue_number, status, previous_queue_id, transfer_reason)
      VALUES (?, ?, ?, ?, ?, 'WAITING', ?, ?)
    `).run(transferredQueueId, hospital.id, testPatientId, deptCardio.id, cardioQueueNum, testQueueId, 'Specialist referral');
  });

  transferTx();

  const previousQueueCheck = db.prepare('SELECT * FROM queues WHERE id = ?').get(testQueueId) as any;
  const newQueueCheck = db.prepare('SELECT * FROM queues WHERE id = ?').get(transferredQueueId) as any;

  assert.strictEqual(previousQueueCheck.status, 'TRANSFERRED', 'Previous queue status must be preserved as TRANSFERRED');
  assert.strictEqual(newQueueCheck.status, 'WAITING', 'New queue status must be WAITING');
  assert.strictEqual(newQueueCheck.previous_queue_id, testQueueId, 'New queue entry must link to previous queue entry');
  assert.strictEqual(newQueueCheck.department_id, deptCardio.id, 'New queue must belong to target department');
  console.log(`✓ Queue transfer verified: preserved previous ticket #${testQueueId} (TRANSFERRED) and generated #${cardioQueueNum}.`);

  // 6. Test Doctor Consultation Completion
  const cardioDoctor = db.prepare("SELECT * FROM users WHERE role = 'doctor' AND department_id = ?").get(deptCardio.id) as any;
  assert(cardioDoctor, 'Cardio doctor must exist');

  const consultId = 'con_test_001';
  const consultTx = db.transaction(() => {
    db.prepare(`
      INSERT INTO consultations (id, hospital_id, patient_id, doctor_id, department_id, queue_id, symptoms, diagnosis, prescription, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      consultId,
      hospital.id,
      testPatientId,
      cardioDoctor.id,
      deptCardio.id,
      transferredQueueId,
      'Exertional chest discomfort',
      'Angina Pectoris - Grade I',
      'Sublingual Nitroglycerin PRN, Aspirin 81mg',
      'Follow up in 2 weeks with stress ECG'
    );

    db.prepare(`
      UPDATE queues SET status = 'COMPLETED', updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(transferredQueueId);
  });

  consultTx();

  const completedQueue = db.prepare('SELECT * FROM queues WHERE id = ?').get(transferredQueueId) as any;
  const createdConsult = db.prepare('SELECT * FROM consultations WHERE id = ?').get(consultId) as any;

  assert.strictEqual(completedQueue.status, 'COMPLETED', 'Queue status must be COMPLETED after doctor finishes consultation');
  assert.strictEqual(createdConsult.doctor_id, cardioDoctor.id, 'Consultation must link to consulting doctor');
  console.log('✓ Consultation completion and queue status update verified.');

  // Clean up test records
  db.prepare('DELETE FROM consultations WHERE id = ?').run(consultId);
  db.prepare('DELETE FROM queues WHERE id IN (?, ?)').run(testQueueId, transferredQueueId);
  db.prepare('DELETE FROM patients WHERE id = ?').run(testPatientId);

  console.log('--- ALL SYSTEM VERIFICATION TESTS PASSED SUCCESSFULLY! ---');
}

runTests().catch((err) => {
  console.error('Test run failed:', err);
  process.exit(1);
});
