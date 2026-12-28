import {Bookmark, ArrowUpRight} from 'lucide-react';
import {formatSalaryRange, getCompanyBySlug} from '../data/catalog';
import type {JobListing} from '../types';

interface JobCardProps {
  job: JobListing;
  isSaved: boolean;
  hasApplied: boolean;
  onToggleSave: (jobId: string) => void;
  onOpenDetail: (job: JobListing) => void;
  onApply: (job: JobListing) => void;
  onOpenCompany: (slug: string) => void;
}

export function JobCard({
  job,
  isSaved,
  hasApplied,
  onToggleSave,
  onOpenDetail,
  onApply,
  onOpenCompany,
}: JobCardProps) {
  const company = job.companySlug ? getCompanyBySlug(job.companySlug) : undefined;
  const monogram = company?.monogram ?? job.companyName.slice(0, 2).toUpperCase();

  return (
    <article className="group flex flex-col justify-between gap-5 rounded-2xl border border-[#e6e2dc] bg-white p-6 transition-all duration-200 hover:border-[#cfc9c0] hover:shadow-[0_6px_24px_rgba(31,32,36,0.05)] sm:flex-row sm:items-center">
      <div className="flex min-w-0 items-start gap-4">
        {company ? (
          <button
            type="button"
            onClick={() => onOpenCompany(job.companySlug)}
            aria-label={`View ${job.companyName} company page`}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl font-display text-base font-medium transition-transform duration-200 group-hover:scale-[1.03]"
            style={{backgroundColor: company.pastelBg, color: company.accentInk}}
          >
            {monogram}
          </button>
        ) : (
          <span
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#f7f1e1] font-display text-base font-medium text-[#544626]"
            aria-hidden="true"
          >
            {monogram}
          </span>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5a5e68]">
            {company ? (
              <button
                type="button"
                onClick={() => onOpenCompany(job.companySlug)}
                className="font-medium text-[#1f2024] underline-offset-4 hover:underline"
              >
                {job.companyName}
              </button>
            ) : (
              <span className="font-medium text-[#1f2024]">{job.companyName}</span>
            )}
            <span aria-hidden="true">·</span>
            <span>{job.department}</span>
            <span aria-hidden="true">·</span>
            <span>{job.postedLabel}</span>
          </div>

          <h3 className="mt-1.5 font-display text-xl font-medium leading-snug text-[#1f2024]">
            <button
              type="button"
              onClick={() => onOpenDetail(job)}
              className="text-left transition-colors hover:text-[#2f3b56]"
            >
              {job.title}
            </button>
          </h3>

          <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-[#5a5e68]">
            <span>{job.location}</span>
            <span aria-hidden="true">·</span>
            <span>{job.workMode}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[13px] font-medium text-[#1f2024] tabular-nums">
              {formatSalaryRange(job.salaryMin, job.salaryMax, job.currency)}
            </span>
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2.5 self-start sm:self-center">
        <button
          type="button"
          onClick={() => onToggleSave(job.id)}
          aria-label={isSaved ? `Remove ${job.title} from saved jobs` : `Save ${job.title}`}
          aria-pressed={isSaved}
          className={`inline-flex h-10 w-10 items-center justify-center rounded-full border transition-colors ${
            isSaved
              ? 'border-[#2f3b56] bg-[#e9eef7] text-[#2f3b56]'
              : 'border-[#e6e2dc] text-[#5a5e68] hover:border-[#cfc9c0] hover:text-[#1f2024]'
          }`}
        >
          <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />
        </button>

        <button
          type="button"
          onClick={() => onOpenDetail(job)}
          className="inline-flex h-10 items-center gap-1 rounded-full border border-[#e6e2dc] px-4 text-sm font-medium text-[#1f2024] transition-colors hover:bg-[#f4f1ec] whitespace-nowrap shrink-0"
        >
          Details
          <ArrowUpRight className="h-3.5 w-3.5 text-[#5a5e68]" />
        </button>

        <button
          type="button"
          onClick={() => onApply(job)}
          className={`inline-flex h-10 items-center rounded-full px-5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
            hasApplied
              ? 'bg-[#e6f0ec] text-[#27443c] hover:bg-[#d8e7e1]'
              : 'bg-[#2f3b56] text-[#fbf9f7] hover:bg-[#222b40]'
          }`}
        >
          {hasApplied ? 'Applied' : 'Apply Now'}
        </button>
      </div>
    </article>
  );
}
