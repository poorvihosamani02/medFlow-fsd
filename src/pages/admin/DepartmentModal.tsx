import React, { useState } from 'react';
import { Department } from '../../types';
import { apiRequest } from '../../api/client';
import { X, Building2, AlertCircle } from 'lucide-react';

interface Props {
  department: Department | null; // null when creating
  onClose: () => void;
  onSuccess: (deptName: string) => void;
}

export const DepartmentModal: React.FC<Props> = ({ department, onClose, onSuccess }) => {
  const isEditing = !!department;

  const [name, setName] = useState(department?.name || '');
  const [code, setCode] = useState(department?.code || '');
  const [capacity, setCapacity] = useState(department?.capacity || 8);
  const [location, setLocation] = useState(department?.location || '');

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Department name is required.');
      return;
    }
    if (!isEditing && !code.trim()) {
      setError('Department code is required (e.g. NEURO).');
      return;
    }
    if (capacity < 1) {
      setError('Capacity must be at least 1.');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      if (isEditing) {
        await apiRequest(`/api/departments/${department.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: name.trim(),
            capacity: Number(capacity),
            location: location.trim(),
          }),
        });
      } else {
        await apiRequest('/api/departments', {
          method: 'POST',
          body: JSON.stringify({
            name: name.trim(),
            code: code.trim().toUpperCase(),
            capacity: Number(capacity),
            location: location.trim(),
          }),
        });
      }
      onSuccess(name);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save department.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-md w-full border border-[#e6e4df] shadow-2xl overflow-hidden animate-fadeIn">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#e6e4df] bg-[#faf9f6]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-[#141518] text-white rounded-lg">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-[#141518] text-sm">
                {isEditing ? `Edit Department: ${department.name}` : 'Create Clinical Department'}
              </h3>
              <p className="text-xs text-[#64676e] font-mono">
                {isEditing ? `Code: ${department.code}` : 'Set name, quota, and location'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[#64676e] hover:text-[#141518] rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block font-semibold text-[#141518] mb-1">
              Department Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Neurology & Stroke Unit"
              required
              className="w-full px-3 py-2 border border-[#e6e4df] rounded-xl text-[#141518] focus:outline-hidden focus:border-[#1a56db] focus:ring-1 focus:ring-[#1a56db]"
            />
          </div>

          {!isEditing && (
            <div>
              <label className="block font-semibold text-[#141518] mb-1">
                Department Code <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="e.g. NEURO"
                required
                className="w-full px-3 py-2 border border-[#e6e4df] rounded-xl text-[#141518] font-mono uppercase focus:outline-hidden focus:border-[#1a56db] focus:ring-1 focus:ring-[#1a56db]"
              />
              <span className="text-[11px] text-[#64676e] mt-1 block">
                Prefix used for queue numbers (e.g. NEURO-01).
              </span>
            </div>
          )}

          <div>
            <label className="block font-semibold text-[#141518] mb-1">
              Active Patient Capacity Quota <span className="text-rose-500">*</span>
            </label>
            <input
              type="number"
              min="1"
              max="200"
              value={capacity}
              onChange={(e) => setCapacity(parseInt(e.target.value, 10) || 0)}
              required
              className="w-full px-3 py-2 border border-[#e6e4df] rounded-xl text-[#141518] focus:outline-hidden focus:border-[#1a56db] focus:ring-1 focus:ring-[#1a56db]"
            />
            <span className="text-[11px] text-[#64676e] mt-1 block">
              Maximum concurrent admissions (Waiting + In Consultation) allowed.
            </span>
          </div>

          <div>
            <label className="block font-semibold text-[#141518] mb-1">Hospital Ward / Location</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Wing F - 3rd Floor East"
              className="w-full px-3 py-2 border border-[#e6e4df] rounded-xl text-[#141518] focus:outline-hidden focus:border-[#1a56db] focus:ring-1 focus:ring-[#1a56db]"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#e6e4df]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-[#e6e4df] hover:bg-[#faf9f6] text-[#64676e] font-semibold rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isLoading}
              className="px-5 py-2 bg-[#141518] hover:bg-[#1a56db] text-white font-semibold rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              {isLoading ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Department'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
