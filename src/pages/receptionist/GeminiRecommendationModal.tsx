import React, { useState } from 'react';
import { Department } from '../../types';
import { Sparkles, AlertCircle, ArrowRight, CheckCircle2, X, BrainCircuit, ShieldAlert } from 'lucide-react';

export interface GeminiRecommendationData {
  recommended_department_id: string;
  recommended_department_name: string;
  rationale: string;
  triage_consideration: string;
  is_ai_generated: boolean;
  alternative_options: Array<{
    id: string;
    name: string;
    available_slots: number;
  }>;
}

interface Props {
  fullDepartmentName: string;
  patientName: string;
  recommendation: GeminiRecommendationData;
  availableDepartments: Department[];
  onAccept: (departmentId: string) => void;
  onClose: () => void;
}

export const GeminiRecommendationModal: React.FC<Props> = ({
  fullDepartmentName,
  patientName,
  recommendation,
  availableDepartments,
  onAccept,
  onClose,
}) => {
  const [selectedDeptId, setSelectedDeptId] = useState<string>(
    recommendation.recommended_department_id || (recommendation.alternative_options[0]?.id ?? '')
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden animate-fadeIn">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-teal-900 to-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-teal-500/20 text-teal-300 rounded-xl border border-teal-500/30">
              <BrainCircuit className="w-5 h-5 text-teal-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm tracking-tight">Gemini Clinical Queue Advisor</h3>
                <span className="text-[10px] font-semibold bg-teal-500/20 text-teal-200 px-2 py-0.5 rounded-full border border-teal-500/30">
                  {recommendation.is_ai_generated ? 'Gemini 3.8 Flash' : 'Clinical Rule Engine'}
                </span>
              </div>
              <p className="text-[11px] text-teal-100/70">Inter-departmental capacity management</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Notice of Capacity Block */}
        <div className="p-4 bg-rose-50 border-b border-rose-100 flex items-start gap-2.5 text-xs text-rose-800">
          <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <strong>Requested Department Full:</strong> {fullDepartmentName} has reached 100% capacity limit.
            MedFlow prevents automatic overflow to General department. Review the clinical recommendation below.
          </div>
        </div>

        {/* Recommendation Body */}
        <div className="p-6 space-y-4">
          <div className="bg-teal-50/70 border border-teal-200/80 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-teal-900 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                Recommended Alternative
              </span>
              <span className="text-xs font-bold text-teal-800 bg-teal-100 px-2.5 py-0.5 rounded-full border border-teal-200">
                {recommendation.recommended_department_name}
              </span>
            </div>

            <p className="text-xs text-slate-700 leading-relaxed font-medium">
              {recommendation.rationale}
            </p>

            <div className="pt-2 border-t border-teal-100 text-[11px] text-teal-800 flex items-start gap-1.5">
              <span className="font-semibold shrink-0">Triage Notice:</span>
              <span>{recommendation.triage_consideration}</span>
            </div>
          </div>

          {/* Department Choice Selection */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Receptionist Decision: Choose Department with Open Capacity
            </label>
            <div className="space-y-1.5">
              {recommendation.alternative_options.map((alt) => {
                const isSelected = selectedDeptId === alt.id;
                const isRecommended = alt.id === recommendation.recommended_department_id;
                return (
                  <label
                    key={alt.id}
                    onClick={() => setSelectedDeptId(alt.id)}
                    className={`flex items-center justify-between p-3 rounded-xl border text-xs cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-teal-50 border-teal-500 ring-1 ring-teal-500 text-teal-950 font-semibold'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="gemini_dept_choice"
                        checked={isSelected}
                        onChange={() => setSelectedDeptId(alt.id)}
                        className="text-teal-600 focus:ring-teal-500"
                      />
                      <span>{alt.name}</span>
                      {isRecommended && (
                        <span className="text-[10px] bg-teal-100 text-teal-800 px-1.5 py-0.2 rounded font-bold">
                          AI Recommended
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                      {alt.available_slots} slots available
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-[11px] text-slate-500">
            <strong>Human-in-the-loop Protocol:</strong> MedFlow AI never auto-assigns patients. Your explicit selection above confirms patient admission into the chosen queue.
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-slate-300 hover:bg-white text-slate-700 text-xs font-medium rounded-xl"
          >
            Cancel Admission
          </button>
          <button
            type="button"
            disabled={!selectedDeptId}
            onClick={() => onAccept(selectedDeptId)}
            className="px-5 py-2.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
          >
            <span>Confirm & Admit Patient</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
