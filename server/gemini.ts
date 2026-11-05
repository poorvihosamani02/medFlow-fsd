import { GoogleGenAI } from '@google/genai';

interface DepartmentCandidate {
  id: string;
  name: string;
  code: string;
  capacity: number;
  current_occupancy: number;
  available_slots: number;
}

export interface QueueRecommendationResult {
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

export async function getQueueRecommendation(params: {
  patientName: string;
  age: number;
  gender: string;
  symptoms: string;
  triageLevel: string;
  fullDepartmentName: string;
  availableDepartments: DepartmentCandidate[];
}): Promise<QueueRecommendationResult> {
  const {
    patientName,
    age,
    gender,
    symptoms,
    triageLevel,
    fullDepartmentName,
    availableDepartments,
  } = params;

  // Filter to departments that actually have open capacity (> 0 available slots)
  const departmentsWithCapacity = availableDepartments.filter(d => d.available_slots > 0);

  if (departmentsWithCapacity.length === 0) {
    return {
      recommended_department_id: '',
      recommended_department_name: 'None Available',
      rationale: 'All hospital departments are currently operating at maximum capacity. Expedite triage stabilization or discharge pending consults.',
      triage_consideration: `Priority level ${triageLevel} must be held in the holding area under nursing supervision.`,
      is_ai_generated: false,
      alternative_options: [],
    };
  }

  const apiKey = process.env.GEMINI_API_KEY;

  if (apiKey) {
    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const prompt = `
You are a clinical decision support system for MedFlow Hospital Management.
A patient presented at Reception and the requested department (${fullDepartmentName}) is at 100% capacity.
We need a recommendation for the most clinically appropriate available alternative department.

CRITICAL RULES:
1. "General" department has its own independent capacity and must NOT be treated as a dumping ground or automatic overflow unless clinically appropriate.
2. Select ONLY from the departments that have available slots listed below.
3. Your output is an advisory recommendation for the human Receptionist. It will never automatically assign the patient.
4. Do not use AI to make emergency or critical medical decisions. If triage level is Critical, explicitly advise immediate resuscitation / stabilization prior to queueing.

Patient Details:
- Name: ${patientName}
- Age: ${age}
- Gender: ${gender}
- Reported Symptoms: ${symptoms}
- Triage Acuity Level: ${triageLevel}
- Full Department: ${fullDepartmentName}

Available Departments with Capacity:
${departmentsWithCapacity
  .map(
    (d) =>
      `- Department ID: "${d.id}", Name: "${d.name}", Available Capacity: ${d.available_slots}/${d.capacity}`
  )
  .join('\n')}

Respond ONLY with valid JSON in this exact structure:
{
  "recommended_department_id": "<id from the list above>",
  "recommended_department_name": "<exact name>",
  "rationale": "<2-3 clear clinical sentences explaining why this available department fits the symptoms while ${fullDepartmentName} is full>",
  "triage_consideration": "<1 sentence triage monitoring recommendation>"
}
`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
        },
      });

      const responseText = response.text?.trim() || '';
      const parsed = JSON.parse(responseText);

      // Verify the AI recommended a valid department with capacity
      const match = departmentsWithCapacity.find(
        (d) => d.id === parsed.recommended_department_id || d.name.toLowerCase() === parsed.recommended_department_name?.toLowerCase()
      );

      if (match) {
        return {
          recommended_department_id: match.id,
          recommended_department_name: match.name,
          rationale: parsed.rationale || `Clinically advised alternative while ${fullDepartmentName} is at capacity.`,
          triage_consideration: parsed.triage_consideration || `Monitor vitals according to ${triageLevel} triage protocol.`,
          is_ai_generated: true,
          alternative_options: departmentsWithCapacity.map((d) => ({
            id: d.id,
            name: d.name,
            available_slots: d.available_slots,
          })),
        };
      }
    } catch (err) {
      console.warn('Gemini queue recommendation API error or timeout, applying rule-based clinical fallback:', err);
    }
  }

  // Robust Rule-Based Fallback
  return fallbackRecommendation(params, departmentsWithCapacity);
}

function fallbackRecommendation(
  params: {
    patientName: string;
    age: number;
    gender: string;
    symptoms: string;
    triageLevel: string;
    fullDepartmentName: string;
  },
  available: DepartmentCandidate[]
): QueueRecommendationResult {
  const s = params.symptoms.toLowerCase();
  let selected = available[0];

  // Clinical heuristics
  if (params.age <= 16 && available.some(d => d.name.toLowerCase().includes('pediatric'))) {
    selected = available.find(d => d.name.toLowerCase().includes('pediatric'))!;
  } else if ((s.includes('chest') || s.includes('heart') || s.includes('palpitation') || s.includes('bp') || s.includes('breath')) &&
      available.some(d => d.name.toLowerCase().includes('cardio'))) {
    selected = available.find(d => d.name.toLowerCase().includes('cardio'))!;
  } else if ((s.includes('bone') || s.includes('fracture') || s.includes('sprain') || s.includes('joint') || s.includes('knee') || s.includes('ankle') || s.includes('fall')) &&
      available.some(d => d.name.toLowerCase().includes('ortho'))) {
    selected = available.find(d => d.name.toLowerCase().includes('ortho'))!;
  } else if ((s.includes('skin') || s.includes('rash') || s.includes('itching') || s.includes('lesion') || s.includes('allergy')) &&
      available.some(d => d.name.toLowerCase().includes('derma'))) {
    selected = available.find(d => d.name.toLowerCase().includes('derma'))!;
  } else if (available.some(d => d.name.toLowerCase().includes('general'))) {
    selected = available.find(d => d.name.toLowerCase().includes('general'))!;
  } else {
    // pick one with highest relative available capacity
    selected = [...available].sort((a, b) => b.available_slots - a.available_slots)[0];
  }

  return {
    recommended_department_id: selected.id,
    recommended_department_name: selected.name,
    rationale: `Rule-based clinical triage advisor: Selected ${selected.name} based on reported presentation ("${params.symptoms.slice(0, 45)}...") and available open capacity (${selected.available_slots} slots open).`,
    triage_consideration: `Preserve ${params.triageLevel} acuity queue priority. Receptionist review required before admission.`,
    is_ai_generated: false,
    alternative_options: available.map(d => ({
      id: d.id,
      name: d.name,
      available_slots: d.available_slots,
    })),
  };
}
