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

export const ADD_LOGO_SRC = '/assets/aistudio/add_gaming_logo_1797324133389_183ddefb.jpg';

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
    <header className="sticky top-0 z-40 bg-[#141920]/95 backdrop-blur-md border-b border-[#8E9BAE]/30 shadow-[0_6px_24px_rgba(0,0,0,0.65)] relative">
      {/* Subtle Neon-Cyan Top Rim Accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-[12%] right-[12%] h-[1.5px] bg-gradient-to-r from-transparent via-[#00E5FF]/80 to-transparent"
      />

      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-[72px] sm:h-20 flex items-center justify-between gap-2 sm:gap-4 lg:gap-8">
        {/* Zone 1: New 3D Logo with Subtle Drop-Glow & Brand Wordmark */}
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            handleSelectPage('home');
          }}
          className="group flex items-center gap-2 sm:gap-3.5 whitespace-nowrap min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] rounded-lg"
        >
          <img
            src={ADD_LOGO_SRC}
            alt="Aubain Design and Digital 3D embossed metallic emblem"
            referrerPolicy="no-referrer"
            className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl object-cover border border-[#8E9BAE]/45 bg-[#0D1117] logo-drop-glow shrink-0"
          />
          <span className="font-display font-extrabold text-[13.5px] sm:text-xl xl:text-[22px] tracking-tight text-[#F4FAFF] leading-none truncate">
            Aubain Design{' '}
            <span className="bg-gradient-to-r from-[#4FC3F7] to-[#00E5FF] bg-clip-text text-transparent">
              and Digital
            </span>
          </span>
        </a>

        {/* Zone 2: Clean Single-Line Navigation Links */}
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
                className={`relative px-3 xl:px-3.5 py-2 rounded-lg transition-all whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-[#232931] text-[#00E5FF] border border-[#8E9BAE]/45 shadow-[inset_0_1px_1px_rgba(244,250,255,0.2),0_0_12px_rgba(0,229,255,0.18)]'
                    : 'text-[#CBD5E1] hover:text-[#F4FAFF] hover:bg-[#232931]/70 border border-transparent'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 left-3 right-3 h-[1.5px] bg-gradient-to-r from-transparent via-[#00E5FF] to-transparent"
                  />
                )}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Anodized Chrome Primary Action + Mobile Drawer Toggle */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {user ? (
            <button
              type="button"
              data-testid="navbar-client-portal-btn"
              onClick={() => onNavigateView(currentView === 'dashboard' ? 'marketing' : 'dashboard')}
              className="btn-anodized px-3 sm:px-4 py-2 text-xs sm:text-[13px] whitespace-nowrap shrink-0"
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
              className="btn-anodized px-3 sm:px-4 py-2 text-xs sm:text-[13px] whitespace-nowrap shrink-0"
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
            className="lg:hidden btn-steel p-2 text-[#F4FAFF] shrink-0"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-[#8E9BAE]/30 bg-[#0D1117] px-4 py-4 space-y-1.5 shadow-2xl">
          {NAV_PAGES.map((item) => {
            const isActive = currentView === 'marketing' && activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => handleSelectPage(item.id)}
                className={`w-full text-left px-3.5 py-2.5 rounded-lg text-sm font-semibold transition-colors ${
                  isActive
                    ? 'bg-[#232931] text-[#00E5FF] border border-[#8E9BAE]/45'
                    : 'text-[#CBD5E1] hover:bg-[#232931]/70 hover:text-[#F4FAFF]'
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
