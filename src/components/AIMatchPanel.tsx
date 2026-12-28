import {useState, type FormEvent} from 'react';
import {ArrowRight, Loader2, RefreshCw} from 'lucide-react';
import {AI_MATCH_PRESETS, JOBS, formatSalaryRange, getCompanyBySlug} from '../data/catalog';
import {ResumeUploadCard, type SavedResumeData} from './ResumeUploadCard';
import type {AIMatchResponse, JobListing} from '../types';

interface AIMatchPanelProps {
  compact?: boolean;
  onApply: (job: JobListing) => void;
  onOpenDetail: (job: JobListing) => void;
  onOpenCompany: (slug: string) => void;
  appliedJobIds: Set<string>;
}

const FIT_STYLES: Record<string, string> = {
  'Strong match': 'bg-[#e6f0ec] text-[#27443c]',
  'Close match': 'bg-[#e9eef7] text-[#2f3b56]',
  'Growth stretch': 'bg-[#f7f1e1] text-[#5c4b23]',
};

export function AIMatchPanel({
  compact = false,
  onApply,
  onOpenDetail,
  onOpenCompany,
  appliedJobIds,
}: AIMatchPanelProps) {
  const [profile, setProfile] = useState(AI_MATCH_PRESETS[0].text);
  const [discipline, setDiscipline] = useState('Any');
  const [workMode, setWorkMode] = useState('Any');
  const [seniority, setSeniority] = useState('Any');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<AIMatchResponse | null>(null);
  const [uploadedResume, setUploadedResume] = useState<SavedResumeData | null>(null);

  const handleResumeParsed = (data: SavedResumeData) => {
    setUploadedResume(data);
    setError('');
    const parts: string[] = [];
    if (data.headline) {
      parts.push(
        typeof data.yearsExperience === 'number'
          ? `${data.headline} with ${data.yearsExperience} years of experience.`
          : `${data.headline}.`,
      );
    } else if (typeof data.yearsExperience === 'number') {
      parts.push(`${data.yearsExperience} years of professional experience.`);
    }
    if (data.summary) parts.push(data.summary);
    if (data.skills.length > 0) parts.push(`Skills: ${data.skills.join(', ')}.`);
    if (parts.length > 0) {
      setProfile(parts.join(' '));
    }
  };

  const applyPreset = (preset: (typeof AI_MATCH_PRESETS)[number]) => {
    setProfile(preset.text);
    setDiscipline(preset.discipline);
    setWorkMode(preset.workMode);
    setSeniority(preset.seniority);
    setError('');
  };

  const runMatch = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (profile.trim().length < 15) {
      setError('Please describe your background in a sentence or two before matching.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const response = await fetch('/api/match', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          profile: profile.trim(),
          discipline,
          workMode,
          seniority,
          jobs: JOBS.map((j) => ({
            id: j.id,
            title: j.title,
            company: j.companyName,
            department: j.department,
            location: j.location,
            workMode: j.workMode,
            seniority: j.seniority,
            salaryMin: j.salaryMin,
            salaryMax: j.salaryMax,
            summary: j.summary,
            skills: j.skills,
          })),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data?.error ?? 'Could not complete role matching right now.');
        return;
      }

      setResult(data as AIMatchResponse);
    } catch {
      setError('Network error while contacting the AI matcher. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
      {/* Left: Candidate Input Form */}
      <form
        onSubmit={runMatch}
        className={`rounded-3xl border border-[#e6e2dc] bg-white p-6 sm:p-8 ${
          compact ? 'lg:col-span-5' : 'lg:col-span-5'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-2xl font-medium text-[#1f2024]">
            Describe your background
          </h3>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-[#5a5e68]">
          Paste a short resume summary, projects you loved building, or the next challenge
          you want to tackle.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {AI_MATCH_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => applyPreset(preset)}
              className="rounded-full bg-[#f4f1ec] px-3.5 py-1.5 text-xs font-medium text-[#464a54] transition-colors hover:bg-[#e9eef7] hover:text-[#1f2024] whitespace-nowrap"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="mt-4">
          <ResumeUploadCard
            compact
            savedResume={uploadedResume}
            onParsed={handleResumeParsed}
            onClear={() => setUploadedResume(null)}
            title="Upload resume to auto-fill"
            subtitle="PDF, TXT, or MD · up to 4 MB"
          />
        </div>

        <label htmlFor="ai-match-profile" className="sr-only">
          Your background and goals
        </label>
        <textarea
          id="ai-match-profile"
          rows={compact ? 5 : 6}
          value={profile}
          onChange={(e) => setProfile(e.target.value)}
          placeholder="Example: Staff frontend engineer specializing in React, performance, and design systems..."
          className="mt-4 w-full rounded-2xl border border-[#dfd9d0] bg-[#fbf9f7] p-4 text-sm leading-relaxed text-[#1f2024] placeholder:text-[#989ca5]"
        />

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="match-discipline" className="block text-xs font-medium text-[#5a5e68]">
              Discipline
            </label>
            <select
              id="match-discipline"
              value={discipline}
              onChange={(e) => setDiscipline(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-[#dfd9d0] bg-[#fbf9f7] px-3 text-sm text-[#1f2024]"
            >
              <option value="Any">Any</option>
              <option value="Engineering">Engineering</option>
              <option value="Design">Design</option>
              <option value="AI & Data">AI & Data</option>
              <option value="Product">Product</option>
              <option value="Operations">Operations</option>
            </select>
          </div>

          <div>
            <label htmlFor="match-mode" className="block text-xs font-medium text-[#5a5e68]">
              Work mode
            </label>
            <select
              id="match-mode"
              value={workMode}
              onChange={(e) => setWorkMode(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-[#dfd9d0] bg-[#fbf9f7] px-3 text-sm text-[#1f2024]"
            >
              <option value="Any">Any</option>
              <option value="Remote">Remote</option>
              <option value="Hybrid">Hybrid</option>
              <option value="On-site">On-site</option>
            </select>
          </div>

          <div>
            <label htmlFor="match-seniority" className="block text-xs font-medium text-[#5a5e68]">
              Seniority
            </label>
            <select
              id="match-seniority"
              value={seniority}
              onChange={(e) => setSeniority(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-[#dfd9d0] bg-[#fbf9f7] px-3 text-sm text-[#1f2024]"
            >
              <option value="Any">Any</option>
              <option value="Mid-level">Mid-level</option>
              <option value="Senior">Senior</option>
              <option value="Staff">Staff</option>
              <option value="Lead">Lead</option>
            </select>
          </div>
        </div>

        {error && (
          <p className="mt-4 rounded-xl bg-[#f6e9e6] px-4 py-3 text-xs font-medium text-[#6e2f27]" role="alert">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#2f3b56] px-6 text-sm font-medium text-[#fbf9f7] transition-colors hover:bg-[#222b40] disabled:opacity-60"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Analyzing roles...
            </>
          ) : (
            <>
              Match Roles with AI
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </form>

      {/* Right: Results Area */}
      <div className="lg:col-span-7">
        {loading && (
          <div className="rounded-3xl border border-[#e6e2dc] bg-[#f4f1ec]/60 p-8 sm:p-10">
            <p className="font-display text-xl text-[#1f2024]">
              Reviewing {JOBS.length} active roles against your strengths...
            </p>
            <p className="mt-2 text-sm text-[#5a5e68]">
              We look at project craft, domain overlap, seniority expectations, and work-mode
              fit—not just keywords.
            </p>
            <div className="mt-6 space-y-4">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-28 animate-pulse rounded-2xl border border-[#e6e2dc] bg-white/70"
                />
              ))}
            </div>
          </div>
        )}

        {!loading && !result && (
          <div className="flex h-full min-h-[360px] flex-col justify-between rounded-3xl bg-[#e9eef7] p-8 sm:p-10">
            <div>
              <p className="text-xs font-medium text-[#2f3b56]">How matching works</p>
              <h3 className="mt-2 font-display text-3xl font-medium leading-tight text-[#1f2024]">
                Clear explanations for every recommended role.
              </h3>
              <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-[#464a54]">
                Unlike black-box rankings, HireAI surfaces exact overlaps between your
                background and each team’s charter, plus a tailored preparation tip before
                you hit Apply Now.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 border-t border-[#d4dceb] pt-6 sm:grid-cols-3">
              <div>
                <span className="font-display text-lg font-medium text-[#1f2024]">01. Read</span>
                <p className="mt-1 text-xs leading-relaxed text-[#4e5361]">
                  Evaluates real project narratives alongside target role scope.
                </p>
              </div>
              <div>
                <span className="font-display text-lg font-medium text-[#1f2024]">02. Rank</span>
                <p className="mt-1 text-xs leading-relaxed text-[#4e5361]">
                  Groups roles by Strong, Close, or Growth fit—no inflated scores.
                </p>
              </div>
              <div>
                <span className="font-display text-lg font-medium text-[#1f2024]">03. Prepare</span>
                <p className="mt-1 text-xs leading-relaxed text-[#4e5361]">
                  Shares one focused note to strengthen your application message.
                </p>
              </div>
            </div>
          </div>
        )}

        {!loading && result && (
          <div className="space-y-4 animate-fade-up">
            <div className="flex flex-col justify-between gap-3 rounded-2xl bg-[#e6f0ec] p-6 sm:flex-row sm:items-start">
              <div>
                <p className="text-xs font-medium text-[#27443c]">AI Advisor Summary</p>
                <p className="mt-1.5 text-[15px] leading-relaxed text-[#1f2024]">
                  {result.overview}
                </p>
              </div>
              <button
                type="button"
                onClick={() => runMatch()}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 text-xs font-medium text-[#1f2024] transition-colors hover:bg-[#f4f1ec] whitespace-nowrap"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </button>
            </div>

            {result.matches.length === 0 ? (
              <div className="rounded-2xl border border-[#e6e2dc] bg-white p-8 text-center">
                <p className="font-display text-lg text-[#1f2024]">
                  No strong matches returned for these filters.
                </p>
                <p className="mt-2 text-sm text-[#5a5e68]">
                  Try broadening your work mode or seniority preference and run the match
                  again.
                </p>
              </div>
            ) : (
              result.matches.map((match) => {
                const job = JOBS.find((j) => j.id === match.jobId);
                if (!job) return null;
                const company = getCompanyBySlug(job.companySlug);
                const applied = appliedJobIds.has(job.id);

                return (
                  <article
                    key={match.jobId}
                    className="rounded-2xl border border-[#e6e2dc] bg-white p-6 transition-shadow hover:shadow-[0_6px_24px_rgba(31,32,36,0.05)]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5a5e68]">
                          <button
                            type="button"
                            onClick={() => onOpenCompany(job.companySlug)}
                            className="font-medium text-[#1f2024] hover:underline"
                          >
                            {job.companyName}
                          </button>
                          <span aria-hidden="true">·</span>
                          <span>{job.location}</span>
                          <span aria-hidden="true">·</span>
                          <span>{job.workMode}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-[#1f2024] tabular-nums">
                            {formatSalaryRange(job.salaryMin, job.salaryMax, job.currency)}
                          </span>
                        </div>
                        <h4 className="mt-1.5 font-display text-xl font-medium text-[#1f2024]">
                          <button
                            type="button"
                            onClick={() => onOpenDetail(job)}
                            className="text-left hover:text-[#2f3b56]"
                          >
                            {job.title}
                          </button>
                        </h4>
                      </div>

                      <span
                        className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                          FIT_STYLES[match.fitLabel] ?? 'bg-[#e9eef7] text-[#2f3b56]'
                        }`}
                      >
                        {match.fitLabel}
                      </span>
                    </div>

                    <p className="mt-3 text-sm leading-relaxed text-[#464a54]">
                      {match.rationale}
                    </p>

                    {match.alignedSkills.length > 0 && (
                      <p className="mt-3 text-xs text-[#5a5e68]">
                        <span className="font-medium text-[#1f2024]">Aligned skills: </span>
                        {match.alignedSkills.join(' · ')}
                      </p>
                    )}

                    <div
                      className="mt-4 rounded-xl p-3.5 text-xs leading-relaxed text-[#3e424b]"
                      style={{backgroundColor: company?.pastelBg ?? '#f4f1ec'}}
                    >
                      <span className="font-semibold text-[#1f2024]">Application tip: </span>
                      {match.interviewTip}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-end gap-2.5">
                      <button
                        type="button"
                        onClick={() => onOpenDetail(job)}
                        className="inline-flex h-9 items-center rounded-full border border-[#e6e2dc] px-4 text-xs font-medium text-[#1f2024] transition-colors hover:bg-[#f4f1ec]"
                      >
                        Read full role
                      </button>
                      <button
                        type="button"
                        onClick={() => onApply(job)}
                        className={`inline-flex h-9 items-center rounded-full px-4 text-xs font-medium transition-colors ${
                          applied
                            ? 'bg-[#e6f0ec] text-[#27443c]'
                            : 'bg-[#2f3b56] text-[#fbf9f7] hover:bg-[#222b40]'
                        }`}
                      >
                        {applied ? 'Applied' : 'Apply Now'}
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
}
