import {Fragment, useMemo, useState} from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Check,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  ApplicationRecord,
  ApplicationStatus,
  BatchEvaluateResponse,
  EvaluationResult,
  FirestoreJob,
  MatchTier,
  SalaryAlignment,
  SalaryAlignmentStatus,
  ScoringWeights,
  SkillAssessmentStatus,
} from '../types';

interface ApplicantEvaluatorProps {
  job: FirestoreJob;
  applications: ApplicationRecord[];
  evaluations: Record<string, EvaluationResult>;
  busyStatusId: string | null;
  onEvaluationsChange: (
    updater: (prev: Record<string, EvaluationResult>) => Record<string, EvaluationResult>,
  ) => void;
  onStatusChange: (applicationId: string, status: ApplicationStatus) => Promise<void>;
  onClose: () => void;
}

const DEFAULT_WEIGHTS: ScoringWeights = {skills: 55, salary: 25, experience: 20};

type SortKey = 'overall' | 'skills' | 'salary' | 'experience' | 'name' | 'applied';
type TierFilter = 'all' | MatchTier | 'pending';

const TIER_STYLES: Record<MatchTier, string> = {
  'Strong Match': 'bg-[#e6f0ec] text-[#27443c]',
  'Good Match': 'bg-[#e9eef7] text-[#2f3b56]',
  'Partial Match': 'bg-[#f7f1e1] text-[#5c4b23]',
  'Weak Match': 'bg-[#f6e9e6] text-[#6e2f27]',
};

const SALARY_STATUS_STYLES: Record<SalaryAlignmentStatus, string> = {
  within_budget: 'bg-[#e6f0ec] text-[#27443c]',
  below_budget: 'bg-[#e9eef7] text-[#2f3b56]',
  slightly_above_budget: 'bg-[#f7f1e1] text-[#5c4b23]',
  above_budget: 'bg-[#f6e9e6] text-[#6e2f27]',
  currency_mismatch: 'bg-[#efebf5] text-[#4c3e6b]',
  not_specified: 'bg-[#f1ede7] text-[#5a5e68]',
};

const SKILL_STATUS_STYLES: Record<SkillAssessmentStatus, string> = {
  matched: 'bg-[#e6f0ec] text-[#27443c]',
  partial: 'bg-[#f7f1e1] text-[#5c4b23]',
  missing: 'bg-[#f6e9e6] text-[#6e2f27]',
};

