import {useState} from 'react';
import {AIMatchPanel} from '../components/AIMatchPanel';
import {ApplicantEvaluator} from '../components/ApplicantEvaluator';
import {QuickEvaluatePanel} from '../components/QuickEvaluatePanel';
import {getFriendlyFirestoreMessage, updateApplicationStatus} from '../lib/firestore';
import type {
  ApplicationRecord,
  ApplicationStatus,
  EvaluationResult,
  FirestoreJob,
  JobListing,
  RouteView,
  UserProfile,
} from '../types';

interface MatchPageProps {
  initialTab?: 'candidate' | 'recruiter';
  appliedJobIds: Set<string>;
  userProfile: UserProfile | null;
  employerJobs: FirestoreJob[];
  employerApplications: ApplicationRecord[];
  onApply: (job: JobListing) => void;
  onOpenDetail: (job: JobListing) => void;
  onOpenCompany: (slug: string) => void;
  onNavigate: (view: RouteView) => void;
}

export function MatchPage({
  initialTab = 'candidate',
  appliedJobIds,
  userProfile,
  employerJobs,
  employerApplications,
  onApply,
  onOpenDetail,
  onOpenCompany,
  onNavigate,
}: MatchPageProps) {
  const [tab, setTab] = useState<'candidate' | 'recruiter'>(initialTab);
  const [selectedJobId, setSelectedJobId] = useState<string>('');
  const [evaluationsByJob, setEvaluationsByJob] = useState<
    Record<string, Record<string, EvaluationResult>>
  >({});
  const [busyStatusId, setBusyStatusId] = useState<string | null>(null);
  const [statusError, setStatusError] = useState('');

  const isEmployerWithJobs = userProfile?.role === 'employer' && employerJobs.length > 0;
  const activeJob = isEmployerWithJobs
    ? (employerJobs.find((j) => j.id === selectedJobId) ?? employerJobs[0])
    : null;

  const handleStatusChange = async (applicationId: string, nextStatus: ApplicationStatus) => {
    setStatusError('');
    setBusyStatusId(applicationId);
    try {
      await updateApplicationStatus(applicationId, nextStatus);
    } catch (err) {
      setStatusError(getFriendlyFirestoreMessage(err));
    } finally {
      setBusyStatusId(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-6 py-12 lg:py-16">
      <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-[#2f3b56]">
            {tab === 'recruiter' ? 'Recruiter Evaluation Studio' : 'AI Matching Studio'}
          </p>
          <h1 className="mt-2 font-display text-4xl font-medium tracking-tight text-[#1f2024] sm:text-5xl">
            {tab === 'recruiter'
              ? 'Evaluate and rank applicants'
              : 'Match your craft to the right team'}
          </h1>
          <p className="mt-3 text-base leading-relaxed text-[#5a5e68]">
            {tab === 'recruiter'
              ? 'Compare candidates against required skills, experience, and salary bands with transparent evidence tables and adjustable scoring weights.'
              : 'Tell us what you have built and what kind of work excites you next. Our matcher evaluates active partner roles and explains each fit clearly.'}
          </p>
        </div>

        <div
          className="inline-flex shrink-0 self-start rounded-full border border-[#e6e2dc] bg-[#f1ede7] p-1 md:self-auto"
          role="tablist"
          aria-label="AI matching mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'candidate'}
            onClick={() => setTab('candidate')}
            className={`rounded-full px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'candidate'
                ? 'bg-white text-[#1f2024] shadow-sm'
                : 'text-[#5a5e68] hover:text-[#1f2024]'
            }`}
          >
            Match My Profile
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'recruiter'}
            onClick={() => setTab('recruiter')}
            className={`rounded-full px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'recruiter'
                ? 'bg-[#2f3b56] text-[#fbf9f7] shadow-sm'
                : 'text-[#5a5e68] hover:text-[#1f2024]'
            }`}
          >
            Rank Applicants
          </button>
        </div>
      </div>

      <div className="mt-10 space-y-6">
        {tab === 'candidate' ? (
          <AIMatchPanel
            onApply={onApply}
            onOpenDetail={onOpenDetail}
            onOpenCompany={onOpenCompany}
            appliedJobIds={appliedJobIds}
          />
        ) : isEmployerWithJobs && activeJob ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e6e2dc] bg-[#fbf9f7] px-5 py-3.5">
              <div className="flex flex-wrap items-center gap-3">
                <label htmlFor="match-job-select" className="text-xs font-medium text-[#1f2024]">
                  Evaluating applicants for:
                </label>
                <select
                  id="match-job-select"
                  value={activeJob.id}
                  onChange={(e) => setSelectedJobId(e.target.value)}
                  className="h-9 rounded-xl border border-[#dfd9d0] bg-white px-3 text-xs font-medium text-[#1f2024]"
                >
                  {employerJobs.map((j) => {
                    const count = employerApplications.filter((a) => a.jobId === j.id).length;
                    return (
                      <option key={j.id} value={j.id}>
                        {j.title} ({count} {count === 1 ? 'applicant' : 'applicants'})
                      </option>
                    );
                  })}
                </select>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="text-xs font-medium text-[#2f3b56] hover:underline"
              >
                Manage Jobs in Dashboard
              </button>
            </div>

            {statusError && (
              <p className="rounded-xl bg-[#f6e9e6] px-4 py-2.5 text-xs font-medium text-[#6e2f27]">
                {statusError}
              </p>
            )}

            <ApplicantEvaluator
              job={activeJob}
              applications={employerApplications.filter((a) => a.jobId === activeJob.id)}
              evaluations={evaluationsByJob[activeJob.id] ?? {}}
              busyStatusId={busyStatusId}
              onEvaluationsChange={(updater) =>
                setEvaluationsByJob((prev) => ({
                  ...prev,
                  [activeJob.id]: updater(prev[activeJob.id] ?? {}),
                }))
              }
              onStatusChange={handleStatusChange}
              onClose={() => setTab('candidate')}
            />
          </>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-col justify-between gap-4 rounded-2xl bg-[#e9eef7] p-5 sm:flex-row sm:items-center">
              <div>
                <p className="text-sm font-medium text-[#1f2024]">
                  {userProfile?.role === 'employer'
                    ? 'Post a job in your dashboard to batch-rank live applicants.'
                    : 'Run a single evaluation below, or open an Employer Dashboard to batch-rank applicants.'}
                </p>
                <p className="mt-1 text-xs text-[#464a54]">
                  Employer accounts automatically load all incoming applications for every job post.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(userProfile ? 'dashboard' : 'join')}
                className="h-9 shrink-0 rounded-full bg-[#2f3b56] px-5 text-xs font-medium text-[#fbf9f7] whitespace-nowrap"
              >
                {userProfile ? 'Open Dashboard' : 'Employer Sign In'}
              </button>
            </div>

            <QuickEvaluatePanel />
          </div>
        )}
      </div>
    </div>
  );
}
