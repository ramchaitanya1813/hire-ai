import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import {auth, db} from './firebase';
import type {
  ApplicationRecord,
  ApplicationStatus,
  CandidateResume,
  CurrencyCode,
  Department,
  FirestoreJob,
  JobListing,
  JobSource,
  ResumeVisibility,
  Seniority,
  UserProfile,
  UserRole,
  WorkMode,
} from '../types';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function toMillis(ts: unknown): number {
  if (ts && typeof ts === 'object' && 'toMillis' in ts && typeof (ts as Timestamp).toMillis === 'function') {
    return (ts as Timestamp).toMillis();
  }
  return Date.now();
}

function formatDaysAgo(ms: number): {label: string; days: number} {
  const diffMs = Math.max(0, Date.now() - ms);
  const days = Math.floor(diffMs / 86_400_000);
  if (days === 0) return {label: 'Today', days: 0};
  if (days === 1) return {label: '1 day ago', days: 1};
  if (days < 7) return {label: `${days} days ago`, days};
  const weeks = Math.floor(days / 7);
  return {label: weeks === 1 ? '1 week ago' : `${weeks} weeks ago`, days};
}

export function mapFirestoreJobToListing(job: FirestoreJob): JobListing {
  const posted = formatDaysAgo(job.createdAtMs);
  return {
    id: job.id,
    title: job.title,
    companySlug: '',
    companyName: job.companyName,
    department: job.department,
    location: job.location,
    workMode: job.workMode,
    seniority: job.seniority,
    salaryMin: job.salaryMin,
    salaryMax: job.salaryMax,
    currency: job.currency ?? 'INR',
    equity: job.equity || 'Not specified',
    postedLabel: posted.label,
    postedDaysAgo: posted.days,
    summary: job.summary,
    responsibilities: [
      'Collaborate directly with the hiring team on core product and operational goals.',
      'Own deliverables end-to-end with clear written milestones and transparent feedback.',
    ],
    requirements: job.skills.length
      ? [`Hands-on experience with ${job.skills.join(', ')}.`]
      : ['Relevant background aligned with the role scope.'],
    skills: job.skills,
    preferredSkills: job.preferredSkills ?? [],
    minExperience: job.minExperience,
    source: 'firestore',
    employerId: job.employerId,
    status: job.status,
  };
}

export function getFriendlyFirestoreMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('permission-denied') || raw.includes('Missing or insufficient permissions')) {
    return 'Permission denied by Firestore rules. Please publish the latest firestore.rules in your Firebase Console (project hireai-74d73) and make sure your account role matches this action.';
  }
  if (raw.includes('not-found')) {
    return 'This record could not be found in Firestore. Please refresh and try again.';
  }
  if (raw.includes('offline') || raw.includes('unavailable')) {
    return 'Unable to reach Firestore right now. Please check your connection and try again.';
  }
  return 'Could not save changes to Firestore. Please try again.';
}

/* -------------------------------------------------------------------------- */
/* User Profile (`users/{uid}`)                                               */
/* -------------------------------------------------------------------------- */

export interface SaveProfileInput {
  fullName: string;
  email: string;
  role: UserRole;
  organization: string;
  headline: string;
  location: string;
  portfolioUrl: string;
  bio: string;
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void,
  onError: (err: unknown) => void,
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      onData({
        uid: String(d.uid ?? uid),
        email: String(d.email ?? ''),
        fullName: String(d.fullName ?? ''),
        role: d.role === 'employer' ? 'employer' : 'seeker',
        organization: String(d.organization ?? ''),
        headline: String(d.headline ?? ''),
        location: String(d.location ?? ''),
        portfolioUrl: String(d.portfolioUrl ?? ''),
        bio: String(d.bio ?? ''),
        createdAtMs: toMillis(d.createdAt),
        updatedAtMs: toMillis(d.updatedAt),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    },
  );
}

export function getPortalName(role: UserRole): 'iSeek' | 'iHire' {
  return role === 'employer' ? 'iHire' : 'iSeek';
}

const PENDING_ROLE_KEY_PREFIX = 'hireai_pending_role_';

