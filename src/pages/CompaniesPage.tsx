import {useMemo, useState} from 'react';
import {ArrowLeft, ArrowRight, ExternalLink, Mic} from 'lucide-react';
import {COMPANIES, JOBS, getCompanyBySlug} from '../data/catalog';
import {JobCard} from '../components/JobCard';
import {IndiaCompaniesMap, OfficeLocationMap} from '../components/CompanyLocationMap';
import type {JobListing} from '../types';

interface CompaniesPageProps {
  selectedSlug: string | null;
  savedJobIds: Set<string>;
  appliedJobIds: Set<string>;
  onSelectCompany: (slug: string | null) => void;
  onToggleSave: (jobId: string) => void;
  onOpenDetail: (job: JobListing) => void;
  onApply: (job: JobListing) => void;
  onOpenVoiceAssistant?: () => void;
}

export function CompaniesPage({
  selectedSlug,
  savedJobIds,
  appliedJobIds,
  onSelectCompany,
  onToggleSave,
  onOpenDetail,
  onApply,
  onOpenVoiceAssistant,
}: CompaniesPageProps) {
  const [industryFilter, setIndustryFilter] = useState('All');

  const industries = useMemo(
    () => ['All', ...Array.from(new Set(COMPANIES.map((c) => c.industry)))],
    [],
  );

  const company = selectedSlug ? getCompanyBySlug(selectedSlug) : undefined;

  if (company) {
    const companyJobs = JOBS.filter((j) => j.companySlug === company.slug);

    return (
      <div className="mx-auto max-w-6xl px-6 py-10 lg:py-14 animate-fade-in">
        <button
          type="button"
          onClick={() => onSelectCompany(null)}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5a5e68] transition-colors hover:text-[#1f2024]"
        >
          <ArrowLeft className="h-4 w-4" />
          All partner companies
        </button>

        {/* Company Banner */}
        <section
          className="mt-6 rounded-[2rem] p-8 sm:p-12"
          style={{backgroundColor: company.pastelBg}}
        >
          <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
            <div className="max-w-2xl">
              <div className="flex items-center gap-4">
                <span
                  className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/85 font-display text-2xl font-medium"
                  style={{color: company.accentInk}}
                >
                  {company.monogram}
                </span>
                <div>
                  <p className="text-xs font-medium text-[#464a54]">
                    {company.industry} · {company.stage}
                  </p>
                  <h1 className="font-display text-4xl font-medium tracking-tight text-[#1f2024] sm:text-5xl">
                    {company.name}
                  </h1>
                </div>
              </div>
              <p className="mt-6 text-lg leading-relaxed text-[#2e3138]">
                {company.mission}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-x-8 gap-y-4 rounded-2xl bg-white/70 p-5 text-sm sm:min-w-[260px]">
              <div>
                <span className="block text-xs text-[#696e78]">Headquarters</span>
                <span className="mt-0.5 block font-medium text-[#1f2024]">{company.hq}</span>
              </div>
              <div>
                <span className="block text-xs text-[#696e78]">Team size</span>
                <span className="mt-0.5 block font-medium text-[#1f2024] tabular-nums">
                  {company.teamSize}
                </span>
              </div>
              <div>
                <span className="block text-xs text-[#696e78]">Founded</span>
                <span className="mt-0.5 block font-mono text-[13px] font-medium text-[#1f2024] tabular-nums">
                  {company.founded}
                </span>
              </div>
              <div>
                <span className="block text-xs text-[#696e78]">Official careers</span>
                {company.careersUrl ? (
                  <a
                    href={company.careersUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-0.5 inline-flex items-center gap-1 font-medium text-[#2f3b56] underline-offset-4 hover:underline"
                  >
                    {company.websiteLabel}
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                ) : (
                  <span className="mt-0.5 block font-medium text-[#1f2024]">
                    {company.websiteLabel}
                  </span>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Details Grid */}
        <section className="mt-12 grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="space-y-10 lg:col-span-7">
            <div>
              <h2 className="font-display text-2xl font-medium text-[#1f2024]">
                How the team works
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-[#5a5e68]">
                {company.summary}
              </p>
              <ul className="mt-5 space-y-3 text-[15px] text-[#3a3e47]">
                {company.cultureNotes.map((note) => (
                  <li key={note} className="flex gap-3">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2f3b56]/50" />
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="border-t border-[#e6e2dc] pt-8">
              <h2 className="font-display text-2xl font-medium text-[#1f2024]">
                Benefits & flexibility
              </h2>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {company.benefits.map((benefit) => (
                  <div
                    key={benefit}
                    className="rounded-xl border border-[#e6e2dc] bg-white p-4 text-sm text-[#3a3e47]"
                  >
                    {benefit}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-8 lg:col-span-5">
            <div className="rounded-2xl border border-[#e6e2dc] bg-white p-6">
              <h3 className="font-display text-xl font-medium text-[#1f2024]">
                Company milestones
              </h3>
              <ol className="mt-4 divide-y divide-[#efebe4]">
                {company.milestones.map((m) => (
                  <li key={m.year} className="flex gap-4 py-3.5 text-sm">
                    <span className="font-mono font-medium text-[#2f3b56] tabular-nums">
                      {m.year}
                    </span>
                    <span className="text-[#464a54]">{m.detail}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="rounded-2xl bg-[#f4f1ec] p-6">
              <p className="font-display text-lg leading-relaxed text-[#1f2024]">
                “{company.quote.text}”
              </p>
              <p className="mt-4 text-xs text-[#5a5e68]">
                <span className="font-semibold text-[#1f2024]">{company.quote.author}</span>{' '}
                · {company.quote.role}
              </p>
            </div>

            <OfficeLocationMap
              companyName={company.name}
              locationLabel={company.hq}
              officeOptions={company.offices}
              heightClass="h-[300px]"
            />

            <div className="text-sm text-[#5a5e68]">
              <span className="font-medium text-[#1f2024]">Offices: </span>
              {company.offices.join(' · ')}
            </div>
          </div>
        </section>

        {/* Open Roles at Company */}
        <section className="mt-14 border-t border-[#e6e2dc] pt-12">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="font-display text-3xl font-medium text-[#1f2024]">
              Open roles at {company.name}
            </h2>
            <div className="flex items-center gap-4">
              <span className="text-sm text-[#5a5e68] tabular-nums">
                {companyJobs.length} {companyJobs.length === 1 ? 'opening' : 'openings'}
              </span>
              {company.careersUrl && (
                <a
                  href={company.careersUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#d6dbe6] bg-[#e9eef7] px-4 text-xs font-medium text-[#2f3b56] transition-colors hover:bg-[#dce4f3]"
                >
                  Official Careers Site
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>

          <div className="mt-6 space-y-4">
            {companyJobs.map((job) => (
              <JobCard
                key={job.id}
                job={job}
                isSaved={savedJobIds.has(job.id)}
                hasApplied={appliedJobIds.has(job.id)}
                onToggleSave={onToggleSave}
                onOpenDetail={onOpenDetail}
                onApply={onApply}
                onOpenCompany={(slug) => onSelectCompany(slug)}
              />
            ))}
          </div>
        </section>
      </div>
    );
  }

  const visibleCompanies =
    industryFilter === 'All'
      ? COMPANIES
      : COMPANIES.filter((c) => c.industry === industryFilter);

  return (
    <div className="mx-auto max-w-6xl px-6 py-12 lg:py-16">
      <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <div>
          <p className="text-sm font-medium text-[#5a5e68]">India company directory</p>
          <h1 className="mt-2 font-display text-4xl font-medium tracking-tight text-[#1f2024] sm:text-5xl">
            Top companies hiring in India
          </h1>
          <p className="mt-3 max-w-2xl text-base text-[#5a5e68]">
            Explore TCS, Infosys, HCLTech, Wipro, Tech Mahindra, LTIMindtree, Oracle India,
            PhonePe, Cognizant, Accenture, Zoho, and Razorpay — with live Google Maps campus
            locations, official careers links, and instant in-app applications.
          </p>
        </div>

        {onOpenVoiceAssistant && (
          <button
            type="button"
            onClick={onOpenVoiceAssistant}
            className="inline-flex h-11 items-center gap-2 self-start rounded-full bg-[#2f3b56] px-5 text-sm font-medium text-[#fbf9f7] transition-colors hover:bg-[#222b40] md:self-auto whitespace-nowrap"
          >
            <Mic className="h-4 w-4" />
            Ask by Voice
          </button>
        )}
      </div>

      <div className="mt-8 flex flex-wrap gap-1 rounded-xl bg-[#f1ede7] p-1">
        {industries.map((ind) => (
          <button
            key={ind}
            type="button"
            onClick={() => setIndustryFilter(ind)}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              industryFilter === ind
                ? 'bg-white text-[#1f2024] shadow-sm'
                : 'text-[#5a5e68] hover:text-[#1f2024]'
            }`}
          >
            {ind}
          </button>
        ))}
      </div>

      <div className="mt-8">
        <IndiaCompaniesMap
          companies={visibleCompanies}
          onSelectCompany={(slug) => onSelectCompany(slug)}
        />
      </div>

      <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
        {visibleCompanies.map((comp) => {
          const openRoles = JOBS.filter((j) => j.companySlug === comp.slug).length;
          return (
            <button
              key={comp.slug}
              type="button"
              onClick={() => onSelectCompany(comp.slug)}
              className="group flex flex-col justify-between rounded-3xl border border-[#e6e2dc] bg-white p-7 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[#cfc9c0] hover:shadow-[0_10px_28px_rgba(31,32,36,0.05)]"
            >
              <div>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <span
                      className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl font-display text-lg font-medium"
                      style={{backgroundColor: comp.pastelBg, color: comp.accentInk}}
                    >
                      {comp.monogram}
                    </span>
                    <div>
                      <h2 className="font-display text-2xl font-medium text-[#1f2024]">
                        {comp.name}
                      </h2>
                      <p className="text-xs text-[#787d87]">
                        {comp.industry} · {comp.stage}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-5 w-5 shrink-0 text-[#989ca5] transition-transform group-hover:translate-x-0.5 group-hover:text-[#1f2024]" />
                </div>

                <p className="mt-5 text-sm leading-relaxed text-[#464a54]">
                  {comp.summary}
                </p>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#f0ece6] pt-4 text-xs text-[#5a5e68]">
                <span>
                  {comp.hq} · {comp.teamSize}
                </span>
                <span className="font-medium text-[#2f3b56] tabular-nums">
                  {openRoles} open {openRoles === 1 ? 'role' : 'roles'}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
