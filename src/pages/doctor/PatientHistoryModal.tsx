import React, { useState, useEffect } from 'react';
import { apiRequest } from '../../api/client';
import { Patient, TriageRecord, Consultation, QueueItem } from '../../types';
import { X, History, HeartPulse, FileText, Clock, AlertCircle } from 'lucide-react';

interface Props {
  patientId: string;
  onClose: () => void;
}

export const PatientHistoryModal: React.FC<Props> = ({ patientId, onClose }) => {
  const [data, setData] = useState<{
    patient: Patient;
    triageRecords: TriageRecord[];
    consultations: Consultation[];
    queueHistory: QueueItem[];
  } | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchHistory = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const res = await apiRequest(`/api/patients/${patientId}`);
        setData(res);
      } catch (err: any) {
        setError(err.message || 'Failed to retrieve patient medical records.');
      } finally {
        setIsLoading(false);
      }
    };
    fetchHistory();
  }, [patientId]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-2xl w-full border border-slate-200 shadow-2xl overflow-hidden animate-fadeIn flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-teal-100 text-teal-800 rounded-lg">
              <History className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-900 text-base">Patient Longitudinal Medical Record</h3>
              <p className="text-xs text-slate-500">
                {data ? `${data.patient.full_name} (${data.patient.patient_id})` : 'Loading clinical chart...'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6 overflow-y-auto flex-1 text-xs">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {isLoading && (
            <div className="py-12 text-center text-slate-400 space-y-2">
              <div className="w-6 h-6 border-2 border-teal-600 border-t-transparent rounded-full animate-spin mx-auto" />
              <p>Retrieving patient timeline...</p>
            </div>
          )}

          {data && (
            <>
              {/* Demographics Card */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <span className="text-slate-500 block text-[11px]">Patient ID</span>
                  <span className="font-mono font-bold text-teal-800 text-sm">{data.patient.patient_id}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Age / Gender</span>
                  <span className="font-bold text-slate-900">{data.patient.age} yrs / {data.patient.gender}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Contact Phone</span>
                  <span className="font-mono text-slate-800">{data.patient.phone}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Address</span>
                  <span className="text-slate-800 truncate block">{data.patient.address}</span>
                </div>
              </div>

              {/* Consultation History */}
              <div className="space-y-3">
                <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-teal-600" />
                  Past Clinical Consultations ({data.consultations.length})
                </h4>

                {data.consultations.length === 0 ? (
                  <p className="text-slate-400 italic">No prior completed consultations on file.</p>
                ) : (
                  <div className="space-y-3">
                    {data.consultations.map((c) => (
                      <div key={c.id} className="p-4 rounded-xl border border-slate-200 bg-white space-y-2 shadow-xs">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                          <span className="font-bold text-slate-900">
                            {c.department_name} &bull; <span className="text-teal-700">{c.doctor_name}</span>
                          </span>
                          <span className="text-slate-400 text-[11px]">
                            {new Date(c.created_at).toLocaleDateString()}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 font-semibold block text-[11px]">Diagnosis:</span>
                          <span className="font-bold text-slate-800">{c.diagnosis}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 font-semibold block text-[11px]">Prescription:</span>
                          <p className="whitespace-pre-line text-slate-700 bg-slate-50 p-2 rounded-lg font-mono text-[11px]">
                            {c.prescription}
                          </p>
                        </div>
                        {c.notes && (
                          <div>
                            <span className="text-slate-500 font-semibold block text-[11px]">Notes:</span>
                            <span className="text-slate-600">{c.notes}</span>
                          </div>
                        )}
                        {c.follow_up_date && (
                          <div className="text-[11px] text-teal-700 font-medium">
                            Follow-up review: {c.follow_up_date}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Triage Intake History */}
              <div className="space-y-3">
                <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                  <HeartPulse className="w-3.5 h-3.5 text-rose-600" />
                  Triage Intake Assessments ({data.triageRecords.length})
                </h4>

                {data.triageRecords.length === 0 ? (
                  <p className="text-slate-400 italic">No prior triage assessments logged.</p>
                ) : (
                  <div className="space-y-2">
                    {data.triageRecords.map((t) => (
                      <div key={t.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 flex items-start justify-between">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                t.triage_level === 'Critical'
                                  ? 'bg-rose-100 text-rose-800 border-rose-200'
                                  : t.triage_level === 'High'
                                  ? 'bg-amber-100 text-amber-800 border-amber-200'
                                  : 'bg-emerald-100 text-emerald-800 border-emerald-200'
                              }`}
                            >
                              {t.triage_level}
                            </span>
                            <span className="text-slate-700 font-medium">{t.symptoms}</span>
                          </div>
                          <div className="text-slate-500 text-[11px]">
                            {t.systolic_bp && `BP: ${t.systolic_bp}/${t.diastolic_bp} mmHg `}
                            {t.heart_rate && `HR: ${t.heart_rate} bpm `}
                            {t.temperature && `Temp: ${t.temperature}°C `}
                            {t.oxygen_saturation && `SpO2: ${t.oxygen_saturation}%`}
                          </div>
                        </div>
                        <span className="text-slate-400 text-[10px] whitespace-nowrap">
                          {new Date(t.created_at).toLocaleDateString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-100 bg-slate-50 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold rounded-xl"
          >
            Close Chart
          </button>
        </div>
      </div>
    </div>
  );
};
