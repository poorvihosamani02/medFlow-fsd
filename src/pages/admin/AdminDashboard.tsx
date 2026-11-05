import React, { useState, useEffect } from 'react';
import { apiRequest } from '../../api/client';
import {
  Department,
  Patient,
  Resource,
  TriageRecord,
  AuditLog,
  DashboardMetrics,
} from '../../types';
import { DepartmentCapacityModal } from './DepartmentCapacityModal';
import { DepartmentModal } from './DepartmentModal';
import { ResourceModal } from './ResourceModal';
import { ExcelImportModal } from './ExcelImportModal';
import { MongoConfigModal } from './MongoConfigModal';
import { StaffManagementTab } from './StaffManagementTab';
import { useAuth } from '../../context/AuthContext';
import {
  LayoutDashboard,
  Building2,
  Users,
  Layers,
  HeartPulse,
  ClipboardList,
  Plus,
  FileSpreadsheet,
  RefreshCw,
  Search,
  Trash2,
  Edit2,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ChevronRight,
  Database,
  ExternalLink,
  Settings2,
  ShieldCheck,
} from 'lucide-react';

type AdminTab = 'overview' | 'departments' | 'staff' | 'patients' | 'resources' | 'triage' | 'audit';

export const AdminDashboard: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [resources, setResources] = useState<Resource[]>([]);
  const [triageRecords, setTriageRecords] = useState<TriageRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [patientSearch, setPatientSearch] = useState('');
  const [triageFilter, setTriageFilter] = useState('');

  // MongoDB Status State
  const [dbStatus, setDbStatus] = useState<any>(null);
  const [isTestingDb, setIsTestingDb] = useState(false);
  const [isMongoModalOpen, setIsMongoModalOpen] = useState(false);

  // Modals state
  const [selectedDeptForCapacity, setSelectedDeptForCapacity] = useState<Department | null>(null);
  const [selectedDeptForEdit, setSelectedDeptForEdit] = useState<Department | null>(null);
  const [isCreatingDept, setIsCreatingDept] = useState(false);
  const [selectedResourceForEdit, setSelectedResourceForEdit] = useState<Resource | null>(null);
  const [isAddingResource, setIsAddingResource] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setSuccessToast(msg);
    setTimeout(() => setSuccessToast(null), 4000);
  };

  const loadAllData = async () => {
    setIsLoading(true);
    try {
      const [statsRes, deptRes, patRes, resRes, triageRes, auditRes, dbRes] = await Promise.all([
        apiRequest<{ metrics: DashboardMetrics }>('/api/stats/overview'),
        apiRequest<{ departments: Department[] }>('/api/departments'),
        apiRequest<{ patients: Patient[] }>(`/api/patients?q=${encodeURIComponent(patientSearch)}`),
        apiRequest<{ resources: Resource[] }>('/api/resources'),
        apiRequest<{ triageRecords: TriageRecord[] }>(`/api/triage${triageFilter ? `?triage_level=${triageFilter}` : ''}`),
        apiRequest<{ logs: AuditLog[] }>('/api/audit'),
        apiRequest<any>('/api/db/status').catch(() => null),
      ]);

      setMetrics(statsRes.metrics);
      setDepartments(deptRes.departments);
      setPatients(patRes.patients);
      setResources(resRes.resources);
      setTriageRecords(triageRes.triageRecords);
      setAuditLogs(auditRes.logs);
      if (dbRes) setDbStatus(dbRes);
    } catch (err: any) {
      console.error('Error fetching admin data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAllData();
  }, [patientSearch, triageFilter]);

  const handleTestDb = async () => {
    setIsTestingDb(true);
    try {
      const res = await apiRequest<any>('/api/db/reconnect', { method: 'POST', body: JSON.stringify({}) });
      setDbStatus(res.status);
      if (res.success) {
        showToast('MongoDB Atlas connected successfully!');
      } else {
        showToast('Connection attempt logged. Check Network Access in Atlas.');
      }
    } catch (err: any) {
      alert(err.message || 'Database reconnect attempt failed.');
    } finally {
      setIsTestingDb(false);
    }
  };

  const handleDeleteDepartment = async (id: string, name: string) => {
    if (!window.confirm(`Are you sure you want to delete department "${name}"? This cannot be undone.`)) return;
    try {
      await apiRequest(`/api/departments/${id}`, { method: 'DELETE' });
      showToast(`Department "${name}" deleted.`);
      loadAllData();
    } catch (err: any) {
      alert(err.message || 'Failed to delete department');
    }
  };

  const handleDeleteResource = async (id: string, name: string) => {
    if (!window.confirm(`Confirm removal of medical resource "${name}"?`)) return;
    try {
      await apiRequest(`/api/resources/${id}`, { method: 'DELETE' });
      showToast(`Resource "${name}" removed.`);
      loadAllData();
    } catch (err: any) {
      alert(err.message || 'Failed to delete resource');
    }
  };

  return (
    <div className="flex-1 flex flex-col md:flex-row min-h-[calc(100vh-4rem)] bg-[#f7f6f2] text-[#141518]">
      {/* Navigation Sub-Sidebar */}
      <aside className="w-full md:w-64 bg-white border-r border-[#e6e4df] p-4 space-y-6 shrink-0">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-[0.15em] text-[#64676e] px-3 mb-2">
            ADMINISTRATION
          </div>
          <nav className="space-y-1">
            {[
              { id: 'overview', label: 'Executive Overview', icon: LayoutDashboard },
              { id: 'departments', label: 'Departments & Capacity', icon: Building2 },
              { id: 'staff', label: 'Staff & Access Management', icon: ShieldCheck },
              { id: 'patients', label: 'Patient Directory', icon: Users },
              { id: 'resources', label: 'Hospital Resources', icon: Layers },
              { id: 'triage', label: 'Triage History', icon: HeartPulse },
              { id: 'audit', label: 'Audit Trail', icon: ClipboardList },
            ].map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id as AdminTab)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#141518] text-white shadow-xs'
                      : 'text-[#64676e] hover:text-[#141518] hover:bg-[#f7f6f2]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-[#64676e]'}`} />
                    <span>{item.label}</span>
                  </div>
                  {isActive && <ChevronRight className="w-3.5 h-3.5 text-white/70" />}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Action Tools */}
        <div className="pt-4 border-t border-[#e6e4df] space-y-2">
          <div className="text-[11px] font-mono uppercase tracking-[0.15em] text-[#64676e] px-3 mb-1">
            OPERATIONAL TOOLS
          </div>
          <button
            onClick={() => {
              setSelectedDeptForEdit(null);
              setIsCreatingDept(true);
            }}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-[#141518] bg-[#f7f6f2] hover:bg-[#e6e4df] rounded-xl border border-[#e6e4df] transition-colors cursor-pointer"
          >
            <Building2 className="w-4 h-4 text-[#1a56db]" />
            <span>Create Department</span>
          </button>
          <button
            onClick={() => setIsImportModalOpen(true)}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-[#141518] bg-[#f7f6f2] hover:bg-[#e6e4df] rounded-xl border border-[#e6e4df] transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#1a56db]" />
            <span>Import Dataset (PDF/Excel)</span>
          </button>
          <button
            onClick={() => {
              setIsAddingResource(true);
              setSelectedResourceForEdit(null);
            }}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-[#141518] bg-[#f7f6f2] hover:bg-[#e6e4df] rounded-xl border border-[#e6e4df] transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#1a56db]" />
            <span>Add Medical Resource</span>
          </button>
          <button
            onClick={loadAllData}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-[#64676e] hover:text-[#141518] hover:bg-[#f7f6f2] rounded-xl transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Sync Hospital Database</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 p-6 md:p-8 overflow-y-auto">
        {/* Success Toast Notification */}
        {successToast && (
          <div className="mb-6 p-4 rounded-xl bg-white border border-[#1a56db]/30 text-[#141518] text-xs font-medium flex items-center gap-2.5 shadow-sm">
            <CheckCircle2 className="w-4 h-4 text-[#1a56db] shrink-0" />
            <span>{successToast}</span>
          </div>
        )}

        {/* Database Status Card */}
        <div className="mb-6 p-4 rounded-2xl bg-white border border-[#e6e4df] shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <div className={`p-2 rounded-xl shrink-0 ${dbStatus?.connected ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
              <Database className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-[#141518]">MongoDB Atlas Cluster:</span>
                <span className="font-mono text-xs text-[#1a56db] font-semibold">{dbStatus?.target_cluster || 'medflow.hpy3gdc.mongodb.net'}</span>
                <span
                  className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded border ${
                    dbStatus?.statusCode === 'CONNECTED' || dbStatus?.connected
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      : dbStatus?.statusCode === 'AUTH_FAILED' || dbStatus?.errorType === 'AUTH_FAILED'
                      ? 'bg-rose-100 text-rose-800 border-rose-300'
                      : dbStatus?.statusCode === 'NETWORK_ERROR' || dbStatus?.errorType === 'SSL_BLOCKED'
                      ? 'bg-amber-100 text-amber-800 border-amber-300'
                      : dbStatus?.statusCode === 'CONNECTING'
                      ? 'bg-blue-100 text-blue-800 border-blue-300'
                      : 'bg-slate-100 text-slate-800 border-slate-300'
                  }`}
                >
                  {dbStatus?.statusCode || (dbStatus?.connected ? 'CONNECTED' : 'PENDING')}
                </span>
              </div>
              <p className="text-[11px] text-[#64676e] mt-1 font-mono leading-relaxed">
                {dbStatus?.connected
                  ? 'Connected & Authoritative: MongoDB Atlas database `medflow` is active. All admissions, queues, and clinical updates persist in cloud storage.'
                  : dbStatus?.diagnostics || 'Atlas reachable. Check user credentials or Network Access in Atlas.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
            <button
              onClick={() => setIsMongoModalOpen(true)}
              className="px-3.5 py-1.5 bg-[#141518] hover:bg-[#1a56db] text-white rounded-xl text-xs font-semibold font-mono flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>Configure Connection</span>
            </button>
            <button
              onClick={handleTestDb}
              disabled={isTestingDb}
              className="px-3.5 py-1.5 bg-[#f7f6f2] hover:bg-[#e6e4df] text-[#141518] border border-[#e6e4df] rounded-xl text-xs font-semibold font-mono flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isTestingDb ? 'animate-spin' : ''}`} />
              <span>{isTestingDb ? 'Testing...' : 'Test'}</span>
            </button>
          </div>
        </div>

        {/* TAB 1: EXECUTIVE OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-black tracking-tight text-[#141518]">
                  Operations Center<span className="text-[#1a56db]">.</span>
                </h2>
                <p className="text-xs text-[#64676e] mt-1 font-mono">
                  Live occupancy, patient distribution, and capacity monitoring
                </p>
              </div>
              <div className="flex gap-2.5">
                <button
                  onClick={() => setIsImportModalOpen(true)}
                  className="px-4 py-2 bg-[#141518] hover:bg-[#1a56db] text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Import Excel</span>
                </button>
                <button
                  onClick={() => setActiveTab('departments')}
                  className="px-4 py-2 bg-white hover:bg-[#f7f6f2] border border-[#e6e4df] text-[#141518] rounded-xl text-xs font-semibold shadow-xs cursor-pointer"
                >
                  Manage Capacity
                </button>
              </div>
            </div>

            {/* Metrics Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-2xl border border-[#e6e4df] shadow-xs space-y-2">
                <div className="flex items-center justify-between text-[#64676e]">
                  <span className="text-xs font-mono uppercase tracking-wider">Total Patients</span>
                  <Users className="w-4 h-4 text-[#1a56db]" />
                </div>
                <div className="text-3xl font-black text-[#141518]">{metrics?.totalPatients ?? '—'}</div>
                <div className="text-[11px] text-[#64676e]">Active hospital registry records</div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-[#e6e4df] shadow-xs space-y-2">
                <div className="flex items-center justify-between text-[#64676e]">
                  <span className="text-xs font-mono uppercase tracking-wider">Active Queues</span>
                  <Clock className="w-4 h-4 text-[#1a56db]" />
                </div>
                <div className="text-3xl font-black text-[#141518]">{metrics?.activeQueues ?? '—'}</div>
                <div className="text-[11px] text-[#64676e]">
                  {metrics?.waitingQueues ?? 0} waiting &bull; {metrics?.inConsultationQueues ?? 0} in consult
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-[#e6e4df] shadow-xs space-y-2">
                <div className="flex items-center justify-between text-[#64676e]">
                  <span className="text-xs font-mono uppercase tracking-wider">Completed Consults</span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="text-3xl font-black text-[#141518]">{metrics?.completedToday ?? '—'}</div>
                <div className="text-[11px] text-[#64676e]">Finalized clinical visits today</div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-[#e6e4df] shadow-xs space-y-2">
                <div className="flex items-center justify-between text-[#64676e]">
                  <span className="text-xs font-mono uppercase tracking-wider">Critical Triage</span>
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                </div>
                <div className="text-3xl font-black text-rose-700">{metrics?.criticalTriageCount ?? '—'}</div>
                <div className="text-[11px] text-[#64676e]">High / Critical priority patients</div>
              </div>
            </div>

            {/* Department Occupancy Status Cards */}
            <div className="bg-white rounded-2xl border border-[#e6e4df] p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#141518]">Department Capacities & Live Utilization</h3>
                  <p className="text-xs text-[#64676e] font-mono mt-0.5">Strict limits enforced on intake and transfers</p>
                </div>
                <button
                  onClick={() => setActiveTab('departments')}
                  className="text-xs text-[#1a56db] hover:underline font-semibold flex items-center gap-1 cursor-pointer"
                >
                  Adjust Quotas <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {departments.map((dept) => {
                  const pct = dept.utilization_pct;
                  const isFull = dept.is_full;
                  return (
                    <div
                      key={dept.id}
                      className={`p-4 rounded-xl border transition-all ${
                        isFull
                          ? 'border-rose-300 bg-rose-50/20'
                          : pct >= 80
                          ? 'border-amber-300 bg-amber-50/10'
                          : 'border-[#e6e4df] bg-[#faf9f6]'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div>
                          <span className="text-xs font-bold text-[#141518]">{dept.name}</span>
                          <span className="text-[10px] font-mono text-[#64676e] ml-1.5">[{dept.code}]</span>
                        </div>
                        <span
                          className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded ${
                            isFull
                              ? 'bg-rose-100 text-rose-800'
                              : pct >= 80
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-white text-[#141518] border border-[#e6e4df]'
                          }`}
                        >
                          {isFull ? 'CAPACITY REACHED' : `${dept.available_slots} SLOTS FREE`}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex justify-between text-[11px] text-[#64676e]">
                          <span>Active / Quota</span>
                          <span className="font-semibold text-[#141518]">
                            {dept.current_occupancy} / {dept.capacity} ({pct}%)
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-[#e6e4df] rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all duration-500 ${
                              isFull ? 'bg-rose-600' : pct >= 80 ? 'bg-amber-500' : 'bg-[#1a56db]'
                            }`}
                            style={{ width: `${Math.min(100, pct)}%` }}
                          />
                        </div>
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-[#e6e4df] flex items-center justify-between text-[11px] text-[#64676e]">
                        <span>Waiting: {dept.waiting_count} &bull; Consult: {dept.in_consultation_count}</span>
                        <button
                          onClick={() => setSelectedDeptForCapacity(dept)}
                          className="text-[#1a56db] hover:underline font-semibold cursor-pointer"
                        >
                          Edit Quota
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Resources and Audit preview */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white rounded-2xl border border-[#e6e4df] p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#141518] flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[#1a56db]" />
                    Essential Equipment & Beds
                  </h3>
                  <button
                    onClick={() => setActiveTab('resources')}
                    className="text-xs text-[#1a56db] hover:underline font-semibold cursor-pointer"
                  >
                    View All ({resources.length})
                  </button>
                </div>
                <div className="divide-y divide-[#e6e4df] text-xs">
                  {resources.slice(0, 5).map((r) => (
                    <div key={r.id} className="py-2.5 flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-[#141518]">{r.name}</div>
                        <div className="text-[11px] font-mono text-[#64676e]">{r.category} &bull; {r.location || 'Central Bay'}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-[#141518]">
                          {r.available_quantity} / {r.total_quantity} {r.unit}
                        </div>
                        <div className={`text-[10px] font-mono ${r.available_quantity === 0 ? 'text-rose-600 font-bold' : 'text-[#64676e]'}`}>
                          {r.available_quantity === 0 ? 'DEPLETED' : `${r.total_quantity - r.available_quantity} deployed`}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#e6e4df] p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#141518] flex items-center gap-2">
                    <ClipboardList className="w-4 h-4 text-[#1a56db]" />
                    Audit Log Highlights
                  </h3>
                  <button
                    onClick={() => setActiveTab('audit')}
                    className="text-xs text-[#1a56db] hover:underline font-semibold cursor-pointer"
                  >
                    View Full Trail
                  </button>
                </div>
                <div className="divide-y divide-[#e6e4df] text-xs">
                  {auditLogs.slice(0, 5).map((log) => (
                    <div key={log.id} className="py-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-[#141518] text-[11px]">{log.action}</span>
                        <span className="text-[10px] font-mono text-[#64676e]">
                          {new Date(log.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#64676e] mt-0.5 line-clamp-1">{log.details}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: DEPARTMENTS & CAPACITY MANAGEMENT */}
        {activeTab === 'departments' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-black tracking-tight text-[#141518]">
                  Department Capacity Management<span className="text-[#1a56db]">.</span>
                </h2>
                <p className="text-xs text-[#64676e] font-mono mt-1">
                  Configure maximum concurrent patient capacity. Admissions and transfers are blocked once reached.
                </p>
              </div>
              <button
                onClick={() => {
                  setSelectedDeptForEdit(null);
                  setIsCreatingDept(true);
                }}
                className="px-4 py-2 bg-[#141518] hover:bg-[#1a56db] text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create Department</span>
              </button>
            </div>

            <div className="bg-white rounded-2xl border border-[#e6e4df] overflow-hidden shadow-xs">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#faf9f6] text-[#141518] font-bold border-b border-[#e6e4df]">
                  <tr>
                    <th className="p-4">Department</th>
                    <th className="p-4">Location</th>
                    <th className="p-4">Assigned Attending</th>
                    <th className="p-4 text-center">Active / Capacity</th>
                    <th className="p-4">Occupancy</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e6e4df]">
                  {departments.map((dept) => {
                    const isFull = dept.is_full;
                    return (
                      <tr key={dept.id} className="hover:bg-[#faf9f6]">
                        <td className="p-4">
                          <div className="font-bold text-[#141518] text-sm">{dept.name}</div>
                          <div className="text-[11px] font-mono text-[#64676e]">Code: {dept.code}</div>
                        </td>
                        <td className="p-4 text-[#64676e]">{dept.location || 'Main Hospital Wing'}</td>
                        <td className="p-4 text-[#141518] font-medium">{dept.assigned_doctor_name || 'Assigned Physician'}</td>
                        <td className="p-4 text-center">
                          <span className="font-bold text-[#141518] text-sm">{dept.current_occupancy}</span>
                          <span className="text-[#64676e]"> / {dept.capacity}</span>
                        </td>
                        <td className="p-4">
                          <div className="w-36 space-y-1">
                            <div className="flex justify-between text-[10px] font-mono">
                              <span className={isFull ? 'text-rose-700 font-bold' : 'text-[#64676e]'}>
                                {isFull ? 'FULL (0 FREE)' : `${dept.available_slots} FREE`}
                              </span>
                              <span className="text-[#64676e]">{dept.utilization_pct}%</span>
                            </div>
                            <div className="w-full h-1.5 bg-[#e6e4df] rounded-full overflow-hidden">
                              <div
                                className={`h-full ${isFull ? 'bg-rose-600' : dept.utilization_pct >= 80 ? 'bg-amber-500' : 'bg-[#1a56db]'}`}
                                style={{ width: `${Math.min(100, dept.utilization_pct)}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="p-4 text-right space-x-1.5 whitespace-nowrap">
                          <button
                            onClick={() => setSelectedDeptForCapacity(dept)}
                            className="px-2.5 py-1.5 bg-white hover:bg-[#f7f6f2] text-[#141518] font-semibold text-xs rounded-lg border border-[#e6e4df] transition-colors cursor-pointer"
                            title="Adjust Capacity Limit"
                          >
                            Quota
                          </button>
                          <button
                            onClick={() => {
                              setSelectedDeptForEdit(dept);
                              setIsCreatingDept(false);
                            }}
                            className="p-1.5 text-[#64676e] hover:text-[#141518] hover:bg-[#f7f6f2] rounded-lg border border-[#e6e4df] inline-flex items-center cursor-pointer"
                            title="Edit Department"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteDepartment(dept.id, dept.name)}
                            className="p-1.5 text-[#64676e] hover:text-rose-600 hover:bg-rose-50 rounded-lg border border-[#e6e4df] inline-flex items-center cursor-pointer"
                            title="Delete Department"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB: STAFF & ACCESS MANAGEMENT */}
        {activeTab === 'staff' && (
          <StaffManagementTab
            hospitalCode={user?.hospital_code || 'HOSP-701'}
            hospitalName={user?.hospital_name || 'Medical Center'}
            departments={departments}
            onShowToast={showToast}
          />
        )}

        {/* TAB 3: PATIENT DIRECTORY */}
        {activeTab === 'patients' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-black tracking-tight text-[#141518]">
                  Hospital Patient Directory<span className="text-[#1a56db]">.</span>
                </h2>
                <p className="text-xs text-[#64676e] font-mono mt-1">Search, inspect, and track medical registration numbers</p>
              </div>
              <button
                onClick={() => setIsImportModalOpen(true)}
                className="px-4 py-2 bg-[#141518] hover:bg-[#1a56db] text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Import Excel Dataset</span>
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94969e]" />
              <input
                type="text"
                value={patientSearch}
                onChange={(e) => setPatientSearch(e.target.value)}
                placeholder="Search patient by name, ID (e.g. MED-0001), or phone number..."
                className="w-full pl-10 pr-4 py-2.5 bg-white border border-[#e6e4df] rounded-xl text-sm focus:outline-hidden focus:border-[#1a56db] focus:ring-1 focus:ring-[#1a56db]"
              />
            </div>

            <div className="bg-white rounded-2xl border border-[#e6e4df] overflow-hidden shadow-xs">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#faf9f6] text-[#141518] font-bold border-b border-[#e6e4df]">
                  <tr>
                    <th className="p-3.5">Patient ID</th>
                    <th className="p-3.5">Full Name</th>
                    <th className="p-3.5">Demographics</th>
                    <th className="p-3.5">Contact</th>
                    <th className="p-3.5">Active Queue Status</th>
                    <th className="p-3.5">Registered</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e6e4df]">
                  {patients.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-[#64676e]">
                        No patients matching search criteria.
                      </td>
                    </tr>
                  ) : (
                    patients.map((p) => (
                      <tr key={p.id} className="hover:bg-[#faf9f6]">
                        <td className="p-3.5 font-mono font-bold text-[#1a56db]">{p.patient_id}</td>
                        <td className="p-3.5 font-bold text-[#141518]">{p.full_name}</td>
                        <td className="p-3.5 text-[#64676e]">{p.age} yrs &bull; {p.gender}</td>
                        <td className="p-3.5 text-[#64676e] font-mono">{p.phone}</td>
                        <td className="p-3.5">
                          {p.active_queue_number ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono bg-[#f7f6f2] text-[#141518] border border-[#e6e4df]">
                              <span className="font-bold text-[#1a56db]">{p.active_queue_number}</span>
                              <span>({p.active_department_name})</span>
                              <span className="text-[10px] uppercase font-bold text-[#64676e]">{p.active_queue_status}</span>
                            </span>
                          ) : (
                            <span className="text-[#94969e] text-[11px]">Inactive</span>
                          )}
                        </td>
                        <td className="p-3.5 text-[#64676e] font-mono">
                          {new Date(p.created_at).toLocaleDateString()}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: HOSPITAL RESOURCES */}
        {activeTab === 'resources' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-black tracking-tight text-[#141518]">
                  Hospital Equipment & Beds<span className="text-[#1a56db]">.</span>
                </h2>
                <p className="text-xs text-[#64676e] font-mono mt-1">
                  Manage beds, mobility assets, respiratory devices, and diagnostic tools
                </p>
              </div>
              <button
                onClick={() => {
                  setSelectedResourceForEdit(null);
                  setIsAddingResource(true);
                }}
                className="px-4 py-2 bg-[#141518] hover:bg-[#1a56db] text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Medical Resource</span>
              </button>
            </div>

            <div className="bg-white rounded-2xl border border-[#e6e4df] overflow-hidden shadow-xs">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#faf9f6] text-[#141518] font-bold border-b border-[#e6e4df]">
                  <tr>
                    <th className="p-3.5">Resource Name</th>
                    <th className="p-3.5">Category</th>
                    <th className="p-3.5">Location</th>
                    <th className="p-3.5 text-center">Available / Total</th>
                    <th className="p-3.5">Utilization</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e6e4df]">
                  {resources.map((r) => {
                    const utilized = r.total_quantity - r.available_quantity;
                    const pct = r.total_quantity > 0 ? Math.round((utilized / r.total_quantity) * 100) : 0;
                    return (
                      <tr key={r.id} className="hover:bg-[#faf9f6]">
                        <td className="p-3.5 font-bold text-[#141518]">{r.name}</td>
                        <td className="p-3.5 text-[#64676e]">{r.category}</td>
                        <td className="p-3.5 text-[#64676e]">{r.location || 'Central Facility'}</td>
                        <td className="p-3.5 text-center font-mono">
                          <span className="font-bold text-[#141518]">{r.available_quantity}</span>
                          <span className="text-[#64676e]"> / {r.total_quantity} {r.unit}</span>
                        </td>
                        <td className="p-3.5">
                          <div className="w-32 space-y-1">
                            <div className="flex justify-between text-[10px] font-mono text-[#64676e]">
                              <span>{pct}% deployed</span>
                            </div>
                            <div className="w-full h-1 bg-[#e6e4df] rounded-full overflow-hidden">
                              <div
                                className={`h-full ${r.available_quantity === 0 ? 'bg-rose-500' : 'bg-[#1a56db]'}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="p-3.5 text-right space-x-2">
                          <button
                            onClick={() => {
                              setSelectedResourceForEdit(r);
                              setIsAddingResource(false);
                            }}
                            className="p-1.5 text-[#64676e] hover:text-[#141518] hover:bg-[#f7f6f2] rounded-lg cursor-pointer"
                            title="Edit Resource"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteResource(r.id, r.name)}
                            className="p-1.5 text-[#64676e] hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                            title="Delete Resource"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 5: TRIAGE RECORDS */}
        {activeTab === 'triage' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-black tracking-tight text-[#141518]">
                  Triage Intake Records<span className="text-[#1a56db]">.</span>
                </h2>
                <p className="text-xs text-[#64676e] font-mono mt-1">
                  Physiological vitals, acuity tiers, and clinical presentation logs
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono text-[#64676e]">FILTER:</span>
                <select
                  value={triageFilter}
                  onChange={(e) => setTriageFilter(e.target.value)}
                  className="px-3 py-1.5 bg-white border border-[#e6e4df] rounded-xl text-xs font-semibold focus:outline-hidden"
                >
                  <option value="">All Tiers</option>
                  <option value="Critical">Critical</option>
                  <option value="High">High</option>
                  <option value="Moderate">Moderate</option>
                  <option value="Low">Low</option>
                </select>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#e6e4df] overflow-hidden shadow-xs">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#faf9f6] text-[#141518] font-bold border-b border-[#e6e4df]">
                  <tr>
                    <th className="p-3.5">Patient</th>
                    <th className="p-3.5">Priority</th>
                    <th className="p-3.5">Reported Symptoms</th>
                    <th className="p-3.5">Recorded Vitals</th>
                    <th className="p-3.5">Notes</th>
                    <th className="p-3.5">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e6e4df]">
                  {triageRecords.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-[#64676e]">
                        No triage records found.
                      </td>
                    </tr>
                  ) : (
                    triageRecords.map((t) => (
                      <tr key={t.id} className="hover:bg-[#faf9f6]">
                        <td className="p-3.5">
                          <div className="font-bold text-[#141518]">{t.patient_name}</div>
                          <div className="text-[11px] font-mono text-[#1a56db]">{t.patient_code}</div>
                        </td>
                        <td className="p-3.5">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase border ${
                              t.triage_level === 'Critical'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : t.triage_level === 'High'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : t.triage_level === 'Moderate'
                                ? 'bg-blue-50 text-blue-700 border-blue-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {t.triage_level}
                          </span>
                        </td>
                        <td className="p-3.5 max-w-xs text-[#141518] font-medium">
                          {t.symptoms}
                        </td>
                        <td className="p-3.5 text-[#64676e] font-mono text-[11px]">
                          <div>BP: {t.systolic_bp && t.diastolic_bp ? `${t.systolic_bp}/${t.diastolic_bp} mmHg` : '—'}</div>
                          <div>HR: {t.heart_rate ? `${t.heart_rate} bpm` : '—'} &bull; SpO2: {t.oxygen_saturation ? `${t.oxygen_saturation}%` : '—'}</div>
                        </td>
                        <td className="p-3.5 text-[#64676e] max-w-xs">
                          {t.notes || '—'}
                        </td>
                        <td className="p-3.5 text-[#64676e] font-mono text-[11px]">
                          <div>{new Date(t.created_at).toLocaleDateString()}</div>
                          <div className="text-[10px] text-[#94969e]">{t.created_by}</div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 6: AUDIT LOGS */}
        {activeTab === 'audit' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl font-black tracking-tight text-[#141518]">
                System Audit Trail<span className="text-[#1a56db]">.</span>
              </h2>
              <p className="text-xs text-[#64676e] font-mono mt-1">
                Immutable record of clinical admissions, transfers, and capacity events
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-[#e6e4df] overflow-hidden shadow-xs">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#faf9f6] text-[#141518] font-bold border-b border-[#e6e4df]">
                  <tr>
                    <th className="p-3.5">Timestamp</th>
                    <th className="p-3.5">Action Event</th>
                    <th className="p-3.5">Actor</th>
                    <th className="p-3.5">Entity</th>
                    <th className="p-3.5">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e6e4df]">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-[#faf9f6]">
                      <td className="p-3.5 font-mono text-[#64676e] whitespace-nowrap">
                        {new Date(log.created_at).toLocaleString()}
                      </td>
                      <td className="p-3.5 font-mono font-bold text-[#1a56db]">
                        {log.action}
                      </td>
                      <td className="p-3.5 font-semibold text-[#141518]">
                        {log.user_name || 'System'}
                      </td>
                      <td className="p-3.5 text-[#64676e] font-mono">
                        {log.entity_type}
                      </td>
                      <td className="p-3.5 text-[#141518] max-w-md">
                        {log.details}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* Capacity Modal */}
      {selectedDeptForCapacity && (
        <DepartmentCapacityModal
          department={selectedDeptForCapacity}
          onClose={() => setSelectedDeptForCapacity(null)}
          onSuccess={(cap) => {
            showToast(`Capacity for ${selectedDeptForCapacity.name} updated to ${cap}.`);
            loadAllData();
          }}
        />
      )}

      {/* Resource Modal */}
      {(isAddingResource || selectedResourceForEdit) && (
        <ResourceModal
          resource={selectedResourceForEdit}
          onClose={() => {
            setIsAddingResource(false);
            setSelectedResourceForEdit(null);
          }}
          onSuccess={() => {
            showToast('Hospital resource updated.');
            loadAllData();
          }}
        />
      )}

      {/* Department Create / Edit Modal */}
      {(isCreatingDept || selectedDeptForEdit) && (
        <DepartmentModal
          department={selectedDeptForEdit}
          onClose={() => {
            setIsCreatingDept(false);
            setSelectedDeptForEdit(null);
          }}
          onSuccess={(deptName) => {
            showToast(`Department "${deptName}" saved.`);
            loadAllData();
          }}
        />
      )}

      {/* Excel / Dataset Import Modal */}
      {isImportModalOpen && (
        <ExcelImportModal
          onClose={() => setIsImportModalOpen(false)}
          onSuccess={(cnt) => {
            showToast(`Batch imported ${cnt} patients.`);
            loadAllData();
          }}
        />
      )}

      {/* MongoDB Configuration Modal */}
      {isMongoModalOpen && (
        <MongoConfigModal
          status={dbStatus}
          onClose={() => setIsMongoModalOpen(false)}
          onRefresh={() => {
            loadAllData();
            showToast('Database status refreshed.');
          }}
        />
      )}
    </div>
  );
};
