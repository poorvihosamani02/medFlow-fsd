import React, { useState } from 'react';
import { QueueItem } from '../../types';
import { apiRequest } from '../../api/client';
import { X, Stethoscope, CheckCircle2, AlertCircle, FileText, Pill, Calendar } from 'lucide-react';

interface Props {
  queueItem: QueueItem;
  onClose: () => void;
  onSuccess: () => void;
}

export const ConsultationModal: React.FC<Props> = ({ queueItem, onClose, onSuccess }) => {
  const [symptoms, setSymptoms] = useState(queueItem.symptoms || '');
  const [diagnosis, setDiagnosis] = useState('');
  const [prescription, setPrescription] = useState('');
  const [notes, setNotes] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!symptoms.trim()) {
      setError('Presenting symptoms description is required.');
      return;
    }
    if (!diagnosis.trim()) {
      setError('Clinical diagnosis is required.');
      return;
    }
    if (!prescription.trim()) {
      setError('Prescription / medication order is required.');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      await apiRequest('/api/consultations', {
        method: 'POST',
        body: JSON.stringify({
          queue_id: queueItem.id,
          patient_id: queueItem.patient_id,
          symptoms: symptoms.trim(),
          diagnosis: diagnosis.trim(),
          prescription: prescription.trim(),
          notes: notes.trim() || null,
          follow_up_date: followUpDate || null,
        }),
      });

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to complete clinical consultation.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-2xl w-full border border-slate-200 shadow-2xl overflow-hidden animate-fadeIn flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-teal-100 text-teal-800 rounded-lg">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-900 text-base">Conduct Clinical Consultation</h3>
              <p className="text-xs text-slate-500">
                Ticket #{queueItem.queue_number} &bull; {queueItem.patient_name} ({queueItem.patient_code})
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Patient Quick Vitals & Triage Summary */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <span className="text-slate-500 block">Patient Age / Gender</span>
              <span className="font-bold text-slate-900">{queueItem.age} yrs / {queueItem.gender}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Triage Priority</span>
              <span
                className={`font-bold px-2 py-0.5 rounded text-[11px] inline-block mt-0.5 ${
                  queueItem.triage_level === 'Critical'
                    ? 'bg-rose-100 text-rose-800'
                    : queueItem.triage_level === 'High'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {queueItem.triage_level || 'Moderate'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Blood Pressure</span>
              <span className="font-mono font-bold text-slate-900">
                {queueItem.systolic_bp && queueItem.diastolic_bp
                  ? `${queueItem.systolic_bp}/${queueItem.diastolic_bp} mmHg`
                  : 'N/A'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Heart Rate / SpO2</span>
              <span className="font-mono font-bold text-slate-900">
                {queueItem.heart_rate ? `${queueItem.heart_rate} bpm` : 'N/A'} &bull;{' '}
                {queueItem.oxygen_saturation ? `${queueItem.oxygen_saturation}%` : 'N/A'}
              </span>
            </div>
          </div>

          {/* Presenting Symptoms */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Presenting Symptoms & Clinical History <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={2}
              value={symptoms}
              onChange={(e) => setSymptoms(e.target.value)}
              placeholder="e.g. Sharp retrosternal chest pain aggravated by exertion, intermittent palpitations..."
              required
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900 text-xs focus:outline-hidden focus:ring-2 focus:ring-teal-500"
            />
          </div>

          {/* Clinical Diagnosis */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Primary Clinical Diagnosis <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value)}
              placeholder="e.g. Acute Coronary Syndrome (Unstable Angina) - ICD-10 I20.0"
              required
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900 text-xs focus:outline-hidden focus:ring-2 focus:ring-teal-500 font-medium"
            />
          </div>

          {/* Prescription & Treatment Plan */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Pill className="w-3.5 h-3.5 text-teal-600" />
                Prescription & Medication Orders <span className="text-rose-500">*</span>
              </span>
              <span className="text-[11px] text-slate-400 font-normal">Drug, Dosage, Frequency & Duration</span>
            </label>
            <textarea
              rows={3}
              value={prescription}
              onChange={(e) => setPrescription(e.target.value)}
              placeholder="1. Aspirin 75mg PO OD post-meal&#10;2. Atorvastatin 40mg PO QHS&#10;3. Metoprolol Tartrate 25mg PO BID"
              required
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900 text-xs font-mono focus:outline-hidden focus:ring-2 focus:ring-teal-500"
            />
          </div>

          {/* Doctor Clinical Notes */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-slate-500" />
              Clinical Examination Notes & Follow-Up Advice
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Patient advised to avoid intense physical strain. Baseline blood work and 2D echo ordered."
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900 text-xs focus:outline-hidden focus:ring-2 focus:ring-teal-500"
            />
          </div>

          {/* Follow-up Date */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
              Follow-Up Review Date (Optional)
            </label>
            <input
              type="date"
              value={followUpDate}
              onChange={(e) => setFollowUpDate(e.target.value)}
              className="px-3 py-1.5 border border-slate-300 rounded-xl text-slate-900 text-xs focus:outline-hidden focus:ring-2 focus:ring-teal-500"
            />
          </div>

          {/* Bottom Actions */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-100">
            <span className="text-[11px] text-slate-500">
              Finalizing will update queue ticket to COMPLETED.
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
                {isLoading ? 'Finalizing Consultation...' : 'Finalize & Complete Consultation'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
