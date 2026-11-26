export interface InterestProgram {
  id: string;
  index: string;
  value: string;
  summary: string;
  deliverable: string;
}

export const REGISTRATION_FEE_INR = 499;
export const REGISTRATION_CURRENCY = 'INR';

/**
 * Editable list of areas of interest.
 * Keep the `value` strings in sync with backend/middleware/validation.js (ALLOWED_INTERESTS).
 */
export const INTEREST_OPTIONS: InterestProgram[] = [
  {
    id: 'business-strategy',
    index: '01',
    value: 'Business Strategy & Growth Advisory',
    summary: 'Unit economics audit, pricing architecture, and quarterly expansion roadmap for scaling teams.',
    deliverable: '45-min partner review + written growth brief',
  },
  {
    id: 'fullstack-engineering',
    index: '02',
    value: 'Full-Stack Web & Product Engineering',
    summary: 'Technical architecture review, MVP scoping, and production delivery estimates for web platforms.',
    deliverable: 'System blueprint + milestone schedule',
  },
  {
    id: 'performance-marketing',
    index: '03',
    value: 'Performance Marketing & Lead Generation',
    summary: 'Paid acquisition funnel diagnostics, conversion rate audit, and attribution setup across search and social.',
    deliverable: 'Funnel tear-down + 90-day channel plan',
  },
  {
    id: 'cloud-devops',
    index: '04',
    value: 'Cloud Architecture & DevOps',
    summary: 'Infrastructure cost optimization, CI/CD hardening, and high-availability deployment planning.',
    deliverable: 'Architecture checklist + cost reduction estimate',
  },
  {
    id: 'brand-ux',
    index: '05',
    value: 'Brand Identity & UI/UX Design',
    summary: 'Design system critique, conversion UX audit, and visual positioning for B2B and consumer products.',
    deliverable: 'UX friction report + design sprint scope',
  },
  {
    id: 'finance-compliance',
    index: '06',
    value: 'Financial & Compliance Consulting',
    summary: 'Entity structuring, GST/compliance readiness, and investor-grade financial modeling review.',
    deliverable: 'Compliance checklist + advisory action plan',
  },
];
