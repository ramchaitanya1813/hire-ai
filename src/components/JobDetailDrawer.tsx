import {useEffect} from 'react';
import {X, Bookmark, ArrowRight, ExternalLink} from 'lucide-react';
import {formatSalaryRange, getCompanyBySlug} from '../data/catalog';
import {OfficeLocationMap} from './CompanyLocationMap';
import type {JobListing} from '../types';

interface JobDetailDrawerProps {
  job: JobListing | null;
  isSaved: boolean;
  hasApplied: boolean;
  onClose: () => void;
  onToggleSave: (jobId: string) => void;
  onApply: (job: JobListing) => void;
  onOpenCompany: (slug: string) => void;
}

export function JobDetailDrawer({
  job,
  isSaved,
  hasApplied,
  onClose,
  onToggleSave,
  onApply,
  onOpenCompany,
}: JobDetailDrawerProps) {
  useEffect(() => {
    if (!job) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [job, onClose]);

  if (!job) return null;
  const company = job.companySlug ? getCompanyBySlug(job.companySlug) : undefined;
  const monogram = company?.monogram ?? job.companyName.slice(0, 2).toUpperCase();

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#1f2024]/30 backdrop-blur-[2px] animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-job-title"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-xl flex-col overflow-y-auto bg-[#fbf9f7] shadow-2xl animate-drawer-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#e6e2dc] bg-[#fbf9f7]/95 px-6 py-4 backdrop-blur-sm">
          {company ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCompany(job.companySlug);
              }}
              className="flex items-center gap-3 text-left transition-opacity hover:opacity-80"
            >
              <span
                className="flex h-9 w-9 items-center justify-center rounded-lg font-display text-sm font-medium"
                style={{backgroundColor: company.pastelBg, color: company.accentInk}}
              >
                {monogram}
              </span>
              <div>
                <span className="block text-sm font-semibold text-[#1f2024]">
                  {job.companyName}
                </span>
                <span className="block text-xs text-[#5a5e68]">View company page</span>
              </div>
            </button>
          ) : (
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#f7f1e1] font-display text-sm font-medium text-[#544626]">
                {monogram}
              </span>
              <div>
                <span className="block text-sm font-semibold text-[#1f2024]">
                  {job.companyName}
                </span>
                <span className="block text-xs text-[#5a5e68]">Employer posting</span>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close role details"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#e6e2dc] text-[#1f2024] transition-colors hover:bg-[#f1ede7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 px-6 py-8">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5a5e68]">
            <span>{job.department}</span>
            <span aria-hidden="true">·</span>
            <span>{job.seniority}</span>
            <span aria-hidden="true">·</span>
            <span>Posted {job.postedLabel}</span>
          </div>

          <h2
            id="drawer-job-title"
            className="mt-2 font-display text-3xl font-medium leading-tight text-[#1f2024]"
          >
            {job.title}
          </h2>

          <div className="mt-5 grid grid-cols-2 gap-4 rounded-2xl border border-[#e6e2dc] bg-white p-5 sm:grid-cols-3">
            <div>
              <span className="block text-xs text-[#787d87]">Compensation</span>
              <span className="mt-1 block font-mono text-sm font-medium text-[#1f2024] tabular-nums">
                {formatSalaryRange(job.salaryMin, job.salaryMax, job.currency)}
              </span>
            </div>
            <div>
              <span className="block text-xs text-[#787d87]">Equity</span>
              <span className="mt-1 block font-mono text-sm font-medium text-[#1f2024] tabular-nums">
                {job.equity}
              </span>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <span className="block text-xs text-[#787d87]">Arrangement</span>
              <span className="mt-1 block text-sm font-medium text-[#1f2024]">
                {job.workMode} · {job.location}
              </span>
            </div>
          </div>

          <section className="mt-6">
            <OfficeLocationMap
              companyName={job.companyName}
              locationLabel={job.location}
              officeOptions={company?.offices}
              workMode={job.workMode}
              heightClass="h-[200px]"
              compact
            />
          </section>

          <section className="mt-8">
            <h3 className="font-display text-lg font-medium text-[#1f2024]">
              About the role
            </h3>
            <p className="mt-2.5 text-[15px] leading-relaxed text-[#464a54]">
              {job.summary}
            </p>
          </section>

          <section className="mt-8 border-t border-[#e6e2dc] pt-7">
            <h3 className="font-display text-lg font-medium text-[#1f2024]">
              What you will focus on
            </h3>
            <ul className="mt-3 space-y-2.5 text-[15px] leading-relaxed text-[#464a54]">
              {job.responsibilities.map((item) => (
                <li key={item} className="flex gap-3">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2f3b56]/50" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="mt-8 border-t border-[#e6e2dc] pt-7">
            <h3 className="font-display text-lg font-medium text-[#1f2024]">
              What we look for
            </h3>
            <ul className="mt-3 space-y-2.5 text-[15px] leading-relaxed text-[#464a54]">
              {job.requirements.map((item) => (
                <li key={item} className="flex gap-3">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2f3b56]/50" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="mt-8 border-t border-[#e6e2dc] pt-7">
            <h3 className="font-display text-lg font-medium text-[#1f2024]">
              Core strengths
            </h3>
            <p className="mt-2.5 text-sm leading-relaxed text-[#5a5e68]">
              {job.skills.join('  ·  ')}
            </p>
          </section>

          {company && (
            <section className="mt-8 rounded-2xl p-6" style={{backgroundColor: company.pastelBg}}>
              <h3 className="font-display text-lg font-medium text-[#1f2024]">
                About {company.name}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#3e424b]">
                {company.mission}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenCompany(company.slug);
                  }}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1f2024] underline-offset-4 hover:underline"
                >
                  Explore full company profile
                  <ArrowRight className="h-4 w-4" />
                </button>
                {company.careersUrl && (
                  <a
                    href={company.careersUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-[#2f3b56] underline-offset-4 hover:underline"
                  >
                    Official careers site
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </section>
          )}
        </div>

        <div className="sticky bottom-0 flex items-center gap-3 border-t border-[#e6e2dc] bg-[#fbf9f7] px-6 py-4">
          <button
            type="button"
            onClick={() => onToggleSave(job.id)}
            className={`inline-flex h-12 items-center gap-2 rounded-full border px-5 text-sm font-medium transition-colors ${
              isSaved
                ? 'border-[#2f3b56] bg-[#e9eef7] text-[#2f3b56]'
                : 'border-[#e6e2dc] bg-white text-[#1f2024] hover:bg-[#f4f1ec]'
            }`}
          >
            <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />
            {isSaved ? 'Saved' : 'Save Role'}
          </button>

          <button
            type="button"
            onClick={() => onApply(job)}
            className="inline-flex h-12 flex-1 items-center justify-center rounded-full bg-[#2f3b56] px-6 text-sm font-medium text-[#fbf9f7] transition-colors hover:bg-[#222b40]"
          >
            {hasApplied ? 'View / Update Application' : 'Apply Now'}
          </button>
        </div>
      </div>
    </div>
  );
}
