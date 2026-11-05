import assert from 'node:assert';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { db, initDatabase } from '../server/db.ts';
import { Hospital, User, Department } from '../server/models/index.ts';
import { isMongoConnected, connectMongoDB } from '../server/mongodb.ts';

async function runMultiHospitalTests() {
  console.log('--- STARTING MULTI-HOSPITAL AUTH & STAFF CREDENTIAL TEST SUITE ---');

  initDatabase();
  await connectMongoDB();

  // Test 1: Verify Seed Hospital HOSP-701 exists
  const hosp1 = db.prepare('SELECT * FROM hospitals WHERE code = ?').get('HOSP-701') as any;
  assert(hosp1, 'HOSP-701 must exist');
  console.log(`✓ Baseline Hospital 1 exists: ${hosp1.name} (${hosp1.code})`);

  // Test 2: Register New Hospital (e.g. HOSP-702) with Section A + Section B Staff
  const testHospitalCode = 'HOSP-702';
  const testHospitalId = 'hosp_test_' + Date.now();
  const testAdminEmail = 'chief.admin@metropolis-health.org';
  const testAdminPass = 'AdminSecret99!';
  const testRecPass = 'RecDeskPass42!';
  const testDocPass = 'CardioDoc88!';

  // Clean up any previous test artifact with this code
  db.prepare('DELETE FROM hospitals WHERE code = ?').run(testHospitalCode);
  db.prepare('DELETE FROM users WHERE username IN (?, ?, ?)').run('adm_hosp702', 'rec_alfred', 'doc_leslie');
  if (isMongoConnected()) {
    await Hospital.deleteOne({ code: testHospitalCode }).catch(() => {});
    await User.deleteMany({ username: { $in: ['adm_hosp702', 'rec_alfred', 'doc_leslie'] } }).catch(() => {});
    await User.deleteMany({ hospital_id: testHospitalId }).catch(() => {});
    await Department.deleteMany({ hospital_id: testHospitalId }).catch(() => {});
  }

  // Insert Hospital
  db.prepare(`
    INSERT INTO hospitals (id, code, name, address, phone)
    VALUES (?, ?, ?, ?, ?)
  `).run(testHospitalId, testHospitalCode, 'Metropolis Central Hospital', '800 Lex Ave', '+1 555-0199');

  if (isMongoConnected()) {
    await Hospital.create({
      id: testHospitalId,
      code: testHospitalCode,
      name: 'Metropolis Central Hospital',
      address: '800 Lex Ave',
      phone: '+1 555-0199',
    });
  }
  console.log(`✓ Hospital 2 provisioned dynamically with code ${testHospitalCode}`);

  // Insert Departments for Hospital 2
  const deptGenId = 'dept_test_gen_' + Date.now();
  const deptCardioId = 'dept_test_card_' + Date.now();

  db.prepare(`
    INSERT INTO departments (id, hospital_id, name, code, capacity, is_general)
    VALUES (?, ?, 'General Medicine', 'GEN', 10, 1), (?, ?, 'Cardiology', 'CARD', 6, 0)
  `).run(deptGenId, testHospitalId, deptCardioId, testHospitalId);

  if (isMongoConnected()) {
    await Department.create([
      { id: deptGenId, hospital_id: testHospitalId, name: 'General Medicine', code: 'GEN', capacity: 10, is_general: true },
      { id: deptCardioId, hospital_id: testHospitalId, name: 'Cardiology', code: 'CARD', capacity: 6, is_general: false },
    ]);
  }
  console.log('✓ Departments created and isolated to Hospital 2');

  // Insert Section A Admin
  const adminId = 'usr_adm_' + Date.now();
  const adminPassHash = bcrypt.hashSync(testAdminPass, 10);
  db.prepare(`
    INSERT INTO users (id, hospital_id, username, password_hash, role, full_name, email, is_active)
    VALUES (?, ?, ?, ?, 'admin', 'Dr. Bruce Wayne', ?, 1)
  `).run(adminId, testHospitalId, 'adm_hosp702', adminPassHash, testAdminEmail);

  if (isMongoConnected()) {
    await User.create({
      id: adminId,
      hospital_id: testHospitalId,
      username: 'adm_hosp702',
      password_hash: adminPassHash,
      role: 'admin',
      full_name: 'Dr. Bruce Wayne',
      email: testAdminEmail,
      is_active: true,
    });
  }
  console.log('✓ Section A Admin user created with email and secure bcrypt hash');

  // Insert Section B Staff (Receptionist & Doctor)
  const recId = 'usr_rec_' + Date.now();
  const recPassHash = bcrypt.hashSync(testRecPass, 10);
  db.prepare(`
    INSERT INTO users (id, hospital_id, username, password_hash, role, full_name, is_active)
    VALUES (?, ?, ?, ?, 'receptionist', 'Alfred Pennyworth', 1)
  `).run(recId, testHospitalId, 'rec_alfred', recPassHash);

  const docId = 'usr_doc_' + Date.now();
  const docPassHash = bcrypt.hashSync(testDocPass, 10);
  db.prepare(`
    INSERT INTO users (id, hospital_id, username, password_hash, role, full_name, department_id, is_active)
    VALUES (?, ?, ?, ?, 'doctor', 'Dr. Leslie Thompkins', ?, 1)
  `).run(docId, testHospitalId, 'doc_leslie', docPassHash, deptCardioId);

  if (isMongoConnected()) {
    await User.create([
      { id: recId, hospital_id: testHospitalId, username: 'rec_alfred', password_hash: recPassHash, role: 'receptionist', full_name: 'Alfred Pennyworth', is_active: true },
      { id: docId, hospital_id: testHospitalId, username: 'doc_leslie', password_hash: docPassHash, role: 'doctor', full_name: 'Dr. Leslie Thompkins', department_id: deptCardioId, is_active: true },
    ]);
  }
  console.log('✓ Section B Staff created: 1 Receptionist, 1 Physician assigned to Cardiology');

  // Test 3: Admin Login Validation
  // Match with Hospital Code + Admin Email + Password
  const foundAdmin = db.prepare(`
    SELECT u.*, h.code as hospital_code FROM users u
    JOIN hospitals h ON u.hospital_id = h.id
    WHERE h.code = ? AND u.email = ? AND u.role = 'admin'
  `).get(testHospitalCode, testAdminEmail) as any;
  assert(foundAdmin, 'Admin must be located by hospital code + email');
  assert(bcrypt.compareSync(testAdminPass, foundAdmin.password_hash), 'Admin password must match');
  assert(!bcrypt.compareSync('WrongPassword', foundAdmin.password_hash), 'Invalid password must fail');
  console.log('✓ Admin login credentials verified (Hospital ID + Email + Passcode)');

  // Test 4: Receptionist Login (Hospital Code + Passcode ONLY - No username required)
  const candidateRecs = db.prepare(`
    SELECT * FROM users
    WHERE hospital_id = ? AND role = 'receptionist' AND COALESCE(is_active, 1) = 1
  `).all(testHospitalId) as any[];

  let matchedRec = candidateRecs.find((r) => bcrypt.compareSync(testRecPass, r.password_hash));
  assert(matchedRec, 'Active receptionist must be matched via passcode without username field');
  assert.strictEqual(matchedRec.full_name, 'Alfred Pennyworth');

  let failedRec = candidateRecs.find((r) => bcrypt.compareSync('InvalidRecPass', r.password_hash));
  assert.strictEqual(failedRec, undefined, 'Invalid receptionist passcode must be rejected');
  console.log('✓ Receptionist password-only authentication verified');

  // Test 5: Physician Login (Hospital Code + Department + Passcode - No username required)
  const candidateDocs = db.prepare(`
    SELECT * FROM users
    WHERE hospital_id = ? AND department_id = ? AND role = 'doctor' AND COALESCE(is_active, 1) = 1
  `).all(testHospitalId, deptCardioId) as any[];

  let matchedDoc = candidateDocs.find((d) => bcrypt.compareSync(testDocPass, d.password_hash));
  assert(matchedDoc, 'Active physician must be matched via department + passcode without username');
  assert.strictEqual(matchedDoc.full_name, 'Dr. Leslie Thompkins');

  // Negative test: doctor attempting login in wrong department
  const wrongDeptDocs = db.prepare(`
    SELECT * FROM users
    WHERE hospital_id = ? AND department_id = ? AND role = 'doctor'
  `).all(testHospitalId, deptGenId) as any[];
  assert.strictEqual(wrongDeptDocs.length, 0, 'Physician must NOT match in unassigned department');
  console.log('✓ Physician department-scoped password authentication verified');

  // Test 6: Deactivation Enforcement
  // Deactivate receptionist
  db.prepare('UPDATE users SET is_active = 0 WHERE id = ?').run(recId);
  const activeRecsAfterDeactivation = db.prepare(`
    SELECT * FROM users
    WHERE hospital_id = ? AND role = 'receptionist' AND COALESCE(is_active, 1) = 1
  `).all(testHospitalId) as any[];
  const deactMatch = activeRecsAfterDeactivation.find((r) => bcrypt.compareSync(testRecPass, r.password_hash));
  assert.strictEqual(deactMatch, undefined, 'Deactivated staff must be rejected upon login');
  console.log('✓ Staff deactivation enforcement verified');

  // Test 7: Hospital Data Isolation
  // Verify Hospital 2 staff cannot be retrieved under Hospital 1's scope
  const crossHospitalRec = db.prepare(`
    SELECT * FROM users
    WHERE hospital_id = ? AND id = ?
  `).get(hosp1.id, recId);
  assert.strictEqual(crossHospitalRec, undefined, 'Hospital 1 cannot access Hospital 2 staff');
  console.log('✓ Multi-hospital tenant data boundary strictly verified');

  console.log('--- ALL MULTI-HOSPITAL & STAFF CREDENTIAL TESTS PASSED! ---');
  if (isMongoConnected()) {
    await mongoose.disconnect().catch(() => {});
  }
  process.exit(0);
}

runMultiHospitalTests().catch((err) => {
  console.error('Test suite failed:', err);
  process.exit(1);
});
