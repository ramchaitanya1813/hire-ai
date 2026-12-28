import {useMemo, useState} from 'react';
import {Mic, Search, MapPin, X} from 'lucide-react';
import {JobCard} from '../components/JobCard';
import {filterJobsByCriteria} from '../utils/regionMatch';
import type {
  ApplicationRecord,
  Department,
  JobListing,
  RouteView,
  Seniority,
  WorkMode,
} from '../types';

interface JobsPageProps {
  jobs: JobListing[];
  initialQuery: string;
  initialLocation: string;
  initialDepartment?: 'All' | Department;
  initialWorkMode?: 'All' | WorkMode;
  initialSeniority?: 'All' | Seniority;
  initialMinSalary?: number | null;
  savedJobIds: Set<string>;
  applications: ApplicationRecord[];
  onToggleSave: (jobId: string) => void;
  onOpenDetail: (job: JobListing) => void;
  onApply: (job: JobListing) => void;
  onOpenCompany: (slug: string) => void;
  onNavigate: (view: RouteView) => void;
  onOpenVoiceAssistant?: () => void;
}

const DEPARTMENTS: Array<'All' | Department> = [
  'All',
  'Engineering',
  'Design',
  'AI & Data',
  'Product',
  'Operations',
];

const WORK_MODES: Array<'All' | WorkMode> = ['All', 'Remote', 'Hybrid', 'On-site'];
const SENIORITIES: Array<'All' | Seniority> = ['All', 'Mid-level', 'Senior', 'Staff', 'Lead'];
const SALARY_FLOORS: Array<{label: string; value: number | null}> = [
  {label: 'Any CTC', value: null},
  {label: '₹15L+', value: 1500000},
  {label: '₹20L+', value: 2000000},
  {label: '₹25L+', value: 2500000},
  {label: '₹30L+', value: 3000000},
  {label: '₹40L+', value: 4000000},
];