export function savePendingPortalRole(uid: string, role: UserRole): void {
  try {
    localStorage.setItem(`${PENDING_ROLE_KEY_PREFIX}${uid}`, role);
  } catch {
    // Ignore storage access errors
  }
}

export function loadPendingPortalRole(uid: string): UserRole | null {
  try {
    const raw = localStorage.getItem(`${PENDING_ROLE_KEY_PREFIX}${uid}`);
    return raw === 'employer' || raw === 'seeker' ? raw : null;
  } catch {
    return null;
  }
}

export function clearPendingPortalRole(uid: string): void {
  try {
    localStorage.removeItem(`${PENDING_ROLE_KEY_PREFIX}${uid}`);
  } catch {
    // Ignore storage access errors
  }
}

export async function getUserProfileOnce(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid: String(d.uid ?? uid),
      email: String(d.email ?? ''),
      fullName: String(d.fullName ?? ''),
      role: d.role === 'employer' ? 'employer' : 'seeker',
      organization: String(d.organization ?? ''),
      headline: String(d.headline ?? ''),
      location: String(d.location ?? ''),
      portfolioUrl: String(d.portfolioUrl ?? ''),
      bio: String(d.bio ?? ''),
      createdAtMs: toMillis(d.createdAt),
      updatedAtMs: toMillis(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserProfile(
  uid: string,
  input: SaveProfileInput,
  isNew: boolean,
): Promise<void> {
  const path = `users/${uid}`;
  const payloadBase = {
    email: input.email.trim().slice(0, 160),
    fullName: input.fullName.trim().slice(0, 100),
    organization: input.organization.trim().slice(0, 100),
    headline: input.headline.trim().slice(0, 140),
    location: input.location.trim().slice(0, 100),
    portfolioUrl: input.portfolioUrl.trim().slice(0, 240),
    bio: input.bio.trim().slice(0, 600),
    updatedAt: serverTimestamp(),
  };

  try {
    if (isNew) {
      await setDoc(doc(db, 'users', uid), {
        uid,
        role: input.role,
        ...payloadBase,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'users', uid), payloadBase);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

/* -------------------------------------------------------------------------- */
/* Job Posts (`jobs/{jobId}`)                                                 */
/* -------------------------------------------------------------------------- */

export interface JobPostInput {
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
}

const VALID_CURRENCIES: CurrencyCode[] = ['INR', 'USD', 'EUR', 'GBP', 'CAD'];

function normalizeCurrencyCode(raw: unknown): CurrencyCode {
  return VALID_CURRENCIES.includes(raw as CurrencyCode) ? (raw as CurrencyCode) : 'INR';
}

function parseJobDoc(id: string, d: Record<string, unknown>): FirestoreJob {
  const validDepts: Department[] = ['Engineering', 'Design', 'AI & Data', 'Product', 'Operations'];
  const validModes: WorkMode[] = ['Remote', 'Hybrid', 'On-site'];
  const validSeniority: Seniority[] = ['Mid-level', 'Senior', 'Staff', 'Lead'];
  const dept = validDepts.includes(d.department as Department)
    ? (d.department as Department)
    : 'Engineering';
  const mode = validModes.includes(d.workMode as WorkMode) ? (d.workMode as WorkMode) : 'Remote';
  const seniority = validSeniority.includes(d.seniority as Seniority)
    ? (d.seniority as Seniority)
    : 'Senior';

  return {
    id,
    employerId: String(d.employerId ?? ''),
    companyName: String(d.companyName ?? ''),
    title: String(d.title ?? ''),
    department: dept,
    location: String(d.location ?? ''),
    workMode: mode,
    seniority,
    salaryMin: Number(d.salaryMin) || 0,
    salaryMax: Number(d.salaryMax) || 0,
    currency: normalizeCurrencyCode(d.currency),
    equity: String(d.equity ?? ''),
    summary: String(d.summary ?? ''),
    skills: Array.isArray(d.skills)
      ? d.skills.slice(0, 15).map((s) => String(s).slice(0, 40)).filter(Boolean)
      : [],
    preferredSkills: Array.isArray(d.preferredSkills)
      ? d.preferredSkills.slice(0, 15).map((s) => String(s).slice(0, 40)).filter(Boolean)
      : [],
    minExperience:
      typeof d.minExperience === 'number' && Number.isFinite(d.minExperience)
        ? d.minExperience
        : undefined,
    status: d.status === 'closed' ? 'closed' : 'open',
    createdAtMs: toMillis(d.createdAt),
    updatedAtMs: toMillis(d.updatedAt),
  };
}

export function subscribeOpenJobs(
  onData: (jobs: FirestoreJob[]) => void,
  onError: (err: unknown) => void,
): Unsubscribe {
  const path = 'jobs';
  const q = query(collection(db, path), where('status', '==', 'open'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((docSnap) => parseJobDoc(docSnap.id, docSnap.data()))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    },
  );
}

export function subscribeEmployerJobs(
  employerId: string,
  onData: (jobs: FirestoreJob[]) => void,
  onError: (err: unknown) => void,
): Unsubscribe {
  const path = 'jobs';
  const q = query(
    collection(db, path),
    where('employerId', '==', employerId),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((docSnap) => parseJobDoc(docSnap.id, docSnap.data()))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    },
  );
}

export async function createEmployerJob(
  employerId: string,
  input: JobPostInput,
): Promise<string> {
  const path = 'jobs';
  const sanitizedSkills = input.skills
    .map((s) => s.trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 15);
  const sanitizedPreferred = (input.preferredSkills ?? [])
    .map((s) => s.trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 15);

  const salaryMin = Math.max(0, Math.min(100000000, Math.round(input.salaryMin)));
  const salaryMax = Math.max(salaryMin, Math.min(100000000, Math.round(input.salaryMax)));

  const payload: Record<string, unknown> = {
    employerId,
    companyName: input.companyName.trim().slice(0, 100),
    title: input.title.trim().slice(0, 120),
    department: input.department,
    location: input.location.trim().slice(0, 100),
    workMode: input.workMode,
    seniority: input.seniority,
    salaryMin,
    salaryMax,
    currency: normalizeCurrencyCode(input.currency),
    equity: input.equity.trim().slice(0, 60),
    summary: input.summary.trim().slice(0, 1200),
    skills: sanitizedSkills,
    preferredSkills: sanitizedPreferred,
    status: input.status,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (typeof input.minExperience === 'number' && Number.isFinite(input.minExperience)) {
    payload.minExperience = Math.max(0, Math.min(40, Math.round(input.minExperience * 2) / 2));
  }

  try {
    const ref = await addDoc(collection(db, path), payload);
    return ref.id;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (
      (msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) &&
      payload.currency === 'INR'
    ) {
      const legacyPayload = {...payload};
      delete legacyPayload.currency;
      try {
        const ref = await addDoc(collection(db, path), legacyPayload);
        return ref.id;
      } catch (retryError) {
        handleFirestoreError(retryError, OperationType.CREATE, path);
      }
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateEmployerJob(
  jobId: string,
  input: JobPostInput,
): Promise<void> {
  const path = `jobs/${jobId}`;
  const sanitizedSkills = input.skills
    .map((s) => s.trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 15);
  const sanitizedPreferred = (input.preferredSkills ?? [])
    .map((s) => s.trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 15);

  const salaryMin = Math.max(0, Math.min(100000000, Math.round(input.salaryMin)));
  const salaryMax = Math.max(salaryMin, Math.min(100000000, Math.round(input.salaryMax)));

  const payload: Record<string, unknown> = {
    companyName: input.companyName.trim().slice(0, 100),
    title: input.title.trim().slice(0, 120),
    department: input.department,
    location: input.location.trim().slice(0, 100),
    workMode: input.workMode,
    seniority: input.seniority,
    salaryMin,
    salaryMax,
    currency: normalizeCurrencyCode(input.currency),
    equity: input.equity.trim().slice(0, 60),
    summary: input.summary.trim().slice(0, 1200),
    skills: sanitizedSkills,
    preferredSkills: sanitizedPreferred,
    status: input.status,
    updatedAt: serverTimestamp(),
  };

  if (typeof input.minExperience === 'number' && Number.isFinite(input.minExperience)) {
    payload.minExperience = Math.max(0, Math.min(40, Math.round(input.minExperience * 2) / 2));
  }

  try {
    await updateDoc(doc(db, 'jobs', jobId), payload);
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (
      (msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) &&
      payload.currency === 'INR'
    ) {
      const legacyPayload = {...payload};
      delete legacyPayload.currency;
      try {
        await updateDoc(doc(db, 'jobs', jobId), legacyPayload);
        return;
      } catch (retryError) {
        handleFirestoreError(retryError, OperationType.UPDATE, path);
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteEmployerJob(jobId: string): Promise<void> {
  const path = `jobs/${jobId}`;
  try {
    await deleteDoc(doc(db, 'jobs', jobId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* -------------------------------------------------------------------------- */
/* Job Applications (`applications/{applicantId}_{jobId}`)                    */
/* -------------------------------------------------------------------------- */

function parseApplicationDoc(id: string, d: Record<string, unknown>): ApplicationRecord {
  const validStatuses: ApplicationStatus[] = ['Submitted', 'In review', 'Shortlisted', 'Declined'];
  const status = validStatuses.includes(d.status as ApplicationStatus)
    ? (d.status as ApplicationStatus)
    : 'Submitted';
  const createdMs = toMillis(d.createdAt);

  return {
    id,
    applicantId: String(d.applicantId ?? ''),
    employerId: String(d.employerId ?? 'catalog'),
    jobSource: d.jobSource === 'firestore' ? 'firestore' : 'catalog',
    jobId: String(d.jobId ?? ''),
    jobTitle: String(d.jobTitle ?? ''),
    companyName: String(d.companyName ?? ''),
    appliedAt: new Date(createdMs).toISOString(),
    fullName: String(d.fullName ?? ''),
    email: String(d.email ?? ''),
    portfolioUrl: String(d.portfolioUrl ?? ''),
    note: String(d.note ?? ''),
    status,
    skills: Array.isArray(d.skills)
      ? d.skills.slice(0, 15).map((s) => String(s).slice(0, 40)).filter(Boolean)
      : undefined,
    yearsExperience:
      typeof d.yearsExperience === 'number' && Number.isFinite(d.yearsExperience)
        ? d.yearsExperience
        : undefined,
    expectedSalary:
      typeof d.expectedSalary === 'number' && Number.isFinite(d.expectedSalary)
        ? d.expectedSalary
        : undefined,
    expectedCurrency: d.expectedCurrency ? normalizeCurrencyCode(d.expectedCurrency) : undefined,
    resumeSummary: typeof d.resumeSummary === 'string' ? d.resumeSummary : undefined,
  };
}

export function subscribeSeekerApplications(
  applicantId: string,
  onData: (apps: ApplicationRecord[]) => void,
  onError: (err: unknown) => void,
): Unsubscribe {
  const path = 'applications';
  const q = query(
    collection(db, path),
    where('applicantId', '==', applicantId),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((docSnap) => parseApplicationDoc(docSnap.id, docSnap.data()))
        .sort((a, b) => Date.parse(b.appliedAt) - Date.parse(a.appliedAt));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    },
  );
}

export function subscribeEmployerApplications(
  employerId: string,
  onData: (apps: ApplicationRecord[]) => void,
  onError: (err: unknown) => void,
): Unsubscribe {
  const path = 'applications';
  const q = query(
    collection(db, path),
    where('employerId', '==', employerId),
    where('jobSource', '==', 'firestore'),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((docSnap) => parseApplicationDoc(docSnap.id, docSnap.data()))
        .sort((a, b) => Date.parse(b.appliedAt) - Date.parse(a.appliedAt));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    },
  );
}

export interface SubmitApplicationInput {
  applicantId: string;
  employerId: string;
  jobSource: JobSource;
  jobId: string;
  jobTitle: string;
  companyName: string;
  fullName: string;
  email: string;
  portfolioUrl: string;
  note: string;
  skills?: string[];
  yearsExperience?: number;
  expectedSalary?: number;
  expectedCurrency?: CurrencyCode;
  resumeSummary?: string;
}

export async function submitOrUpdateApplication(
  input: SubmitApplicationInput,
  isUpdate: boolean,
): Promise<void> {
  const docId = `${input.applicantId}_${input.jobId}`;
  const path = `applications/${docId}`;

  const optionalFields: Record<string, unknown> = {};
  if (Array.isArray(input.skills) && input.skills.length > 0) {
    optionalFields.skills = input.skills
      .map((s) => s.trim().slice(0, 40))
      .filter(Boolean)
      .slice(0, 15);
  }
  if (typeof input.yearsExperience === 'number' && Number.isFinite(input.yearsExperience)) {
    optionalFields.yearsExperience = Math.max(0, Math.min(60, Math.round(input.yearsExperience * 2) / 2));
  }
  if (typeof input.expectedSalary === 'number' && Number.isFinite(input.expectedSalary) && input.expectedSalary > 0) {
    optionalFields.expectedSalary = Math.max(0, Math.min(100000000, Math.round(input.expectedSalary)));
    optionalFields.expectedCurrency = normalizeCurrencyCode(input.expectedCurrency);
  }
  if (typeof input.resumeSummary === 'string' && input.resumeSummary.trim().length > 0) {
    optionalFields.resumeSummary = input.resumeSummary.trim().slice(0, 2000);
  }

  const writeUpdate = (extra: Record<string, unknown>) =>
    updateDoc(doc(db, 'applications', docId), {
      fullName: input.fullName.trim().slice(0, 100),
      email: input.email.trim().slice(0, 160),
      portfolioUrl: input.portfolioUrl.trim().slice(0, 240),
      note: input.note.trim().slice(0, 1500),
      ...extra,
      updatedAt: serverTimestamp(),
    });

  const writeCreate = (extra: Record<string, unknown>) =>
    setDoc(doc(db, 'applications', docId), {
      applicantId: input.applicantId,
      employerId: input.employerId || 'catalog',
      jobSource: input.jobSource,
      jobId: input.jobId,
      jobTitle: input.jobTitle.trim().slice(0, 120),
      companyName: input.companyName.trim().slice(0, 100),
      fullName: input.fullName.trim().slice(0, 100),
      email: input.email.trim().slice(0, 160),
      portfolioUrl: input.portfolioUrl.trim().slice(0, 240),
      note: input.note.trim().slice(0, 1500),
      ...extra,
      status: 'Submitted',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

  try {
    if (isUpdate) {
      try {
        await writeUpdate(optionalFields);
      } catch (updateErr) {
        const updateMsg = updateErr instanceof Error ? updateErr.message : String(updateErr);
        if (updateMsg.includes('not-found')) {
          await writeCreate(optionalFields);
        } else {
          throw updateErr;
        }
      }
    } else {
      await writeCreate(optionalFields);
    }
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    const isPermDenied =
      msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions');

    if (isPermDenied && (optionalFields.expectedCurrency === 'INR' || 'resumeSummary' in optionalFields)) {
      const legacyFields: Record<string, unknown> = {...optionalFields};
      if (legacyFields.expectedCurrency === 'INR') {
        delete legacyFields.expectedCurrency;
      }
      try {
        if (isUpdate) {
          await writeUpdate(legacyFields);
        } else {
          await writeCreate(legacyFields);
        }
        return;
      } catch {
        // Also retry without resumeSummary if an older ruleset on Firebase Console doesn't whitelist it yet
        if ('resumeSummary' in legacyFields) {
          delete legacyFields.resumeSummary;
          try {
            if (isUpdate) {
              await writeUpdate(legacyFields);
            } else {
              await writeCreate(legacyFields);
            }
            return;
          } catch (retryErr) {
            handleFirestoreError(retryErr, isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
          }
        }
      }
    }
    handleFirestoreError(error, isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function updateApplicationStatus(
  applicationId: string,
  status: ApplicationStatus,
): Promise<void> {
  const path = `applications/${applicationId}`;
  try {
    await updateDoc(doc(db, 'applications', applicationId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function withdrawApplication(applicationId: string): Promise<void> {
  const path = `applications/${applicationId}`;
  try {
    await deleteDoc(doc(db, 'applications', applicationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* -------------------------------------------------------------------------- */
/* Candidate Resumes (`resumes/{uid}`) — iSeek owners & verified iHire teams  */
/* -------------------------------------------------------------------------- */

export interface SaveCandidateResumeInput {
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
}

function parseResumeDoc(id: string, d: Record<string, unknown>): CandidateResume {
  return {
    ownerId: String(d.ownerId ?? id),
    fullName: String(d.fullName ?? 'Candidate'),
    email: String(d.email ?? ''),
    portfolioUrl: String(d.portfolioUrl ?? ''),
    headline: String(d.headline ?? ''),
    yearsExperience:
      typeof d.yearsExperience === 'number' && Number.isFinite(d.yearsExperience)
        ? d.yearsExperience
        : undefined,
    skills: Array.isArray(d.skills)
      ? d.skills.slice(0, 15).map((s) => String(s).slice(0, 40)).filter(Boolean)
      : [],
    summary: String(d.summary ?? ''),
    fileName: String(d.fileName ?? ''),
    fileSizeLabel: String(d.fileSizeLabel ?? ''),
    visibility: d.visibility === 'private' ? 'private' : 'employers',
    createdAtMs: toMillis(d.createdAt),
    updatedAtMs: toMillis(d.updatedAt),
  };
}

export function subscribeMyResume(
  uid: string,
  onData: (resume: CandidateResume | null) => void,
  onError: (err: unknown) => void,
): Unsubscribe {
  const path = `resumes/${uid}`;
  return onSnapshot(
    doc(db, 'resumes', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(parseResumeDoc(snap.id, snap.data()));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    },
  );
}

export function subscribeSharedResumes(
  onData: (resumes: CandidateResume[]) => void,
  onError: (err: unknown) => void,
): Unsubscribe {
  const path = 'resumes';
  const q = query(
    collection(db, path),
    where('visibility', '==', 'employers'),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((docSnap) => parseResumeDoc(docSnap.id, docSnap.data()))
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    },
  );
}

export async function saveCandidateResume(
  uid: string,
  input: SaveCandidateResumeInput,
  isNew: boolean,
): Promise<void> {
  const path = `resumes/${uid}`;
  const sanitizedSkills = input.skills
    .map((s) => s.trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 15);

  const safeName = (input.fullName.trim() || 'Candidate').slice(0, 100);
  const payloadBase: Record<string, unknown> = {
    fullName: safeName,
    email: input.email.trim().slice(0, 160),
    portfolioUrl: input.portfolioUrl.trim().slice(0, 240),
    headline: input.headline.trim().slice(0, 140),
    skills: sanitizedSkills,
    summary: input.summary.trim().slice(0, 2000),
    fileName: input.fileName.trim().slice(0, 160),
    fileSizeLabel: input.fileSizeLabel.trim().slice(0, 32),
    visibility: input.visibility === 'private' ? 'private' : 'employers',
    updatedAt: serverTimestamp(),
  };

  if (typeof input.yearsExperience === 'number' && Number.isFinite(input.yearsExperience)) {
    payloadBase.yearsExperience = Math.max(0, Math.min(60, Math.round(input.yearsExperience * 2) / 2));
  }

  try {
    if (isNew) {
      await setDoc(doc(db, 'resumes', uid), {
        ownerId: uid,
        ...payloadBase,
        createdAt: serverTimestamp(),
      });
    } else {
      try {
        await updateDoc(doc(db, 'resumes', uid), payloadBase);
      } catch (updateErr) {
        const updateMsg = updateErr instanceof Error ? updateErr.message : String(updateErr);
        if (updateMsg.includes('not-found')) {
          await setDoc(doc(db, 'resumes', uid), {
            ownerId: uid,
            ...payloadBase,
            createdAt: serverTimestamp(),
          });
        } else {
          throw updateErr;
        }
      }
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function updateResumeVisibility(
  uid: string,
  visibility: ResumeVisibility,
): Promise<void> {
  const path = `resumes/${uid}`;
  try {
    await updateDoc(doc(db, 'resumes', uid), {
      visibility,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCandidateResume(uid: string): Promise<void> {
  const path = `resumes/${uid}`;
  try {
    await deleteDoc(doc(db, 'resumes', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