function formatCurrency(amount: number, currency = 'INR'): string {
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${Math.round(amount).toLocaleString(currency === 'INR' ? 'en-IN' : 'en-US')}`;
  }
}

function getAppKey(app: ApplicationRecord): string {
  return app.id ?? `${app.jobId}_${app.email}`;
}

function recomputeOverall(ev: EvaluationResult, weights: ScoringWeights): number {
  return Math.max(
    0,
    Math.min(
      100,
      Math.round(
        (ev.skills_score * weights.skills +
          ev.salary_score * weights.salary +
          ev.experience_score * weights.experience) /
          100,
      ),
    ),
  );
}

function mapTier(score: number): MatchTier {
  if (score >= 80) return 'Strong Match';
  if (score >= 65) return 'Good Match';
  if (score >= 45) return 'Partial Match';
  return 'Weak Match';
}

function rebalanceWeights(
  current: ScoringWeights,
  changed: keyof ScoringWeights,
  nextValueRaw: number,
): ScoringWeights {
  const nextVal = Math.max(0, Math.min(100, Math.round(nextValueRaw)));
  const remaining = 100 - nextVal;
  const others = (['skills', 'salary', 'experience'] as const).filter((k) => k !== changed);
  const [firstKey, secondKey] = others;
  const otherSum = current[firstKey] + current[secondKey];

  let firstNext: number;
  let secondNext: number;
  if (otherSum <= 0) {
    firstNext = Math.round(remaining / 2);
    secondNext = remaining - firstNext;
  } else {
    firstNext = Math.round((current[firstKey] / otherSum) * remaining);
    secondNext = remaining - firstNext;
  }

  return {
    ...current,
    [changed]: nextVal,
    [firstKey]: firstNext,
    [secondKey]: secondNext,
  };
}

function buildJobPayload(job: FirestoreJob) {
  return {
    id: job.id,
    title: job.title,
    companyName: job.companyName,
    department: job.department,
    seniority: job.seniority,
    summary: job.summary,
    requiredSkills: job.skills,
    preferredSkills: job.preferredSkills ?? [],
    minExperience: typeof job.minExperience === 'number' ? job.minExperience : null,
    salaryMin: job.salaryMin,
    salaryMax: job.salaryMax,
    currency: job.currency ?? 'INR',
  };
}

function buildApplicantPayload(app: ApplicationRecord) {
  return {
    id: getAppKey(app),
    fullName: app.fullName,
    email: app.email,
    skills: app.skills ?? [],
    resumeSummary: app.resumeSummary?.trim() || app.note,
    yearsExperience: typeof app.yearsExperience === 'number' ? app.yearsExperience : null,
    expectedSalary:
      typeof app.expectedSalary === 'number' && app.expectedSalary > 0
        ? app.expectedSalary
        : null,
    currency: app.expectedCurrency ?? 'INR',
  };
}

function SalaryBandBar({alignment}: {alignment: SalaryAlignment}) {
  const {
    job_salary_min: min,
    job_salary_max: max,
    applicant_salary: expected,
    job_currency: jobCurrency,
    applicant_currency: appCurrency,
    currency_mismatch: mismatch,
    status,
    variance_pct: variancePct,
  } = alignment;

  if (mismatch && expected !== null && min !== null && max !== null) {
    return (
      <div className="rounded-2xl border border-[#dfd9e8] bg-[#efebf5] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium text-[#4c3e6b]">Currency mismatch detected</span>
          <span className="font-mono tabular-nums text-[#4c3e6b]">
            {formatCurrency(expected, appCurrency)} vs. {formatCurrency(min, jobCurrency)}–
            {formatCurrency(max, jobCurrency)}
          </span>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-[#584b75]">
          Convert currencies manually before finalizing compensation fit. A neutral alignment
          score (50) is used in the weighted total.
        </p>
      </div>
    );
  }

  if (expected === null || min === null || max === null || max <= 0) {
    return (
      <div className="rounded-2xl border border-[#e6e2dc] bg-[#fbf9f7] p-4 text-xs text-[#5a5e68]">
        {alignment.explanation}
      </div>
    );
  }

  const domainMin = Math.min(min, expected) * 0.85;
  const domainMax = Math.max(max, expected) * 1.15;
  const span = Math.max(1, domainMax - domainMin);
  const toPct = (val: number) => Math.max(0, Math.min(100, ((val - domainMin) / span) * 100));

  const bandLeft = toPct(min);
  const bandWidth = Math.max(2, toPct(max) - bandLeft);
  const markerLeft = toPct(expected);

  const markerColor =
    status === 'within_budget'
      ? 'bg-[#27443c]'
      : status === 'below_budget'
        ? 'bg-[#2f3b56]'
        : status === 'slightly_above_budget'
          ? 'bg-[#8a6a1f]'
          : 'bg-[#8f382e]';

  return (
    <div className="rounded-2xl border border-[#e6e2dc] bg-[#fbf9f7] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-medium text-[#1f2024]">Expected comp vs. role band</span>
        <span
          className={`rounded-md px-2 py-0.5 font-medium ${SALARY_STATUS_STYLES[status]}`}
        >
          {alignment.label}
          {variancePct !== null && variancePct !== 0 && (
            <span className="ml-1 font-mono tabular-nums">
              ({variancePct > 0 ? `+${variancePct}` : variancePct}%)
            </span>
          )}
        </span>
      </div>

      <div className="relative mt-6 mb-5 h-3 w-full rounded-full bg-[#e9e4dc]">
        {/* Role budget band */}
        <div
          className="absolute top-0 h-3 rounded-full bg-[#c9ddd6]"
          style={{left: `${bandLeft}%`, width: `${bandWidth}%`}}
          title={`Budget band: ${formatCurrency(min, jobCurrency)} – ${formatCurrency(max, jobCurrency)}`}
        />
        {/* Applicant marker */}
        <div
          className="absolute -top-2 flex -translate-x-1/2 flex-col items-center"
          style={{left: `${markerLeft}%`}}
        >
          <span
            className={`whitespace-nowrap rounded px-1.5 py-0.5 font-mono text-[10px] font-medium text-white tabular-nums ${markerColor}`}
          >
            {formatCurrency(expected, appCurrency)}
          </span>
          <span className={`h-5 w-0.5 ${markerColor}`} />
        </div>
      </div>

      <div className="flex items-center justify-between font-mono text-[11px] text-[#5a5e68] tabular-nums">
        <span>
          Floor: <strong className="font-medium text-[#1f2024]">{formatCurrency(min, jobCurrency)}</strong>
        </span>
        <span>
          Ceiling: <strong className="font-medium text-[#1f2024]">{formatCurrency(max, jobCurrency)}</strong>
        </span>
      </div>
    </div>
  );
}

export function ApplicantEvaluator({
  job,
  applications,
  evaluations,
  busyStatusId,
  onEvaluationsChange,
  onStatusChange,
  onClose,
}: ApplicantEvaluatorProps) {
  const [weights, setWeights] = useState<ScoringWeights>(DEFAULT_WEIGHTS);
  const [searchQuery, setSearchQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [sortKey, setSortKey] = useState<SortKey>('overall');
  const [sortDesc, setSortDesc] = useState(true);
  const [evaluatingAll, setEvaluatingAll] = useState(false);
  const [evaluatingRowId, setEvaluatingRowId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [rawJsonIds, setRawJsonIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [partialWarnings, setPartialWarnings] = useState<string[]>([]);

  const jobCurrency = job.currency ?? 'INR';

  const handleWeightSlider = (key: keyof ScoringWeights, val: number) => {
    setWeights((prev) => rebalanceWeights(prev, key, val));
  };

  const handleEvaluateAll = async () => {
    if (applications.length === 0) return;
    setEvaluatingAll(true);
    setErrorMsg('');
    setPartialWarnings([]);

    try {
      const batch = applications.slice(0, 20).map(buildApplicantPayload);
      const response = await fetch('/api/evaluate/batch', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          job: buildJobPayload(job),
          applicants: batch,
          weights,
        }),
      });

      const data = (await response.json()) as Partial<BatchEvaluateResponse> & {
        error?: string;
      };

      if (!response.ok) {
        setErrorMsg(
          data.error || 'Could not evaluate applicants right now. Please try again.',
        );
        return;
      }

      if (Array.isArray(data.results) && data.results.length > 0) {
        onEvaluationsChange((prev) => {
          const next = {...prev};
          for (const ev of data.results!) {
            next[ev.applicant_id] = ev;
          }
          return next;
        });
        setSortKey('overall');
        setSortDesc(true);
      }

      if (Array.isArray(data.errors) && data.errors.length > 0) {
        setPartialWarnings(
          data.errors.map((e) => `${e.applicant_name}: ${e.error}`),
        );
      }
    } catch {
      setErrorMsg('Network error while contacting the evaluation service. Please try again.');
    } finally {
      setEvaluatingAll(false);
    }
  };

  const handleEvaluateOne = async (app: ApplicationRecord) => {
    const appKey = getAppKey(app);
    setEvaluatingRowId(appKey);
    setErrorMsg('');
    try {
      const response = await fetch('/api/evaluate', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          job: buildJobPayload(job),
          applicant: buildApplicantPayload(app),
          weights,
        }),
      });
      const data = (await response.json()) as EvaluationResult & {error?: string};
      if (!response.ok) {
        setErrorMsg(data.error || `Failed to evaluate ${app.fullName}.`);
        return;
      }
      onEvaluationsChange((prev) => ({
        ...prev,
        [data.applicant_id]: data,
      }));
      setExpandedId(appKey);
    } catch {
      setErrorMsg(`Network error while evaluating ${app.fullName}.`);
    } finally {
      setEvaluatingRowId(null);
    }
  };

  // Recompute weighted scores & ranks dynamically when sliders move
  const rankedRows = useMemo(() => {
    const enriched = applications.map((app) => {
      const key = getAppKey(app);
      const rawEval = evaluations[key];
      if (!rawEval) {
        return {
          key,
          app,
          evaluation: null as EvaluationResult | null,
          overall: null as number | null,
          tier: null as MatchTier | null,
          rank: null as number | null,
        };
      }
      const overall = recomputeOverall(rawEval, weights);
      const tier = mapTier(overall);
      const effectiveEval: EvaluationResult = {
        ...rawEval,
        overall_score: overall,
        match_tier: tier,
        weights_used: {...weights},
      };
      return {key, app, evaluation: effectiveEval, overall, tier, rank: null as number | null};
    });

    // Assign competitive rank purely by live overall score among evaluated applicants
    const evaluatedSorted = enriched
      .filter((r) => r.overall !== null)
      .sort((a, b) => (b.overall ?? 0) - (a.overall ?? 0));
    const rankMap = new Map<string, number>();
    evaluatedSorted.forEach((r, idx) => rankMap.set(r.key, idx + 1));

    const withRanks = enriched.map((r) => ({
      ...r,
      rank: rankMap.get(r.key) ?? null,
    }));

    const q = searchQuery.trim().toLowerCase();
    const filtered = withRanks.filter((r) => {
      if (tierFilter === 'pending' && r.tier !== null) return false;
      if (tierFilter !== 'all' && tierFilter !== 'pending' && r.tier !== tierFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        r.app.fullName,
        r.app.email,
        r.app.note,
        ...(r.app.skills ?? []),
        r.evaluation?.compatibility_explanation ?? '',
        ...(r.evaluation?.transferable_skills ?? []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });

    filtered.sort((a, b) => {
      const dir = sortDesc ? -1 : 1;
      if (sortKey === 'name') {
        return a.app.fullName.localeCompare(b.app.fullName) * (sortDesc ? -1 : 1);
      }
      if (sortKey === 'applied') {
        return (Date.parse(a.app.appliedAt) - Date.parse(b.app.appliedAt)) * (sortDesc ? -1 : 1);
      }

      const valA =
        sortKey === 'overall'
          ? a.overall
          : sortKey === 'skills'
            ? (a.evaluation?.skills_score ?? null)
            : sortKey === 'salary'
              ? (a.evaluation?.salary_score ?? null)
              : (a.evaluation?.experience_score ?? null);
      const valB =
        sortKey === 'overall'
          ? b.overall
          : sortKey === 'skills'
            ? (b.evaluation?.skills_score ?? null)
            : sortKey === 'salary'
              ? (b.evaluation?.salary_score ?? null)
              : (b.evaluation?.experience_score ?? null);

      if (valA === null && valB === null) return 0;
      if (valA === null) return 1;
      if (valB === null) return -1;
      return (valA - valB) * (dir === -1 ? -1 : 1);
    });

    return filtered;
  }, [applications, evaluations, weights, searchQuery, tierFilter, sortKey, sortDesc]);

  const evaluatedCount = applications.filter((a) => Boolean(evaluations[getAppKey(a)])).length;

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDesc((d) => !d);
    } else {
      setSortKey(key);
      setSortDesc(key !== 'name');
    }
  };

  const handleCopyJson = async (key: string, payload: EvaluationResult) => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      setCopiedId(key);
      window.setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // Ignore clipboard errors in restricted frames
    }
  };

  return (
    <section
      className="rounded-3xl border border-[#e6e2dc] bg-white p-6 sm:p-7 animate-fade-in"
      aria-label={`Applicant evaluation for ${job.title}`}
    >
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#efebe4] pb-5 md:flex-row md:items-start">
        <div>
          <p className="text-xs text-[#5a5e68]">
            {job.companyName} · {job.department} · {job.seniority} ·{' '}
            <span className="font-mono tabular-nums">
              {formatCurrency(job.salaryMin, jobCurrency)}–
              {formatCurrency(job.salaryMax, jobCurrency)} {jobCurrency}
            </span>
            {typeof job.minExperience === 'number' && (
              <>
                {' '}
                · <span className="tabular-nums">{job.minExperience}+ yrs min</span>
              </>
            )}
          </p>
          <h2 className="mt-1 font-display text-2xl font-medium text-[#1f2024]">
            Applicants &amp; Ranking: {job.title}
          </h2>
          <p className="mt-1 text-xs text-[#5a5e68]">
            <span className="font-mono tabular-nums">{applications.length}</span>{' '}
            {applications.length === 1 ? 'applicant' : 'applicants'} ·{' '}
            <span className="font-mono tabular-nums">{evaluatedCount}</span> evaluated
            {job.skills.length > 0 && ` · Required: ${job.skills.slice(0, 6).join(', ')}`}
            {job.skills.length > 6 && ` +${job.skills.length - 6}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={evaluatingAll || applications.length === 0}
            onClick={handleEvaluateAll}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-[#2f3b56] px-5 text-sm font-medium text-[#fbf9f7] transition-colors hover:bg-[#222b40] disabled:opacity-55 whitespace-nowrap"
          >
            {evaluatingAll ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {evaluatingAll
              ? 'Evaluating...'
              : evaluatedCount > 0
                ? 'Re-rank All'
                : 'Evaluate Applicants / Rank All'}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close applicant evaluator"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#e6e2dc] text-[#1f2024] transition-colors hover:bg-[#f4f1ec]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Errors / Partial warnings */}
      {errorMsg && (
        <div
          className="mt-4 flex items-start gap-2.5 rounded-2xl bg-[#f6e9e6] px-4 py-3 text-xs font-medium text-[#6e2f27]"
          role="alert"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {partialWarnings.length > 0 && (
        <div
          className="mt-3 rounded-2xl bg-[#f7f1e1] px-4 py-3 text-xs text-[#5c4b23]"
          role="alert"
        >
          <p className="font-medium">Some applicants could not be evaluated:</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {partialWarnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {applications.length === 0 ? (
        <div className="mt-6 rounded-2xl bg-[#fbf9f7] p-8 text-center">
          <p className="text-sm text-[#5a5e68]">
            No applications have been submitted to this role yet. Once candidates apply, click
            &ldquo;Evaluate Applicants / Rank All&rdquo; to compare and shortlist them here.
          </p>
        </div>
      ) : (
        <>
          {/* Configurable Scoring Weights */}
          <div className="mt-5 rounded-2xl border border-[#e6e2dc] bg-[#fbf9f7] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-[#1f2024]">
                  Scoring weights (auto-balanced to 100%)
                </h3>
                <p className="text-[11px] text-[#5a5e68]">
                  Adjust sliders to re-rank evaluated candidates instantly without calling the AI again.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWeights({...DEFAULT_WEIGHTS})}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#dfd9d0] bg-white px-3 text-[11px] font-medium text-[#1f2024] hover:bg-[#f4f1ec]"
              >
                <RotateCcw className="h-3 w-3" />
                Reset 55/25/20
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {(
                [
                  {key: 'skills', label: 'Skills'},
                  {key: 'salary', label: 'Salary alignment'},
                  {key: 'experience', label: 'Experience'},
                ] as const
              ).map(({key, label}) => (
                <div key={key}>
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor={`weight-${key}`} className="font-medium text-[#1f2024]">
                      {label}
                    </label>
                    <span className="font-mono font-medium text-[#2f3b56] tabular-nums">
                      {weights[key]}%
                    </span>
                  </div>
                  <input
                    id={`weight-${key}`}
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={weights[key]}
                    onChange={(e) => handleWeightSlider(key, Number(e.target.value))}
                    className="mt-1.5 h-1.5 w-full cursor-pointer accent-[#2f3b56]"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Search, Tier Filter & Sort Controls */}
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#787d87]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, skill, or note..."
                aria-label="Search applicants"
                className="h-9 w-full rounded-xl border border-[#dfd9d0] bg-white pl-9 pr-3 text-xs text-[#1f2024] placeholder:text-[#989ca5]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by match tier"
                value={tierFilter}
                onChange={(e) => setTierFilter(e.target.value as TierFilter)}
                className="h-9 rounded-xl border border-[#dfd9d0] bg-white px-3 text-xs font-medium text-[#1f2024]"
              >
                <option value="all">All tiers</option>
                <option value="Strong Match">Strong Match</option>
                <option value="Good Match">Good Match</option>
                <option value="Partial Match">Partial Match</option>
                <option value="Weak Match">Weak Match</option>
                <option value="pending">Not evaluated</option>
              </select>

              <select
                aria-label="Sort applicants by"
                value={sortKey}
                onChange={(e) => setSortKey(e.target.value as SortKey)}
                className="h-9 rounded-xl border border-[#dfd9d0] bg-white px-3 text-xs font-medium text-[#1f2024]"
              >
                <option value="overall">Sort: Overall</option>
                <option value="skills">Sort: Skills</option>
                <option value="salary">Sort: Salary</option>
                <option value="experience">Sort: Experience</option>
                <option value="name">Sort: Name</option>
                <option value="applied">Sort: Applied date</option>
              </select>

              <button
                type="button"
                onClick={() => setSortDesc((d) => !d)}
                aria-label={sortDesc ? 'Sort ascending' : 'Sort descending'}
                className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#dfd9d0] bg-white px-3 text-xs font-medium text-[#1f2024] hover:bg-[#f4f1ec]"
              >
                <ArrowUpDown className="h-3.5 w-3.5" />
                {sortDesc ? 'Desc' : 'Asc'}
              </button>
            </div>
          </div>

          {/* Ranked Table */}
          <div className="mt-4 overflow-x-auto rounded-2xl border border-[#e6e2dc]">
            <table className="w-full min-w-[820px] border-collapse text-left text-xs">
              <thead className="bg-[#fbf9f7] text-[11px] font-medium uppercase tracking-wide text-[#5a5e68]">
                <tr className="border-b border-[#e6e2dc]">
                  <th className="py-3 pl-4 pr-2 w-14">Rank</th>
                  <th className="py-3 px-2">
                    <button
                      type="button"
                      onClick={() => toggleSort('name')}
                      className="hover:text-[#1f2024]"
                    >
                      Name
                    </button>
                  </th>
                  <th className="py-3 px-2">Match Tier</th>
                  <th className="py-3 px-2 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('overall')}
                      className="hover:text-[#1f2024]"
                    >
                      Overall
                    </button>
                  </th>
                  <th className="py-3 px-2 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('skills')}
                      className="hover:text-[#1f2024]"
                    >
                      Skills
                    </button>
                  </th>
                  <th className="py-3 px-2 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('salary')}
                      className="hover:text-[#1f2024]"
                    >
                      Salary
                    </button>
                  </th>
                  <th className="py-3 px-2 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('experience')}
                      className="hover:text-[#1f2024]"
                    >
                      Experience
                    </button>
                  </th>
                  <th className="py-3 px-2">Expected Comp vs. Budget</th>
                  <th className="py-3 px-2">Review</th>
                  <th className="py-3 pl-2 pr-4 text-right w-20">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-[#efebe4] bg-white">
                {rankedRows.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-8 text-center text-xs text-[#5a5e68]">
                      No applicants match your current search or tier filter.
                    </td>
                  </tr>
                ) : (
                  rankedRows.map(({key, app, evaluation, rank, overall, tier}) => {
                    const isExpanded = expandedId === key;
                    const showJson = Boolean(rawJsonIds[key]);
                    const salAlign = evaluation?.salary_alignment;
                    const isRowBusy = evaluatingRowId === key;

                    return (
                      <Fragment key={key}>
                        <tr
                          onClick={() => setExpandedId(isExpanded ? null : key)}
                          className={`cursor-pointer transition-colors hover:bg-[#fbf9f7] ${
                            isExpanded ? 'bg-[#fbf9f7]' : ''
                          }`}
                        >
                          <td className="py-3.5 pl-4 pr-2 font-mono font-medium text-[#1f2024] tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              {isExpanded ? (
                                <ChevronDown className="h-3.5 w-3.5 text-[#5a5e68]" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5 text-[#5a5e68]" />
                              )}
                              {rank !== null ? `#${rank}` : '—'}
                            </span>
                          </td>

                          <td className="py-3.5 px-2">
                            <p className="font-semibold text-[#1f2024]">{app.fullName}</p>
                            <p className="text-[11px] text-[#5a5e68]">{app.email}</p>
                          </td>

                          <td className="py-3.5 px-2">
                            {tier ? (
                              <span
                                className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${TIER_STYLES[tier]}`}
                              >
                                {tier}
                              </span>
                            ) : (
                              <span className="text-[11px] text-[#787d87]">Pending</span>
                            )}
                          </td>

                          <td className="py-3.5 px-2 text-right font-mono font-semibold text-[#1f2024] tabular-nums">
                            {overall !== null ? overall : '—'}
                          </td>
                          <td className="py-3.5 px-2 text-right font-mono text-[#464a54] tabular-nums">
                            {evaluation ? evaluation.skills_score : '—'}
                          </td>
                          <td className="py-3.5 px-2 text-right font-mono text-[#464a54] tabular-nums">
                            {evaluation ? evaluation.salary_score : '—'}
                          </td>
                          <td className="py-3.5 px-2 text-right font-mono text-[#464a54] tabular-nums">
                            {evaluation ? evaluation.experience_score : '—'}
                          </td>

                          <td className="py-3.5 px-2">
                            {salAlign ? (
                              <div className="space-y-0.5">
                                <span
                                  className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${
                                    SALARY_STATUS_STYLES[salAlign.status]
                                  }`}
                                >
                                  {salAlign.label}
                                  {salAlign.variance_pct !== null &&
                                    salAlign.variance_pct !== 0 && (
                                      <span className="ml-1 font-mono tabular-nums">
                                        {salAlign.variance_pct > 0
                                          ? `+${salAlign.variance_pct}%`
                                          : `${salAlign.variance_pct}%`}
                                      </span>
                                    )}
                                </span>
                                {salAlign.applicant_salary !== null && (
                                  <p className="font-mono text-[11px] text-[#5a5e68] tabular-nums">
                                    {formatCurrency(
                                      salAlign.applicant_salary,
                                      salAlign.applicant_currency,
                                    )}
                                  </p>
                                )}
                              </div>
                            ) : app.expectedSalary ? (
                              <span className="font-mono text-[11px] text-[#5a5e68] tabular-nums">
                                {formatCurrency(
                                  app.expectedSalary,
                                  app.expectedCurrency ?? 'INR',
                                )}
                              </span>
                            ) : (
                              <span className="text-[11px] text-[#787d87]">Not specified</span>
                            )}
                          </td>

                          <td
                            className="py-3.5 px-2"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <select
                              aria-label={`Review status for ${app.fullName}`}
                              value={app.status}
                              disabled={busyStatusId === app.id || !app.id}
                              onChange={(e) =>
                                app.id &&
                                onStatusChange(app.id, e.target.value as ApplicationStatus)
                              }
                              className="h-8 rounded-lg border border-[#dfd9d0] bg-[#fbf9f7] px-2 text-[11px] font-medium text-[#1f2024]"
                            >
                              <option value="Submitted">Submitted</option>
                              <option value="In review">In review</option>
                              <option value="Shortlisted">Shortlisted</option>
                              <option value="Declined">Declined</option>
                            </select>
                          </td>

                          <td
                            className="py-3.5 pl-2 pr-4 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              disabled={isRowBusy || evaluatingAll}
                              onClick={() => handleEvaluateOne(app)}
                              aria-label={`Evaluate ${app.fullName}`}
                              title={evaluation ? 'Re-evaluate applicant' : 'Evaluate applicant'}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#dfd9d0] bg-white text-[#1f2024] transition-colors hover:bg-[#f4f1ec] disabled:opacity-50"
                            >
                              {isRowBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <RefreshCw className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </td>
                        </tr>

                        {/* Expandable Detailed Evaluation Report */}
                        {isExpanded && (
                          <tr className="bg-[#fbf9f7]">
                            <td colSpan={10} className="px-4 py-5 sm:px-6">
                              {!evaluation ? (
                                <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-[#e6e2dc] bg-white p-5 sm:flex-row sm:items-center">
                                  <div className="space-y-1">
                                    <p className="text-sm font-medium text-[#1f2024]">
                                      Not evaluated yet
                                    </p>
                                    <p className="text-xs leading-relaxed text-[#5a5e68]">
                                      {app.note}
                                    </p>
                                    {(app.skills?.length ||
                                      typeof app.yearsExperience === 'number') && (
                                      <p className="pt-1 text-[11px] text-[#5a5e68]">
                                        {typeof app.yearsExperience === 'number' &&
                                          `${app.yearsExperience} yrs experience`}
                                        {typeof app.yearsExperience === 'number' &&
                                          app.skills?.length
                                          ? ' · '
                                          : ''}
                                        {app.skills?.length
                                          ? `Skills: ${app.skills.join(', ')}`
                                          : ''}
                                      </p>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    disabled={isRowBusy || evaluatingAll}
                                    onClick={() => handleEvaluateOne(app)}
                                    className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[#2f3b56] px-4 text-xs font-medium text-[#fbf9f7] disabled:opacity-55"
                                  >
                                    {isRowBusy ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <Sparkles className="h-3.5 w-3.5" />
                                    )}
                                    Evaluate {app.fullName.split(' ')[0]}
                                  </button>
                                </div>
                              ) : (
                                <div className="space-y-5 rounded-2xl border border-[#e6e2dc] bg-white p-5 sm:p-6">
                                  {/* Report Header & Raw JSON Toggle */}
                                  <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div>
                                      <h4 className="font-display text-lg font-medium text-[#1f2024]">
                                        Evaluation Report: {evaluation.applicant_name}
                                      </h4>
                                      <p className="mt-0.5 text-[11px] text-[#5a5e68]">
                                        Evaluated {new Date(evaluation.evaluated_at).toLocaleString()} ·
                                        Weights: {evaluation.weights_used.skills}% skills /{' '}
                                        {evaluation.weights_used.salary}% salary /{' '}
                                        {evaluation.weights_used.experience}% exp
                                      </p>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={() =>
                                        setRawJsonIds((prev) => ({
                                          ...prev,
                                          [key]: !prev[key],
                                        }))
                                      }
                                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#dfd9d0] bg-[#fbf9f7] px-3 text-[11px] font-medium text-[#1f2024] hover:bg-[#f1ede7]"
                                    >
                                      <Code2 className="h-3.5 w-3.5" />
                                      {showJson ? 'Hide Raw JSON' : 'Raw JSON'}
                                    </button>
                                  </div>

                                  {showJson ? (
                                    <div className="relative rounded-xl border border-[#e6e2dc] bg-[#1f2024] p-4">
                                      <button
                                        type="button"
                                        onClick={() => handleCopyJson(key, evaluation)}
                                        className="absolute top-3 right-3 inline-flex h-7 items-center gap-1 rounded-md bg-white/10 px-2.5 text-[11px] font-medium text-[#fbf9f7] hover:bg-white/20"
                                      >
                                        {copiedId === key ? (
                                          <>
                                            <Check className="h-3 w-3" />
                                            Copied
                                          </>
                                        ) : (
                                          <>
                                            <Copy className="h-3 w-3" />
                                            Copy
                                          </>
                                        )}
                                      </button>
                                      <pre className="max-h-96 overflow-auto pr-16 font-mono text-[11px] leading-relaxed text-[#e9eef7]">
                                        {JSON.stringify(evaluation, null, 2)}
                                      </pre>
                                    </div>
                                  ) : (
                                    <>
                                      {/* Compatibility Explanation */}
                                      <div className="rounded-2xl bg-[#e9eef7] p-4">
                                        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#2f3b56]">
                                          Compatibility explanation
                                        </p>
                                        <p className="mt-1.5 text-sm leading-relaxed text-[#1f2024]">
                                          {evaluation.compatibility_explanation}
                                        </p>
                                      </div>

                                      {/* Salary Band Visual Comparison */}
                                      <div className="space-y-2">
                                        <SalaryBandBar alignment={evaluation.salary_alignment} />
                                        {evaluation.salary_commentary && (
                                          <p className="text-xs leading-relaxed text-[#464a54]">
                                            {evaluation.salary_commentary}
                                          </p>
                                        )}
                                      </div>

                                      {/* Skill-by-skill Evidence Table */}
                                      <div>
                                        <h5 className="text-xs font-semibold text-[#1f2024]">
                                          Skill-by-skill evidence
                                        </h5>
                                        <div className="mt-2 overflow-x-auto rounded-xl border border-[#e6e2dc]">
                                          <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                                            <thead className="bg-[#fbf9f7] text-[11px] font-medium text-[#5a5e68]">
                                              <tr className="border-b border-[#e6e2dc]">
                                                <th className="py-2.5 pl-3.5 pr-2">Skill</th>
                                                <th className="py-2.5 px-2 w-24">Priority</th>
                                                <th className="py-2.5 px-2 w-24">Status</th>
                                                <th className="py-2.5 pl-2 pr-3.5">Evidence</th>
                                              </tr>
                                            </thead>
                                            <tbody className="divide-y divide-[#efebe4] bg-white">
                                              {evaluation.skill_assessments.length === 0 ? (
                                                <tr>
                                                  <td
                                                    colSpan={4}
                                                    className="px-3.5 py-4 text-center text-[#5a5e68]"
                                                  >
                                                    No individual skill assessments returned.
                                                  </td>
                                                </tr>
                                              ) : (
                                                evaluation.skill_assessments.map((sa, idx) => (
                                                  <tr key={`${sa.skill}-${idx}`}>
                                                    <td className="py-2.5 pl-3.5 pr-2 font-medium text-[#1f2024]">
                                                      {sa.skill}
                                                    </td>
                                                    <td className="py-2.5 px-2 capitalize text-[#5a5e68]">
                                                      {sa.requirement_type}
                                                    </td>
                                                    <td className="py-2.5 px-2">
                                                      <span
                                                        className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-medium capitalize ${
                                                          SKILL_STATUS_STYLES[sa.status]
                                                        }`}
                                                      >
                                                        {sa.status}
                                                      </span>
                                                    </td>
                                                    <td className="py-2.5 pl-2 pr-3.5 leading-relaxed text-[#464a54]">
                                                      {sa.evidence}
                                                    </td>
                                                  </tr>
                                                ))
                                              )}
                                            </tbody>
                                          </table>
                                        </div>
                                      </div>

                                      {/* Transferable Skills */}
                                      {evaluation.transferable_skills.length > 0 && (
                                        <div>
                                          <h5 className="text-xs font-semibold text-[#1f2024]">
                                            Transferable skills
                                          </h5>
                                          <p className="mt-1 text-xs leading-relaxed text-[#464a54]">
                                            {evaluation.transferable_skills.join(' · ')}
                                          </p>
                                        </div>
                                      )}

                                      {/* Strengths, Risks/Gaps, Interview Focus */}
                                      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                                        <div className="rounded-2xl bg-[#e6f0ec] p-4">
                                          <h5 className="text-xs font-semibold text-[#27443c]">
                                            Strengths
                                          </h5>
                                          <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-[#2c3b36]">
                                            {evaluation.strengths.map((item, i) => (
                                              <li key={i}>{item}</li>
                                            ))}
                                          </ul>
                                        </div>

                                        <div className="rounded-2xl bg-[#f6e9e6] p-4">
                                          <h5 className="text-xs font-semibold text-[#6e2f27]">
                                            Risks &amp; gaps
                                          </h5>
                                          <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-[#4f2c27]">
                                            {evaluation.risks_and_gaps.map((item, i) => (
                                              <li key={i}>{item}</li>
                                            ))}
                                          </ul>
                                        </div>

                                        <div className="rounded-2xl bg-[#f7f1e1] p-4">
                                          <h5 className="text-xs font-semibold text-[#5c4b23]">
                                            Interview focus areas
                                          </h5>
                                          <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-[#4a3e22]">
                                            {evaluation.interview_focus_areas.map((item, i) => (
                                              <li key={i}>{item}</li>
                                            ))}
                                          </ul>
                                        </div>
                                      </div>

                                      {/* Applicant profile link & original note */}
                                      <div className="border-t border-[#efebe4] pt-3 text-xs text-[#5a5e68]">
                                        <p className="leading-relaxed">
                                          <strong className="font-medium text-[#1f2024]">
                                            Submitted summary:
                                          </strong>{' '}
                                          {app.note}
                                        </p>
                                        {app.portfolioUrl && (
                                          <p className="mt-1 break-all text-[#2f3b56]">
                                            {app.portfolioUrl}
                                          </p>
                                        )}
                                      </div>
                                    </>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
