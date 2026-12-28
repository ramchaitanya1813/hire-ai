export type RouteView =
  | 'home'
  | 'jobs'
  | 'companies'
  | 'company'
  | 'match'
  | 'chat'
  | 'about'
  | 'join'
  | 'dashboard';

export type UserRole = 'seeker' | 'employer';

export type ResumeVisibility = 'employers' | 'private';

export type JobSource = 'catalog' | 'firestore';

export type ApplicationStatus = 'Submitted' | 'In review' | 'Shortlisted' | 'Declined';

export type Department =
  | 'Engineering'
  | 'Design'
  | 'AI & Data'
  | 'Product'
  | 'Operations';

export type WorkMode = 'Remote' | 'Hybrid' | 'On-site';

export type Seniority = 'Mid-level' | 'Senior' | 'Staff' | 'Lead';

export interface Company {
  slug: string;
  name: string;
  monogram: string;
  pastelBg: string;
  accentInk: string;
  industry: string;
  hq: string;
  teamSize: string;
  founded: string;
  stage: string;
  websiteLabel: string;
  careersUrl?: string;
  summary: string;
  mission: string;
  cultureNotes: string[];
  benefits: string[];
  offices: string[];
  quote: {
    text: string;
    author: string;
    role: string;
  };
  milestones: Array<{year: string; detail: string}>;
}

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'CAD';

export interface JobListing {
  id: string;
  title: string;
  companySlug: string;
  companyName: string;
  department: Department;
  location: string;
  workMode: WorkMode;
  seniority: Seniority;
  salaryMin: number;
  salaryMax: number;
  currency?: CurrencyCode;
  equity: string;
  postedLabel: string;
  postedDaysAgo: number;
  summary: string;
  responsibilities: string[];
  requirements: string[];
  skills: string[];
  preferredSkills?: string[];
  minExperience?: number;
  source?: JobSource;
  employerId?: string;
  status?: 'open' | 'closed';
}

export interface FirestoreJob {
  id: string;
  employerId: string;
  companyName: string;
  title: string;
  department: Department;
  location: string;
  workMode: WorkMode;
  seniority: Seniority;
  salaryMin: number;
  salaryMax: number;
  currency?: CurrencyCode;
  equity: string;
  summary: string;
  skills: string[];
  preferredSkills?: string[];
  minExperience?: number;
  status: 'open' | 'closed';
  createdAtMs: number;
  updatedAtMs: number;
}

export interface UserProfile {
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
  organization: string;
  headline: string;
  location: string;
  portfolioUrl: string;
  bio: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface CandidateResume {
  ownerId: string;
  fullName: string;
  email: string;
  portfolioUrl: string;
  headline: string;
  yearsExperience?: number;
  skills: string[];
  summary: string;
  fileName: string;
  fileSizeLabel: string;
  visibility: ResumeVisibility;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ApplicationRecord {
  id?: string;
  applicantId?: string;
  employerId?: string;
  jobSource?: JobSource;
  jobId: string;
  jobTitle: string;
  companyName: string;
  appliedAt: string;
  fullName: string;
  email: string;
  portfolioUrl: string;
  note: string;
  status: ApplicationStatus;
  skills?: string[];
  yearsExperience?: number;
  expectedSalary?: number;
  expectedCurrency?: CurrencyCode;
  resumeSummary?: string;
}

export interface AIMatchResultItem {
  jobId: string;
  fitLabel: 'Strong match' | 'Close match' | 'Growth stretch';
  rationale: string;
  alignedSkills: string[];
  interviewTip: string;
}

export interface AIMatchResponse {
  overview: string;
  matches: AIMatchResultItem[];
}

export type SalaryAlignmentStatus =
  | 'below_budget'
  | 'within_budget'
  | 'slightly_above_budget'
  | 'above_budget'
  | 'currency_mismatch'
  | 'not_specified';

export type MatchTier = 'Strong Match' | 'Good Match' | 'Partial Match' | 'Weak Match';

export type SkillAssessmentStatus = 'matched' | 'partial' | 'missing';

export interface SkillAssessment {
  skill: string;
  requirement_type: 'required' | 'preferred';
  status: SkillAssessmentStatus;
  evidence: string;
}

export interface ScoringWeights {
  skills: number;
  salary: number;
  experience: number;
}

export interface SalaryAlignment {
  status: SalaryAlignmentStatus;
  label: string;
  salary_score: number;
  variance_pct: number | null;
  currency_mismatch: boolean;
  applicant_salary: number | null;
  applicant_currency: string;
  job_salary_min: number | null;
  job_salary_max: number | null;
  job_currency: string;
  explanation: string;
}

export interface EvaluationResult {
  applicant_id: string;
  applicant_name: string;
  skills_score: number;
  salary_score: number;
  experience_score: number;
  overall_score: number;
  match_tier: MatchTier;
  weights_used: ScoringWeights;
  salary_alignment: SalaryAlignment;
  skill_assessments: SkillAssessment[];
  transferable_skills: string[];
  salary_commentary: string;
  compatibility_explanation: string;
  strengths: string[];
  risks_and_gaps: string[];
  interview_focus_areas: string[];
  evaluated_at: string;
}

export interface JobEvaluationContext {
  id: string;
  title: string;
  companyName?: string;
  department?: string;
  seniority?: string;
  summary: string;
  requiredSkills: string[];
  preferredSkills: string[];
  minExperience: number | null;
  salaryMin: number | null;
  salaryMax: number | null;
  currency: string;
}

export interface ApplicantEvaluationInput {
  id: string;
  fullName: string;
  email?: string;
  skills: string[];
  resumeSummary: string;
  yearsExperience: number | null;
  expectedSalary: number | null;
  currency: string;
}

export interface BatchEvaluateError {
  applicant_id: string;
  applicant_name: string;
  error: string;
}

export interface BatchEvaluateResponse {
  job_id: string;
  weights_used: ScoringWeights;
  results: EvaluationResult[];
  errors: BatchEvaluateError[];
}

export interface ChatHireMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

export interface ChatHireThread {
  id: string;
  title: string;
  messages: ChatHireMessage[];
  updatedAt: number;
}

export interface JobSearchSeed {
  query: string;
  location: string;
  department: 'All' | Department;
  workMode: 'All' | WorkMode;
  seniority: 'All' | Seniority;
  minSalary: number | null;
  key: number;
}

export interface VoiceFilterCriteria {
  query: string;
  location: string;
  department: 'All' | Department;
  workMode: 'All' | WorkMode;
  seniority: 'All' | Seniority;
  minSalary: number | null;
}

export interface VoiceCompanyMatch {
  companyName: string;
  companySlug: string;
  locationSummary: string;
  roleCount: number;
  jobIds: string[];
  sampleRoles: string[];
}

export interface VoiceAssistantResponse {
  filters: VoiceFilterCriteria;
  spokenReply: string;
  matchingJobIds: string[];
  matchingCompanies: VoiceCompanyMatch[];
  parserMode: 'gemini' | 'smart-filter';
  notice?: string;
}

