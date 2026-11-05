import mongoose, { Schema, Document, Model } from 'mongoose';

// 1. Hospital Schema
export interface IHospital extends Document {
  id: string;
  code: string;
  name: string;
  address: string;
  phone: string;
  config?: {
    allowEmergencyOverflow?: boolean;
    timezone?: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

const HospitalSchema = new Schema<IHospital>(
  {
    id: { type: String, required: true, unique: true, index: true },
    code: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    address: { type: String, required: true },
    phone: { type: String, required: true },
    config: {
      allowEmergencyOverflow: { type: Boolean, default: false },
      timezone: { type: String, default: 'UTC' },
    },
  },
  { timestamps: true }
);

// 2. User Schema (Admin, Receptionist, Doctor)
export interface IUser extends Document {
  id: string;
  hospital_id: string;
  username: string;
  password_hash: string;
  role: 'admin' | 'receptionist' | 'doctor';
  full_name: string;
  department_id?: string | null;
  email?: string;
  is_active?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    id: { type: String, required: true, unique: true, index: true },
    hospital_id: { type: String, required: true, index: true },
    username: { type: String, required: true, unique: true, index: true },
    password_hash: { type: String, required: true },
    role: { type: String, enum: ['admin', 'receptionist', 'doctor'], required: true },
    full_name: { type: String, required: true },
    department_id: { type: String, default: null, index: true },
    email: { type: String, default: null },
    is_active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

// 3. Department Schema
export interface IDepartment extends Document {
  id: string;
  hospital_id: string;
  name: string;
  code: string;
  capacity: number;
  location?: string;
  is_general?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const DepartmentSchema = new Schema<IDepartment>(
  {
    id: { type: String, required: true, unique: true, index: true },
    hospital_id: { type: String, required: true, index: true },
    name: { type: String, required: true },
    code: { type: String, required: true },
    capacity: { type: Number, required: true, min: 1, default: 10 },
    location: { type: String, default: '' },
    is_general: { type: Boolean, default: false },
  },
  { timestamps: true }
);

DepartmentSchema.index({ hospital_id: 1, code: 1 }, { unique: true });

// 4. Patient Schema
export interface IPatient extends Document {
  id: string;
  hospital_id: string;
  patient_id: string;
  full_name: string;
  age: number;
  gender: string;
  phone: string;
  address: string;
  createdAt: Date;
  updatedAt: Date;
}

const PatientSchema = new Schema<IPatient>(
  {
    id: { type: String, required: true, unique: true, index: true },
    hospital_id: { type: String, required: true, index: true },
    patient_id: { type: String, required: true, index: true },
    full_name: { type: String, required: true, index: true },
    age: { type: Number, required: true, min: 0, max: 130 },
    gender: { type: String, required: true },
    phone: { type: String, required: true },
    address: { type: String, required: true },
  },
  { timestamps: true }
);

PatientSchema.index({ hospital_id: 1, patient_id: 1 }, { unique: true });

// 5. Queue Schema
export interface IQueue extends Document {
  id: string;
  hospital_id: string;
  patient_id: string;
  department_id: string;
  queue_number: string;
  status: 'WAITING' | 'IN_CONSULTATION' | 'COMPLETED' | 'TRANSFERRED';
  previous_queue_id?: string | null;
  transfer_reason?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const QueueSchema = new Schema<IQueue>(
  {
    id: { type: String, required: true, unique: true, index: true },
    hospital_id: { type: String, required: true, index: true },
    patient_id: { type: String, required: true, index: true },
    department_id: { type: String, required: true, index: true },
    queue_number: { type: String, required: true },
    status: {
      type: String,
      enum: ['WAITING', 'IN_CONSULTATION', 'COMPLETED', 'TRANSFERRED'],
      required: true,
      default: 'WAITING',
      index: true,
    },
    previous_queue_id: { type: String, default: null },
    transfer_reason: { type: String, default: null },
  },
  { timestamps: true }
);

QueueSchema.index({ hospital_id: 1, department_id: 1, status: 1 });

// 6. Consultation Schema
export interface IConsultation extends Document {
  id: string;
  hospital_id: string;
  patient_id: string;
  doctor_id: string;
  department_id: string;
  queue_id: string;
  symptoms: string;
  diagnosis: string;
  prescription: string;
  notes?: string | null;
  follow_up_date?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const ConsultationSchema = new Schema<IConsultation>(
  {
    id: { type: String, required: true, unique: true, index: true },
    hospital_id: { type: String, required: true, index: true },
    patient_id: { type: String, required: true, index: true },
    doctor_id: { type: String, required: true, index: true },
    department_id: { type: String, required: true, index: true },
    queue_id: { type: String, required: true, index: true },
    symptoms: { type: String, required: true },
    diagnosis: { type: String, required: true },
    prescription: { type: String, required: true },
    notes: { type: String, default: null },
    follow_up_date: { type: String, default: null },
  },
  { timestamps: true }
);

// 7. Triage Schema
export interface ITriage extends Document {
  id: string;
  hospital_id: string;
  patient_id: string;
  queue_id?: string | null;
  triage_level: 'Critical' | 'High' | 'Moderate' | 'Low';
  symptoms: string;
  systolic_bp?: number | null;
  diastolic_bp?: number | null;
  heart_rate?: number | null;
  temperature?: number | null;
  oxygen_saturation?: number | null;
  notes?: string | null;
  created_by: string;
  createdAt: Date;
  updatedAt: Date;
}

const TriageSchema = new Schema<ITriage>(
  {
    id: { type: String, required: true, unique: true, index: true },
    hospital_id: { type: String, required: true, index: true },
    patient_id: { type: String, required: true, index: true },
    queue_id: { type: String, default: null },
    triage_level: {
      type: String,
      enum: ['Critical', 'High', 'Moderate', 'Low'],
      required: true,
      index: true,
    },
    symptoms: { type: String, required: true },
    systolic_bp: { type: Number, default: null },
    diastolic_bp: { type: Number, default: null },
    heart_rate: { type: Number, default: null },
    temperature: { type: Number, default: null },
    oxygen_saturation: { type: Number, default: null },
    notes: { type: String, default: null },
    created_by: { type: String, required: true },
  },
  { timestamps: true }
);

// 8. Resource Schema
export interface IResource extends Document {
  id: string;
  hospital_id: string;
  name: string;
  category: string;
  total_quantity: number;
  available_quantity: number;
  unit: string;
  location?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ResourceSchema = new Schema<IResource>(
  {
    id: { type: String, required: true, unique: true, index: true },
    hospital_id: { type: String, required: true, index: true },
    name: { type: String, required: true },
    category: { type: String, required: true },
    total_quantity: { type: Number, required: true, min: 0 },
    available_quantity: { type: Number, required: true, min: 0 },
    unit: { type: String, required: true },
    location: { type: String, default: '' },
  },
  { timestamps: true }
);

// 9. AuditLog Schema
export interface IAuditLog extends Document {
  id: string;
  hospital_id: string;
  user_id?: string | null;
  user_name?: string | null;
  action: string;
  entity_type: string;
  entity_id?: string | null;
  details?: string | null;
  createdAt: Date;
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    id: { type: String, required: true, unique: true, index: true },
    hospital_id: { type: String, required: true, index: true },
    user_id: { type: String, default: null },
    user_name: { type: String, default: null },
    action: { type: String, required: true, index: true },
    entity_type: { type: String, required: true },
    entity_id: { type: String, default: null },
    details: { type: String, default: null },
  },
  { timestamps: true }
);

export const Hospital: Model<IHospital> = mongoose.models.Hospital || mongoose.model<IHospital>('Hospital', HospitalSchema);
export const User: Model<IUser> = mongoose.models.User || mongoose.model<IUser>('User', UserSchema);
export const Department: Model<IDepartment> = mongoose.models.Department || mongoose.model<IDepartment>('Department', DepartmentSchema);
export const Patient: Model<IPatient> = mongoose.models.Patient || mongoose.model<IPatient>('Patient', PatientSchema);
export const Queue: Model<IQueue> = mongoose.models.Queue || mongoose.model<IQueue>('Queue', QueueSchema);
export const Consultation: Model<IConsultation> = mongoose.models.Consultation || mongoose.model<IConsultation>('Consultation', ConsultationSchema);
export const Triage: Model<ITriage> = mongoose.models.Triage || mongoose.model<ITriage>('Triage', TriageSchema);
export const Resource: Model<IResource> = mongoose.models.Resource || mongoose.model<IResource>('Resource', ResourceSchema);
export const AuditLog: Model<IAuditLog> = mongoose.models.AuditLog || mongoose.model<IAuditLog>('AuditLog', AuditLogSchema);
