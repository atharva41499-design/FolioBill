import { Download } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { WorkspaceView } from '../types/invoice';

interface TopBarProps {
  view: WorkspaceView;
  savedCount: number;
  dueCount?: number;
  isExportingPdf: boolean;
  onSelectView: (view: WorkspaceView) => void;
  onDownloadPdf: () => void;
}

const NAV_ITEMS: Array<{ id: WorkspaceView; label: string }> = [
  { id: 'builder', label: 'Builder' },
  { id: 'templates', label: 'Templates' },
  { id: 'saved', label: 'Saved' },
  { id: 'followups', label: 'Follow-ups' },
];

export function TopBar({
  view,
  savedCount,
  dueCount = 0,
  isExportingPdf,
  onSelectView,
  onDownloadPdf,
}: TopBarProps) {
  const prefersReduced = useReducedMotion();

  const renderLabel = (item: { id: WorkspaceView; label: string }) => {
    if (item.id === 'saved' && savedCount > 0) {
      return (
        <span className="inline-flex items-baseline gap-1.5">
          <span>{item.label}</span>
          <span className="font-mono text-[11px] font-medium tabular-nums text-[#6F7A74] dark:text-[#72807A]">
            {savedCount}
          </span>
        </span>
      );
    }
    if (item.id === 'followups' && dueCount > 0) {
      return (
        <span className="inline-flex items-baseline gap-1.5">
          <span>{item.label}</span>
          <span className="font-mono text-[11px] font-semibold tabular-nums text-[#B48232] dark:text-[#D8A857]">
            {dueCount}
          </span>
        </span>
      );
    }
    return item.label;
  };

  return (
    <header className="no-print md:sticky md:top-0 z-30 bg-[#F3F0E8]/92 dark:bg-[#0A110F]/92 backdrop-blur-md border-b border-[#DDD9CC] dark:border-[#20302A] transition-colors">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 h-15 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onSelectView('builder');
          }}
          className="font-serif text-[25px] font-semibold tracking-[-0.035em] text-[#0F3D34] dark:text-[#F2F4F1] whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D34] dark:focus-visible:ring-[#34D399] rounded-sm transition-transform hover:scale-[1.02] active:scale-[0.98]"
        >
          settled<span className="text-[#B48232] dark:text-[#D8A857]">.</span>
        </a>

        {/* Zone 2: Primary Navigation (4 concise single-line links with sliding spring indicator) */}
        <nav
          aria-label="Primary workspace navigation"
          className="hidden md:flex items-center gap-8 h-full"
        >
          {NAV_ITEMS.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative h-full inline-flex items-center text-[13px] tracking-[-0.01em] whitespace-nowrap shrink-0 transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[#0F3D34] dark:focus-visible:ring-[#34D399] ${
                  active
                    ? 'font-semibold text-[#0F3D34] dark:text-[#F2F4F1]'
                    : 'font-medium text-[#49544F] dark:text-[#9CA9A3] hover:text-[#0F3D34] dark:hover:text-[#F2F4F1]'
                }`}
              >
                {renderLabel(item)}
                {active && (
                  <motion.span
                    layoutId={prefersReduced ? undefined : 'topbar-active-rail'}
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[#0F3D34] dark:bg-[#34D399]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onDownloadPdf}
            disabled={isExportingPdf}
            className="min-h-[36px] inline-flex items-center gap-2 px-4 py-1.5 text-[13px] font-medium tracking-[-0.01em] text-[#F7F5EF] dark:text-[#06130F] bg-[#0F3D34] dark:bg-[#34D399] hover:bg-[#165246] dark:hover:bg-[#6EE7B7] disabled:opacity-45 rounded-md transition-all active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B48232] dark:focus-visible:ring-[#D8A857] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F3F0E8] dark:focus-visible:ring-offset-[#0A110F]"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">
              {isExportingPdf ? 'Exporting...' : 'Download PDF'}
            </span>
            <span className="sm:hidden">PDF</span>
          </button>
        </div>
      </div>

      {/* Compact single-row mobile navigation */}
      <nav
        aria-label="Mobile navigation"
        className="flex md:hidden items-center border-t border-[#DDD9CC] dark:border-[#20302A] px-2 bg-[#F3F0E8] dark:bg-[#0A110F]"
      >
        {NAV_ITEMS.map((item) => {
          const active = view === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative min-h-[40px] flex-1 inline-flex items-center justify-center px-1 text-[12px] tracking-[-0.01em] whitespace-nowrap cursor-pointer ${
                active
                  ? 'font-semibold text-[#0F3D34] dark:text-[#F2F4F1]'
                  : 'font-medium text-[#49544F] dark:text-[#9CA9A3]'
              }`}
            >
              {renderLabel(item)}
              {active && (
                <motion.span
                  layoutId={prefersReduced ? undefined : 'topbar-mobile-rail'}
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                  aria-hidden="true"
                  className="absolute inset-x-3 bottom-0 h-[2px] bg-[#0F3D34] dark:bg-[#34D399]"
                />
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
