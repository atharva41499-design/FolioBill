import type { User } from 'firebase/auth';
import { Download, LogIn, LogOut, Moon, Plug, Sun } from 'lucide-react';
import type { ThemeMode, WorkspaceView } from '../types/invoice';

interface TopBarProps {
  view: WorkspaceView;
  savedCount: number;
  isExportingPdf: boolean;
  theme: ThemeMode;
  user: User | null;
  isSigningIn: boolean;
  hasAnyProApiConnected?: boolean;
  onToggleTheme: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onSelectView: (view: WorkspaceView) => void;
  onOpenIntegrations: () => void;
  onNewBlank: () => void;
  onLoadCreatorSample: () => void;
  onLoadBusinessSample: () => void;
  onDownloadPdf: () => void;
}

export function TopBar({
  view,
  savedCount,
  isExportingPdf,
  theme,
  user,
  isSigningIn,
  hasAnyProApiConnected = false,
  onToggleTheme,
  onSignIn,
  onSignOut,
  onSelectView,
  onOpenIntegrations,
  onNewBlank,
  onLoadCreatorSample,
  onLoadBusinessSample,
  onDownloadPdf,
}: TopBarProps) {
  return (
    <header className="no-print md:sticky md:top-0 z-30 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 transition-colors">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onSelectView('builder');
          }}
          className="font-serif text-2xl font-medium tracking-[-0.03em] text-slate-900 dark:text-white whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
        >
          settled<span className="text-[#9A744B]">.</span>
        </a>

        <nav
          aria-label="Primary workspace navigation"
          className="hidden lg:flex items-center gap-6"
        >
          <button
            type="button"
            onClick={() => onSelectView('builder')}
            aria-current={view === 'builder' ? 'page' : undefined}
            className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              view === 'builder'
                ? 'text-slate-900 dark:text-white'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Invoice Builder
            {view === 'builder' && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-slate-900 dark:bg-white"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectView('saved')}
            aria-current={view === 'saved' ? 'page' : undefined}
            className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              view === 'saved'
                ? 'text-slate-900 dark:text-white'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {savedCount > 0 ? `Saved (${savedCount})` : 'Saved'}
            {view === 'saved' && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-slate-900 dark:bg-white"
              />
            )}
          </button>

          <button
            type="button"
            onClick={onNewBlank}
            className="py-2 text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            Start Blank
          </button>

          <button
            type="button"
            onClick={onLoadCreatorSample}
            className="py-2 text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            Creator Sample
          </button>

          <button
            type="button"
            onClick={onLoadBusinessSample}
            className="py-2 text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            Business Sample
          </button>
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenIntegrations}
            title="Connect WhatsApp Cloud API, Email API, or Webhooks"
            className="hidden sm:inline-flex min-h-[38px] items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plug className="w-3.5 h-3.5" aria-hidden="true" />
            <span>APIs</span>
            {hasAnyProApiConnected && (
              <span
                aria-label="Pro API connected"
                className="w-1.5 h-1.5 rounded-full bg-emerald-500"
              />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          {user ? (
            <div className="flex items-center gap-2 pl-2 pr-1.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/90">
              <span className="hidden sm:inline text-xs font-medium text-slate-700 dark:text-slate-200 max-w-[140px] truncate">
                {user.displayName || user.email || 'Signed in'}
              </span>
              <button
                type="button"
                onClick={onSignOut}
                title="Sign out"
                aria-label="Sign out"
                className="min-h-[30px] min-w-[30px] inline-flex items-center justify-center rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={isSigningIn}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
              {isSigningIn ? 'Signing in...' : 'Log in'}
            </button>
          )}

          <button
            type="button"
            onClick={onDownloadPdf}
            disabled={isExportingPdf}
            className="min-h-[38px] inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-100 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">
              {isExportingPdf ? 'Exporting PDF...' : 'Download PDF'}
            </span>
            <span className="sm:hidden">PDF</span>
          </button>
        </div>
      </div>

      {/* Clean compact navigation row below lg */}
      <nav
        aria-label="Mobile navigation"
        className="flex lg:hidden items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 px-3 py-1.5 overflow-x-auto bg-white dark:bg-slate-900"
      >
        <button
          type="button"
          onClick={() => onSelectView('builder')}
          className={`min-h-[34px] px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
            view === 'builder'
              ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Builder
        </button>
        <button
          type="button"
          onClick={() => onSelectView('saved')}
          className={`min-h-[34px] px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
            view === 'saved'
              ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          {savedCount > 0 ? `Saved (${savedCount})` : 'Saved'}
        </button>
        <button
          type="button"
          onClick={onNewBlank}
          className="min-h-[34px] px-3 py-1 text-xs font-medium text-slate-600 dark:text-slate-400 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
        >
          Start Blank
        </button>
        <button
          type="button"
          onClick={onLoadCreatorSample}
          className="min-h-[34px] px-3 py-1 text-xs font-medium text-slate-600 dark:text-slate-400 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
        >
          Creator Sample
        </button>
        <button
          type="button"
          onClick={onLoadBusinessSample}
          className="min-h-[34px] px-3 py-1 text-xs font-medium text-slate-600 dark:text-slate-400 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
        >
          Business Sample
        </button>
        <button
          type="button"
          onClick={onOpenIntegrations}
          className="min-h-[34px] inline-flex items-center gap-1 px-3 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plug className="w-3 h-3" aria-hidden="true" />
          APIs
          {hasAnyProApiConnected && (
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          )}
        </button>
      </nav>
    </header>
  );
}