export function JobsPage({
  jobs,
  initialQuery,
  initialLocation,
  initialDepartment = 'All',
  initialWorkMode = 'All',
  initialSeniority = 'All',
  initialMinSalary = null,
  savedJobIds,
  applications,
  onToggleSave,
  onOpenDetail,
  onApply,
  onOpenCompany,
  onNavigate,
  onOpenVoiceAssistant,
}: JobsPageProps) {
  const [query, setQuery] = useState(initialQuery);
  const [locationQuery, setLocationQuery] = useState(initialLocation);
  const [department, setDepartment] = useState<'All' | Department>(initialDepartment);
  const [workMode, setWorkMode] = useState<'All' | WorkMode>(initialWorkMode);
  const [seniority, setSeniority] = useState<'All' | Seniority>(initialSeniority);
  const [minSalary, setMinSalary] = useState<number | null>(initialMinSalary);
  const [sortBy, setSortBy] = useState<'newest' | 'salary'>('newest');
  const [tab, setTab] = useState<'all' | 'saved' | 'applied'>('all');

  const appliedMap = useMemo(() => {
    const map = new Map<string, ApplicationRecord>();
    for (const app of applications) map.set(app.jobId, app);
    return map;
  }, [applications]);

  const appliedIds = useMemo(() => new Set(appliedMap.keys()), [appliedMap]);

  const filteredJobs = useMemo(() => {
    const base = tab === 'saved'
      ? jobs.filter((job) => savedJobIds.has(job.id))
      : tab === 'applied'
        ? jobs.filter((job) => appliedIds.has(job.id))
        : jobs;

    return filterJobsByCriteria(base, {
      query,
      location: locationQuery,
      department,
      workMode,
      seniority,
      minSalary,
    }).sort((a, b) => {
      if (sortBy === 'salary') return b.salaryMax - a.salaryMax;
      return a.postedDaysAgo - b.postedDaysAgo;
    });
  }, [jobs, query, locationQuery, department, workMode, seniority, minSalary, sortBy, tab, savedJobIds, appliedIds]);

  const clearFilters = () => {
    setQuery('');
    setLocationQuery('');
    setDepartment('All');
    setWorkMode('All');
    setSeniority('All');
    setMinSalary(null);
    setTab('all');
  };

  return (
    <div className="mx-auto max-w-6xl px-6 py-12 lg:py-16">
      <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <div>
          <p className="text-sm font-medium text-[#5a5e68]">Open roles directory</p>
          <h1 className="mt-2 font-display text-4xl font-medium tracking-tight text-[#1f2024] sm:text-5xl">
            Find your next role
          </h1>
          <p className="mt-3 max-w-xl text-base text-[#5a5e68]">
            Every listing displays exact compensation bands, work arrangement, and direct
            access to the hiring team’s company profile.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
          {onOpenVoiceAssistant && (
            <button
              type="button"
              onClick={onOpenVoiceAssistant}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-[#2f3b56] px-5 text-sm font-medium text-[#fbf9f7] transition-colors hover:bg-[#222b40] whitespace-nowrap"
            >
              <Mic className="h-4 w-4" />
              Ask by Voice
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('match')}
            className="inline-flex h-11 items-center rounded-full bg-[#e9eef7] px-5 text-sm font-medium text-[#2f3b56] transition-colors hover:bg-[#dce4f3] whitespace-nowrap"
          >
            Try AI Role Matching
          </button>
        </div>
      </div>

      {/* Search bar */}
      <div className="mt-8 rounded-2xl border border-[#e2ddd5] bg-white p-2 shadow-[0_6px_24px_rgba(31,32,36,0.03)]">
        <div className="flex flex-col gap-2 md:flex-row md:items-center">
          <div className="flex flex-1 items-center gap-2.5 px-3">
            <Search className="h-4 w-4 shrink-0 text-[#787d87]" />
            <label htmlFor="jobs-search-q" className="sr-only">
              Search role, skill, or company
            </label>
            <input
              id="jobs-search-q"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search role title, skill, or company"
              className="h-11 w-full bg-transparent text-sm text-[#1f2024] placeholder:text-[#8f939c] focus:outline-none"
            />
          </div>

          <span className="hidden h-6 w-px bg-[#e6e2dc] md:block" aria-hidden="true" />

          <div className="flex flex-1 items-center gap-2.5 border-t border-[#f0ece6] px-3 pt-2 md:border-t-0 md:pt-0">
            <MapPin className="h-4 w-4 shrink-0 text-[#787d87]" />
            <label htmlFor="jobs-search-loc" className="sr-only">
              City or Remote
            </label>
            <input
              id="jobs-search-loc"
              type="text"
              value={locationQuery}
              onChange={(e) => setLocationQuery(e.target.value)}
              placeholder="Mumbai, Hyderabad, Bengaluru, Delhi NCR, or Remote"
              className="h-11 w-full bg-transparent text-sm text-[#1f2024] placeholder:text-[#8f939c] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-[#f0ece6] px-2 pt-2 md:border-t-0 md:pt-0">
            <label htmlFor="jobs-seniority" className="sr-only">
              Seniority
            </label>
            <select
              id="jobs-seniority"
              value={seniority}
              onChange={(e) => setSeniority(e.target.value as 'All' | Seniority)}
              className="h-10 rounded-xl border border-[#e6e2dc] bg-[#fbf9f7] px-2.5 text-sm text-[#1f2024]"
            >
              {SENIORITIES.map((sen) => (
                <option key={sen} value={sen}>
                  {sen === 'All' ? 'All levels' : sen}
                </option>
              ))}
            </select>
            <label htmlFor="jobs-min-salary" className="sr-only">
              Minimum salary
            </label>
            <select
              id="jobs-min-salary"
              value={minSalary ?? ''}
              onChange={(e) =>
                setMinSalary(e.target.value ? Number(e.target.value) : null)
              }
              className="h-10 rounded-xl border border-[#e6e2dc] bg-[#fbf9f7] px-2.5 text-sm text-[#1f2024]"
            >
              {SALARY_FLOORS.map((opt) => (
                <option key={opt.label} value={opt.value ?? ''}>
                  {opt.label}
                </option>
              ))}
            </select>
            <label htmlFor="jobs-sort" className="sr-only">
              Sort roles
            </label>
            <select
              id="jobs-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'newest' | 'salary')}
              className="h-10 rounded-xl border border-[#e6e2dc] bg-[#fbf9f7] px-2.5 text-sm text-[#1f2024]"
            >
              <option value="newest">Newest first</option>
              <option value="salary">Highest salary</option>
            </select>
            {onOpenVoiceAssistant && (
              <button
                type="button"
                onClick={onOpenVoiceAssistant}
                aria-label="Filter jobs by voice"
                title="Filter jobs by voice"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e9eef7] text-[#2f3b56] transition-colors hover:bg-[#dce4f3]"
              >
                <Mic className="h-4 w-4" />
              </button>
            )}
            {(query ||
              locationQuery ||
              department !== 'All' ||
              workMode !== 'All' ||
              seniority !== 'All' ||
              minSalary !== null ||
              tab !== 'all') && (
              <button
                type="button"
                onClick={clearFilters}
                aria-label="Clear all filters"
                className="inline-flex h-10 items-center gap-1 rounded-xl px-3 text-xs font-medium text-[#5a5e68] hover:bg-[#f4f1ec] hover:text-[#1f2024] whitespace-nowrap"
              >
                <X className="h-3.5 w-3.5" />
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* View & Filter Controls */}
      <div className="mt-6 flex flex-col gap-4 border-b border-[#e6e2dc] pb-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[#f1ede7] p-1 self-start">
          {DEPARTMENTS.map((dept) => (
            <button
              key={dept}
              type="button"
              onClick={() => setDepartment(dept)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                department === dept
                  ? 'bg-white text-[#1f2024] shadow-sm'
                  : 'text-[#5a5e68] hover:text-[#1f2024]'
              }`}
            >
              {dept}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-xl bg-[#f1ede7] p-1">
            {WORK_MODES.map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setWorkMode(mode)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  workMode === mode
                    ? 'bg-white text-[#1f2024] shadow-sm'
                    : 'text-[#5a5e68] hover:text-[#1f2024]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 rounded-xl bg-[#e9eef7]/70 p-1">
            <button
              type="button"
              onClick={() => setTab('all')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === 'all' ? 'bg-white text-[#1f2024] shadow-sm' : 'text-[#4e5361]'
              }`}
            >
              All ({jobs.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('saved')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === 'saved' ? 'bg-white text-[#1f2024] shadow-sm' : 'text-[#4e5361]'
              }`}
            >
              Saved ({savedJobIds.size})
            </button>
            <button
              type="button"
              onClick={() => setTab('applied')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === 'applied' ? 'bg-white text-[#1f2024] shadow-sm' : 'text-[#4e5361]'
              }`}
            >
              Applied ({appliedIds.size})
            </button>
          </div>
        </div>
      </div>

      {/* Results count */}
      <p className="mt-6 text-sm text-[#5a5e68] tabular-nums">
        Showing <span className="font-medium text-[#1f2024]">{filteredJobs.length}</span>{' '}
        {filteredJobs.length === 1 ? 'role' : 'roles'}
      </p>

      {/* Listings */}
      {filteredJobs.length === 0 ? (
        <div className="mt-6 rounded-3xl border border-[#e6e2dc] bg-white p-12 text-center">
          <h2 className="font-display text-2xl font-medium text-[#1f2024]">
            No roles match your current selection.
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#5a5e68]">
            {tab === 'saved'
              ? 'Bookmark any role using the save icon to revisit it here later.'
              : tab === 'applied'
                ? 'Submit an application with Apply Now to track your progress here.'
                : 'Try adjusting your search keywords, location, or work arrangement filters.'}
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="mt-6 inline-flex h-11 items-center rounded-full bg-[#2f3b56] px-6 text-sm font-medium text-[#fbf9f7] transition-colors hover:bg-[#222b40]"
          >
            Show all open roles
          </button>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {filteredJobs.map((job) => (
            <JobCard
              key={job.id}
              job={job}
              isSaved={savedJobIds.has(job.id)}
              hasApplied={appliedIds.has(job.id)}
              onToggleSave={onToggleSave}
              onOpenDetail={onOpenDetail}
              onApply={onApply}
              onOpenCompany={onOpenCompany}
            />
          ))}
        </div>
      )}
    </div>
  );
}
