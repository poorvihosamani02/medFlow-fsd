import React, { useState } from 'react';
import { Department } from '../../types';
import { apiRequest } from '../../api/client';
import { X, Building2, AlertTriangle } from 'lucide-react';

interface Props {
  department: Department;
  onClose: () => void;
  onSuccess: (updatedCapacity: number) => void;
}

export const DepartmentCapacityModal: React.FC<Props> = ({ department, onClose, onSuccess }) => {
  const [capacity, setCapacity] = useState(department.capacity);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (capacity < 1) {
      setError('Capacity must be at least 1.');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      await apiRequest(`/api/departments/${department.id}/capacity`, {
        method: 'PATCH',
        body: JSON.stringify({ capacity }),
      });
      onSuccess(capacity);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to update department capacity.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-xl overflow-hidden animate-fadeIn">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-teal-100 text-teal-800 rounded-lg">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-900 text-base">Adjust Department Capacity</h3>
              <p className="text-xs text-slate-500">{department.name} ({department.code})</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {error}
            </div>
          )}

          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs space-y-1.5">
            <div className="flex justify-between text-slate-600">
              <span>Current Active Occupancy:</span>
              <span className="font-semibold text-slate-800">{department.current_occupancy} patients</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Waiting in Queue:</span>
              <span className="font-semibold text-slate-800">{department.waiting_count} patients</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>In Consultation:</span>
              <span className="font-semibold text-slate-800">{department.in_consultation_count} patients</span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Maximum Concurrent Patient Capacity
            </label>
            <input
              type="number"
              min="1"
              max="100"
              value={capacity}
              onChange={(e) => setCapacity(parseInt(e.target.value, 10) || 0)}
              required
              className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 text-sm"
            />
            <p className="text-[11px] text-slate-500 mt-1.5">
              This sets the hard ceiling for simultaneous active admissions and transfers into this department.
            </p>
          </div>

          {capacity < department.current_occupancy && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                New capacity ({capacity}) is less than current active patients ({department.current_occupancy}). Incoming admissions will be blocked until patients are completed or transferred.
              </span>
            </div>
          )}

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
              disabled={isLoading}
              className="px-5 py-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors"
            >
              {isLoading ? 'Saving...' : 'Update Capacity'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
