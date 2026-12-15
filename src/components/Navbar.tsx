import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { AppView, MarketingPage, UserProfile } from '../types';

interface NavbarProps {
  currentView: AppView;
  activePage: MarketingPage;
  user: UserProfile | null;
  onNavigateView: (view: AppView) => void;
  onNavigatePage: (page: MarketingPage) => void;
  onOpenAuth: () => void;
}

const NAV_PAGES: { id: MarketingPage; label: string; hash: string }[] = [
  { id: 'home', label: 'Home', hash: '#home' },
  { id: 'pricing', label: 'Plans & Pricing', hash: '#pricing' },
  { id: 'simulator', label: 'Live Simulator', hash: '#simulator' },
  { id: 'features', label: 'Features', hash: '#features' },
  { id: 'case-study', label: 'Case Study', hash: '#case-study' },
  { id: 'testimonials', label: 'Testimonials', hash: '#testimonials' },
];

export function Navbar({
  currentView,
  activePage,
  user,
  onNavigateView,
  onNavigatePage,
  onOpenAuth,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelectPage = (page: MarketingPage) => {
    setMobileOpen(false);
    onNavigatePage(page);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#070B14]/95 backdrop-blur-md border-b border-[#1E293B]">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-[72px] sm:h-20 flex items-center justify-between gap-2 lg:gap-6">
        {/* Zone 1: 3D Logo & Prominent Brand Wordmark */}
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            handleSelectPage('home');
          }}
          className="flex items-center gap-2 sm:gap-3 whitespace-nowrap shrink-0 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] rounded-xl"
        >
          <img
            src="/src/assets/images/add_gaming_logo_1797324133389.jpg"
            alt="Aubain Design and Digital gaming emblem logo"
            referrerPolicy="no-referrer"
            className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl object-cover ring-1 ring-[#38BDF8]/40 bg-[#070B14] shadow-md shadow-[#2563EB]/20 shrink-0"
          />
          <span className="font-display font-extrabold text-[15px] sm:text-xl xl:text-2xl tracking-tight text-white leading-none">
            Aubain Design <span className="text-[#38BDF8]">and Digital</span>
          </span>
        </a>

        {/* Zone 2: Separate Page Navigation Tabs */}
        <nav
          aria-label="Primary Navigation"
          className="hidden lg:flex items-center gap-1 xl:gap-2 text-[13px] xl:text-sm font-semibold"
        >
          {NAV_PAGES.map((item) => {
            const isActive = currentView === 'marketing' && activePage === item.id;
            return (
              <a
                key={item.id}
                href={item.hash}
                aria-current={isActive ? 'page' : undefined}
                data-testid={`nav-tab-${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleSelectPage(item.id);
                }}
                className={`px-3 xl:px-3.5 py-2 rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-[#0F172A] text-[#38BDF8] border border-[#1E293B]'
                    : 'text-slate-300 hover:text-white hover:bg-[#0F172A]/60 border border-transparent'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Primary Client Account Action + Mobile Drawer Toggle */}
        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          {user ? (
            <button
              type="button"
              data-testid="navbar-client-portal-btn"
              onClick={() => onNavigateView(currentView === 'dashboard' ? 'marketing' : 'dashboard')}
              className="px-2.5 sm:px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {currentView === 'dashboard' ? (
                'View Website'
              ) : (
                <>
                  <span className="sm:hidden">Portal</span>
                  <span className="hidden sm:inline">My Client Portal</span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              data-testid="navbar-client-login-btn"
              onClick={onOpenAuth}
              className="px-2.5 sm:px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="sm:hidden">Client Login</span>
              <span className="hidden sm:inline">Client Portal Login</span>
            </button>
          )}

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="lg:hidden p-1.5 sm:p-2 rounded-lg bg-[#0F172A] border border-[#1E293B] text-slate-200 hover:text-white shrink-0"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-[#1E293B] bg-[#070B14] px-4 py-4 space-y-1.5">
          {NAV_PAGES.map((item) => {
            const isActive = currentView === 'marketing' && activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => handleSelectPage(item.id)}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold transition-colors ${
                  isActive
                    ? 'bg-[#0F172A] text-[#38BDF8] border border-[#1E293B]'
                    : 'text-slate-200 hover:bg-[#0F172A]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      )}
    </header>
  );
}
