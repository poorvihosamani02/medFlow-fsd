import React, { useState } from 'react';
import { Department } from '../../types';
import { apiRequest } from '../../api/client';
import { GeminiRecommendationModal, GeminiRecommendationData } from './GeminiRecommendationModal';
import {
  X,
  UserPlus,
  HeartPulse,
  Building2,
  CheckCircle2,
  AlertCircle,
  Sparkles,
} from 'lucide-react';

interface Props {
  departments: Department[];
  onClose: () => void;
  onSuccess: (info: { patientId: string; queueNumber: string; patientName: string }) => void;
}

export const RegisterPatientModal: React.FC<Props> = ({
  departments,
  onClose,
  onSuccess,
}) => {
  // Demographics
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState<number | ''>('');
  const [gender, setGender] = useState('Female');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [departmentId, setDepartmentId] = useState(departments[0]?.id || '');

  // Triage assessment
  const [triageLevel, setTriageLevel] = useState<'Critical' | 'High' | 'Moderate' | 'Low'>('Moderate');
  const [symptoms, setSymptoms] = useState('');
  const [systolicBp, setSystolicBp] = useState<number | ''>('');
  const [diastolicBp, setDiastolicBp] = useState<number | ''>('');
  const [heartRate, setHeartRate] = useState<number | ''>('');
  const [temperature, setTemperature] = useState<number | ''>('');
  const [oxygenSaturation, setOxygenSaturation] = useState<number | ''>('');
  const [triageNotes, setTriageNotes] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Gemini Queue Assistance state
  const [geminiModalData, setGeminiModalData] = useState<{
    fullDeptName: string;
    recommendation: GeminiRecommendationData;
  } | null>(null);

  const performRegistration = async (targetDeptId: string) => {
    setIsLoading(true);
    setError(null);

    try {
      const res = await apiRequest('/api/patients', {
        method: 'POST',
        body: JSON.stringify({
          full_name: fullName,
          age: Number(age),
          gender,
          phone,
          address,
          department_id: targetDeptId,
          symptoms,
          triage_level: triageLevel,
          systolic_bp: systolicBp || null,
          diastolic_bp: diastolicBp || null,
          heart_rate: heartRate || null,
          temperature: temperature || null,
          oxygen_saturation: oxygenSaturation || null,
          triage_notes: triageNotes || null,
        }),
      });

      onSuccess({
        patientId: res.patient_id,
        queueNumber: res.queue_number,
        patientName: fullName,
      });
      onClose();
    } catch (err: any) {
      if (err.data?.error === 'DEPARTMENT_FULL') {
        // Trigger Gemini Queue Assistance
        const chosenDept = departments.find((d) => d.id === targetDeptId);
        await triggerGeminiRecommendation(targetDeptId, chosenDept?.name || 'Department');
      } else {
        setError(err.message || 'Registration failed.');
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
          symptoms: symptoms || 'Acute intake assessment',
          triage_level: triageLevel,
          age: Number(age) || 35,
          gender,
          patient_name: fullName || 'Patient',
        }),
      });

      setGeminiModalData({
        fullDeptName,
        recommendation: rec,
      });
    } catch (err: any) {
      setError(`Selected department is full (${fullDeptName}), and Gemini assistance could not be reached: ${err.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setError('Patient full name is required.');
      return;
    }
    if (age === '' || Number(age) < 0) {
      setError('Valid patient age is required.');
      return;
    }
    if (!phone.trim()) {
      setError('Contact telephone is required.');
      return;
    }
    if (!address.trim()) {
      setError('Residential address is required.');
      return;
    }
    if (!departmentId) {
      setError('Target department is required.');
      return;
    }

    performRegistration(departmentId);
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
        <div className="bg-white rounded-2xl max-w-2xl w-full border border-slate-200 shadow-2xl overflow-hidden animate-fadeIn flex flex-col max-h-[92vh]">
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-teal-100 text-teal-800 rounded-lg">
                <UserPlus className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-semibold text-slate-900 text-base">New Patient Registration & Triage</h3>
                <p className="text-xs text-slate-500">Auto-generates MED-XXXX identifier and queue ticket</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Form Content */}
          <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto flex-1">
            {error && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Demographics Section */}
            <div className="space-y-3">
              <span className="text-xs font-bold uppercase tracking-wider text-teal-800 flex items-center gap-1.5">
                1. Patient Demographics
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Legal Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Samuel Henderson"
                    required
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900 text-sm focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Age (Years) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="130"
                    value={age}
                    onChange={(e) => setAge(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                    placeholder="e.g. 42"
                    required
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900 text-sm focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Gender</label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900 text-sm focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Contact Phone <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+1 (555) 012-3456"
                    required
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900 text-sm focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Residential Address <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="e.g. 744 Blossom Hill Rd"
                    required
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900 text-sm focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                  />
                </div>
              </div>
            </div>

            {/* Department Selection */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <span className="text-xs font-bold uppercase tracking-wider text-teal-800 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5" />
                2. Target Department Admission
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {departments.map((dept) => {
                  const isSelected = departmentId === dept.id;
                  const isFull = dept.is_full;
                  return (
                    <label
                      key={dept.id}
                      onClick={() => setDepartmentId(dept.id)}
                      className={`p-3 rounded-xl border text-xs cursor-pointer transition-all flex items-center justify-between ${
                        isSelected
                          ? 'bg-teal-50 border-teal-500 ring-1 ring-teal-500'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div>
                        <div className="font-bold text-slate-900">{dept.name}</div>
                        <div className="text-[11px] text-slate-500">
                          Occupancy: {dept.current_occupancy}/{dept.capacity}
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          isFull
                            ? 'bg-rose-100 text-rose-700 border border-rose-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {isFull ? 'FULL' : `${dept.available_slots} free`}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Triage & Vitals Section */}
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <span className="text-xs font-bold uppercase tracking-wider text-teal-800 flex items-center gap-1.5">
                <HeartPulse className="w-3.5 h-3.5" />
                3. Intake Triage Assessment
              </span>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Reported Chief Symptoms <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={2}
                  value={symptoms}
                  onChange={(e) => setSymptoms(e.target.value)}
                  placeholder="e.g. Sharp chest discomfort on exertion radiating to left arm, shortness of breath for 2 hours..."
                  required
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900 text-xs focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Initial Triage Acuity Level <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {(['Critical', 'High', 'Moderate', 'Low'] as const).map((level) => {
                    const isSelected = triageLevel === level;
                    const colors = {
                      Critical: 'border-rose-400 bg-rose-50 text-rose-800 ring-rose-400',
                      High: 'border-amber-400 bg-amber-50 text-amber-800 ring-amber-400',
                      Moderate: 'border-blue-400 bg-blue-50 text-blue-800 ring-blue-400',
                      Low: 'border-emerald-400 bg-emerald-50 text-emerald-800 ring-emerald-400',
                    };
                    return (
                      <button
                        key={level}
                        type="button"
                        onClick={() => setTriageLevel(level)}
                        className={`py-2 px-1 text-center rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                          isSelected ? `${colors[level]} ring-2` : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {level}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Vitals Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Blood Pressure</label>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      placeholder="Sys"
                      value={systolicBp}
                      onChange={(e) => setSystolicBp(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs"
                    />
                    <span className="text-slate-400 text-xs">/</span>
                    <input
                      type="number"
                      placeholder="Dia"
                      value={diastolicBp}
                      onChange={(e) => setDiastolicBp(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Heart Rate (bpm)</label>
                  <input
                    type="number"
                    placeholder="e.g. 78"
                    value={heartRate}
                    onChange={(e) => setHeartRate(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                    className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Temp (°C)</label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="e.g. 37.2"
                    value={temperature}
                    onChange={(e) => setTemperature(e.target.value === '' ? '' : parseFloat(e.target.value))}
                    className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Oxygen SpO2 (%)</label>
                  <input
                    type="number"
                    placeholder="e.g. 98"
                    value={oxygenSaturation}
                    onChange={(e) => setOxygenSaturation(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                    className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Triage Observation Notes</label>
                <input
                  type="text"
                  value={triageNotes}
                  onChange={(e) => setTriageNotes(e.target.value)}
                  placeholder="e.g. Patient ambulatory, accompanied by spouse, alert and oriented x3"
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-xl text-slate-900 text-xs"
                />
              </div>
            </div>

            {/* Bottom Actions */}
            <div className="flex items-center justify-between pt-4 border-t border-slate-100">
              <span className="text-[11px] text-slate-500">
                Rule check: Capacity is verified on submit.
              </span>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="px-5 py-2.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  {isLoading ? 'Admitting Patient...' : 'Register & Generate Ticket'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      {/* Gemini Recommendation Modal if target is full */}
      {geminiModalData && (
        <GeminiRecommendationModal
          fullDepartmentName={geminiModalData.fullDeptName}
          patientName={fullName}
          recommendation={geminiModalData.recommendation}
          availableDepartments={departments}
          onClose={() => setGeminiModalData(null)}
          onAccept={(acceptedDeptId) => {
            setGeminiModalData(null);
            setDepartmentId(acceptedDeptId);
            performRegistration(acceptedDeptId);
          }}
        />
      )}
    </>
  );
};
