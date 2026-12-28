import {useState, type FormEvent} from 'react';
import {
  AlertCircle,
  Check,
  Code2,
  Copy,
  Loader2,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type {
  CurrencyCode,
  EvaluationResult,
  MatchTier,
  SalaryAlignmentStatus,
  ScoringWeights,
  SkillAssessmentStatus,
} from '../types';

const DEFAULT_WEIGHTS: ScoringWeights = {skills: 55, salary: 25, experience: 20};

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

export function QuickEvaluatePanel() {
  const [jobTitle, setJobTitle] = useState('');
  const [jobSummary, setJobSummary] = useState('');
  const [requiredSkills, setRequiredSkills] = useState('');
  const [preferredSkills, setPreferredSkills] = useState('');
  const [minExperience, setMinExperience] = useState('');
  const [salaryMin, setSalaryMin] = useState('');
  const [salaryMax, setSalaryMax] = useState('');
  const [jobCurrency, setJobCurrency] = useState<CurrencyCode>('INR');

  const [candidateName, setCandidateName] = useState('');
  const [candidateSkills, setCandidateSkills] = useState('');
  const [candidateYears, setCandidateYears] = useState('');
  const [candidateSalary, setCandidateSalary] = useState('');
  const [candidateCurrency, setCandidateCurrency] = useState<CurrencyCode>('INR');
  const [candidateSummary, setCandidateSummary] = useState('');

  const [weights, setWeights] = useState<ScoringWeights>(DEFAULT_WEIGHTS);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<EvaluationResult | null>(null);
  const [showJson, setShowJson] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await fetch('/api/evaluate', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          job: {
            id: 'quick-eval-job',
            title: jobTitle.trim(),
            summary: jobSummary.trim(),
            requiredSkills: requiredSkills
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
            preferredSkills: preferredSkills
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
            minExperience: minExperience.trim() !== '' ? Number(minExperience) : null,
            salaryMin: salaryMin.trim() !== '' ? Number(salaryMin) : null,
            salaryMax: salaryMax.trim() !== '' ? Number(salaryMax) : null,
            currency: jobCurrency,
          },
          applicant: {
            id: 'quick-eval-applicant',
            fullName: candidateName.trim(),
            skills: candidateSkills
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
            resumeSummary: candidateSummary.trim(),
            yearsExperience: candidateYears.trim() !== '' ? Number(candidateYears) : null,
            expectedSalary: candidateSalary.trim() !== '' ? Number(candidateSalary) : null,
            currency: candidateCurrency,
          },
          weights,
        }),
      });

      const data = (await response.json()) as EvaluationResult & {error?: string};
      if (!response.ok) {
        setError(data.error || 'Could not evaluate candidate right now.');
        return;
      }
      setResult(data);
      setShowJson(false);
    } catch {
      setError('Network error while contacting /api/evaluate. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const liveOverall = result ? recomputeOverall(result, weights) : null;
  const liveTier = liveOverall !== null ? mapTier(liveOverall) : null;

  const handleCopyJson = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(
        JSON.stringify(
          {
            ...result,
            overall_score: liveOverall ?? result.overall_score,
            match_tier: liveTier ?? result.match_tier,
            weights_used: weights,
          },
          null,
          2,
        ),
      );
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const renderSalaryBar = (ev: EvaluationResult) => {
    const a = ev.salary_alignment;
    if (
      a.currency_mismatch &&
      a.applicant_salary !== null &&
      a.job_salary_min !== null &&
      a.job_salary_max !== null
    ) {
      return (
        <div className="rounded-2xl border border-[#dfd9e8] bg-[#efebf5] p-4 text-xs text-[#4c3e6b]">
          <strong>Currency mismatch:</strong> {formatCurrency(a.applicant_salary, a.applicant_currency)}{' '}
          vs. {formatCurrency(a.job_salary_min, a.job_currency)}–
          {formatCurrency(a.job_salary_max, a.job_currency)}. Neutral score (50) applied.
        </div>
      );
    }
    if (
      a.applicant_salary === null ||
      a.job_salary_min === null ||
      a.job_salary_max === null ||
      a.job_salary_max <= 0
    ) {
      return (
        <div className="rounded-2xl border border-[#e6e2dc] bg-[#fbf9f7] p-4 text-xs text-[#5a5e68]">
          {a.explanation}
        </div>
      );
    }

    const domainMin = Math.min(a.job_salary_min, a.applicant_salary) * 0.85;
    const domainMax = Math.max(a.job_salary_max, a.applicant_salary) * 1.15;
    const span = Math.max(1, domainMax - domainMin);
    const toPct = (val: number) => Math.max(0, Math.min(100, ((val - domainMin) / span) * 100));
    const bandLeft = toPct(a.job_salary_min);
    const bandWidth = Math.max(2, toPct(a.job_salary_max) - bandLeft);
    const markerLeft = toPct(a.applicant_salary);
    const markerColor =
      a.status === 'within_budget'
        ? 'bg-[#27443c]'
        : a.status === 'below_budget'
          ? 'bg-[#2f3b56]'
          : a.status === 'slightly_above_budget'
            ? 'bg-[#8a6a1f]'
            : 'bg-[#8f382e]';

    return (
      <div className="rounded-2xl border border-[#e6e2dc] bg-[#fbf9f7] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium text-[#1f2024]">Expected comp vs. role band</span>
          <span className={`rounded-md px-2 py-0.5 font-medium ${SALARY_STATUS_STYLES[a.status]}`}>
            {a.label}
            {a.variance_pct !== null && a.variance_pct !== 0 && (
              <span className="ml-1 font-mono tabular-nums">
                ({a.variance_pct > 0 ? `+${a.variance_pct}` : a.variance_pct}%)
              </span>
            )}
          </span>
        </div>
        <div className="relative mt-6 mb-5 h-3 w-full rounded-full bg-[#e9e4dc]">
          <div
            className="absolute top-0 h-3 rounded-full bg-[#c9ddd6]"
            style={{left: `${bandLeft}%`, width: `${bandWidth}%`}}
          />
          <div
            className="absolute -top-2 flex -translate-x-1/2 flex-col items-center"
            style={{left: `${markerLeft}%`}}
          >
            <span
              className={`whitespace-nowrap rounded px-1.5 py-0.5 font-mono text-[10px] font-medium text-white tabular-nums ${markerColor}`}
            >
              {formatCurrency(a.applicant_salary, a.applicant_currency)}
            </span>
            <span className={`h-5 w-0.5 ${markerColor}`} />
          </div>
        </div>
        <div className="flex items-center justify-between font-mono text-[11px] text-[#5a5e68] tabular-nums">
          <span>Floor: {formatCurrency(a.job_salary_min, a.job_currency)}</span>
          <span>Ceiling: {formatCurrency(a.job_salary_max, a.job_currency)}</span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSubmit}
        className="rounded-3xl border border-[#e6e2dc] bg-white p-6 sm:p-8 space-y-6"
        noValidate
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Job Description Inputs */}
          <div className="space-y-3.5 rounded-2xl border border-[#efebe4] bg-[#fbf9f7] p-5">
            <h2 className="font-display text-xl font-medium text-[#1f2024]">Role details</h2>
            <div>
              <label htmlFor="qe-job-title" className="block text-xs font-medium text-[#1f2024]">
                Job title
              </label>
              <input
                id="qe-job-title"
                type="text"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="Senior Frontend Engineer"
                className="mt-1 h-10 w-full rounded-xl border border-[#dfd9d0] bg-white px-3 text-sm text-[#1f2024]"
                required
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="qe-req-skills" className="block text-xs font-medium text-[#1f2024]">
                  Required skills
                </label>
                <input
                  id="qe-req-skills"
                  type="text"
                  value={requiredSkills}
                  onChange={(e) => setRequiredSkills(e.target.value)}
                  placeholder="React, TypeScript, CSS"
                  className="mt-1 h-10 w-full rounded-xl border border-[#dfd9d0] bg-white px-3 text-sm text-[#1f2024]"
                />
              </div>
              <div>
                <label htmlFor="qe-pref-skills" className="block text-xs font-medium text-[#1f2024]">
                  Preferred skills
                </label>
                <input
                  id="qe-pref-skills"
                  type="text"
                  value={preferredSkills}
                  onChange={(e) => setPreferredSkills(e.target.value)}
                  placeholder="GraphQL, Design Systems"
                  className="mt-1 h-10 w-full rounded-xl border border-[#dfd9d0] bg-white px-3 text-sm text-[#1f2024]"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label htmlFor="qe-min-exp" className="block text-xs font-medium text-[#1f2024]">
                  Min yrs
                </label>
                <input
                  id="qe-min-exp"
                  type="number"
                  min={0}
                  max={40}
                  value={minExperience}
                  onChange={(e) => setMinExperience(e.target.value)}
                  placeholder="5"
                  className="mt-1 h-10 w-full rounded-xl border border-[#dfd9d0] bg-white px-3 text-sm font-mono tabular-nums text-[#1f2024]"
                />
              </div>
              <div>
                <label htmlFor="qe-sal-min" className="block text-xs font-medium text-[#1f2024]">
                  Min comp
                </label>
                <input
                  id="qe-sal-min"
                  type="number"
                  min={0}
                  value={salaryMin}
                  onChange={(e) => setSalaryMin(e.target.value)}
                  placeholder="140000"
                  className="mt-1 h-10 w-full rounded-xl border border-[#dfd9d0] bg-white px-3 text-sm font-mono tabular-nums text-[#1f2024]"
                />
              </div>
              <div>
                <label htmlFor="qe-sal-max" className="block text-xs font-medium text-[#1f2024]">
                  Max comp
                </label>
                <input
                  id="qe-sal-max"
                  type="number"
                  min={0}
                  value={salaryMax}
                  onChange={(e) => setSalaryMax(e.target.value)}
                  placeholder="180000"
                  className="mt-1 h-10 w-full rounded-xl border border-[#dfd9d0] bg-white px-3 text-sm font-mono tabular-nums text-[#1f2024]"
                />
              </div>
              <div>
                <label htmlFor="qe-job-curr" className="block text-xs font-medium text-[#1f2024]">
                  Currency
                </label>
                <select
                  id="qe-job-curr"
                  value={jobCurrency}
                  onChange={(e) => setJobCurrency(e.target.value as CurrencyCode)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#dfd9d0] bg-white px-2.5 text-sm text-[#1f2024]"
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
              <label htmlFor="qe-job-summary" className="block text-xs font-medium text-[#1f2024]">
                Job description summary
              </label>
              <textarea
                id="qe-job-summary"
                rows={4}
                value={jobSummary}
                onChange={(e) => setJobSummary(e.target.value)}
                placeholder="Paste core responsibilities, scope, and must-have qualifications..."
                className="mt-1 w-full rounded-xl border border-[#dfd9d0] bg-white p-3 text-sm text-[#1f2024]"
                required
              />
            </div>
          </div>

          {/* Applicant Inputs */}
          <div className="space-y-3.5 rounded-2xl border border-[#efebe4] bg-[#fbf9f7] p-5">
            <h2 className="font-display text-xl font-medium text-[#1f2024]">Applicant profile</h2>
            <div>
              <label htmlFor="qe-cand-name" className="block text-xs font-medium text-[#1f2024]">
                Candidate name
              </label>
              <input
                id="qe-cand-name"
                type="text"
                value={candidateName}
                onChange={(e) => setCandidateName(e.target.value)}
                placeholder="Maya Lin"
                className="mt-1 h-10 w-full rounded-xl border border-[#dfd9d0] bg-white px-3 text-sm text-[#1f2024]"
                required
              />
            </div>
            <div>
              <label htmlFor="qe-cand-skills" className="block text-xs font-medium text-[#1f2024]">
                Candidate skills (comma-separated)
              </label>
              <input
                id="qe-cand-skills"
                type="text"
                value={candidateSkills}
                onChange={(e) => setCandidateSkills(e.target.value)}
                placeholder="React, TypeScript, Tailwind CSS, GraphQL"
                className="mt-1 h-10 w-full rounded-xl border border-[#dfd9d0] bg-white px-3 text-sm text-[#1f2024]"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="qe-cand-yrs" className="block text-xs font-medium text-[#1f2024]">
                  Years exp.
                </label>
                <input
                  id="qe-cand-yrs"
                  type="number"
                  min={0}
                  max={60}
                  step="0.5"
                  value={candidateYears}
                  onChange={(e) => setCandidateYears(e.target.value)}
                  placeholder="6"
                  className="mt-1 h-10 w-full rounded-xl border border-[#dfd9d0] bg-white px-3 text-sm font-mono tabular-nums text-[#1f2024]"
                />
              </div>
              <div>
                <label htmlFor="qe-cand-sal" className="block text-xs font-medium text-[#1f2024]">
                  Expected comp
                </label>
                <input
                  id="qe-cand-sal"
                  type="number"
                  min={0}
                  value={candidateSalary}
                  onChange={(e) => setCandidateSalary(e.target.value)}
                  placeholder="170000"
                  className="mt-1 h-10 w-full rounded-xl border border-[#dfd9d0] bg-white px-3 text-sm font-mono tabular-nums text-[#1f2024]"
                />
              </div>
              <div>
                <label htmlFor="qe-cand-curr" className="block text-xs font-medium text-[#1f2024]">
                  Currency
                </label>
                <select
                  id="qe-cand-curr"
                  value={candidateCurrency}
                  onChange={(e) => setCandidateCurrency(e.target.value as CurrencyCode)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#dfd9d0] bg-white px-2.5 text-sm text-[#1f2024]"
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
              <label htmlFor="qe-cand-summary" className="block text-xs font-medium text-[#1f2024]">
                Resume summary
              </label>
              <textarea
                id="qe-cand-summary"
                rows={4}
                value={candidateSummary}
                onChange={(e) => setCandidateSummary(e.target.value)}
                placeholder="Paste candidate background, achievements, and relevant projects..."
                className="mt-1 w-full rounded-xl border border-[#dfd9d0] bg-white p-3 text-sm text-[#1f2024]"
                required
              />
            </div>
          </div>
        </div>

        {/* Weight sliders */}
        <div className="rounded-2xl border border-[#e6e2dc] bg-[#fbf9f7] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#1f2024]">
              Scoring weights (auto-balanced to 100%)
            </span>
            <button
              type="button"
              onClick={() => setWeights({...DEFAULT_WEIGHTS})}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#dfd9d0] bg-white px-3 text-[11px] font-medium text-[#1f2024] hover:bg-[#f4f1ec]"
            >
              <RotateCcw className="h-3 w-3" />
              Reset 55/25/20
            </button>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {(
              [
                {key: 'skills', label: 'Skills'},
                {key: 'salary', label: 'Salary alignment'},
                {key: 'experience', label: 'Experience'},
              ] as const
            ).map(({key, label}) => (
              <div key={key}>
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor={`qe-weight-${key}`} className="font-medium text-[#1f2024]">
                    {label}
                  </label>
                  <span className="font-mono font-medium text-[#2f3b56] tabular-nums">
                    {weights[key]}%
                  </span>
                </div>
                <input
                  id={`qe-weight-${key}`}
                  type="range"
                  min={0}
                  max={100}
                  value={weights[key]}
                  onChange={(e) =>
                    setWeights((prev) => rebalanceWeights(prev, key, Number(e.target.value)))
                  }
                  className="mt-1.5 h-1.5 w-full cursor-pointer accent-[#2f3b56]"
                />
              </div>
            ))}
          </div>
        </div>

        {error && (
          <div
            className="flex items-start gap-2 rounded-2xl bg-[#f6e9e6] px-4 py-3 text-xs font-medium text-[#6e2f27]"
            role="alert"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-[#2f3b56] px-7 text-sm font-medium text-[#fbf9f7] transition-colors hover:bg-[#222b40] disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {loading ? 'Evaluating...' : 'Evaluate Candidate'}
          </button>
        </div>
      </form>

      {result && liveOverall !== null && liveTier && (
        <div className="space-y-5 rounded-3xl border border-[#e6e2dc] bg-white p-6 sm:p-8 animate-fade-in">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-2xl font-medium text-[#1f2024]">
                  {result.applicant_name}
                </h3>
                <span className={`rounded-md px-2.5 py-0.5 text-xs font-medium ${TIER_STYLES[liveTier]}`}>
                  {liveTier}
                </span>
              </div>
              <p className="mt-1 font-mono text-xs text-[#5a5e68] tabular-nums">
                Overall {liveOverall} · Skills {result.skills_score} · Salary {result.salary_score} ·
                Experience {result.experience_score}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowJson((v) => !v)}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#dfd9d0] bg-[#fbf9f7] px-3.5 text-xs font-medium text-[#1f2024]"
            >
              <Code2 className="h-3.5 w-3.5" />
              {showJson ? 'Hide Raw JSON' : 'Raw JSON'}
            </button>
          </div>

          {showJson ? (
            <div className="relative rounded-xl border border-[#e6e2dc] bg-[#1f2024] p-4">
              <button
                type="button"
                onClick={handleCopyJson}
                className="absolute top-3 right-3 inline-flex h-7 items-center gap-1 rounded-md bg-white/10 px-2.5 text-[11px] font-medium text-[#fbf9f7]"
              >
                {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <pre className="max-h-96 overflow-auto pr-16 font-mono text-[11px] leading-relaxed text-[#e9eef7]">
                {JSON.stringify(
                  {...result, overall_score: liveOverall, match_tier: liveTier, weights_used: weights},
                  null,
                  2,
                )}
              </pre>
            </div>
          ) : (
            <>
              <div className="rounded-2xl bg-[#e9eef7] p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#2f3b56]">
                  Compatibility explanation
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[#1f2024]">
                  {result.compatibility_explanation}
                </p>
              </div>

              <div className="space-y-2">
                {renderSalaryBar(result)}
                {result.salary_commentary && (
                  <p className="text-xs leading-relaxed text-[#464a54]">{result.salary_commentary}</p>
                )}
              </div>

              <div className="overflow-x-auto rounded-xl border border-[#e6e2dc]">
                <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                  <thead className="bg-[#fbf9f7] text-[11px] font-medium text-[#5a5e68]">
                    <tr className="border-b border-[#e6e2dc]">
                      <th className="py-2.5 pl-3.5 pr-2">Skill</th>
                      <th className="py-2.5 px-2 w-24">Priority</th>
                      <th className="py-2.5 px-2 w-24">Status</th>
                      <th className="py-2.5 pl-2 pr-3.5">Evidence</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#efebe4]">
                    {result.skill_assessments.map((sa, idx) => (
                      <tr key={`${sa.skill}-${idx}`}>
                        <td className="py-2.5 pl-3.5 pr-2 font-medium text-[#1f2024]">{sa.skill}</td>
                        <td className="py-2.5 px-2 capitalize text-[#5a5e68]">{sa.requirement_type}</td>
                        <td className="py-2.5 px-2">
                          <span
                            className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-medium capitalize ${
                              SKILL_STATUS_STYLES[sa.status]
                            }`}
                          >
                            {sa.status}
                          </span>
                        </td>
                        <td className="py-2.5 pl-2 pr-3.5 text-[#464a54]">{sa.evidence}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="rounded-2xl bg-[#e6f0ec] p-4">
                  <h4 className="text-xs font-semibold text-[#27443c]">Strengths</h4>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-relaxed text-[#2c3b36]">
                    {result.strengths.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-2xl bg-[#f6e9e6] p-4">
                  <h4 className="text-xs font-semibold text-[#6e2f27]">Risks &amp; gaps</h4>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-relaxed text-[#4f2c27]">
                    {result.risks_and_gaps.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-2xl bg-[#f7f1e1] p-4">
                  <h4 className="text-xs font-semibold text-[#5c4b23]">Interview focus areas</h4>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-relaxed text-[#4a3e22]">
                    {result.interview_focus_areas.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
