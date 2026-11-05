export interface User {
  id: string;
  username: string;
  role: 'admin' | 'receptionist' | 'doctor';
  full_name: string;
  department_id: string | null;
  department_name?: string;
  department_code?: string;
  email?: string | null;
  is_active?: boolean;
  hospital_code?: string;
  hospital_name?: string;
}

export interface StaffMember {
  id: string;
  hospital_id: string;
  username: string;
  full_name: string;
  role: 'receptionist' | 'doctor';
  department_id: string | null;
  department_name?: string | null;
  department_code?: string | null;
  is_active: boolean;
  createdAt: string;
}

export interface Department {
  id: string;
  hospital_id: string;
  name: string;
  code: string;
  capacity: number;
  location: string;
  current_occupancy: number;
  waiting_count: number;
  in_consultation_count: number;
  available_slots: number;
  is_full: boolean;
  utilization_pct: number;
  assigned_doctor_name?: string;
}

export interface Patient {
  id: string;
  hospital_id: string;
  patient_id: string; // e.g. MED-0001
  full_name: string;
  age: number;
  gender: string;
  phone: string;
  address: string;
  created_at: string;
  active_queue_id?: string;
  active_queue_number?: string;
  active_queue_status?: 'WAITING' | 'IN_CONSULTATION' | 'COMPLETED' | 'TRANSFERRED';
  active_department_id?: string;
  active_department_name?: string;
  active_department_code?: string;
  latest_triage_level?: 'Critical' | 'High' | 'Moderate' | 'Low';
}

export interface QueueItem {
  id: string;
  hospital_id: string;
  patient_id: string;
  department_id: string;
  queue_number: string;
  status: 'WAITING' | 'IN_CONSULTATION' | 'COMPLETED' | 'TRANSFERRED';
  previous_queue_id?: string;
  transfer_reason?: string;
  created_at: string;
  updated_at: string;
  patient_name: string;
  patient_code: string;
  age: number;
  gender: string;
  phone: string;
  department_name: string;
  department_code: string;
  previous_department_name?: string;
  triage_level?: 'Critical' | 'High' | 'Moderate' | 'Low';
  symptoms?: string;
  systolic_bp?: number;
  diastolic_bp?: number;
  heart_rate?: number;
  temperature?: number;
  oxygen_saturation?: number;
}

export interface TriageRecord {
  id: string;
  hospital_id: string;
  patient_id: string;
  queue_id?: string;
  triage_level: 'Critical' | 'High' | 'Moderate' | 'Low';
  symptoms: string;
  systolic_bp?: number;
  diastolic_bp?: number;
  heart_rate?: number;
  temperature?: number;
  oxygen_saturation?: number;
  notes?: string;
  created_by: string;
  created_at: string;
  patient_name?: string;
  patient_code?: string;
  age?: number;
  gender?: string;
  queue_number?: string;
  queue_status?: string;
  department_name?: string;
  department_code?: string;
}

export interface Consultation {
  id: string;
  hospital_id: string;
  patient_id: string;
  doctor_id: string;
  department_id: string;
  queue_id: string;
  symptoms: string;
  diagnosis: string;
  prescription: string;
  notes?: string;
  follow_up_date?: string;
  created_at: string;
  patient_code?: string;
  patient_name?: string;
  age?: number;
  gender?: string;
  doctor_name?: string;
  department_name?: string;
  department_code?: string;
}

export interface Resource {
  id: string;
  hospital_id: string;
  name: string;
  category: string;
  total_quantity: number;
  available_quantity: number;
  unit: string;
  location?: string;
  created_at: string;
  updated_at: string;
}

export interface AuditLog {
  id: string;
  hospital_id: string;
  user_id: string;
  user_name: string;
  action: string;
  entity_type: string;
  entity_id: string;
  details: string;
  created_at: string;
}

export interface DashboardMetrics {
  totalPatients: number;
  activeQueues: number;
  waitingQueues: number;
  inConsultationQueues: number;
  completedToday: number;
  criticalTriageCount: number;
  resources: {
    total: number;
    available: number;
    utilized: number;
  };
  departments: Array<{
    id: string;
    name: string;
    code: string;
    capacity: number;
    current_occupancy: number;
    available: number;
    utilization_rate: number;
  }>;
}
