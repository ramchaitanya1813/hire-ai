import {useState} from 'react';
import {Menu, X} from 'lucide-react';
import type {RouteView} from '../types';

interface NavbarProps {
  currentView: RouteView;
  matchTab?: 'candidate' | 'recruiter';
  onNavigate: (view: RouteView) => void;
  onOpenRank: () => void;
  hasMember: boolean;
}

const NAV_ITEMS: Array<{label: string; view: RouteView}> = [
  {label: 'Jobs', view: 'jobs'},
  {label: 'Companies', view: 'companies'},
  {label: 'AI Match', view: 'match'},
  {label: 'Chat Hire', view: 'chat'},
  {label: 'About', view: 'about'},
];

export function Navbar({
  currentView,
  matchTab = 'candidate',
  onNavigate,
  onOpenRank,
  hasMember,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (view: RouteView) => {
    setMobileOpen(false);
    onNavigate(view);
  };

  const handleRank = () => {
    setMobileOpen(false);
    onOpenRank();
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#e6e2dc]/80 bg-[#fbf9f7]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-6">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="font-display text-2xl font-medium tracking-tight text-[#1f2024] transition-opacity hover:opacity-80 whitespace-nowrap shrink-0"
        >
          HireAI
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-6 lg:gap-7 md:flex"
        >
          {NAV_ITEMS.map((item) => {
            const isActive =
              (currentView === item.view &&
                !(item.view === 'match' && matchTab === 'recruiter')) ||
              (item.view === 'companies' && currentView === 'company');
            return (
              <button
                key={item.view}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => handleNav(item.view)}
                className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2f3b56] ${
                  isActive
                    ? 'text-[#1f2024]'
                    : 'text-[#5a5e68] hover:text-[#1f2024]'
                }`}
              >
                {item.label}
                <span
                  className={`absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full bg-[#2f3b56] transition-opacity duration-200 ${
                    isActive ? 'opacity-100' : 'opacity-0'
                  }`}
                />
              </button>
            );
          })}
          <button
            type="button"
            aria-current={currentView === 'match' && matchTab === 'recruiter' ? 'page' : undefined}
            onClick={handleRank}
            className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2f3b56] ${
              currentView === 'match' && matchTab === 'recruiter'
                ? 'text-[#1f2024]'
                : 'text-[#5a5e68] hover:text-[#1f2024]'
            }`}
          >
            Rank Applicants
            <span
              className={`absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full bg-[#2f3b56] transition-opacity duration-200 ${
                currentView === 'match' && matchTab === 'recruiter'
                  ? 'opacity-100'
                  : 'opacity-0'
              }`}
            />
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleNav(hasMember ? 'dashboard' : 'join')}
            className="hidden rounded-full bg-[#2f3b56] px-5 py-2.5 text-sm font-medium text-[#fbf9f7] transition-colors duration-200 hover:bg-[#222b40] whitespace-nowrap shrink-0 sm:inline-flex"
          >
            {hasMember ? 'Dashboard' : 'Join Portal'}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#e6e2dc] text-[#1f2024] transition-colors hover:bg-[#f1ede7] md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-[#e6e2dc] bg-[#fbf9f7] px-6 py-4 md:hidden animate-fade-in">
          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            {NAV_ITEMS.map((item) => {
              const isActive =
                (currentView === item.view &&
                  !(item.view === 'match' && matchTab === 'recruiter')) ||
                (item.view === 'companies' && currentView === 'company');
              return (
                <button
                  key={item.view}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => handleNav(item.view)}
                  className={`flex min-h-[44px] items-center rounded-xl px-3 text-left text-base font-medium transition-colors ${
                    isActive
                      ? 'bg-[#e9eef7] text-[#1f2024]'
                      : 'text-[#5a5e68] hover:bg-[#f1ede7] hover:text-[#1f2024]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              aria-current={currentView === 'match' && matchTab === 'recruiter' ? 'page' : undefined}
              onClick={handleRank}
              className={`flex min-h-[44px] items-center rounded-xl px-3 text-left text-base font-medium transition-colors ${
                currentView === 'match' && matchTab === 'recruiter'
                  ? 'bg-[#e9eef7] text-[#1f2024]'
                  : 'text-[#5a5e68] hover:bg-[#f1ede7] hover:text-[#1f2024]'
              }`}
            >
              Rank Applicants
            </button>
            <button
              type="button"
              onClick={() => handleNav(hasMember ? 'dashboard' : 'join')}
              className="mt-2 flex min-h-[44px] items-center justify-center rounded-full bg-[#2f3b56] px-5 text-sm font-medium text-[#fbf9f7] transition-colors hover:bg-[#222b40]"
            >
              {hasMember ? 'Dashboard' : 'Join Portal'}
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}
