import React, { useState } from 'react';
import { Patient } from '../../types';
import { apiRequest } from '../../api/client';
import { X, User, AlertCircle, Save } from 'lucide-react';

interface Props {
  patient: Patient;
  onClose: () => void;
  onSuccess: (updatedName: string) => void;
}

export const EditPatientModal: React.FC<Props> = ({ patient, onClose, onSuccess }) => {
  const [fullName, setFullName] = useState(patient.full_name);
  const [age, setAge] = useState<number | ''>(patient.age);
  const [gender, setGender] = useState(patient.gender);
  const [phone, setPhone] = useState(patient.phone);
  const [address, setAddress] = useState(patient.address);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setError('Patient name is required.');
      return;
    }
    if (age === '' || Number(age) < 0 || Number(age) > 130) {
      setError('Please provide a valid age between 0 and 130.');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      await apiRequest(`/api/patients/${patient.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          full_name: fullName.trim(),
          age: Number(age),
          gender,
          phone: phone.trim(),
          address: address.trim(),
        }),
      });

      onSuccess(fullName.trim());
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to update patient records.');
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
              <User className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-[#141518] text-sm">
                Edit Patient Records
              </h3>
              <p className="text-xs text-[#64676e] font-mono">
                {patient.patient_id} &bull; Registered {new Date(patient.created_at).toLocaleDateString()}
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block font-semibold text-[#141518] mb-1">
              Full Legal Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              className="w-full px-3 py-2 border border-[#e6e4df] rounded-xl text-[#141518] focus:outline-hidden focus:border-[#1a56db] focus:ring-1 focus:ring-[#1a56db]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#141518] mb-1">
                Age (years) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min="0"
                max="130"
                value={age}
                onChange={(e) => setAge(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                required
                className="w-full px-3 py-2 border border-[#e6e4df] rounded-xl text-[#141518] focus:outline-hidden focus:border-[#1a56db] focus:ring-1 focus:ring-[#1a56db]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#141518] mb-1">
                Gender <span className="text-rose-500">*</span>
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="w-full px-3 py-2 border border-[#e6e4df] rounded-xl text-[#141518] bg-white focus:outline-hidden focus:border-[#1a56db] focus:ring-1 focus:ring-[#1a56db]"
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-[#141518] mb-1">
              Contact Phone
            </label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3 py-2 border border-[#e6e4df] rounded-xl text-[#141518] font-mono focus:outline-hidden focus:border-[#1a56db] focus:ring-1 focus:ring-[#1a56db]"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#141518] mb-1">
              Residential Address
            </label>
            <textarea
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 border border-[#e6e4df] rounded-xl text-[#141518] focus:outline-hidden focus:border-[#1a56db] focus:ring-1 focus:ring-[#1a56db]"
            />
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
              <Save className="w-3.5 h-3.5" />
              <span>{isLoading ? 'Saving...' : 'Update Details'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
