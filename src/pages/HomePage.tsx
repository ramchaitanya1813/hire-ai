import {useState, type FormEvent} from 'react';
import {Search, MapPin, ArrowRight} from 'lucide-react';
import {
  ASSETS,
  COMPANIES,
  COMPANY_MILESTONES,
  JOBS,
  SUCCESS_METRICS,
  TALENT_HIGHLIGHTS,
} from '../data/catalog';
import {SafeImage} from '../components/SafeImage';
import {JobCard} from '../components/JobCard';
import {AIMatchPanel} from '../components/AIMatchPanel';
import type {JobListing, RouteView} from '../types';

interface HomePageProps {
  jobs: JobListing[];
  savedJobIds: Set<string>;
  appliedJobIds: Set<string>;
  onSearchJobs: (query: string, location: string) => void;
  onNavigate: (view: RouteView) => void;
  onToggleSave: (jobId: string) => void;
  onOpenDetail: (job: JobListing) => void;
  onApply: (job: JobListing) => void;
  onOpenCompany: (slug: string) => void;
}

export function HomePage({
  jobs,
  savedJobIds,
  appliedJobIds,
  onSearchJobs,
  onNavigate,
  onToggleSave,
  onOpenDetail,
  onApply,
  onOpenCompany,
}: HomePageProps) {
  const [keyword, setKeyword] = useState('');
  const [location, setLocation] = useState('');

  const handleHeroSearch = (e: FormEvent) => {
    e.preventDefault();
    onSearchJobs(keyword.trim(), location.trim());
  };

  const latestRoles = jobs.slice(0, 6);

  return (
    <div className="w-full">
      {/* 1. Hero Section — Asymmetric 2-column split */}
      <section className="mx-auto max-w-6xl px-6 pb-12 pt-10 lg:pb-16 lg:pt-14">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch lg:gap-10">
          <div className="flex flex-col justify-center lg:col-span-6 animate-fade-up">
            <p className="text-sm font-medium text-[#5a5e68]">
              Curated talent platform · Transparent salaries on every role
            </p>
            <h1 className="mt-4 font-display text-[clamp(2.5rem,4.4vw,4rem)] font-medium leading-[1.08] tracking-[-0.02em] text-[#1f2024]">
              Where thoughtful teams meet their next great hire.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#5a5e68] sm:text-[17px]">
              HireAI pairs context-aware matching with human review so engineers,
              designers, and operators skip keyword noise and talk directly with teams
              building durable products.
            </p>

            {/* Job Search Bar */}
            <form
              onSubmit={handleHeroSearch}
              className="mt-8 rounded-2xl border border-[#e2ddd5] bg-white p-2 shadow-[0_8px_30px_rgba(31,32,36,0.04)]"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="flex flex-1 items-center gap-2.5 px-3">
                  <Search className="h-4 w-4 shrink-0 text-[#787d87]" />
                  <label htmlFor="hero-search-query" className="sr-only">
                    Job title, skill, or company
                  </label>
                  <input
                    id="hero-search-query"
                    type="text"
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    placeholder="Role, skill, or company"
                    className="h-11 w-full bg-transparent text-sm text-[#1f2024] placeholder:text-[#8f939c] focus:outline-none"
                  />
                </div>

                <span className="hidden h-6 w-px bg-[#e6e2dc] sm:block" aria-hidden="true" />

                <div className="flex flex-1 items-center gap-2.5 border-t border-[#f0ece6] px-3 pt-2 sm:border-t-0 sm:pt-0">
                  <MapPin className="h-4 w-4 shrink-0 text-[#787d87]" />
                  <label htmlFor="hero-search-location" className="sr-only">
                    Location or Remote
                  </label>
                  <input
                    id="hero-search-location"
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Mumbai, Hyderabad, Bengaluru, or Remote"
                    className="h-11 w-full bg-transparent text-sm text-[#1f2024] placeholder:text-[#8f939c] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="inline-flex h-11 shrink-0 items-center justify-center rounded-xl bg-[#2f3b56] px-6 text-sm font-medium text-[#fbf9f7] transition-colors hover:bg-[#222b40] whitespace-nowrap"
                >
                  Browse Open Jobs
                </button>
              </div>
            </form>

            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#787d87]">
              <span>Popular searches:</span>
              {['Mumbai', 'Hyderabad', 'Bengaluru', 'Delhi NCR', 'Remote'].map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => onSearchJobs('', term)}
                  className="text-[#464a54] underline decoration-[#d6d0c6] underline-offset-4 transition-colors hover:text-[#1f2024] hover:decoration-[#2f3b56]"
                >
                  {term}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 animate-fade-up stagger-1">
            <div className="relative h-72 overflow-hidden rounded-[2rem] bg-[#e6f0ec] sm:h-96 lg:h-full lg:min-h-[460px]">
              <SafeImage
                src={ASSETS.heroCollab}
                alt="Two colleagues collaborating over a laptop and sketchbooks at a sunlit oak table in a serene pastel studio"
                className="h-full w-full object-cover"
                fallbackClassName="bg-[#e6f0ec]"
                fallbackLabel="Sunlit HireAI Studio"
                loading="eager"
                fetchPriority="high"
              />
            </div>
          </div>
        </div>

        {/* Full-width 4-column Success Metrics strip below hero split */}
        <div className="mt-12 grid grid-cols-2 gap-6 border-y border-[#e6e2dc] py-8 lg:grid-cols-4 lg:gap-8">
          {SUCCESS_METRICS.map((metric) => (
            <div key={metric.label} className="space-y-1">
              <p className="font-display text-3xl font-medium tracking-tight text-[#1f2024] tabular-nums sm:text-4xl">
                {metric.value}
              </p>
              <p className="text-sm font-medium text-[#1f2024]">{metric.label}</p>
              <p className="text-xs text-[#787d87]">{metric.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 2. AI Matching Showcase */}
      <section id="ai-match" className="bg-[#f4f1ec]/70 py-16 lg:py-24">
        <div className="mx-auto max-w-6xl px-6">
          <div className="mb-10 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <p className="text-sm font-medium text-[#2f3b56]">AI Matching Studio</p>
              <h2 className="mt-2 font-display text-3xl font-medium tracking-tight text-[#1f2024] sm:text-4xl">
                Match your real experience to open roles in seconds.
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('match')}
              className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-[#1f2024] underline-offset-4 hover:underline md:self-auto whitespace-nowrap"
            >
              Open full matcher
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <AIMatchPanel
            compact
            onApply={onApply}
            onOpenDetail={onOpenDetail}
            onOpenCompany={onOpenCompany}
            appliedJobIds={appliedJobIds}
          />
        </div>
      </section>

      {/* 3. Latest Roles */}
      <section id="latest-roles" className="mx-auto max-w-6xl px-6 py-16 lg:py-24">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-medium text-[#5a5e68]">Fresh openings</p>
            <h2 className="mt-2 font-display text-3xl font-medium tracking-tight text-[#1f2024] sm:text-4xl">
              Latest roles from partner teams
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('jobs')}
            className="inline-flex items-center gap-1.5 self-start rounded-full border border-[#dfd9d0] bg-white px-5 py-2.5 text-sm font-medium text-[#1f2024] transition-colors hover:bg-[#f4f1ec] sm:self-auto whitespace-nowrap"
          >
            View all {jobs.length} roles
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-8 space-y-4">
          {latestRoles.map((job) => (
            <JobCard
              key={job.id}
              job={job}
              isSaved={savedJobIds.has(job.id)}
              hasApplied={appliedJobIds.has(job.id)}
              onToggleSave={onToggleSave}
              onOpenDetail={onOpenDetail}
              onApply={onApply}
              onOpenCompany={onOpenCompany}
            />
          ))}
        </div>
      </section>

      {/* 4. Talent Network Highlights */}
      <section className="bg-[#f6e9e6]/45 py-16 lg:py-24">
        <div className="mx-auto max-w-6xl px-6">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-[#5c3b36]">Talent network highlights</p>
            <h2 className="mt-2 font-display text-3xl font-medium tracking-tight text-[#1f2024] sm:text-4xl">
              Real introductions across design, AI, and operations.
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-3">
            {TALENT_HIGHLIGHTS.map((member) => (
              <article key={member.id} className="flex flex-col">
                <div className={`aspect-[3/4] overflow-hidden rounded-[1.75rem] ${member.bgTone}`}>
                  <SafeImage
                    src={member.image}
                    alt={member.alt}
                    className="h-full w-full object-cover object-top transition-transform duration-500 hover:scale-[1.03]"
                    fallbackClassName={member.bgTone}
                    fallbackLabel={member.name}
                  />
                </div>
                <div className="mt-5 flex-1">
                  <p className="text-xs font-medium text-[#5a5e68]">{member.cohort}</p>
                  <h3 className="mt-1 font-display text-xl font-medium text-[#1f2024]">
                    {member.name}
                  </h3>
                  <p className="text-sm text-[#5a5e68]">
                    {member.role} · {member.company}
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-[#464a54]">
                    “{member.outcome}”
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Featured Partner Companies preview */}
      <section id="hiring-partners" className="mx-auto max-w-6xl px-6 py-16 lg:py-24">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-xl">
            <p className="text-sm font-medium text-[#5a5e68]">Hiring partners</p>
            <h2 className="mt-2 font-display text-3xl font-medium tracking-tight text-[#1f2024] sm:text-4xl">
              Explore calm, high-craft companies
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('companies')}
            className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-[#1f2024] underline-offset-4 hover:underline sm:self-auto whitespace-nowrap"
          >
            Browse all {COMPANIES.length} companies
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {COMPANIES.slice(0, 4).map((company) => {
            const roleCount = JOBS.filter((j) => j.companySlug === company.slug).length;
            return (
              <button
                key={company.slug}
                type="button"
                onClick={() => onOpenCompany(company.slug)}
                className="flex flex-col items-start rounded-2xl border border-[#e6e2dc] bg-white p-6 text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_24px_rgba(31,32,36,0.05)]"
              >
                <span
                  className="flex h-11 w-11 items-center justify-center rounded-xl font-display text-sm font-medium"
                  style={{backgroundColor: company.pastelBg, color: company.accentInk}}
                >
                  {company.monogram}
                </span>
                <h3 className="mt-4 font-display text-xl font-medium text-[#1f2024]">
                  {company.name}
                </h3>
                <p className="mt-1 text-xs text-[#787d87]">
                  {company.industry} · {company.hq}
                </p>
                <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-[#5a5e68]">
                  {company.summary}
                </p>
                <span className="mt-5 text-xs font-medium text-[#2f3b56]">
                  {roleCount} open {roleCount === 1 ? 'role' : 'roles'}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 6. About & Company Milestones */}
      <section className="border-t border-[#e6e2dc] bg-white py-16 lg:py-24">
        <div className="mx-auto max-w-6xl px-6">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5">
              <div className="aspect-[4/3] overflow-hidden rounded-[2rem] bg-[#f6e9e6]">
                <SafeImage
                  src={ASSETS.aboutOffice}
                  alt="Bright sunlit contemporary design studio lounge with cream sofa, blush vase, and herringbone oak floors"
                  className="h-full w-full object-cover"
                  fallbackClassName="bg-[#f6e9e6]"
                  fallbackLabel="HireAI Lounge"
                />
              </div>
              <p className="mt-6 text-sm leading-relaxed text-[#5a5e68]">
                Operated by <span className="font-medium text-[#1f2024]">HireAI Inc.</span>{' '}
                Every partner team commits to publishing real salary bands, responding
                thoughtfully inside five business days, and verifying accounts via email
                before applications are submitted.
              </p>
              <p className="mt-3 text-xs text-[#5a5e68]">
                Direct support:{' '}
                <a
                  href="mailto:hello@hireai.studio"
                  className="font-medium text-[#2f3b56] underline decoration-[#d6d0c6] underline-offset-4 hover:text-[#1f2024]"
                >
                  hello@hireai.studio
                </a>
                {' · '}Partnerships:{' '}
                <a
                  href="mailto:partners@hireai.studio"
                  className="font-medium text-[#2f3b56] underline decoration-[#d6d0c6] underline-offset-4 hover:text-[#1f2024]"
                >
                  partners@hireai.studio
                </a>
              </p>
              <button
                type="button"
                onClick={() => onNavigate('about')}
                className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-[#1f2024] underline-offset-4 hover:underline"
              >
                Read our story & principles
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="lg:col-span-7">
              <p className="text-sm font-medium text-[#5a5e68]">Company milestones</p>
              <h2 className="mt-2 font-display text-3xl font-medium tracking-tight text-[#1f2024] sm:text-4xl">
                Built steadily since 2022
              </h2>

              <ol className="mt-8 divide-y divide-[#ece8e1]">
                {COMPANY_MILESTONES.map((item) => (
                  <li key={item.year} className="grid grid-cols-1 gap-2 py-5 sm:grid-cols-12 sm:gap-6">
                    <span className="font-mono text-sm font-medium text-[#2f3b56] tabular-nums sm:col-span-2">
                      {item.year}
                    </span>
                    <div className="sm:col-span-10">
                      <h3 className="font-display text-lg font-medium text-[#1f2024]">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-sm leading-relaxed text-[#5a5e68]">
                        {item.description}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Quiet Final CTA Band */}
      <section className="mx-auto max-w-6xl px-6 py-16 lg:py-24">
        <div className="flex flex-col items-start justify-between gap-8 rounded-[2.25rem] bg-[#e6f0ec] p-8 sm:p-12 lg:flex-row lg:items-center">
          <div className="max-w-xl">
            <h2 className="font-display text-3xl font-medium leading-tight text-[#1f2024] sm:text-4xl">
              Ready for a calmer way to hire or find your next role?
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-[#3e4f49]">
              Create a free HireAI portal profile to save favorite roles, track every
              application, and receive tailored introductions.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('jobs')}
              className="inline-flex h-12 items-center rounded-full border border-[#b9ccc4] bg-white px-6 text-sm font-medium text-[#1f2024] transition-colors hover:bg-[#f4f1ec] whitespace-nowrap"
            >
              Find Jobs
            </button>
            <button
              type="button"
              onClick={() => onNavigate('join')}
              className="inline-flex h-12 items-center rounded-full bg-[#2f3b56] px-7 text-sm font-medium text-[#fbf9f7] transition-colors hover:bg-[#222b40] whitespace-nowrap"
            >
              Join Portal
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
