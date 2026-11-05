import React, { useState } from 'react';
import { Department, Patient } from '../../types';
import { apiRequest } from '../../api/client';
import { GeminiRecommendationModal, GeminiRecommendationData } from './GeminiRecommendationModal';
import { X, Clock, Building2, AlertCircle } from 'lucide-react';

interface Props {
  patient: Patient;
  departments: Department[];
  onClose: () => void;
  onSuccess: (info: { queueNumber: string; deptName: string }) => void;
}

export const AddToQueueModal: React.FC<Props> = ({
  patient,
  departments,
  onClose,
  onSuccess,
}) => {
  const [departmentId, setDepartmentId] = useState(departments[0]?.id || '');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [geminiModalData, setGeminiModalData] = useState<{
    fullDeptName: string;
    recommendation: GeminiRecommendationData;
  } | null>(null);

  const performAddToQueue = async (targetDeptId: string) => {
    setIsLoading(true);
    setError(null);

    try {
      const res = await apiRequest<{ queue_number: string; department: { name: string } }>('/api/queue', {
        method: 'POST',
        body: JSON.stringify({
          patient_id: patient.id,
          department_id: targetDeptId,
        }),
      });

      onSuccess({
        queueNumber: res.queue_number,
        deptName: res.department?.name || 'Department',
      });
      onClose();
    } catch (err: any) {
      if (err.data?.error === 'DEPARTMENT_FULL') {
        const chosenDept = departments.find((d) => d.id === targetDeptId);
        await triggerGeminiRecommendation(targetDeptId, chosenDept?.name || 'Department');
      } else {
        setError(err.message || 'Failed to add patient to queue.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const triggerGeminiRecommendation = async (fullDeptId: string, fullDeptName: string) => {
    setIsLoading(true);
    try {
      const rec = await apiRequest<GeminiRecommendationData>('/api/queue/recommend', {
        method: 'POST',
        body: JSON.stringify({
          full_department_id: fullDeptId,
          patient_id: patient.id,
        }),
      });

      setGeminiModalData({
        fullDeptName,
        recommendation: rec,
      });
    } catch (recErr: any) {
      setError(
        `Department ${fullDeptName} has reached full capacity. Alternative routing suggestions could not be loaded.`
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
        <div className="bg-white rounded-2xl max-w-md w-full border border-[#e6e4df] shadow-2xl overflow-hidden animate-fadeIn">
          <div className="flex items-center justify-between px-6 py-4 border-b border-[#e6e4df] bg-[#faf9f6]">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-[#141518] text-white rounded-lg">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-[#141518] text-sm">Issue Queue Ticket</h3>
                <p className="text-xs text-[#64676e] font-mono">
                  {patient.patient_id} &bull; {patient.full_name}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 text-[#64676e] hover:text-[#141518] rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              performAddToQueue(departmentId);
            }}
            className="p-6 space-y-4 text-xs"
          >
            {error && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="block font-semibold text-[#141518] mb-1">
                Target Specialty Department <span className="text-rose-500">*</span>
              </label>
              <select
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                required
                className="w-full px-3 py-2 border border-[#e6e4df] rounded-xl text-[#141518] bg-white font-medium focus:outline-hidden focus:border-[#1a56db] focus:ring-1 focus:ring-[#1a56db]"
              >
                {departments.map((dept) => (
                  <option key={dept.id} value={dept.id}>
                    {dept.name} ({dept.code}) — {dept.is_full ? 'FULL [0 slots]' : `${dept.available_slots} slots available`}
                  </option>
                ))}
              </select>
              <span className="text-[11px] text-[#64676e] mt-1 block">
                General Department has its own independent capacity quota.
              </span>
            </div>

            <div className="p-3.5 bg-[#faf9f6] rounded-xl border border-[#e6e4df] space-y-1">
              <div className="text-[11px] font-bold text-[#141518]">Patient Demographics</div>
              <div className="text-[#64676e] text-[11px]">
                Age: {patient.age} yrs &bull; Gender: {patient.gender} &bull; Phone: {patient.phone}
              </div>
              <div className="text-[#64676e] text-[11px] truncate">
                Address: {patient.address || 'Hospital District'}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#e6e4df]">
              <button
                type="button"
                onClick={onClose}
                disabled={isLoading}
                className="px-4 py-2 border border-[#e6e4df] rounded-xl text-[#64676e] hover:text-[#141518] hover:bg-[#f7f6f2] font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isLoading}
                className="px-5 py-2 bg-[#141518] hover:bg-[#1a56db] text-white rounded-xl font-semibold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>{isLoading ? 'Generating Ticket...' : 'Admit to Queue'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      {geminiModalData && (
        <GeminiRecommendationModal
          fullDepartmentName={geminiModalData.fullDeptName}
          patientName={patient.full_name}
          recommendation={geminiModalData.recommendation}
          availableDepartments={departments}
          onClose={() => setGeminiModalData(null)}
          onAccept={(altDeptId) => {
            setGeminiModalData(null);
            setDepartmentId(altDeptId);
            performAddToQueue(altDeptId);
          }}
        />
      )}
    </>
  );
};
