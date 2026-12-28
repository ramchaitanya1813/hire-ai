import {useState, useEffect, useRef, type FormEvent} from 'react';
import {X, CheckCircle2, Loader2} from 'lucide-react';
import type {User} from 'firebase/auth';
import {formatSalaryRange, getCompanyBySlug} from '../data/catalog';
import {getFriendlyFirestoreMessage} from '../lib/firestore';
import {OfficeLocationMap} from './CompanyLocationMap';
import {
  ResumeUploadCard,
  loadSavedResume,
  type SavedResumeData,
} from './ResumeUploadCard';
import type {ApplicationRecord, CurrencyCode, JobListing, UserProfile} from '../types';

interface ApplyModalProps {
  job: JobListing | null;
  user: User | null;
  isEmailVerified?: boolean;
  userProfile: UserProfile | null;
  existingApplication?: ApplicationRecord;
  onClose: () => void;
  onNavigateToAuth: () => void;
  onSubmitApplication: (payload: {
    job: JobListing;
    fullName: string;
    email: string;
    portfolioUrl: string;
    note: string;
    resumeSummary?: string;
    skills?: string[];
    yearsExperience?: number;
    expectedSalary?: number;
    expectedCurrency?: CurrencyCode;
    isUpdate: boolean;
  }) => Promise<void>;
}

