import type { TriageLevel, VisitType } from './types';

export interface TriageInput {
  patient_name: string;
  age_years: number | null;
  village: string;
  visit_type: VisitType;
  pregnant: boolean;
  severe_headache: boolean;
  blurred_vision: boolean;
  high_fever: boolean;
  follow_up_24h: boolean;
}

export interface TriageResult {
  level: TriageLevel;
  reasons: string[];
  missingFields: string[];
}

export function evaluateTriage(input: TriageInput): TriageResult {
  const missingFields: string[] = [];
  if (!input.patient_name.trim()) missingFields.push('Patient name');
  if (input.age_years === null || Number.isNaN(input.age_years) || input.age_years < 0) {
    missingFields.push('Age');
  }
  if (!input.village.trim()) missingFields.push('Village');

  // Incomplete form never defaults to ROUTINE
  if (missingFields.length > 0) {
    return {
      level: 'NEEDS_REVIEW',
      reasons: [`Missing required field(s): ${missingFields.join(', ')}`],
      missingFields,
    };
  }

  const dangerReasons: string[] = [];
  if (input.pregnant && input.severe_headache && input.blurred_vision) {
    dangerReasons.push('Pre-eclampsia red flag: pregnant + severe headache + blurred vision');
  } else if (input.pregnant && input.severe_headache) {
    dangerReasons.push('Maternal warning: pregnant + severe headache');
  }
  if (input.high_fever && input.age_years !== null && input.age_years <= 5) {
    dangerReasons.push('Paediatric red flag: high fever in child age <= 5');
  }

  if (dangerReasons.length > 0) {
    return {
      level: 'REFER_NOW',
      reasons: dangerReasons,
      missingFields,
    };
  }

  if (input.follow_up_24h || input.high_fever) {
    return {
      level: 'REFER_24H',
      reasons: [
        input.high_fever
          ? 'High fever logged; clinician follow-up recommended within 24h'
          : 'Follow-up requested within 24h',
      ],
      missingFields,
    };
  }

  return {
    level: 'ROUTINE',
    reasons: ['No deterministic red flags triggered.'],
    missingFields,
  };
}
