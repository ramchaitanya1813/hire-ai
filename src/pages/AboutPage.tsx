import {
  ASSETS,
  COMPANY_MILESTONES,
  SUCCESS_METRICS,
  TALENT_HIGHLIGHTS,
} from '../data/catalog';
import {SafeImage} from '../components/SafeImage';
import type {RouteView} from '../types';

interface AboutPageProps {
  onNavigate: (view: RouteView) => void;
}

const PRINCIPLES = [
  {
    num: '01.',
    title: 'Salary transparency first',
    body: 'Every role lists real cash compensation and equity bands before you invest time writing an application or scheduling an intro.',
  },
  {
    num: '02.',
    title: 'AI as a thoughtful filter, never a gatekeeper',
    body: 'Our matching model highlights aligned skills and project narratives so human hiring leads spend less time skimming and more time having real conversations.',
  },
  {
    num: '03.',
    title: 'Measured response commitments',
    body: 'Partner organizations agree to reply to every introduced candidate inside five business days—keeping our median time to first interview at 4.2 days.',
  },
];

export function AboutPage({onNavigate}: AboutPageProps) {
  return (
    <div className="w-full">
      <section className="mx-auto max-w-6xl px-6 py-12 lg:py-20">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-6">
            <p className="text-sm font-medium text-[#5a5e68]">About HireAI</p>
            <h1 className="mt-2 font-display text-4xl font-medium leading-[1.1] tracking-tight text-[#1f2024] sm:text-5xl">
              Hiring built around clarity, respect, and human craft.
            </h1>
            <p className="mt-5 text-base leading-relaxed text-[#5a5e68]">
              Modern job boards turned career moves into noisy numbers games. We built
              HireAI in 2022 to slow the search back down to what matters: clear team
              missions, published compensation, and honest matching based on real work.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('jobs')}
                className="inline-flex h-11 items-center rounded-full bg-[#2f3b56] px-6 text-sm font-medium text-[#fbf9f7] transition-colors hover:bg-[#222b40]"
              >
                Find Jobs
              </button>
              <button
                type="button"
                onClick={() => onNavigate('join')}
                className="inline-flex h-11 items-center rounded-full border border-[#dfd9d0] bg-white px-6 text-sm font-medium text-[#1f2024] transition-colors hover:bg-[#f4f1ec]"
              >
                Join Portal
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="aspect-[4/3] overflow-hidden rounded-[2rem] bg-[#f6e9e6]">
              <SafeImage
                src={ASSETS.aboutOffice}
                alt="HireAI studio lounge with pale cream sofa, blush vase, and sunlit tall windows"
                className="h-full w-full object-cover"
                fallbackClassName="bg-[#f6e9e6]"
                fallbackLabel="HireAI Studio"
              />
            </div>
          </div>
        </div>

        {/* Metrics row */}
        <div className="mt-14 grid grid-cols-2 gap-6 border-y border-[#e6e2dc] py-8 lg:grid-cols-4">
          {SUCCESS_METRICS.map((m) => (
            <div key={m.label}>
              <p className="font-display text-3xl font-medium text-[#1f2024] tabular-nums sm:text-4xl">
                {m.value}
              </p>
              <p className="mt-1 text-sm font-medium text-[#1f2024]">{m.label}</p>
              <p className="mt-0.5 text-xs text-[#787d87]">{m.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Operating Principles */}
      <section className="bg-[#f4f1ec]/70 py-16 lg:py-24">
        <div className="mx-auto max-w-6xl px-6">
          <div className="max-w-xl">
            <p className="text-sm font-medium text-[#5a5e68]">How we operate</p>
            <h2 className="mt-2 font-display text-3xl font-medium text-[#1f2024] sm:text-4xl">
              Three principles behind every introduction
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
            {PRINCIPLES.map((p) => (
              <div
                key={p.num}
                className="rounded-3xl border border-[#e6e2dc] bg-white p-7"
              >
                <span className="font-mono text-sm font-medium text-[#2f3b56] tabular-nums">
                  {p.num}
                </span>
                <h3 className="mt-3 font-display text-2xl font-medium text-[#1f2024]">
                  {p.title}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[#5a5e68]">{p.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Milestones */}
      <section className="mx-auto max-w-6xl px-6 py-16 lg:py-24">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <p className="text-sm font-medium text-[#5a5e68]">Milestones</p>
            <h2 className="mt-2 font-display text-3xl font-medium text-[#1f2024] sm:text-4xl">
              Our journey from 2022 to today
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#5a5e68]">
              Steady, independent growth guided by candidate satisfaction and 12-month
              retention rather than raw listing volume.
            </p>
          </div>
          <ol className="divide-y divide-[#e6e2dc] lg:col-span-8">
            {COMPANY_MILESTONES.map((item) => (
              <li key={item.year} className="grid grid-cols-1 gap-2 py-5 sm:grid-cols-12 sm:gap-6">
                <span className="font-mono text-sm font-medium text-[#2f3b56] tabular-nums sm:col-span-2">
                  {item.year}
                </span>
                <div className="sm:col-span-10">
                  <h3 className="font-display text-xl font-medium text-[#1f2024]">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#5a5e68]">
                    {item.description}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Network Voices */}
      <section className="bg-[#e9eef7]/55 py-16 lg:py-24">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="font-display text-3xl font-medium text-[#1f2024] sm:text-4xl">
            From the talent network
          </h2>
          <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-3">
            {TALENT_HIGHLIGHTS.map((member) => (
              <div key={member.id} className="rounded-3xl border border-[#dce3ef] bg-white p-6">
                <p className="text-sm leading-relaxed text-[#3e424b]">“{member.outcome}”</p>
                <div className="mt-6 flex items-center gap-3.5 border-t border-[#f0ece6] pt-4">
                  <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full bg-[#f4f1ec]">
                    <SafeImage
                      src={member.image}
                      alt={member.alt}
                      className="h-full w-full object-cover object-top"
                    />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#1f2024]">{member.name}</p>
                    <p className="text-xs text-[#5a5e68]">
                      {member.role} · {member.company}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
