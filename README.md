# MEDFLOW — AI-Assisted Hospital Management System

A full-stack clinical operations and hospital management prototype engineered with React, Node.js + Express, SQLite (`better-sqlite3`), Tailwind CSS, and Gemini AI (`@google/genai`) for intelligent queue assistance.

---

## Demo Login Credentials

MedFlow provides three distinct clinical access portals directly on the login screen. You can click any of the quick-credential buttons on the login page to populate these automatically:

### 1. Receptionist Portal
*Shared hospital account requiring registered Hospital ID.*
- **Hospital ID:** `HOSP-701`
- **Username:** `reception`
- **Password:** `recept123`
- **Access Scope:** Patient registration, auto-generation of `MED-XXXX` IDs, triage recording, active queue tracking, inter-department transfers, and Gemini overflow approval.

### 2. Doctor Portal
*Department-scoped physician account. Doctor access is strictly restricted to patients in their assigned department.*
- **Cardiology:** `dr.cardio` / `doctor123` (Dr. Sarah Chen, FACC)
- **General Medicine:** `dr.general` / `doctor123` (Dr. Mark Taylor, MD)
- **Orthopedics:** `dr.ortho` / `doctor123` (Dr. Robert Davis, MS Ortho)
- **Pediatrics:** `dr.pedia` / `doctor123` (Dr. Elena Rostova, MD Peds)
- **Dermatology:** `dr.derma` / `doctor123` (Dr. Maya Lin, FAAD)
- **Access Scope:** Department waiting queues, consultation start/finish, diagnosis, prescription, clinical notes, follow-up dates, and complete longitudinal patient medical records.

### 3. Admin Portal
*Hospital administration & operational oversight.*
- **Username:** `admin`
- **Password:** `admin123`
- **Access Scope:** Department capacity quota adjustment, hospital equipment & bed resource management, patient directory, triage audit, and Excel (.xlsx/.csv) batch import.

---

## Architectural Highlights

1. **Hard Department Capacities**
   - Each department has a defined maximum concurrent patient capacity.
   - The backend strictly enforces capacity: admissions and inter-departmental transfers are blocked if a department is full.
   - **General Department has its own independent capacity** and is never treated as an automatic overflow dump.

2. **Gemini Queue Assistance**
   - When a requested department is at 100% capacity, the backend invokes Gemini (`gemini-3.8-flash`) via the official `@google/genai` TypeScript SDK.
   - Gemini evaluates patient symptoms, triage acuity, and open capacities across other clinical departments to produce a structured clinical recommendation.
   - **Human-in-the-loop:** The recommendation is presented to the Receptionist for explicit approval or override; the system never auto-assigns patients.
   - If Gemini is unreachable or no API key is provided, a robust clinical rule-based heuristic serves as fallback.

3. **Inter-Departmental Patient Transfers**
   - Patients retain their original IDs (`MED-0001`) and longitudinal medical records upon transfer.
   - Previous queue tickets are preserved with the status `TRANSFERRED` (including clinical referral reason) while generating a new department-specific ticket (e.g. `CARD-02`).
   - Transfers to full departments are blocked.
   - Duplicate active queue tickets for the same patient are strictly prevented.

4. **Triage Assessment Protocol**
   - Supports 4 triage acuity tiers: `Critical`, `High`, `Moderate`, and `Low`.
   - Records vital signs (systolic/diastolic BP, heart rate, temperature, SpO2).
   - In accordance with medical standards, triage is an intake prioritization assessment and does not diagnose conditions or trigger automatic transfers.

5. **Excel Patient Import**
   - Supports uploading `.xlsx`, `.xls`, or `.csv` files or clicking "Load Sample Excel Dataset".
   - Automatically validates rows (full name, valid age, contact, department matching) with preview before database batch insertion.

6. **SQLite Relational Persistence**
   - Data persists across server restarts in `medflow.db` using WAL mode and enforced foreign keys.
   - Seeded with St. Jude Regional Medical Center (`HOSP-701`), 5 departments, assigned doctors, initial equipment resources, and realistic patient encounters.

---

## Setup & Run Commands

### 1. Install Dependencies
```bash
npm install
```

### 2. Run Verification Tests
Runs automated test suite verifying patient registration, ID generation, queue ticket generation, duplicate prevention, transfer preservation, and doctor consultation completion:
```bash
npm test
```

### 3. Start Development Server
Starts Express backend with integrated Vite development middleware on port 3000:
```bash
npm run dev
```

### 4. Build & Run for Production
```bash
npm run build
npm start
```