export function ApplyModal({
  job,
  user,
  isEmailVerified = false,
  userProfile,
  existingApplication,
  onClose,
  onNavigateToAuth,
  onSubmitApplication,
}: ApplyModalProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [note, setNote] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [yearsExperience, setYearsExperience] = useState('');
  const [expectedSalary, setExpectedSalary] = useState('');
  const [expectedCurrency, setExpectedCurrency] = useState<CurrencyCode>('INR');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [uploadedResume, setUploadedResume] = useState<SavedResumeData | null>(null);
  const [resumeSummary, setResumeSummary] = useState('');
  const initializedForRef = useRef<string | null>(null);

  useEffect(() => {
    if (!job) {
      initializedForRef.current = null;
      return;
    }

    const modalKey = `${job.id}|${user?.uid ?? 'guest'}`;
    if (initializedForRef.current === modalKey) {
      return;
    }
    initializedForRef.current = modalKey;

    const saved = user ? loadSavedResume(user.uid) : null;
    setUploadedResume(saved);
    const isNew = !existingApplication;

    setFullName(
      existingApplication?.fullName ??
        userProfile?.fullName ??
        (isNew ? saved?.fullName ?? '' : ''),
    );
    setEmail(
      existingApplication?.email ??
        userProfile?.email ??
        user?.email ??
        (isNew ? saved?.email ?? '' : ''),
    );
    setPortfolioUrl(
      existingApplication?.portfolioUrl ??
        userProfile?.portfolioUrl ??
        (isNew ? saved?.portfolioUrl ?? '' : ''),
    );
    setNote(existingApplication?.note ?? (isNew ? saved?.summary ?? '' : ''));
    setResumeSummary(
      existingApplication?.resumeSummary ?? (isNew ? saved?.summary ?? '' : ''),
    );
    setSkillsText(
      existingApplication?.skills?.join(', ') ??
        (isNew && saved?.skills.length ? saved.skills.join(', ') : ''),
    );
    setYearsExperience(
      typeof existingApplication?.yearsExperience === 'number'
        ? String(existingApplication.yearsExperience)
        : isNew && typeof saved?.yearsExperience === 'number'
          ? String(saved.yearsExperience)
          : '',
    );
    setExpectedSalary(
      typeof existingApplication?.expectedSalary === 'number' &&
        existingApplication.expectedSalary > 0
        ? String(existingApplication.expectedSalary)
        : '',
    );
    setExpectedCurrency(existingApplication?.expectedCurrency ?? job.currency ?? 'INR');
    setError('');
    setSubmitting(false);
    setSubmitted(false);
  }, [job, user, userProfile, existingApplication]);

  const handleResumeParsed = (data: SavedResumeData) => {
    setUploadedResume(data);
    setError('');
    if (data.fullName) setFullName((prev) => prev.trim() || data.fullName);
    if (data.email) setEmail((prev) => prev.trim() || data.email);
    if (data.portfolioUrl) setPortfolioUrl((prev) => prev.trim() || data.portfolioUrl);
    if (typeof data.yearsExperience === 'number') {
      setYearsExperience(String(data.yearsExperience));
    }
    if (data.skills.length > 0) {
      setSkillsText(data.skills.join(', '));
    }
    if (data.summary) {
      setResumeSummary(data.summary);
      setNote((prev) => (prev.trim().length < 20 ? data.summary : prev));
    }
  };

  useEffect(() => {
    if (!job) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [job, onClose]);

  if (!job) return null;

  const isEmployer = userProfile?.role === 'employer';
  const company = job.companySlug ? getCompanyBySlug(job.companySlug) : undefined;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !isEmailVerified || isEmployer || submitting || submitted) return;

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (trimmedName.length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!emailPattern.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (note.trim().length < 20) {
      setError(
        'Please share a brief note about your interest or experience (at least 20 characters).',
      );
      return;
    }

    const parsedSkills = skillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 15);
    const parsedExp =
      yearsExperience.trim() !== '' && Number.isFinite(Number(yearsExperience))
        ? Math.max(0, Math.min(60, Number(yearsExperience)))
        : undefined;
    const parsedSalary =
      expectedSalary.trim() !== '' &&
      Number.isFinite(Number(expectedSalary)) &&
      Number(expectedSalary) > 0
        ? Math.round(Number(expectedSalary))
        : undefined;

    setError('');
    setSubmitting(true);
    try {
      await onSubmitApplication({
        job,
        fullName: trimmedName,
        email: trimmedEmail,
        portfolioUrl: portfolioUrl.trim(),
        note: note.trim(),
        resumeSummary: resumeSummary.trim() || undefined,
        skills: parsedSkills.length > 0 ? parsedSkills : undefined,
        yearsExperience: parsedExp,
        expectedSalary: parsedSalary,
        expectedCurrency: parsedSalary ? expectedCurrency : undefined,
        isUpdate: Boolean(existingApplication),
      });
      setSubmitted(true);
    } catch (err) {
      setError(getFriendlyFirestoreMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1f2024]/35 p-4 backdrop-blur-[2px] animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="apply-modal-title"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#e6e2dc] bg-[#fbf9f7] p-6 shadow-2xl sm:p-8 animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs text-[#5a5e68]">
              {job.companyName} · {job.workMode} ·{' '}
              <span className="font-mono tabular-nums">
                {formatSalaryRange(job.salaryMin, job.salaryMax, job.currency)}
              </span>
            </p>
            <h2
              id="apply-modal-title"
              className="mt-1 font-display text-2xl font-medium text-[#1f2024]"
            >
              {submitted ? 'Application saved' : `Apply for ${job.title}`}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close application form"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#e6e2dc] text-[#1f2024] transition-colors hover:bg-[#f1ede7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4">
          <OfficeLocationMap
            companyName={job.companyName}
            locationLabel={job.location}
            officeOptions={company?.offices}
            workMode={job.workMode}
            heightClass="h-[170px]"
            compact
          />
        </div>

        {!user || !isEmailVerified ? (
          <div className="mt-6 rounded-2xl bg-[#e9eef7] p-6">
            <p className="text-sm font-medium text-[#1f2024]">
              {!user ? 'Sign in required to apply' : 'Email verification required'}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-[#464a54]">
              {!user
                ? 'Log in or create an iSeek account, verify your email using the link sent to your inbox, and apply directly to save your application.'
                : 'Please verify your email address using the link sent to your inbox before submitting applications.'}
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="h-10 rounded-full border border-[#cfd8ea] bg-white px-5 text-sm font-medium text-[#1f2024] hover:bg-[#f4f1ec]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateToAuth();
                }}
                className="h-10 rounded-full bg-[#2f3b56] px-6 text-sm font-medium text-[#fbf9f7] hover:bg-[#222b40]"
              >
                iSeek / iHire Login
              </button>
            </div>
          </div>
        ) : isEmployer ? (
          <div className="mt-6 rounded-2xl bg-[#f7f1e1] p-6">
            <p className="text-sm font-medium text-[#1f2024]">
              iHire employer account active
            </p>
            <p className="mt-2 text-sm leading-relaxed text-[#544626]">
              iHire accounts post jobs and review candidate resumes. Sign in with an iSeek
              job seeker account to apply to open roles.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-6 inline-flex h-10 w-full items-center justify-center rounded-full bg-[#2f3b56] px-6 text-sm font-medium text-[#fbf9f7] hover:bg-[#222b40]"
            >
              Back to Roles
            </button>
          </div>
        ) : submitted ? (
          <div className="mt-6 rounded-2xl bg-[#e6f0ec] p-6">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#27443c]" />
              <div>
                <p className="text-sm font-medium text-[#1f2024]">
                  Your application to {job.companyName} is saved in your dashboard.
                </p>
                <p className="mt-2 text-sm leading-relaxed text-[#3e4f49]">
                  You can view, update, or withdraw your application anytime from the
                  Dashboard.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-full bg-[#2f3b56] px-6 text-sm font-medium text-[#fbf9f7] transition-colors hover:bg-[#222b40]"
            >
              Back to Roles
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <ResumeUploadCard
              compact
              uid={user.uid}
              savedResume={uploadedResume}
              onParsed={handleResumeParsed}
              onClear={() => {
                setUploadedResume(null);
                setResumeSummary('');
              }}
              title="Upload resume to auto-fill"
              subtitle="PDF, TXT, or MD · up to 4 MB"
            />

            <div>
              <label htmlFor="apply-name" className="block text-xs font-medium text-[#1f2024]">
                Full name
              </label>
              <input
                id="apply-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Maya Lin"
                className="mt-1.5 h-11 w-full rounded-xl border border-[#dfd9d0] bg-white px-3.5 text-sm text-[#1f2024] placeholder:text-[#989ca5]"
                required
              />
            </div>

            <div>
              <label htmlFor="apply-email" className="block text-xs font-medium text-[#1f2024]">
                Email address
              </label>
              <input
                id="apply-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="maya@example.com"
                className="mt-1.5 h-11 w-full rounded-xl border border-[#dfd9d0] bg-white px-3.5 text-sm text-[#1f2024] placeholder:text-[#989ca5]"
                required
              />
            </div>

            <div>
              <label htmlFor="apply-portfolio" className="block text-xs font-medium text-[#1f2024]">
                Portfolio, GitHub, or LinkedIn URL (optional)
              </label>
              <input
                id="apply-portfolio"
                type="url"
                value={portfolioUrl}
                onChange={(e) => setPortfolioUrl(e.target.value)}
                placeholder="https://mayalin.design"
                className="mt-1.5 h-11 w-full rounded-xl border border-[#dfd9d0] bg-white px-3.5 text-sm text-[#1f2024] placeholder:text-[#989ca5]"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="apply-exp" className="block text-xs font-medium text-[#1f2024]">
                  Years exp. (optional)
                </label>
                <input
                  id="apply-exp"
                  type="number"
                  min={0}
                  max={60}
                  step="0.5"
                  value={yearsExperience}
                  onChange={(e) => setYearsExperience(e.target.value)}
                  placeholder="5"
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#dfd9d0] bg-white px-3.5 text-sm font-mono tabular-nums text-[#1f2024] placeholder:text-[#989ca5]"
                />
              </div>

              <div>
                <label htmlFor="apply-salary" className="block text-xs font-medium text-[#1f2024]">
                  Expected comp (optional)
                </label>
                <input
                  id="apply-salary"
                  type="number"
                  min={0}
                  max={100000000}
                  value={expectedSalary}
                  onChange={(e) => setExpectedSalary(e.target.value)}
                  placeholder="1800000"
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#dfd9d0] bg-white px-3.5 text-sm font-mono tabular-nums text-[#1f2024] placeholder:text-[#989ca5]"
                />
              </div>

              <div>
                <label htmlFor="apply-currency" className="block text-xs font-medium text-[#1f2024]">
                  Currency
                </label>
                <select
                  id="apply-currency"
                  value={expectedCurrency}
                  onChange={(e) => setExpectedCurrency(e.target.value as CurrencyCode)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#dfd9d0] bg-white px-3 text-sm text-[#1f2024]"
                >
                  <option value="INR">INR</option>
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="GBP">GBP</option>
                  <option value="CAD">CAD</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="apply-skills" className="block text-xs font-medium text-[#1f2024]">
                Key skills (optional, comma-separated)
              </label>
              <input
                id="apply-skills"
                type="text"
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
                placeholder="React, TypeScript, Design Systems, Node.js"
                className="mt-1.5 h-11 w-full rounded-xl border border-[#dfd9d0] bg-white px-3.5 text-sm text-[#1f2024] placeholder:text-[#989ca5]"
              />
            </div>

            <div>
              <label htmlFor="apply-note" className="block text-xs font-medium text-[#1f2024]">
                Resume summary &amp; introduction note
              </label>
              <textarea
                id="apply-note"
                rows={4}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Share a brief summary of your background, relevant projects, and what drew you to this team..."
                className="mt-1.5 w-full rounded-xl border border-[#dfd9d0] bg-white p-3.5 text-sm leading-relaxed text-[#1f2024] placeholder:text-[#989ca5]"
                required
              />
            </div>

            {error && (
              <p className="rounded-xl bg-[#f6e9e6] px-4 py-2.5 text-xs font-medium text-[#6e2f27]" role="alert">
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="h-11 rounded-full border border-[#e6e2dc] px-5 text-sm font-medium text-[#1f2024] transition-colors hover:bg-[#f1ede7]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-[#2f3b56] px-6 text-sm font-medium text-[#fbf9f7] transition-colors hover:bg-[#222b40] disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {existingApplication ? 'Update Application' : 'Submit Application'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
