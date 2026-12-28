import {useEffect, useState, type FormEvent} from 'react';
import {
  CheckCircle2,
  ArrowRight,
  LogOut,
  Plus,
  Pencil,
  Trash2,
  Loader2,
  X,
  Sparkles,
  FileText,
  Lock,
  Users,
  ExternalLink,
} from 'lucide-react';
import type {User} from 'firebase/auth';
import {formatSalaryRange} from '../data/catalog';
import {ApplicantEvaluator} from '../components/ApplicantEvaluator';
import {
  ResumeUploadCard,
  loadSavedResume,
  type SavedResumeData,
} from '../components/ResumeUploadCard';
import {
  clearPendingPortalRole,
  createEmployerJob,
  deleteCandidateResume,
  deleteEmployerJob,
  getFriendlyFirestoreMessage,
  saveCandidateResume,
  saveUserProfile,
  updateApplicationStatus,
  updateEmployerJob,
  updateResumeVisibility,
  withdrawApplication,
  type JobPostInput,
} from '../lib/firestore';
import type {
  ApplicationRecord,
  ApplicationStatus,
  CandidateResume,
  CurrencyCode,
  Department,
  EvaluationResult,
  FirestoreJob,
  JobListing,
  ResumeVisibility,
  RouteView,
  Seniority,
  UserProfile,
  UserRole,
  WorkMode,
} from '../types';

interface DashboardPageProps {
  user: User;
  userProfile: UserProfile | null;
  profileLoading: boolean;
  initialRole?: UserRole;
  allJobs: JobListing[];
  employerJobs: FirestoreJob[];
  seekerApplications: ApplicationRecord[];
  employerApplications: ApplicationRecord[];
  myResume: CandidateResume | null;
  sharedResumes: CandidateResume[];
  savedJobIds: Set<string>;
  syncError: string;
  resumeSyncError?: string;
  onLogout: () => Promise<void>;
  onNavigate: (view: RouteView) => void;
  onOpenDetail: (job: JobListing) => void;
  onApply: (job: JobListing) => void;
}

function formatJobSalaryBand(min: number, max: number, currency: CurrencyCode = 'INR'): string {
  try {
    const fmt = new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    });
    return `${fmt.format(min)} – ${fmt.format(max)}`;
  } catch {
    const locale = currency === 'INR' ? 'en-IN' : 'en-US';
    return `${currency} ${min.toLocaleString(locale)} – ${max.toLocaleString(locale)}`;
  }
}

const EMPTY_JOB_FORM: {
  companyName: string;
  title: string;
  department: Department;
  location: string;
  workMode: WorkMode;
  seniority: Seniority;
  salaryMin: string;
  salaryMax: string;
  currency: CurrencyCode;
  equity: string;
  summary: string;
  skillsText: string;
  preferredSkillsText: string;
  minExperience: string;
  status: 'open' | 'closed';
} = {
  companyName: '',
  title: '',
  department: 'Engineering',
  location: '',
  workMode: 'Remote',
  seniority: 'Senior',
  salaryMin: '1800000',
  salaryMax: '2800000',
  currency: 'INR',
  equity: '',
  summary: '',
  skillsText: '',
  preferredSkillsText: '',
  minExperience: '',
  status: 'open',
};

const APP_STATUS_STYLES: Record<ApplicationStatus, string> = {
  Submitted: 'bg-[#e9eef7] text-[#2f3b56]',
  'In review': 'bg-[#f7f1e1] text-[#5c4b23]',
  Shortlisted: 'bg-[#e6f0ec] text-[#27443c]',
  Declined: 'bg-[#f6e9e6] text-[#6e2f27]',
};

