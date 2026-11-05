import React, { useState } from 'react';
import { apiRequest } from '../../api/client';
import { X, HeartPulse, AlertCircle, ShieldAlert } from 'lucide-react';

interface Props {
  patientId: string;
  patientName: string;
  patientCode: string;
  queueId?: string;
  onClose: () => void;
  onSuccess: () => void;
}

export const TriageModal: React.FC<Props> = ({
  patientId,
  patientName,
  patientCode,
  queueId,
  onClose,
  onSuccess,
}) => {
  const [triageLevel, setTriageLevel] = useState<'Critical' | 'High' | 'Moderate' | 'Low'>('Moderate');
  const [symptoms, setSymptoms] = useState('');
  const [systolicBp, setSystolicBp] = useState<number | ''>('');
  const [diastolicBp, setDiastolicBp] = useState<number | ''>('');
  const [heartRate, setHeartRate] = useState<number | ''>('');
  const [temperature, setTemperature] = useState<number | ''>('');
  const [oxygenSaturation, setOxygenSaturation] = useState<number | ''>('');
  const [notes, setNotes] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!symptoms.trim()) {
      setError('Presenting symptoms description is required.');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      await apiRequest('/api/triage', {
        method: 'POST',
        body: JSON.stringify({
          patient_id: patientId,
          queue_id: queueId || null,
          triage_level: triageLevel,
          symptoms: symptoms.trim(),
          systolic_bp: systolicBp || null,
          diastolic_bp: diastolicBp || null,
          heart_rate: heartRate || null,
          temperature: temperature || null,
          oxygen_saturation: oxygenSaturation || null,
          notes: notes.trim() || null,
        }),
      });

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to record triage assessment.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-xl overflow-hidden animate-fadeIn">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-rose-100 text-rose-800 rounded-lg">
              <HeartPulse className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-900 text-base">Clinical Triage Assessment</h3>
              <p className="text-xs text-slate-500">{patientName} ({patientCode})</p>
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
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-[11px] text-slate-600 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
            <span>
              <strong>Clinical Protocol:</strong> Triage evaluates clinical acuity for physician prioritization. Triage does not diagnose conditions or trigger automatic patient transfers.
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Triage Acuity Priority <span className="text-rose-500">*</span>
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

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Presented Symptoms <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={2}
              value={symptoms}
              onChange={(e) => setSymptoms(e.target.value)}
              placeholder="Describe acute onset, severity, location, and progression of symptoms..."
              required
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900 text-xs focus:outline-hidden focus:ring-2 focus:ring-rose-500"
            />
          </div>

          {/* Vitals */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">BP (mmHg)</label>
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
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Pulse (bpm)</label>
              <input
                type="number"
                placeholder="e.g. 82"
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
                placeholder="e.g. 37.0"
                value={temperature}
                onChange={(e) => setTemperature(e.target.value === '' ? '' : parseFloat(e.target.value))}
                className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">SpO2 (%)</label>
              <input
                type="number"
                placeholder="e.g. 99"
                value={oxygenSaturation}
                onChange={(e) => setOxygenSaturation(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Clinical Assessment Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Oriented to time/place, airway patent, spontaneous respirations"
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900 text-xs"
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
              disabled={isLoading}
              className="px-5 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              {isLoading ? 'Recording...' : 'Log Triage Record'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
