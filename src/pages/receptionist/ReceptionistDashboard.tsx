import React, { useState, useEffect } from 'react';
import { apiRequest } from '../../api/client';
import {
  Department,
  Patient,
  QueueItem,
} from '../../types';
import { RegisterPatientModal } from './RegisterPatientModal';
import { TransferModal } from './TransferModal';
import { TriageModal } from './TriageModal';
import { EditPatientModal } from './EditPatientModal';
import { AddToQueueModal } from './AddToQueueModal';
import {
  Users,
  Clock,
  Building2,
  UserPlus,
  Search,
  RefreshCw,
  CheckCircle2,
  Edit2,
  ArrowRightCircle,
} from 'lucide-react';

type ReceptionistView = 'queues' | 'patients' | 'departments';

export const ReceptionistDashboard: React.FC = () => {
  const [activeView, setActiveView] = useState<ReceptionistView>('queues');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [queues, setQueues] = useState<QueueItem[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [deptFilter, setDeptFilter] = useState('');
  const [patientSearch, setPatientSearch] = useState('');

  // Modals
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);
  const [editTargetPatient, setEditTargetPatient] = useState<Patient | null>(null);
  const [addToQueueTargetPatient, setAddToQueueTargetPatient] = useState<Patient | null>(null);
  const [transferTargetItem, setTransferTargetItem] = useState<QueueItem | null>(null);
  const [triageTargetPatient, setTriageTargetPatient] = useState<{ id: string; name: string; code: string; queueId?: string } | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setSuccessToast(msg);
    setTimeout(() => setSuccessToast(null), 4000);
  };

  const handleUpdateQueueStatus = async (queueId: string, newStatus: string) => {
    try {
      await apiRequest(`/api/queue/${queueId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus }),
      });
      showToast(`Queue ticket status updated to ${newStatus}.`);
      loadData();
    } catch (err: any) {
      alert(err.message || 'Failed to update queue status.');
    }
  };

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [deptRes, queueRes, patRes] = await Promise.all([
        apiRequest<{ departments: Department[] }>('/api/departments'),
        apiRequest<{ queues: QueueItem[] }>(`/api/queue${deptFilter ? `?department_id=${deptFilter}` : ''}`),
        apiRequest<{ patients: Patient[] }>(`/api/patients?q=${encodeURIComponent(patientSearch)}`),
      ]);

      setDepartments(deptRes.departments);
      setQueues(queueRes.queues);
      setPatients(patRes.patients);
    } catch (err: any) {
      console.error('Failed to load receptionist dashboard data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [deptFilter, patientSearch]);

  const totalWaiting = queues.filter((q) => q.status === 'WAITING').length;
  const totalInConsult = queues.filter((q) => q.status === 'IN_CONSULTATION').length;

  return (
    <div className="flex-1 flex flex-col md:flex-row min-h-[calc(100vh-4rem)] bg-[#f7f6f2] text-[#141518]">
      {/* Sidebar Navigation */}
      <aside className="w-full md:w-64 bg-white border-r border-[#e6e4df] p-4 space-y-6 shrink-0">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-[0.15em] text-[#64676e] px-3 mb-2">
            RECEPTION DESK
          </div>
          <nav className="space-y-1">
            <button
              onClick={() => setActiveView('queues')}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                activeView === 'queues'
                  ? 'bg-[#141518] text-white shadow-xs'
                  : 'text-[#64676e] hover:text-[#141518] hover:bg-[#f7f6f2]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Clock className={`w-4 h-4 ${activeView === 'queues' ? 'text-white' : 'text-[#64676e]'}`} />
                <span>Active Queues</span>
              </div>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${activeView === 'queues' ? 'bg-white/20 text-white' : 'bg-[#f7f6f2] text-[#141518]'}`}>
                {queues.length}
              </span>
            </button>

            <button
              onClick={() => setActiveView('patients')}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                activeView === 'patients'
                  ? 'bg-[#141518] text-white shadow-xs'
                  : 'text-[#64676e] hover:text-[#141518] hover:bg-[#f7f6f2]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Users className={`w-4 h-4 ${activeView === 'patients' ? 'text-white' : 'text-[#64676e]'}`} />
                <span>Patient Directory</span>
              </div>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${activeView === 'patients' ? 'bg-white/20 text-white' : 'bg-[#f7f6f2] text-[#141518]'}`}>
                {patients.length}
              </span>
            </button>

            <button
              onClick={() => setActiveView('departments')}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                activeView === 'departments'
                  ? 'bg-[#141518] text-white shadow-xs'
                  : 'text-[#64676e] hover:text-[#141518] hover:bg-[#f7f6f2]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Building2 className={`w-4 h-4 ${activeView === 'departments' ? 'text-white' : 'text-[#64676e]'}`} />
                <span>Capacities Live</span>
              </div>
            </button>
          </nav>
        </div>

        {/* Action Panel */}
        <div className="pt-4 border-t border-[#e6e4df] space-y-2">
          <button
            onClick={() => setIsRegisterOpen(true)}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-[#141518] hover:bg-[#1a56db] text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer shadow-xs"
          >
            <UserPlus className="w-4 h-4" />
            <span>Admit Patient</span>
          </button>
          <button
            onClick={loadData}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 text-[#64676e] hover:text-[#141518] hover:bg-[#f7f6f2] rounded-xl text-xs font-medium transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh Live State</span>
          </button>
        </div>

        {/* Quick Capacity Status */}
        <div className="pt-4 border-t border-[#e6e4df] space-y-2 text-xs">
          <div className="text-[11px] font-mono uppercase tracking-[0.15em] text-[#64676e]">
            DEPARTMENT QUOTAS
          </div>
          <div className="space-y-1.5 font-mono text-[11px]">
            {departments.map((d) => (
              <div key={d.id} className="flex items-center justify-between py-1 border-b border-[#e6e4df]">
                <span className="text-[#141518]">{d.name}</span>
                <span className={`px-1.5 py-0.5 rounded font-bold ${d.is_full ? 'bg-rose-100 text-rose-800' : 'text-[#64676e]'}`}>
                  {d.current_occupancy}/{d.capacity} {d.is_full && 'FULL'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </aside>

      {/* Main Reception Content */}
      <main className="flex-1 p-6 md:p-8 overflow-y-auto">
        {successToast && (
          <div className="mb-6 p-4 rounded-xl bg-white border border-[#1a56db]/30 text-[#141518] text-xs font-semibold flex items-center gap-2.5 shadow-sm">
            <CheckCircle2 className="w-4 h-4 text-[#1a56db] shrink-0" />
            <span>{successToast}</span>
          </div>
        )}

        {/* VIEW 1: LIVE ACTIVE QUEUES */}
        {activeView === 'queues' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-black tracking-tight text-[#141518]">
                  Hospital Intake Queues<span className="text-[#1a56db]">.</span>
                </h2>
                <p className="text-xs text-[#64676e] font-mono mt-1">
                  Acuity-prioritized clinical waiting lists and active consultations
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <select
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                  className="px-3 py-2 bg-white border border-[#e6e4df] rounded-xl text-xs font-semibold focus:outline-hidden"
                >
                  <option value="">All Clinical Departments</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>{d.name} ({d.code})</option>
                  ))}
                </select>
                <button
                  onClick={() => setIsRegisterOpen(true)}
                  className="px-4 py-2 bg-[#141518] hover:bg-[#1a56db] text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Admit Patient</span>
                </button>
              </div>
            </div>

            {/* Queue Summary Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-white p-4 rounded-xl border border-[#e6e4df] shadow-xs">
                <div className="text-[11px] font-mono text-[#64676e] uppercase">Active Total</div>
                <div className="text-2xl font-black text-[#141518] mt-1">{queues.length}</div>
              </div>
              <div className="bg-white p-4 rounded-xl border border-[#e6e4df] shadow-xs">
                <div className="text-[11px] font-mono text-[#64676e] uppercase">Waiting</div>
                <div className="text-2xl font-black text-[#1a56db] mt-1">{totalWaiting}</div>
              </div>
              <div className="bg-white p-4 rounded-xl border border-[#e6e4df] shadow-xs">
                <div className="text-[11px] font-mono text-[#64676e] uppercase">In Consultation</div>
                <div className="text-2xl font-black text-[#141518] mt-1">{totalInConsult}</div>
              </div>
              <div className="bg-white p-4 rounded-xl border border-[#e6e4df] shadow-xs">
                <div className="text-[11px] font-mono text-[#64676e] uppercase">Critical Tier</div>
                <div className="text-2xl font-black text-rose-700 mt-1">
                  {queues.filter(q => q.triage_level === 'Critical' || q.triage_level === 'High').length}
                </div>
              </div>
            </div>

            {/* Queues Table */}
            <div className="bg-white rounded-2xl border border-[#e6e4df] overflow-hidden shadow-xs">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#faf9f6] text-[#141518] font-bold border-b border-[#e6e4df]">
                  <tr>
                    <th className="p-3.5">Ticket #</th>
                    <th className="p-3.5">Patient Details</th>
                    <th className="p-3.5">Department</th>
                    <th className="p-3.5">Acuity</th>
                    <th className="p-3.5">Symptoms & Vitals</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e6e4df]">
                  {queues.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-[#64676e]">
                        No active queue tickets currently. Click "Admit Patient" to register intake.
                      </td>
                    </tr>
                  ) : (
                    queues.map((item) => (
                      <tr key={item.id} className="hover:bg-[#faf9f6]">
                        <td className="p-3.5 font-mono font-black text-sm text-[#1a56db]">
                          {item.queue_number}
                          {item.previous_department_name && (
                            <div className="text-[10px] text-[#64676e] font-normal">
                              From: {item.previous_department_name}
                            </div>
                          )}
                        </td>
                        <td className="p-3.5">
                          <div className="font-bold text-[#141518]">{item.patient_name}</div>
                          <div className="text-[11px] font-mono text-[#64676e]">{item.patient_code} &bull; {item.age}y / {item.gender}</div>
                        </td>
                        <td className="p-3.5 font-semibold text-[#141518]">
                          {item.department_name}
                        </td>
                        <td className="p-3.5">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase border ${
                              item.triage_level === 'Critical'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : item.triage_level === 'High'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : item.triage_level === 'Moderate'
                                ? 'bg-blue-50 text-blue-700 border-blue-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {item.triage_level || 'Moderate'}
                          </span>
                        </td>
                        <td className="p-3.5 max-w-xs">
                          <div className="text-[#141518] font-medium truncate">{item.symptoms || 'Intake assessment'}</div>
                          {(item.systolic_bp || item.heart_rate) && (
                            <div className="text-[10px] font-mono text-[#64676e] mt-0.5">
                              {item.systolic_bp && `BP: ${item.systolic_bp}/${item.diastolic_bp} `}
                              {item.heart_rate && `HR: ${item.heart_rate}bpm`}
                            </div>
                          )}
                        </td>
                        <td className="p-3.5">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider ${
                              item.status === 'IN_CONSULTATION'
                                ? 'bg-[#141518] text-white'
                                : 'bg-[#f7f6f2] text-[#141518] border border-[#e6e4df]'
                            }`}
                          >
                            {item.status === 'IN_CONSULTATION' ? 'In Consult' : 'Waiting'}
                          </span>
                        </td>
                        <td className="p-3.5 text-right space-x-1.5 whitespace-nowrap">
                          {item.status === 'WAITING' && (
                            <button
                              onClick={() => handleUpdateQueueStatus(item.id, 'IN_CONSULTATION')}
                              className="px-2.5 py-1 text-xs font-semibold bg-[#f7f6f2] hover:bg-[#e6e4df] text-[#141518] rounded-lg border border-[#e6e4df] cursor-pointer"
                              title="Advance to In Consultation"
                            >
                              Call In
                            </button>
                          )}
                          {item.status === 'IN_CONSULTATION' && (
                            <button
                              onClick={() => handleUpdateQueueStatus(item.id, 'COMPLETED')}
                              className="px-2.5 py-1 text-xs font-semibold bg-emerald-50 text-emerald-800 hover:bg-emerald-100 rounded-lg border border-emerald-200 cursor-pointer"
                              title="Mark Consultation Completed"
                            >
                              Complete
                            </button>
                          )}
                          <button
                            onClick={() =>
                              setTriageTargetPatient({
                                id: item.patient_id,
                                name: item.patient_name,
                                code: item.patient_code,
                                queueId: item.id,
                              })
                            }
                            className="px-2.5 py-1 text-[#141518] hover:bg-[#f7f6f2] rounded-lg border border-[#e6e4df] font-semibold cursor-pointer"
                          >
                            Triage
                          </button>
                          <button
                            onClick={() => setTransferTargetItem(item)}
                            className="px-2.5 py-1 bg-[#1a56db] text-white hover:bg-blue-700 rounded-lg font-semibold cursor-pointer shadow-2xs"
                          >
                            Transfer
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* VIEW 2: PATIENT DIRECTORY */}
        {activeView === 'patients' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-black tracking-tight text-[#141518]">
                  Hospital Patient Directory<span className="text-[#1a56db]">.</span>
                </h2>
                <p className="text-xs text-[#64676e] font-mono mt-1">Registry of all hospital intake encounters</p>
              </div>
              <button
                onClick={() => setIsRegisterOpen(true)}
                className="px-4 py-2 bg-[#141518] hover:bg-[#1a56db] text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>Admit New Patient</span>
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94969e]" />
              <input
                type="text"
                value={patientSearch}
                onChange={(e) => setPatientSearch(e.target.value)}
                placeholder="Search patient by name, ID, or phone..."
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
                    <th className="p-3.5">Contact Phone</th>
                    <th className="p-3.5">Queue Status</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e6e4df]">
                  {patients.map((p) => (
                    <tr key={p.id} className="hover:bg-[#faf9f6]">
                      <td className="p-3.5 font-mono font-bold text-[#1a56db]">{p.patient_id}</td>
                      <td className="p-3.5 font-bold text-[#141518]">{p.full_name}</td>
                      <td className="p-3.5 text-[#64676e]">{p.age} yrs &bull; {p.gender}</td>
                      <td className="p-3.5 font-mono text-[#64676e]">{p.phone}</td>
                      <td className="p-3.5">
                        {p.active_queue_number ? (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-mono bg-[#f7f6f2] text-[#141518] border border-[#e6e4df]">
                            #{p.active_queue_number} &bull; {p.active_department_name}
                          </span>
                        ) : (
                          <span className="text-[#94969e] text-[11px]">Inactive</span>
                        )}
                      </td>
                      <td className="p-3.5 text-right space-x-1.5 whitespace-nowrap">
                        {!p.active_queue_number && (
                          <button
                            onClick={() => setAddToQueueTargetPatient(p)}
                            className="px-2.5 py-1 text-white bg-[#1a56db] hover:bg-blue-700 rounded-lg font-semibold cursor-pointer shadow-2xs inline-flex items-center gap-1"
                          >
                            <Clock className="w-3 h-3" />
                            <span>Admit to Queue</span>
                          </button>
                        )}
                        <button
                          onClick={() => setEditTargetPatient(p)}
                          className="px-2.5 py-1 text-[#141518] hover:bg-[#f7f6f2] rounded-lg border border-[#e6e4df] font-semibold cursor-pointer inline-flex items-center gap-1"
                          title="Edit Demographics"
                        >
                          <Edit2 className="w-3 h-3 text-[#64676e]" />
                          <span>Edit</span>
                        </button>
                        <button
                          onClick={() =>
                            setTriageTargetPatient({
                              id: p.id,
                              name: p.full_name,
                              code: p.patient_id,
                            })
                          }
                          className="px-2.5 py-1 text-[#141518] hover:bg-[#f7f6f2] rounded-lg border border-[#e6e4df] font-semibold cursor-pointer"
                        >
                          Log Triage
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* VIEW 3: DEPARTMENT CAPACITIES */}
        {activeView === 'departments' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl font-black tracking-tight text-[#141518]">
                Live Department Capacities<span className="text-[#1a56db]">.</span>
              </h2>
              <p className="text-xs text-[#64676e] font-mono mt-1">
                Real-time occupancy metrics enforced dynamically across the facility
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {departments.map((dept) => {
                const pct = dept.utilization_pct;
                const isFull = dept.is_full;
                return (
                  <div
                    key={dept.id}
                    className={`bg-white p-5 rounded-2xl border transition-all ${
                      isFull ? 'border-rose-300 ring-1 ring-rose-200' : 'border-[#e6e4df] shadow-xs'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <h3 className="font-bold text-[#141518] text-base">{dept.name}</h3>
                        <span className="text-xs font-mono text-[#64676e]">[{dept.code}]</span>
                      </div>
                      <span
                        className={`text-xs font-mono font-bold px-2.5 py-0.5 rounded ${
                          isFull
                            ? 'bg-rose-100 text-rose-800'
                            : pct >= 80
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-[#f7f6f2] text-[#141518] border border-[#e6e4df]'
                        }`}
                      >
                        {isFull ? 'FULL' : `${dept.available_slots} FREE`}
                      </span>
                    </div>

                    <div className="space-y-2 mb-4">
                      <div className="flex justify-between text-xs text-[#64676e]">
                        <span>Occupancy</span>
                        <span className="font-semibold text-[#141518]">
                          {dept.current_occupancy} / {dept.capacity} patients ({pct}%)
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

                    <div className="pt-3 border-t border-[#e6e4df] grid grid-cols-2 gap-2 text-xs text-[#64676e] font-mono">
                      <div>Waiting: <strong className="text-[#141518]">{dept.waiting_count}</strong></div>
                      <div>In Consult: <strong className="text-[#141518]">{dept.in_consultation_count}</strong></div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {/* Modals */}
      {isRegisterOpen && (
        <RegisterPatientModal
          departments={departments}
          onClose={() => setIsRegisterOpen(false)}
          onSuccess={(info) => {
            showToast(`Patient ${info.patientName} (${info.patientId}) admitted with Ticket #${info.queueNumber}!`);
            loadData();
          }}
        />
      )}

      {transferTargetItem && (
        <TransferModal
          queueItem={transferTargetItem}
          departments={departments}
          onClose={() => setTransferTargetItem(null)}
          onSuccess={(newTicket, deptName) => {
            showToast(`Patient transferred to ${deptName} with Ticket #${newTicket}!`);
            loadData();
          }}
        />
      )}

      {triageTargetPatient && (
        <TriageModal
          patientId={triageTargetPatient.id}
          patientName={triageTargetPatient.name}
          patientCode={triageTargetPatient.code}
          queueId={triageTargetPatient.queueId}
          onClose={() => setTriageTargetPatient(null)}
          onSuccess={() => {
            showToast(`Triage assessment logged for ${triageTargetPatient.name}.`);
            loadData();
          }}
        />
      )}

      {editTargetPatient && (
        <EditPatientModal
          patient={editTargetPatient}
          onClose={() => setEditTargetPatient(null)}
          onSuccess={(name) => {
            showToast(`Demographics updated for ${name}.`);
            loadData();
          }}
        />
      )}

      {addToQueueTargetPatient && (
        <AddToQueueModal
          patient={addToQueueTargetPatient}
          departments={departments}
          onClose={() => setAddToQueueTargetPatient(null)}
          onSuccess={({ queueNumber, deptName }) => {
            showToast(`Admitted to ${deptName} with Ticket #${queueNumber}!`);
            loadData();
          }}
        />
      )}
    </div>
  );
};
