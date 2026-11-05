import React, { useState } from 'react';
import { QueueItem, Department } from '../../types';
import { apiRequest } from '../../api/client';
import { X, ArrowRightLeft, Building2, AlertTriangle, CheckCircle2 } from 'lucide-react';

interface Props {
  queueItem: QueueItem;
  departments: Department[];
  onClose: () => void;
  onSuccess: (newQueueNumber: string, targetDeptName: string) => void;
}

export const TransferModal: React.FC<Props> = ({
  queueItem,
  departments,
  onClose,
  onSuccess,
}) => {
  const eligibleDepartments = departments.filter((d) => d.id !== queueItem.department_id);
  const [targetDeptId, setTargetDeptId] = useState(eligibleDepartments[0]?.id || '');
  const [reason, setReason] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedTarget = departments.find((d) => d.id === targetDeptId);

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetDeptId) {
      setError('Target department is required.');
      return;
    }
    if (!reason.trim()) {
      setError('Clinical reason for inter-departmental transfer is required.');
      return;
    }

    if (selectedTarget && selectedTarget.is_full) {
      setError(`Cannot transfer: ${selectedTarget.name} is currently at full capacity (${selectedTarget.current_occupancy}/${selectedTarget.capacity}).`);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const res = await apiRequest('/api/queue/transfer', {
        method: 'POST',
        body: JSON.stringify({
          queue_id: queueItem.id,
          target_department_id: targetDeptId,
          transfer_reason: reason.trim(),
        }),
      });

      onSuccess(res.new_queue_number, selectedTarget?.name || 'Target Department');
      onClose();
    } catch (err: any) {
      setError(err.message || 'Department transfer failed.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-xl overflow-hidden animate-fadeIn">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-sky-100 text-sky-800 rounded-lg">
              <ArrowRightLeft className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-900 text-base">Department Patient Transfer</h3>
              <p className="text-xs text-slate-500">Preserves historical ticket and assigns new queue number</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleTransfer} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Current Queue Info */}
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-500">Patient:</span>
              <span className="font-bold text-slate-900">{queueItem.patient_name} ({queueItem.patient_code})</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Current Queue Ticket:</span>
              <span className="font-mono font-bold text-teal-800">{queueItem.queue_number}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Current Department:</span>
              <span className="font-semibold text-slate-800">{queueItem.department_name}</span>
            </div>
          </div>

          {/* Target Department Selection */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Select Destination Clinical Department
            </label>
            <div className="space-y-1.5">
              {eligibleDepartments.map((dept) => {
                const isSelected = targetDeptId === dept.id;
                const isFull = dept.is_full;
                return (
                  <label
                    key={dept.id}
                    onClick={() => {
                      if (!isFull) setTargetDeptId(dept.id);
                    }}
                    className={`flex items-center justify-between p-2.5 rounded-xl border text-xs transition-all ${
                      isFull
                        ? 'opacity-60 bg-slate-100 border-slate-200 cursor-not-allowed text-slate-400'
                        : isSelected
                        ? 'bg-sky-50 border-sky-500 ring-1 ring-sky-500 text-sky-950 font-semibold cursor-pointer'
                        : 'border-slate-200 hover:bg-slate-50 cursor-pointer text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="target_dept"
                        disabled={isFull}
                        checked={isSelected}
                        onChange={() => setTargetDeptId(dept.id)}
                      />
                      <span>{dept.name}</span>
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        isFull
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      }`}
                    >
                      {isFull ? 'FULL (Blocked)' : `${dept.available_slots} slots available`}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Clinical Reason */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Clinical Reason for Transfer <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. ECG revealed acute arrhythmia; patient requires immediate cardiology consult."
              required
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900 text-xs focus:outline-hidden focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isLoading || !selectedTarget || selectedTarget.is_full}
              className="px-5 py-2 bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              {isLoading ? 'Transferring...' : 'Execute Transfer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
