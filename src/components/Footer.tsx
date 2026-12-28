import type {RouteView} from '../types';

interface FooterProps {
  onNavigate: (view: RouteView) => void;
}

export function Footer({onNavigate}: FooterProps) {
  return (
    <footer className="border-t border-[#e6e2dc] bg-[#f4f1ec]">
      <div className="mx-auto max-w-6xl px-6 py-14">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          <div className="md:col-span-5">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="font-display text-2xl font-medium tracking-tight text-[#1f2024]"
            >
              HireAI
            </button>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-[#5a5e68]">
              Thoughtful talent matching for engineering, design, product, and applied
              research teams. Transparent salaries on every role since day one.
            </p>
            <p className="mt-4 text-xs text-[#787d87]">
              Mumbai · Bengaluru · Hyderabad · Delhi NCR · Pune · Chennai
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-7">
            <div>
              <h2 className="font-sans text-xs font-semibold tracking-normal text-[#1f2024]">
                Platform
              </h2>
              <ul className="mt-4 space-y-2.5 text-sm text-[#5a5e68]">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('jobs')}
                    className="transition-colors hover:text-[#1f2024]"
                  >
                    Browse Jobs
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('companies')}
                    className="transition-colors hover:text-[#1f2024]"
                  >
                    Company Pages
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('match')}
                    className="transition-colors hover:text-[#1f2024]"
                  >
                    AI Role Matching
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h2 className="font-sans text-xs font-semibold tracking-normal text-[#1f2024]">
                Organization
              </h2>
              <ul className="mt-4 space-y-2.5 text-sm text-[#5a5e68]">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('about')}
                    className="transition-colors hover:text-[#1f2024]"
                  >
                    About HireAI
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('join')}
                    className="transition-colors hover:text-[#1f2024]"
                  >
                    Join Portal
                  </button>
                </li>
              </ul>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <h2 className="font-sans text-xs font-semibold tracking-normal text-[#1f2024]">
                Contact
              </h2>
              <ul className="mt-4 space-y-2.5 text-sm text-[#5a5e68]">
                <li>
                  <a
                    href="mailto:hello@hireai.studio"
                    className="transition-colors hover:text-[#1f2024] underline decoration-[#d6d0c6] underline-offset-4"
                  >
                    hello@hireai.studio
                  </a>
                </li>
                <li>
                  <a
                    href="mailto:partners@hireai.studio"
                    className="transition-colors hover:text-[#1f2024] underline decoration-[#d6d0c6] underline-offset-4"
                  >
                    partners@hireai.studio
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-[#e6e2dc] pt-6 text-xs text-[#787d87] sm:flex-row sm:items-center">
          <p>© 2026 HireAI Inc. All rights reserved. Operated by HireAI Inc.</p>
          <p>Transparent INR pay bands · Email-verified accounts · Human-reviewed introductions</p>
        </div>
      </div>
    </footer>
  );
}