export function DashboardPage({
  user,
  userProfile,
  profileLoading,
  initialRole = 'seeker',
  allJobs,
  employerJobs,
  seekerApplications,
  employerApplications,
  myResume,
  sharedResumes,
  savedJobIds,
  syncError,
  resumeSyncError = '',
  onLogout,
  onNavigate,
  onOpenDetail,
  onApply,
}: DashboardPageProps) {
  const [signingOut, setSigningOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');

  // Profile form state
  const [editingProfile, setEditingProfile] = useState(false);
  const [role, setRole] = useState<UserRole>(userProfile?.role ?? initialRole);
  const [fullName, setFullName] = useState(
    userProfile?.fullName ?? user.displayName ?? '',
  );
  const [organization, setOrganization] = useState(userProfile?.organization ?? '');
  const [headline, setHeadline] = useState(userProfile?.headline ?? '');
  const [location, setLocation] = useState(userProfile?.location ?? '');
  const [portfolioUrl, setPortfolioUrl] = useState(userProfile?.portfolioUrl ?? '');
  const [bio, setBio] = useState(userProfile?.bio ?? '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState('');
  const [profileError, setProfileError] = useState('');
  const [savedResume, setSavedResume] = useState<SavedResumeData | null>(() =>
    loadSavedResume(user.uid),
  );
  const [resumeSaving, setResumeSaving] = useState(false);
  const [resumeVisibility, setResumeVisibility] = useState<ResumeVisibility>('employers');
  const [resumeNotice, setResumeNotice] = useState('');
  const [resumeError, setResumeError] = useState('');
  const [viewingResume, setViewingResume] = useState<{
    fullName: string;
    email: string;
    headline: string;
    yearsExperience?: number;
    skills: string[];
    summary: string;
    portfolioUrl: string;
    fileName?: string;
    fileSizeLabel?: string;
    sourceLabel: string;
  } | null>(null);

  useEffect(() => {
    setSavedResume(loadSavedResume(user.uid));
  }, [user.uid]);

  useEffect(() => {
    if (!userProfile) {
      setRole(initialRole);
    }
  }, [initialRole, userProfile]);

  useEffect(() => {
    if (myResume) {
      setResumeVisibility(myResume.visibility);
      setSavedResume({
        fileName: myResume.fileName || 'resume.pdf',
        fileSizeLabel: myResume.fileSizeLabel || 'Synced',
        fullName: myResume.fullName,
        email: myResume.email,
        portfolioUrl: myResume.portfolioUrl,
        headline: myResume.headline,
        yearsExperience: myResume.yearsExperience ?? null,
        skills: myResume.skills,
        summary: myResume.summary,
        uploadedAt: myResume.updatedAtMs,
      });
    }
  }, [myResume]);

  const syncResumeToFirestore = async (
    data: SavedResumeData,
    visibility: ResumeVisibility,
  ) => {
    setResumeSaving(true);
    setResumeError('');
    setResumeNotice('');
    try {
      await saveCandidateResume(
        user.uid,
        {
          fullName:
            data.fullName.trim() ||
            userProfile?.fullName ||
            user.displayName ||
            user.email?.split('@')[0] ||
            'Candidate',
          email: data.email.trim() || userProfile?.email || user.email || '',
          portfolioUrl: data.portfolioUrl.trim() || userProfile?.portfolioUrl || '',
          headline: data.headline.trim() || userProfile?.headline || '',
          yearsExperience: data.yearsExperience ?? undefined,
          skills: data.skills,
          summary: data.summary,
          fileName: data.fileName,
          fileSizeLabel: data.fileSizeLabel,
          visibility,
        },
        !myResume,
      );
      setResumeNotice(
        visibility === 'employers'
          ? 'Saved to your iSeek account and visible to iHire hiring teams.'
          : 'Saved privately to your iSeek account. Only you and jobs you apply to can view it.',
      );
    } catch (err) {
      setResumeError(getFriendlyFirestoreMessage(err));
    } finally {
      setResumeSaving(false);
    }
  };

  const handleDashboardResumeParsed = (data: SavedResumeData) => {
    setSavedResume(data);
    if (data.fullName) setFullName((prev) => prev.trim() || data.fullName);
    if (data.headline) setHeadline((prev) => prev.trim() || data.headline);
    if (data.portfolioUrl) setPortfolioUrl((prev) => prev.trim() || data.portfolioUrl);
    if (data.summary) setBio((prev) => prev.trim() || data.summary.slice(0, 600));
    void syncResumeToFirestore(data, resumeVisibility);
  };

  const handleDashboardResumeClear = async () => {
    setSavedResume(null);
    setResumeError('');
    setResumeNotice('');
    if (!myResume) return;
    setResumeSaving(true);
    try {
      await deleteCandidateResume(user.uid);
      setResumeNotice('Resume removed from your iSeek account.');
    } catch (err) {
      setResumeError(getFriendlyFirestoreMessage(err));
    } finally {
      setResumeSaving(false);
    }
  };

  const handleToggleResumeVisibility = async (nextVisibility: ResumeVisibility) => {
    if (nextVisibility === resumeVisibility) return;
    setResumeVisibility(nextVisibility);
    setResumeError('');
    setResumeNotice('');

    if (myResume) {
      setResumeSaving(true);
      try {
        await updateResumeVisibility(user.uid, nextVisibility);
        setResumeNotice(
          nextVisibility === 'employers'
            ? 'Your resume is now visible to verified iHire hiring teams.'
            : 'Your resume is now private (only you and jobs you apply to can view it).',
        );
      } catch (err) {
        setResumeVisibility(myResume.visibility);
        setResumeError(getFriendlyFirestoreMessage(err));
      } finally {
        setResumeSaving(false);
      }
      return;
    }

    if (savedResume) {
      await syncResumeToFirestore(savedResume, nextVisibility);
    }
  };

  // Job composer state (employers only)
  const [jobFormOpen, setJobFormOpen] = useState(false);
  const [editingJobId, setEditingJobId] = useState<string | null>(null);
  const [jobForm, setJobForm] = useState(EMPTY_JOB_FORM);
  const [jobSaving, setJobSaving] = useState(false);
  const [jobError, setJobError] = useState('');

  // Applicant evaluation & ranking state (employers only)
  const [selectedEvalJobId, setSelectedEvalJobId] = useState<string | null>(null);
  const [evalDismissed, setEvalDismissed] = useState(false);
  const [evaluationsByJob, setEvaluationsByJob] = useState<
    Record<string, Record<string, EvaluationResult>>
  >({});

  // Action feedback
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (userProfile) {
      setRole(userProfile.role);
      setFullName(userProfile.fullName);
      setOrganization(userProfile.organization);
      setHeadline(userProfile.headline);
      setLocation(userProfile.location);
      setPortfolioUrl(userProfile.portfolioUrl);
      setBio(userProfile.bio);
    }
  }, [userProfile]);

  useEffect(() => {
    if (userProfile?.role !== 'employer' || evalDismissed) return;
    if (selectedEvalJobId && employerJobs.some((j) => j.id === selectedEvalJobId)) return;
    if (employerJobs.length === 0) return;
    const jobWithApps = employerJobs.find((j) =>
      employerApplications.some((a) => a.jobId === j.id),
    );
    setSelectedEvalJobId((jobWithApps ?? employerJobs[0]).id);
  }, [userProfile?.role, employerJobs, employerApplications, selectedEvalJobId, evalDismissed]);

  const savedJobs = allJobs.filter((j) => savedJobIds.has(j.id));
  const isEmployer = userProfile?.role === 'employer';

  const handleLogoutClick = async () => {
    setSigningOut(true);
    setLogoutError('');
    try {
      await onLogout();
    } catch {
      setLogoutError('Unable to sign out right now. Please try again.');
      setSigningOut(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setProfileMessage('');
    setProfileError('');

    if (fullName.trim().length < 2) {
      setProfileError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (role === 'employer' && organization.trim().length < 2) {
      setProfileError('Please enter your company or studio name.');
      return;
    }

    setProfileSaving(true);
    try {
      await saveUserProfile(
        user.uid,
        {
          fullName,
          email: user.email ?? '',
          role: userProfile?.role ?? role,
          organization,
          headline,
          location,
          portfolioUrl,
          bio,
        },
        !userProfile,
      );
      clearPendingPortalRole(user.uid);
      setEditingProfile(false);
      setProfileMessage('Profile saved to your account.');
    } catch (err) {
      setProfileError(getFriendlyFirestoreMessage(err));
    } finally {
      setProfileSaving(false);
    }
  };

  const openNewJobForm = () => {
    setEditingJobId(null);
    setJobForm({
      ...EMPTY_JOB_FORM,
      companyName: userProfile?.organization ?? '',
      location: userProfile?.location ?? '',
    });
    setJobError('');
    setJobFormOpen(true);
  };

  const openEditJobForm = (job: FirestoreJob) => {
    setEditingJobId(job.id);
    setJobForm({
      companyName: job.companyName,
      title: job.title,
      department: job.department,
      location: job.location,
      workMode: job.workMode,
      seniority: job.seniority,
      salaryMin: String(job.salaryMin),
      salaryMax: String(job.salaryMax),
      currency: job.currency ?? 'INR',
      equity: job.equity,
      summary: job.summary,
      skillsText: job.skills.join(', '),
      preferredSkillsText: (job.preferredSkills ?? []).join(', '),
      minExperience: typeof job.minExperience === 'number' ? String(job.minExperience) : '',
      status: job.status,
    });
    setJobError('');
    setJobFormOpen(true);
  };

  const handleSaveJob = async (e: FormEvent) => {
    e.preventDefault();
    setJobError('');

    const title = jobForm.title.trim();
    const companyName = jobForm.companyName.trim();
    const loc = jobForm.location.trim();
    const summary = jobForm.summary.trim();
    const salaryMin = Number(jobForm.salaryMin);
    const salaryMax = Number(jobForm.salaryMax);

    if (companyName.length < 2) {
      setJobError('Please enter a company name.');
      return;
    }
    if (title.length < 2) {
      setJobError('Please enter a role title.');
      return;
    }
    if (loc.length < 2) {
      setJobError('Please enter a location.');
      return;
    }
    if (!Number.isFinite(salaryMin) || !Number.isFinite(salaryMax) || salaryMin < 0 || salaryMax < salaryMin) {
      setJobError('Please enter a valid salary range.');
      return;
    }
    if (summary.length < 10) {
      setJobError('Please write a brief role summary (at least 10 characters).');
      return;
    }

    const parsedMinExp =
      jobForm.minExperience.trim() !== '' && Number.isFinite(Number(jobForm.minExperience))
        ? Math.max(0, Math.min(40, Number(jobForm.minExperience)))
        : undefined;

    const input: JobPostInput = {
      companyName,
      title,
      department: jobForm.department,
      location: loc,
      workMode: jobForm.workMode,
      seniority: jobForm.seniority,
      salaryMin,
      salaryMax,
      currency: jobForm.currency,
      equity: jobForm.equity.trim(),
      summary,
      skills: jobForm.skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 15),
      preferredSkills: jobForm.preferredSkillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 15),
      minExperience: parsedMinExp,
      status: jobForm.status,
    };

    setJobSaving(true);
    try {
      if (editingJobId) {
        await updateEmployerJob(editingJobId, input);
      } else {
        await createEmployerJob(user.uid, input);
      }
      setJobFormOpen(false);
      setEditingJobId(null);
    } catch (err) {
      setJobError(getFriendlyFirestoreMessage(err));
    } finally {
      setJobSaving(false);
    }
  };

  const handleToggleJobStatus = async (job: FirestoreJob) => {
    setActionError('');
    setBusyId(job.id);
    try {
      await updateEmployerJob(job.id, {
        companyName: job.companyName,
        title: job.title,
        department: job.department,
        location: job.location,
        workMode: job.workMode,
        seniority: job.seniority,
        salaryMin: job.salaryMin,
        salaryMax: job.salaryMax,
        currency: job.currency ?? 'INR',
        equity: job.equity,
        summary: job.summary,
        skills: job.skills,
        preferredSkills: job.preferredSkills ?? [],
        minExperience: job.minExperience,
        status: job.status === 'open' ? 'closed' : 'open',
      });
    } catch (err) {
      setActionError(getFriendlyFirestoreMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteJob = async (jobId: string) => {
    setActionError('');
    setBusyId(jobId);
    try {
      await deleteEmployerJob(jobId);
      if (editingJobId === jobId) {
        setJobFormOpen(false);
        setEditingJobId(null);
      }
      if (selectedEvalJobId === jobId) {
        setSelectedEvalJobId(null);
      }
    } catch (err) {
      setActionError(getFriendlyFirestoreMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleStatusChange = async (applicationId: string, nextStatus: ApplicationStatus) => {
    setActionError('');
    setBusyId(applicationId);
    try {
      await updateApplicationStatus(applicationId, nextStatus);
    } catch (err) {
      setActionError(getFriendlyFirestoreMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleWithdraw = async (applicationId: string) => {
    setActionError('');
    setBusyId(applicationId);
    try {
      await withdrawApplication(applicationId);
    } catch (err) {
      setActionError(getFriendlyFirestoreMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const showProfileForm = !profileLoading && (!userProfile || editingProfile);

  return (
    <div className="mx-auto max-w-5xl px-6 py-12 lg:py-16 animate-fade-in">
      {/* Welcome Banner */}
      <div className="flex flex-col justify-between gap-6 rounded-[2rem] bg-[#e6f0ec] p-8 sm:p-10 md:flex-row md:items-center">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-[#27443c]">
            <CheckCircle2 className="h-4 w-4" />
            <span>
              {userProfile
                ? userProfile.role === 'employer'
                  ? 'iHire Account · Hiring'
                  : 'iSeek Account · Job Seeker'
                : role === 'employer'
                  ? 'iHire Setup'
                  : 'iSeek Setup'}
            </span>
          </div>
          <h1 className="mt-2 font-display text-3xl font-medium text-[#1f2024] sm:text-4xl">
            {userProfile?.fullName
              ? `Welcome back, ${userProfile.fullName.split(' ')[0]}`
              : 'Welcome to your dashboard'}
          </h1>
          <p className="mt-2 text-sm text-[#3e4f49]">
            {user.email ?? 'Authenticated account'}
            {userProfile?.organization ? ` · ${userProfile.organization}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('jobs')}
            className="h-10 rounded-full border border-[#b9ccc4] bg-white px-5 text-sm font-medium text-[#1f2024] transition-colors hover:bg-[#f4f1ec] whitespace-nowrap"
          >
            Find Jobs
          </button>
          <button
            type="button"
            onClick={handleLogoutClick}
            disabled={signingOut}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-[#2f3b56] px-5 text-sm font-medium text-[#fbf9f7] transition-colors hover:bg-[#222b40] disabled:opacity-60 whitespace-nowrap"
          >
            <LogOut className="h-4 w-4" />
            {signingOut ? 'Logging out...' : 'Log Out'}
          </button>
        </div>
      </div>

      {(logoutError || syncError || actionError) && (
        <p
          className="mt-4 rounded-xl bg-[#f6e9e6] px-4 py-3 text-xs font-medium text-[#6e2f27]"
          role="alert"
        >
          {logoutError || actionError || syncError}
        </p>
      )}

      {/* User Profile Section */}
      <section className="mt-8 rounded-3xl border border-[#e6e2dc] bg-white p-6 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-medium text-[#1f2024]">
              Profile
            </h2>
            {!userProfile && !profileLoading && (
              <p className="mt-1 text-sm text-[#5a5e68]">
                Choose whether you are hiring talent or looking for a role to set up your
                dashboard.
              </p>
            )}
          </div>
          {userProfile && !editingProfile && (
            <button
              type="button"
              onClick={() => {
                setProfileMessage('');
                setProfileError('');
                setEditingProfile(true);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#e6e2dc] px-4 text-xs font-medium text-[#1f2024] transition-colors hover:bg-[#f4f1ec]"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit Profile
            </button>
          )}
        </div>

        {profileLoading ? (
          <p className="mt-4 text-sm text-[#5a5e68]">Loading your profile...</p>
        ) : showProfileForm ? (
          <form onSubmit={handleSaveProfile} className="mt-5 space-y-4" noValidate>
            {!userProfile ? (
              <div>
                <span className="block text-xs font-medium text-[#1f2024]">Account portal</span>
                <div className="mt-2 inline-flex rounded-xl bg-[#f1ede7] p-1">
                  <button
                    type="button"
                    onClick={() => setRole('seeker')}
                    className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                      role === 'seeker'
                        ? 'bg-white text-[#1f2024] shadow-sm'
                        : 'text-[#5a5e68] hover:text-[#1f2024]'
                    }`}
                  >
                    iSeek — Job Seeker
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole('employer')}
                    className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                      role === 'employer'
                        ? 'bg-white text-[#1f2024] shadow-sm'
                        : 'text-[#5a5e68] hover:text-[#1f2024]'
                    }`}
                  >
                    iHire — Employer
                  </button>
                </div>
                <p className="mt-1.5 text-xs text-[#787d87]">
                  iHire accounts post jobs and view shared candidate resumes; iSeek accounts
                  upload resumes and apply to roles. Portal type cannot be changed after saving.
                </p>
              </div>
            ) : (
              <p className="text-xs text-[#5a5e68]">
                Account portal:{' '}
                <span className="font-medium text-[#1f2024]">
                  {userProfile.role === 'employer'
                    ? 'iHire (Employer)'
                    : 'iSeek (Job Seeker)'}
                </span>
              </p>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-name" className="block text-xs font-medium text-[#1f2024]">
                  Full name
                </label>
                <input
                  id="prof-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Jordan Ellis"
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#dfd9d0] bg-[#fbf9f7] px-3.5 text-sm text-[#1f2024] placeholder:text-[#989ca5]"
                  required
                />
              </div>

              <div>
                <label htmlFor="prof-location" className="block text-xs font-medium text-[#1f2024]">
                  Location
                </label>
                <input
                  id="prof-location"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Bengaluru, Karnataka or Remote"
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#dfd9d0] bg-[#fbf9f7] px-3.5 text-sm text-[#1f2024] placeholder:text-[#989ca5]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {(userProfile?.role ?? role) === 'employer' ? (
                <div>
                  <label htmlFor="prof-org" className="block text-xs font-medium text-[#1f2024]">
                    Company or studio name
                  </label>
                  <input
                    id="prof-org"
                    type="text"
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    placeholder="Tata Consultancy Services"
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#dfd9d0] bg-[#fbf9f7] px-3.5 text-sm text-[#1f2024] placeholder:text-[#989ca5]"
                    required
                  />
                </div>
              ) : (
                <div>
                  <label htmlFor="prof-headline" className="block text-xs font-medium text-[#1f2024]">
                    Target role or discipline
                  </label>
                  <input
                    id="prof-headline"
                    type="text"
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder="Senior Frontend Engineer"
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#dfd9d0] bg-[#fbf9f7] px-3.5 text-sm text-[#1f2024] placeholder:text-[#989ca5]"
                  />
                </div>
              )}

              <div>
                <label htmlFor="prof-url" className="block text-xs font-medium text-[#1f2024]">
                  {(userProfile?.role ?? role) === 'employer'
                    ? 'Company website (optional)'
                    : 'Portfolio or LinkedIn URL (optional)'}
                </label>
                <input
                  id="prof-url"
                  type="url"
                  value={portfolioUrl}
                  onChange={(e) => setPortfolioUrl(e.target.value)}
                  placeholder="https://..."
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#dfd9d0] bg-[#fbf9f7] px-3.5 text-sm text-[#1f2024] placeholder:text-[#989ca5]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="prof-bio" className="block text-xs font-medium text-[#1f2024]">
                Short bio (optional)
              </label>
              <textarea
                id="prof-bio"
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Share a brief note about your team or background..."
                className="mt-1.5 w-full rounded-xl border border-[#dfd9d0] bg-[#fbf9f7] p-3.5 text-sm text-[#1f2024] placeholder:text-[#989ca5]"
              />
            </div>

            {profileError && (
              <p className="rounded-xl bg-[#f6e9e6] px-4 py-2.5 text-xs font-medium text-[#6e2f27]" role="alert">
                {profileError}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={profileSaving}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-[#2f3b56] px-6 text-sm font-medium text-[#fbf9f7] transition-colors hover:bg-[#222b40] disabled:opacity-60"
              >
                {profileSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Profile
              </button>
              {userProfile && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingProfile(false);
                    setProfileError('');
                  }}
                  className="h-10 rounded-full px-4 text-sm font-medium text-[#5a5e68] hover:text-[#1f2024]"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        ) : userProfile ? (
          <div className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
            <div>
              <span className="block text-xs text-[#787d87]">Name</span>
              <span className="mt-0.5 block font-medium text-[#1f2024]">
                {userProfile.fullName}
              </span>
            </div>
            <div>
              <span className="block text-xs text-[#787d87]">
                {isEmployer ? 'Organization' : 'Focus'}
              </span>
              <span className="mt-0.5 block font-medium text-[#1f2024]">
                {(isEmployer ? userProfile.organization : userProfile.headline) || 'Not set'}
              </span>
            </div>
            <div>
              <span className="block text-xs text-[#787d87]">Location</span>
              <span className="mt-0.5 block font-medium text-[#1f2024]">
                {userProfile.location || 'Flexible'}
              </span>
            </div>
            {userProfile.bio && (
              <p className="sm:col-span-3 border-t border-[#f0ece6] pt-3 text-sm leading-relaxed text-[#5a5e68]">
                {userProfile.bio}
              </p>
            )}
            {profileMessage && (
              <p className="sm:col-span-3 text-xs font-medium text-[#27443c]">
                {profileMessage}
              </p>
            )}
          </div>
        ) : null}
      </section>

      {/* Employer View: Own Job Posts + Applications Received */}
      {isEmployer ? (
        <div className="mt-8 space-y-6">
          <section className="rounded-3xl border border-[#e6e2dc] bg-white p-6 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-medium text-[#1f2024]">
                  My Job Posts
                </h2>
                <p className="mt-1 text-xs text-[#5a5e68]">
                  Only jobs created by your account appear here and can be edited or removed.
                </p>
              </div>
              <button
                type="button"
                onClick={openNewJobForm}
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#2f3b56] px-5 text-sm font-medium text-[#fbf9f7] transition-colors hover:bg-[#222b40] whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                Post New Job
              </button>
            </div>

            {jobFormOpen && (
              <form
                onSubmit={handleSaveJob}
                className="mt-6 rounded-2xl border border-[#e6e2dc] bg-[#fbf9f7] p-5 sm:p-6 space-y-4"
                noValidate
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-xl font-medium text-[#1f2024]">
                    {editingJobId ? 'Edit job post' : 'Create job post'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setJobFormOpen(false)}
                    aria-label="Close job form"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#e6e2dc] bg-white text-[#1f2024]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="job-title" className="block text-xs font-medium text-[#1f2024]">
                      Job title
                    </label>
                    <input
                      id="job-title"
                      type="text"
                      value={jobForm.title}
                      onChange={(e) => setJobForm((f) => ({...f, title: e.target.value}))}
                      placeholder="Senior Product Designer"
                      className="mt-1 h-10 w-full rounded-xl border border-[#dfd9d0] bg-white px-3 text-sm text-[#1f2024]"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="job-company" className="block text-xs font-medium text-[#1f2024]">
                      Company name
                    </label>
                    <input
                      id="job-company"
                      type="text"
                      value={jobForm.companyName}
                      onChange={(e) => setJobForm((f) => ({...f, companyName: e.target.value}))}
                      placeholder="Tata Consultancy Services"
                      className="mt-1 h-10 w-full rounded-xl border border-[#dfd9d0] bg-white px-3 text-sm text-[#1f2024]"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="job-dept" className="block text-xs font-medium text-[#1f2024]">
                      Department
                    </label>
                    <select
                      id="job-dept"
                      value={jobForm.department}
                      onChange={(e) =>
                        setJobForm((f) => ({...f, department: e.target.value as Department}))
                      }
                      className="mt-1 h-10 w-full rounded-xl border border-[#dfd9d0] bg-white px-3 text-sm text-[#1f2024]"
                    >
                      <option value="Engineering">Engineering</option>
                      <option value="Design">Design</option>
                      <option value="AI & Data">AI & Data</option>
                      <option value="Product">Product</option>
                      <option value="Operations">Operations</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="job-mode" className="block text-xs font-medium text-[#1f2024]">
                      Work mode
                    </label>
                    <select
                      id="job-mode"
                      value={jobForm.workMode}
                      onChange={(e) =>
                        setJobForm((f) => ({...f, workMode: e.target.value as WorkMode}))
                      }
                      className="mt-1 h-10 w-full rounded-xl border border-[#dfd9d0] bg-white px-3 text-sm text-[#1f2024]"
                    >
                      <option value="Remote">Remote</option>
                      <option value="Hybrid">Hybrid</option>
                      <option value="On-site">On-site</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="job-seniority" className="block text-xs font-medium text-[#1f2024]">
                      Seniority
                    </label>
                    <select
                      id="job-seniority"
                      value={jobForm.seniority}
                      onChange={(e) =>
                        setJobForm((f) => ({...f, seniority: e.target.value as Seniority}))
                      }
                      className="mt-1 h-10 w-full rounded-xl border border-[#dfd9d0] bg-white px-3 text-sm text-[#1f2024]"
                    >
                      <option value="Mid-level">Mid-level</option>
                      <option value="Senior">Senior</option>
                      <option value="Staff">Staff</option>
                      <option value="Lead">Lead</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                  <div>
                    <label htmlFor="job-loc" className="block text-xs font-medium text-[#1f2024]">
                      Location
                    </label>
                    <input
                      id="job-loc"
                      type="text"
                      value={jobForm.location}
                      onChange={(e) => setJobForm((f) => ({...f, location: e.target.value}))}
                      placeholder="Mumbai, Maharashtra"
                      className="mt-1 h-10 w-full rounded-xl border border-[#dfd9d0] bg-white px-3 text-sm text-[#1f2024]"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="job-currency" className="block text-xs font-medium text-[#1f2024]">
                      Currency
                    </label>
                    <select
                      id="job-currency"
                      value={jobForm.currency}
                      onChange={(e) =>
                        setJobForm((f) => ({...f, currency: e.target.value as CurrencyCode}))
                      }
                      className="mt-1 h-10 w-full rounded-xl border border-[#dfd9d0] bg-white px-3 text-sm text-[#1f2024]"
                    >
                      <option value="INR">INR</option>
                      <option value="USD">USD</option>
                      <option value="EUR">EUR</option>
                      <option value="GBP">GBP</option>
                      <option value="CAD">CAD</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="job-sal-min" className="block text-xs font-medium text-[#1f2024]">
                      Min salary
                    </label>
                    <input
                      id="job-sal-min"
                      type="number"
                      min={0}
                      value={jobForm.salaryMin}
                      onChange={(e) => setJobForm((f) => ({...f, salaryMin: e.target.value}))}
                      className="mt-1 h-10 w-full rounded-xl border border-[#dfd9d0] bg-white px-3 text-sm font-mono tabular-nums text-[#1f2024]"
                    />
                  </div>
                  <div>
                    <label htmlFor="job-sal-max" className="block text-xs font-medium text-[#1f2024]">
                      Max salary
                    </label>
                    <input
                      id="job-sal-max"
                      type="number"
                      min={0}
                      value={jobForm.salaryMax}
                      onChange={(e) => setJobForm((f) => ({...f, salaryMax: e.target.value}))}
                      className="mt-1 h-10 w-full rounded-xl border border-[#dfd9d0] bg-white px-3 text-sm font-mono tabular-nums text-[#1f2024]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="job-equity" className="block text-xs font-medium text-[#1f2024]">
                      Equity (optional)
                    </label>
                    <input
                      id="job-equity"
                      type="text"
                      value={jobForm.equity}
                      onChange={(e) => setJobForm((f) => ({...f, equity: e.target.value}))}
                      placeholder="0.10% – 0.20%"
                      className="mt-1 h-10 w-full rounded-xl border border-[#dfd9d0] bg-white px-3 text-sm text-[#1f2024]"
                    />
                  </div>
                  <div>
                    <label htmlFor="job-min-exp" className="block text-xs font-medium text-[#1f2024]">
                      Min years exp. (optional)
                    </label>
                    <input
                      id="job-min-exp"
                      type="number"
                      min={0}
                      max={40}
                      step="0.5"
                      value={jobForm.minExperience}
                      onChange={(e) => setJobForm((f) => ({...f, minExperience: e.target.value}))}
                      placeholder="4"
                      className="mt-1 h-10 w-full rounded-xl border border-[#dfd9d0] bg-white px-3 text-sm font-mono tabular-nums text-[#1f2024]"
                    />
                  </div>
                  <div>
                    <label htmlFor="job-status" className="block text-xs font-medium text-[#1f2024]">
                      Status
                    </label>
                    <select
                      id="job-status"
                      value={jobForm.status}
                      onChange={(e) =>
                        setJobForm((f) => ({...f, status: e.target.value as 'open' | 'closed'}))
                      }
                      className="mt-1 h-10 w-full rounded-xl border border-[#dfd9d0] bg-white px-3 text-sm text-[#1f2024]"
                    >
                      <option value="open">Open</option>
                      <option value="closed">Closed</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="job-skills" className="block text-xs font-medium text-[#1f2024]">
                      Required skills (comma-separated)
                    </label>
                    <input
                      id="job-skills"
                      type="text"
                      value={jobForm.skillsText}
                      onChange={(e) => setJobForm((f) => ({...f, skillsText: e.target.value}))}
                      placeholder="React, TypeScript, Node.js"
                      className="mt-1 h-10 w-full rounded-xl border border-[#dfd9d0] bg-white px-3 text-sm text-[#1f2024]"
                    />
                  </div>
                  <div>
                    <label htmlFor="job-pref-skills" className="block text-xs font-medium text-[#1f2024]">
                      Preferred skills (optional, comma-separated)
                    </label>
                    <input
                      id="job-pref-skills"
                      type="text"
                      value={jobForm.preferredSkillsText}
                      onChange={(e) =>
                        setJobForm((f) => ({...f, preferredSkillsText: e.target.value}))
                      }
                      placeholder="GraphQL, Design Systems, AWS"
                      className="mt-1 h-10 w-full rounded-xl border border-[#dfd9d0] bg-white px-3 text-sm text-[#1f2024]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="job-summary" className="block text-xs font-medium text-[#1f2024]">
                    Role summary
                  </label>
                  <textarea
                    id="job-summary"
                    rows={3}
                    value={jobForm.summary}
                    onChange={(e) => setJobForm((f) => ({...f, summary: e.target.value}))}
                    placeholder="Describe the role scope, team charter, and what great looks like..."
                    className="mt-1 w-full rounded-xl border border-[#dfd9d0] bg-white p-3 text-sm text-[#1f2024]"
                    required
                  />
                </div>

                {jobError && (
                  <p className="rounded-xl bg-[#f6e9e6] px-4 py-2.5 text-xs font-medium text-[#6e2f27]" role="alert">
                    {jobError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setJobFormOpen(false)}
                    className="h-10 rounded-full border border-[#e6e2dc] bg-white px-5 text-sm font-medium text-[#1f2024]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={jobSaving}
                    className="inline-flex h-10 items-center gap-2 rounded-full bg-[#2f3b56] px-6 text-sm font-medium text-[#fbf9f7] disabled:opacity-60"
                  >
                    {jobSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                    {editingJobId ? 'Save Changes' : 'Publish Job'}
                  </button>
                </div>
              </form>
            )}

            {employerJobs.length === 0 ? (
              <div className="mt-6 rounded-2xl bg-[#fbf9f7] p-8 text-center">
                <p className="text-sm text-[#5a5e68]">
                  You have not posted any jobs yet. Published roles appear live across HireAI.
                </p>
              </div>
            ) : (
              <ul className="mt-6 divide-y divide-[#efebe4]">
                {employerJobs.map((job) => {
                  const applicantCount = employerApplications.filter(
                    (a) => a.jobId === job.id,
                  ).length;
                  const isEvalOpen = selectedEvalJobId === job.id;
                  return (
                    <li
                      key={job.id}
                      className="flex flex-col justify-between gap-4 py-4 sm:flex-row sm:items-center"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5a5e68]">
                          <span className="font-medium text-[#1f2024]">
                            {job.status === 'open' ? 'Open' : 'Closed'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{job.department}</span>
                          <span aria-hidden="true">·</span>
                          <span>{job.workMode}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-[#1f2024]">
                            {formatJobSalaryBand(job.salaryMin, job.salaryMax, job.currency)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {applicantCount}{' '}
                            {applicantCount === 1 ? 'applicant' : 'applicants'}
                          </span>
                        </div>
                        <h3 className="mt-1 font-display text-lg font-medium text-[#1f2024]">
                          {job.title}
                        </h3>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (isEvalOpen) {
                              setEvalDismissed(true);
                              setSelectedEvalJobId(null);
                            } else {
                              setEvalDismissed(false);
                              setSelectedEvalJobId(job.id);
                            }
                          }}
                          className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            isEvalOpen
                              ? 'bg-[#2f3b56] text-[#fbf9f7]'
                              : 'bg-[#e9eef7] text-[#2f3b56] hover:bg-[#dce4f2]'
                          }`}
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          {isEvalOpen
                            ? 'Hide Evaluator'
                            : `Applicants & Rank (${applicantCount})`}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === job.id}
                          onClick={() => handleToggleJobStatus(job)}
                          className="h-9 rounded-full border border-[#e6e2dc] px-3.5 text-xs font-medium text-[#1f2024] hover:bg-[#f4f1ec] disabled:opacity-50"
                        >
                          {job.status === 'open' ? 'Close' : 'Reopen'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditJobForm(job)}
                          aria-label={`Edit ${job.title}`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#e6e2dc] text-[#1f2024] hover:bg-[#f4f1ec]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busyId === job.id}
                          onClick={() => handleDeleteJob(job.id)}
                          aria-label={`Delete ${job.title}`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#e6e2dc] text-[#6e2f27] hover:bg-[#f6e9e6] disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {selectedEvalJobId && (() => {
            const evalJob = employerJobs.find((j) => j.id === selectedEvalJobId);
            if (!evalJob) return null;
            const jobApps = employerApplications.filter((a) => a.jobId === evalJob.id);
            return (
              <ApplicantEvaluator
                job={evalJob}
                applications={jobApps}
                evaluations={evaluationsByJob[evalJob.id] ?? {}}
                busyStatusId={busyId}
                onEvaluationsChange={(updater) =>
                  setEvaluationsByJob((prev) => ({
                    ...prev,
                    [evalJob.id]: updater(prev[evalJob.id] ?? {}),
                  }))
                }
                onStatusChange={handleStatusChange}
                onClose={() => {
                  setEvalDismissed(true);
                  setSelectedEvalJobId(null);
                }}
              />
            );
          })()}

          <section className="rounded-3xl border border-[#e6e2dc] bg-white p-6 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <h2 className="font-display text-2xl font-medium text-[#1f2024]">
                  Incoming Applications
                </h2>
                <span className="font-mono text-xs text-[#5a5e68] tabular-nums">
                  {employerApplications.length}
                </span>
              </div>
              {employerJobs.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const jobWithApps = employerJobs.find((j) =>
                      employerApplications.some((a) => a.jobId === j.id),
                    );
                    setEvalDismissed(false);
                    setSelectedEvalJobId((jobWithApps ?? employerJobs[0]).id);
                    window.scrollTo({top: 320, behavior: 'smooth'});
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#e9eef7] px-4 text-xs font-medium text-[#2f3b56] hover:bg-[#dce4f2]"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Open Ranker
                </button>
              )}
            </div>

            {employerApplications.length === 0 ? (
              <div className="mt-6 rounded-2xl bg-[#fbf9f7] p-6 text-center">
                <p className="text-sm text-[#5a5e68]">
                  Applications submitted to your posted roles will appear here.
                </p>
              </div>
            ) : (
              <ul className="mt-5 divide-y divide-[#efebe4]">
                {employerApplications.map((app) => (
                  <li key={app.id ?? app.jobId} className="space-y-2 py-4">
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                      <div>
                        <p className="text-sm font-semibold text-[#1f2024]">
                          {app.fullName}{' '}
                          <span className="font-normal text-[#5a5e68]">· {app.email}</span>
                        </p>
                        <p className="text-xs text-[#5a5e68]">
                          Applied for{' '}
                          <span className="font-medium text-[#1f2024]">{app.jobTitle}</span> ·{' '}
                          {new Date(app.appliedAt).toLocaleDateString()}
                        </p>
                      </div>

                      <select
                        aria-label={`Review status for ${app.fullName}`}
                        value={app.status}
                        disabled={busyId === app.id || !app.id}
                        onChange={(e) =>
                          app.id &&
                          handleStatusChange(app.id, e.target.value as ApplicationStatus)
                        }
                        className="h-9 rounded-xl border border-[#dfd9d0] bg-[#fbf9f7] px-3 text-xs font-medium text-[#1f2024]"
                      >
                        <option value="Submitted">Submitted</option>
                        <option value="In review">In review</option>
                        <option value="Shortlisted">Shortlisted</option>
                        <option value="Declined">Declined</option>
                      </select>
                    </div>
                    <p className="text-sm leading-relaxed text-[#464a54]">{app.note}</p>
                    {(app.yearsExperience !== undefined ||
                      (app.expectedSalary && app.expectedSalary > 0) ||
                      (app.skills && app.skills.length > 0)) && (
                      <p className="text-xs text-[#5a5e68]">
                        {typeof app.yearsExperience === 'number' &&
                          `${app.yearsExperience} yrs exp`}
                        {typeof app.yearsExperience === 'number' &&
                          app.expectedSalary &&
                          app.expectedSalary > 0 &&
                          ' · '}
                        {app.expectedSalary && app.expectedSalary > 0 && (
                          <span className="font-mono tabular-nums">
                            {formatJobSalaryBand(
                              app.expectedSalary,
                              app.expectedSalary,
                              app.expectedCurrency,
                            ).split(' – ')[0]}{' '}
                            {app.expectedCurrency ?? 'INR'} expected
                          </span>
                        )}
                        {((typeof app.yearsExperience === 'number' ||
                          (app.expectedSalary && app.expectedSalary > 0)) &&
                          app.skills &&
                          app.skills.length > 0) &&
                          ' · '}
                        {app.skills && app.skills.length > 0 && app.skills.join(', ')}
                      </p>
                    )}
                    {app.portfolioUrl && (
                      <p className="text-xs text-[#2f3b56] break-all">{app.portfolioUrl}</p>
                    )}
                    {(() => {
                      const matchedResume = app.applicantId
                        ? sharedResumes.find((r) => r.ownerId === app.applicantId)
                        : undefined;
                      if (!matchedResume && !app.resumeSummary) return null;
                      return (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              setViewingResume(
                                matchedResume
                                  ? {
                                      fullName: matchedResume.fullName,
                                      email: matchedResume.email,
                                      headline: matchedResume.headline,
                                      yearsExperience: matchedResume.yearsExperience,
                                      skills: matchedResume.skills,
                                      summary: matchedResume.summary,
                                      portfolioUrl: matchedResume.portfolioUrl,
                                      fileName: matchedResume.fileName,
                                      fileSizeLabel: matchedResume.fileSizeLabel,
                                      sourceLabel: 'Shared iSeek Resume',
                                    }
                                  : {
                                      fullName: app.fullName,
                                      email: app.email,
                                      headline: `Applicant for ${app.jobTitle}`,
                                      yearsExperience: app.yearsExperience,
                                      skills: app.skills ?? [],
                                      summary: app.resumeSummary ?? app.note,
                                      portfolioUrl: app.portfolioUrl,
                                      sourceLabel: 'Attached with Application',
                                    },
                              )
                            }
                            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#e9eef7] px-3.5 text-xs font-medium text-[#2f3b56] transition-colors hover:bg-[#dce4f2]"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            View Resume
                          </button>
                        </div>
                      );
                    })()}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Shared iSeek Candidate Resumes (iHire Directory) */}
          <section className="rounded-3xl border border-[#e6e2dc] bg-white p-6 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="font-display text-2xl font-medium text-[#1f2024]">
                    iSeek Candidate Resumes
                  </h2>
                  <span className="font-mono text-xs text-[#5a5e68] tabular-nums">
                    {sharedResumes.length}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#5a5e68]">
                  Only verified iHire hiring accounts can browse resumes shared by iSeek job seekers.
                </p>
              </div>
            </div>

            {resumeSyncError && (
              <p
                className="mt-4 rounded-xl bg-[#f6e9e6] px-4 py-2.5 text-xs font-medium text-[#6e2f27]"
                role="alert"
              >
                {resumeSyncError}
              </p>
            )}

            {sharedResumes.length === 0 ? (
              <div className="mt-6 rounded-2xl bg-[#fbf9f7] p-6 text-center">
                <p className="text-sm text-[#5a5e68]">
                  No shared iSeek resumes yet. When job seekers upload a resume and keep sharing
                  enabled, their profile appears here automatically.
                </p>
              </div>
            ) : (
              <ul className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                {sharedResumes.map((resume) => (
                  <li
                    key={resume.ownerId}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-[#efebe4] bg-[#fbf9f7] p-5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="truncate text-base font-semibold text-[#1f2024]">
                            {resume.fullName}
                          </h3>
                          {resume.headline && (
                            <p className="mt-0.5 truncate text-xs text-[#5a5e68]">
                              {resume.headline}
                            </p>
                          )}
                        </div>
                        {typeof resume.yearsExperience === 'number' && (
                          <span className="shrink-0 font-mono text-xs text-[#2f3b56] tabular-nums">
                            {resume.yearsExperience} yrs
                          </span>
                        )}
                      </div>

                      {resume.summary && (
                        <p className="mt-2.5 line-clamp-3 text-xs leading-relaxed text-[#464a54]">
                          {resume.summary}
                        </p>
                      )}

                      {resume.skills.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {resume.skills.slice(0, 6).map((skill) => (
                            <span
                              key={skill}
                              className="rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-[#3e434d] border border-[#e6e2dc]"
                            >
                              {skill}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e6e2dc] pt-3">
                      <span className="truncate text-[11px] text-[#787d87]">
                        {resume.fileName || 'Profile resume'}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setViewingResume({
                            fullName: resume.fullName,
                            email: resume.email,
                            headline: resume.headline,
                            yearsExperience: resume.yearsExperience,
                            skills: resume.skills,
                            summary: resume.summary,
                            portfolioUrl: resume.portfolioUrl,
                            fileName: resume.fileName,
                            fileSizeLabel: resume.fileSizeLabel,
                            sourceLabel: 'Shared iSeek Resume',
                          })
                        }
                        className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#2f3b56] px-3.5 text-xs font-medium text-[#fbf9f7] hover:bg-[#222b40] whitespace-nowrap"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        View Resume
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : (
        /* iSeek (Job Seeker) View: Shared Resume + Own Applications + Saved Roles */
        <div className="mt-8 space-y-6">
          <section className="rounded-3xl border border-[#e6e2dc] bg-white p-6 sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-medium text-[#1f2024]">
                  My Resume
                </h2>
                <p className="mt-1 text-xs text-[#5a5e68]">
                  Saved to your iSeek account so you can auto-fill applications and share it
                  with verified iHire hiring teams.
                </p>
              </div>

              <div
                className="inline-flex rounded-xl bg-[#f1ede7] p-1"
                role="radiogroup"
                aria-label="Resume visibility"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={resumeVisibility === 'employers'}
                  disabled={resumeSaving}
                  onClick={() => void handleToggleResumeVisibility('employers')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-60 ${
                    resumeVisibility === 'employers'
                      ? 'bg-white text-[#1f2024] shadow-sm'
                      : 'text-[#5a5e68] hover:text-[#1f2024]'
                  }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  Visible to iHire
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={resumeVisibility === 'private'}
                  disabled={resumeSaving}
                  onClick={() => void handleToggleResumeVisibility('private')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-60 ${
                    resumeVisibility === 'private'
                      ? 'bg-white text-[#1f2024] shadow-sm'
                      : 'text-[#5a5e68] hover:text-[#1f2024]'
                  }`}
                >
                  <Lock className="h-3.5 w-3.5" />
                  Only Me
                </button>
              </div>
            </div>

            <div className="mt-4">
              <ResumeUploadCard
                uid={user.uid}
                savedResume={savedResume}
                onParsed={handleDashboardResumeParsed}
                onClear={() => void handleDashboardResumeClear()}
                title="Upload your default resume"
                subtitle="PDF, TXT, or MD up to 4 MB — parsed summary and skills sync to your iSeek account."
              />
            </div>

            {resumeSaving && (
              <p className="mt-3 flex items-center gap-1.5 text-xs text-[#5a5e68]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Syncing resume with Firestore...
              </p>
            )}

            {(resumeError || resumeSyncError) && (
              <p
                className="mt-3 rounded-xl bg-[#f6e9e6] px-4 py-2.5 text-xs font-medium text-[#6e2f27]"
                role="alert"
              >
                {resumeError || resumeSyncError}
              </p>
            )}

            {resumeNotice && !resumeError && (
              <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-[#27443c]">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                {resumeNotice}
              </p>
            )}

            <p className="mt-2.5 text-[11px] text-[#787d87]">
              {resumeVisibility === 'employers'
                ? 'Access rule: Only you and verified iHire hiring accounts can view your structured resume.'
                : 'Access rule: Strictly private — only you can view this resume, plus teams you apply to directly.'}{' '}
              Raw PDF files are never stored inside the database.
            </p>
          </section>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <section className="rounded-3xl border border-[#e6e2dc] bg-white p-6 sm:p-7">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-medium text-[#1f2024]">
                My Applications
              </h2>
              <span className="font-mono text-xs text-[#5a5e68] tabular-nums">
                {seekerApplications.length}
              </span>
            </div>

            {seekerApplications.length === 0 ? (
              <div className="mt-6 rounded-2xl bg-[#fbf9f7] p-6 text-center">
                <p className="text-sm text-[#5a5e68]">No submitted applications yet.</p>
                <button
                  type="button"
                  onClick={() => onNavigate('jobs')}
                  className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-full bg-[#2f3b56] px-5 text-xs font-medium text-[#fbf9f7]"
                >
                  Find Jobs
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <ul className="mt-5 divide-y divide-[#efebe4]">
                {seekerApplications.map((app) => {
                  const job = allJobs.find((j) => j.id === app.jobId);
                  return (
                    <li key={app.id ?? app.jobId} className="space-y-2 py-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <button
                            type="button"
                            onClick={() => job && onOpenDetail(job)}
                            className="text-left text-sm font-semibold text-[#1f2024] hover:underline"
                          >
                            {app.jobTitle}
                          </button>
                          <p className="text-xs text-[#5a5e68]">
                            {app.companyName} · {new Date(app.appliedAt).toLocaleDateString()}
                          </p>
                        </div>
                        <span
                          className={`rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap ${
                            APP_STATUS_STYLES[app.status]
                          }`}
                        >
                          {app.status}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 text-xs">
                        {job && (
                          <button
                            type="button"
                            onClick={() => onApply(job)}
                            className="font-medium text-[#2f3b56] hover:underline"
                          >
                            Edit note
                          </button>
                        )}
                        {app.id && (
                          <button
                            type="button"
                            disabled={busyId === app.id}
                            onClick={() => handleWithdraw(app.id!)}
                            className="font-medium text-[#6e2f27] hover:underline disabled:opacity-50"
                          >
                            Withdraw
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="rounded-3xl border border-[#e6e2dc] bg-white p-6 sm:p-7">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-medium text-[#1f2024]">
                Saved Roles
              </h2>
              <span className="font-mono text-xs text-[#5a5e68] tabular-nums">
                {savedJobs.length}
              </span>
            </div>

            {savedJobs.length === 0 ? (
              <div className="mt-6 rounded-2xl bg-[#fbf9f7] p-6 text-center">
                <p className="text-sm text-[#5a5e68]">
                  Save interesting roles while browsing to compare them side by side.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('match')}
                  className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-full bg-[#e9eef7] px-5 text-xs font-medium text-[#2f3b56]"
                >
                  Run AI Match
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <ul className="mt-5 divide-y divide-[#efebe4]">
                {savedJobs.map((job) => (
                  <li key={job.id} className="flex items-center justify-between gap-3 py-3.5">
                    <div>
                      <button
                        type="button"
                        onClick={() => onOpenDetail(job)}
                        className="text-left text-sm font-semibold text-[#1f2024] hover:underline"
                      >
                        {job.title}
                      </button>
                      <p className="text-xs text-[#5a5e68]">
                        {job.companyName} ·{' '}
                        <span className="font-mono tabular-nums">
                          {formatSalaryRange(job.salaryMin, job.salaryMax, job.currency)}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenDetail(job)}
                      className="text-xs font-medium text-[#2f3b56] hover:underline whitespace-nowrap"
                    >
                      Open
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          </div>
        </div>
      )}

      {/* Resume Viewer Modal for iHire Hiring Teams */}
      {viewingResume && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1f2024]/35 p-4 backdrop-blur-[2px] animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="resume-viewer-title"
          onClick={() => setViewingResume(null)}
        >
          <div
            className="max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-[#e6e2dc] bg-[#fbf9f7] p-6 shadow-2xl sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[#2f3b56]">
                  {viewingResume.sourceLabel}
                </p>
                <h2
                  id="resume-viewer-title"
                  className="mt-1 font-display text-2xl font-medium text-[#1f2024]"
                >
                  {viewingResume.fullName}
                </h2>
                {viewingResume.headline && (
                  <p className="mt-0.5 text-sm text-[#5a5e68]">{viewingResume.headline}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setViewingResume(null)}
                aria-label="Close resume viewer"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#e6e2dc] bg-white text-[#1f2024] hover:bg-[#f1ede7]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-3 rounded-2xl border border-[#e6e2dc] bg-white p-4 text-xs sm:grid-cols-2">
              {viewingResume.email && (
                <div>
                  <span className="block text-[#787d87]">Email</span>
                  <a
                    href={`mailto:${viewingResume.email}`}
                    className="mt-0.5 block font-medium text-[#2f3b56] hover:underline break-all"
                  >
                    {viewingResume.email}
                  </a>
                </div>
              )}
              {typeof viewingResume.yearsExperience === 'number' && (
                <div>
                  <span className="block text-[#787d87]">Experience</span>
                  <span className="mt-0.5 block font-mono font-medium text-[#1f2024] tabular-nums">
                    {viewingResume.yearsExperience} years
                  </span>
                </div>
              )}
              {viewingResume.fileName && (
                <div>
                  <span className="block text-[#787d87]">Uploaded file</span>
                  <span className="mt-0.5 block font-medium text-[#1f2024] truncate">
                    {viewingResume.fileName}
                    {viewingResume.fileSizeLabel ? ` · ${viewingResume.fileSizeLabel}` : ''}
                  </span>
                </div>
              )}
              {viewingResume.portfolioUrl && (
                <div>
                  <span className="block text-[#787d87]">Portfolio / LinkedIn</span>
                  {/^https?:\/\//i.test(viewingResume.portfolioUrl.trim()) ? (
                    <a
                      href={viewingResume.portfolioUrl.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-0.5 inline-flex items-center gap-1 font-medium text-[#2f3b56] hover:underline break-all"
                    >
                      Open link
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  ) : (
                    <span className="mt-0.5 block font-medium text-[#1f2024] break-all">
                      {viewingResume.portfolioUrl}
                    </span>
                  )}
                </div>
              )}
            </div>

            {viewingResume.skills.length > 0 && (
              <div className="mt-5">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[#5a5e68]">
                  Skills
                </h3>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {viewingResume.skills.map((skill) => (
                    <span
                      key={skill}
                      className="rounded-md bg-[#e9eef7] px-2.5 py-1 text-xs font-medium text-[#2f3b56]"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#5a5e68]">
                Resume Summary
              </h3>
              <p className="mt-2 rounded-2xl border border-[#e6e2dc] bg-white p-4 text-sm leading-relaxed text-[#3e434d] whitespace-pre-wrap">
                {viewingResume.summary || 'No written summary provided.'}
              </p>
            </div>

            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setViewingResume(null)}
                className="h-10 rounded-full bg-[#2f3b56] px-6 text-sm font-medium text-[#fbf9f7] hover:bg-[#222b40]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
