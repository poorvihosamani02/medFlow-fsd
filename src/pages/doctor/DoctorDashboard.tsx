import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../api/client';
import { QueueItem, Consultation } from '../../types';
import { ConsultationModal } from './ConsultationModal';
import { PatientHistoryModal } from './PatientHistoryModal';
import {
  Stethoscope,
  Clock,
  Play,
  CheckCircle2,
  FileText,
  History,
  RefreshCw,
  Search,
} from 'lucide-react';

export const DoctorDashboard: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'queue' | 'completed'>('queue');
  const [queues, setQueues] = useState<QueueItem[]>([]);
  const [completedConsultations, setCompletedConsultations] = useState<Consultation[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeConsultationQueue, setActiveConsultationQueue] = useState<QueueItem | null>(null);
  const [historyTargetPatientId, setHistoryTargetPatientId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const loadDoctorData = async () => {
    setIsLoading(true);
    try {
      const [queueRes, consultRes] = await Promise.all([
        apiRequest<{ queues: QueueItem[] }>('/api/queue'),
        apiRequest<{ consultations: Consultation[] }>('/api/consultations'),
      ]);

      setQueues(queueRes.queues);
      setCompletedConsultations(consultRes.consultations);
    } catch (err: any) {
      console.error('Failed to load doctor dashboard data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadDoctorData();
  }, []);

  const handleStartConsultation = async (item: QueueItem) => {
    try {
      await apiRequest(`/api/queue/${item.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'IN_CONSULTATION' }),
      });
      showToast(`Started consultation for Ticket #${item.queue_number}`);
      await loadDoctorData();
      setActiveConsultationQueue({ ...item, status: 'IN_CONSULTATION' });
    } catch (err: any) {
      alert(err.message || 'Failed to start consultation');
    }
  };

  const filteredQueues = queues.filter((q) =>
    q.patient_name.toLowerCase().includes(search.toLowerCase()) ||
    q.patient_code.toLowerCase().includes(search.toLowerCase()) ||
    q.queue_number.toLowerCase().includes(search.toLowerCase())
  );

  const waitingCount = queues.filter((q) => q.status === 'WAITING').length;
  const inConsultCount = queues.filter((q) => q.status === 'IN_CONSULTATION').length;

  return (
    <div className="flex-1 p-6 md:p-8 bg-[#f7f6f2] min-h-[calc(100vh-4rem)] text-[#141518]">
      <div className="max-w-6xl mx-auto space-y-6">
        {toastMessage && (
          <div className="p-4 rounded-xl bg-white border border-[#1a56db]/30 text-[#141518] text-xs font-semibold flex items-center gap-2.5 shadow-sm">
            <CheckCircle2 className="w-4 h-4 text-[#1a56db] shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Top Header Card */}
        <div className="bg-white rounded-2xl border border-[#e6e4df] p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#141518] text-white flex items-center justify-center font-black">
              *
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight text-[#141518]">{user?.full_name}</h1>
                <span className="text-xs font-mono font-bold text-[#1a56db] bg-[#f7f6f2] px-2.5 py-0.5 rounded-full border border-[#e6e4df]">
                  {user?.department_name ? user.department_name.toUpperCase() : 'DEPARTMENT'}
                </span>
              </div>
              <p className="text-xs text-[#64676e] font-mono mt-0.5">
                Clinical scope restricted to {user?.department_name} patients
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={loadDoctorData}
              className="p-2.5 bg-[#f7f6f2] hover:bg-[#e6e4df] text-[#141518] rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
              title="Refresh Queue"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </div>

        {/* Status Metrics Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white p-4 rounded-xl border border-[#e6e4df] shadow-xs flex items-center justify-between">
            <div>
              <span className="text-[11px] font-mono text-[#64676e] uppercase">Waiting Area</span>
              <div className="text-2xl font-black text-[#1a56db] mt-0.5">{waitingCount}</div>
            </div>
            <Clock className="w-5 h-5 text-[#94969e]" />
          </div>

          <div className="bg-white p-4 rounded-xl border border-[#e6e4df] shadow-xs flex items-center justify-between">
            <div>
              <span className="text-[11px] font-mono text-[#64676e] uppercase">Active In Consultation</span>
              <div className="text-2xl font-black text-[#141518] mt-0.5">{inConsultCount}</div>
            </div>
            <Stethoscope className="w-5 h-5 text-[#94969e]" />
          </div>

          <div className="bg-white p-4 rounded-xl border border-[#e6e4df] shadow-xs flex items-center justify-between">
            <div>
              <span className="text-[11px] font-mono text-[#64676e] uppercase">Completed Today</span>
              <div className="text-2xl font-black text-emerald-800 mt-0.5">{completedConsultations.length}</div>
            </div>
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          </div>
        </div>

        {/* View Switcher Tabs */}
        <div className="flex items-center justify-between border-b border-[#e6e4df] pb-2">
          <div className="flex gap-2">
            <button
              onClick={() => setActiveTab('queue')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'queue'
                  ? 'bg-[#141518] text-white shadow-xs'
                  : 'bg-white border border-[#e6e4df] text-[#64676e] hover:bg-[#f7f6f2]'
              }`}
            >
              Waiting Queue ({queues.length})
            </button>
            <button
              onClick={() => setActiveTab('completed')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'completed'
                  ? 'bg-[#141518] text-white shadow-xs'
                  : 'bg-white border border-[#e6e4df] text-[#64676e] hover:bg-[#f7f6f2]'
              }`}
            >
              Completed Today ({completedConsultations.length})
            </button>
          </div>

          {activeTab === 'queue' && (
            <div className="relative w-64 hidden sm:block">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#94969e]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search patient..."
                className="w-full pl-8 pr-3 py-1.5 bg-white border border-[#e6e4df] rounded-xl text-xs focus:outline-hidden"
              />
            </div>
          )}
        </div>

        {/* TAB 1: WAITING QUEUE */}
        {activeTab === 'queue' && (
          <div className="space-y-3">
            {filteredQueues.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#e6e4df] p-12 text-center text-[#64676e] space-y-2">
                <CheckCircle2 className="w-8 h-8 text-[#1a56db] mx-auto" />
                <h3 className="font-bold text-[#141518] text-sm">Waiting Queue Clear</h3>
                <p className="text-xs text-[#64676e]">
                  No patients currently queued for {user?.department_name}.
                </p>
              </div>
            ) : (
              filteredQueues.map((item) => {
                const isCritical = item.triage_level === 'Critical' || item.triage_level === 'High';
                const isInConsult = item.status === 'IN_CONSULTATION';

                return (
                  <div
                    key={item.id}
                    className={`bg-white rounded-2xl border p-5 transition-all shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                      isCritical
                        ? 'border-rose-300 ring-1 ring-rose-200 bg-rose-50/10'
                        : isInConsult
                        ? 'border-[#1a56db] ring-1 ring-[#1a56db]/30 bg-[#f7f6f2]/50'
                        : 'border-[#e6e4df]'
                    }`}
                  >
                    <div className="space-y-2 flex-1">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono font-black text-sm text-[#1a56db] bg-[#f7f6f2] px-2 py-0.5 rounded border border-[#e6e4df]">
                          #{item.queue_number}
                        </span>
                        <h3 className="font-bold text-[#141518] text-base">{item.patient_name}</h3>
                        <span className="text-xs font-mono text-[#64676e]">[{item.patient_code}]</span>
                        <span
                          className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                            item.triage_level === 'Critical'
                              ? 'bg-rose-100 text-rose-800 border-rose-300'
                              : item.triage_level === 'High'
                              ? 'bg-amber-100 text-amber-800 border-amber-300'
                              : 'bg-[#f7f6f2] text-[#141518] border-[#e6e4df]'
                          }`}
                        >
                          {item.triage_level || 'Moderate'}
                        </span>
                        {isInConsult && (
                          <span className="text-[10px] font-mono font-bold bg-[#141518] text-white px-2 py-0.5 rounded uppercase">
                            In Consultation
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-[#141518]">
                        <strong>Chief Presentation:</strong> {item.symptoms || 'General presentation'}
                      </div>

                      <div className="flex flex-wrap gap-2 text-[11px] font-mono text-[#64676e]">
                        <span className="bg-[#f7f6f2] px-2 py-0.5 rounded border border-[#e6e4df]">
                          {item.age} yrs ({item.gender})
                        </span>
                        {item.systolic_bp && (
                          <span className="bg-[#f7f6f2] px-2 py-0.5 rounded border border-[#e6e4df]">
                            BP: {item.systolic_bp}/{item.diastolic_bp} mmHg
                          </span>
                        )}
                        {item.heart_rate && (
                          <span className="bg-[#f7f6f2] px-2 py-0.5 rounded border border-[#e6e4df]">
                            HR: {item.heart_rate} bpm
                          </span>
                        )}
                        {item.oxygen_saturation && (
                          <span className="bg-[#f7f6f2] px-2 py-0.5 rounded border border-[#e6e4df]">
                            SpO2: {item.oxygen_saturation}%
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-2 md:pt-0 border-t md:border-t-0 border-[#e6e4df] shrink-0">
                      <button
                        onClick={() => setHistoryTargetPatientId(item.patient_id)}
                        className="px-3 py-2 bg-[#f7f6f2] hover:bg-[#e6e4df] text-[#141518] font-semibold text-xs rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer border border-[#e6e4df]"
                      >
                        <History className="w-3.5 h-3.5" />
                        <span>Chart</span>
                      </button>

                      {isInConsult ? (
                        <button
                          onClick={() => setActiveConsultationQueue(item)}
                          className="px-4 py-2 bg-[#1a56db] hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Finalize</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => handleStartConsultation(item)}
                          className="px-4 py-2 bg-[#141518] hover:bg-[#1a56db] text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>Start Consult</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB 2: COMPLETED CONSULTATIONS */}
        {activeTab === 'completed' && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-[#e6e4df] overflow-hidden shadow-xs">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#faf9f6] text-[#141518] font-bold border-b border-[#e6e4df]">
                  <tr>
                    <th className="p-3.5">Patient Details</th>
                    <th className="p-3.5">Diagnosis</th>
                    <th className="p-3.5">Prescription Plan</th>
                    <th className="p-3.5">Follow-Up Review</th>
                    <th className="p-3.5">Completed Time</th>
                    <th className="p-3.5 text-right">Chart</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e6e4df]">
                  {completedConsultations.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-[#64676e]">
                        No completed consultations logged yet for today.
                      </td>
                    </tr>
                  ) : (
                    completedConsultations.map((c) => (
                      <tr key={c.id} className="hover:bg-[#faf9f6]">
                        <td className="p-3.5">
                          <div className="font-bold text-[#141518]">{c.patient_name}</div>
                          <div className="text-[11px] font-mono text-[#1a56db]">{c.patient_code}</div>
                        </td>
                        <td className="p-3.5 font-bold text-[#141518] max-w-xs">{c.diagnosis}</td>
                        <td className="p-3.5 max-w-xs">
                          <p className="whitespace-pre-line text-[#64676e] font-mono text-[11px] line-clamp-2">
                            {c.prescription}
                          </p>
                        </td>
                        <td className="p-3.5 text-[#64676e] font-medium">
                          {c.follow_up_date || 'No follow-up set'}
                        </td>
                        <td className="p-3.5 text-[#64676e] font-mono text-[11px]">
                          {new Date(c.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td className="p-3.5 text-right">
                          <button
                            onClick={() => setHistoryTargetPatientId(c.patient_id)}
                            className="px-2.5 py-1 text-[#141518] hover:bg-[#f7f6f2] rounded-lg border border-[#e6e4df] font-medium cursor-pointer"
                          >
                            View Record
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
      </div>

      {activeConsultationQueue && (
        <ConsultationModal
          queueItem={activeConsultationQueue}
          onClose={() => setActiveConsultationQueue(null)}
          onSuccess={() => {
            showToast('Consultation finalized, prescription recorded, and queue closed.');
            loadDoctorData();
          }}
        />
      )}

      {historyTargetPatientId && (
        <PatientHistoryModal
          patientId={historyTargetPatientId}
          onClose={() => setHistoryTargetPatientId(null)}
        />
      )}
    </div>
  );
};
