import type { User } from 'firebase/auth';
import {
  BookmarkPlus,
  Check,
  ChevronDown,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  Home,
  LayoutGrid,
  Lock,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Printer,
  Send,
  Share2,
  Sun,
  Users,
  X,
  Download,
  Briefcase,
  Sparkles,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useLanguage } from '../context/LanguageContext';
import type { ThemeMode, WorkspaceView } from '../types/invoice';
import { DropdownMenu, type DropdownOption } from './DropdownMenu';
import { LanguageSwitcher } from './LanguageSwitcher';

interface WorkspaceShellProps {
  view: WorkspaceView;
  user: User | null;
  theme: ThemeMode;
  savedCount: number;
  clientCount: number;
  dueCount: number;
  vaultCount: number;
  isExportingPdf: boolean;
  justSaved?: boolean;
  isSigningIn: boolean;
  messagingConnected: boolean;
  onSelectView: (view: WorkspaceView) => void;
  onCreateBlank: () => void;
  onLoadGigSample?: () => void;
  onLoadCreatorSample: () => void;
  onLoadBusinessSample: () => void;
  onSaveInvoice: () => void;
  onDownloadPdf: () => void;
  onPrintPdf: () => void;
  onSharePdf: () => void;
  onOpenVault: () => void;
  onOpenMessagingSetup: () => void;
  onToggleTheme: () => void;
  onOpenSignIn: () => void;
  onSignOut: () => void;
  children: ReactNode;
}

const VIEW_TITLES: Record<WorkspaceView, { title: string; subtitle: string }> = {
  overview: {
    title: 'Overview',
    subtitle: 'Your cashflow, recent invoices, and upcoming reminders',
  },
  builder: {
    title: 'Invoice Studio',
    subtitle: 'Edit details on the left with a live print-ready preview on the right',
  },
  saved: {
    title: 'Saved Invoices',
    subtitle: 'Track statuses, record payments, export CSV, and manage history',
  },
  clients: {
    title: 'Clients',
    subtitle: 'People and brands you have billed, ready for one-click repeat invoices',
  },
  templates: {
    title: 'Templates',
    subtitle: 'Twenty-four architectural A4 layouts rendered live with your palette',
  },
  followups: {
    title: 'Follow-ups',
    subtitle: 'Automated email, WhatsApp, and SMS reminders without manual chasing',
  },
};

export function WorkspaceShell({
  view,
  user,
  theme,
  savedCount,
  clientCount,
  dueCount,
  vaultCount,
  isExportingPdf,
  justSaved = false,
  isSigningIn,
  messagingConnected,
  onSelectView,
  onCreateBlank,
  onLoadGigSample,
  onLoadCreatorSample,
  onLoadBusinessSample,
  onSaveInvoice,
  onDownloadPdf,
  onPrintPdf,
  onSharePdf,
  onOpenVault,
  onOpenMessagingSetup,
  onToggleTheme,
  onOpenSignIn,
  onSignOut,
  children,
}: WorkspaceShellProps) {
  const { t } = useLanguage();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const viewTitles: Record<WorkspaceView, { title: string; subtitle: string }> = {
    overview: { title: t.views.overviewTitle, subtitle: t.views.overviewSub },
    builder: { title: t.views.builderTitle, subtitle: t.views.builderSub },
    saved: { title: t.views.savedTitle, subtitle: t.views.savedSub },
    clients: { title: t.views.clientsTitle, subtitle: t.views.clientsSub },
    templates: { title: t.views.templatesTitle, subtitle: t.views.templatesSub },
    followups: { title: t.views.followupsTitle, subtitle: t.views.followupsSub },
  };

  const primaryNav: Array<{
    id: WorkspaceView;
    label: string;
    icon: ReactNode;
    count?: number;
  }> = [
    { id: 'overview', label: t.nav.overview, icon: <Home className="w-4 h-4" aria-hidden="true" /> },
    { id: 'builder', label: t.nav.builder, icon: <FileText className="w-4 h-4" aria-hidden="true" /> },
    {
      id: 'saved',
      label: t.nav.saved,
      icon: <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />,
      count: savedCount > 0 ? savedCount : undefined,
    },
    {
      id: 'clients',
      label: t.nav.clients,
      icon: <Users className="w-4 h-4" aria-hidden="true" />,
      count: clientCount > 0 ? clientCount : undefined,
    },
  ];

  const toolsNav: Array<{
    id: WorkspaceView;
    label: string;
    icon: ReactNode;
    count?: number;
    highlightCount?: boolean;
  }> = [
    {
      id: 'templates',
      label: t.nav.templates,
      icon: <LayoutGrid className="w-4 h-4" aria-hidden="true" />,
      count: 24,
    },
    {
      id: 'followups',
      label: t.nav.followups,
      icon: <Send className="w-4 h-4" aria-hidden="true" />,
      count: dueCount > 0 ? dueCount : undefined,
      highlightCount: dueCount > 0,
    },
  ];

  const newInvoiceOptions: DropdownOption[] = [
    {
      id: 'blank',
      label: 'Blank Invoice',
      description: 'Pre-fills your saved default bank profile',
      icon: <FilePlus2 className="w-4 h-4" aria-hidden="true" />,
      onSelect: onCreateBlank,
    },
    ...(onLoadGigSample
      ? [
          {
            id: 'gig',
            label: 'Gig / Trade Job (INR)',
            description: 'Carpentry, repair, haulage or daily work bill',
            icon: <Briefcase className="w-4 h-4" aria-hidden="true" />,
            dividerBefore: true,
            onSelect: onLoadGigSample,
          },
        ]
      : []),
    {
      id: 'creator',
      label: 'Creator / Freelance Sample',
      description: 'Sponsored shoot or project billing layout',
      icon: <Sparkles className="w-4 h-4" aria-hidden="true" />,
      dividerBefore: !onLoadGigSample,
      onSelect: onLoadCreatorSample,
    },
    {
      id: 'business',
      label: 'Small Business Sample',
      description: 'Multi-item shop, agency or stock order',
      icon: <Briefcase className="w-4 h-4" aria-hidden="true" />,
      onSelect: onLoadBusinessSample,
    },
  ];

  const exportOptions: DropdownOption[] = [
    {
      id: 'pdf',
      label: isExportingPdf ? 'Exporting PDF...' : 'Download PDF',
      description: 'High-resolution A4 invoice file',
      icon: <Download className="w-4 h-4" aria-hidden="true" />,
      disabled: isExportingPdf,
      onSelect: onDownloadPdf,
    },
    {
      id: 'save',
      label: 'Save to History',
      description: 'Store a copy in Saved Invoices',
      icon: <BookmarkPlus className="w-4 h-4" aria-hidden="true" />,
      onSelect: onSaveInvoice,
    },
    {
      id: 'print',
      label: 'Print A4 Sheet',
      description: 'Clean print-ready view',
      icon: <Printer className="w-4 h-4" aria-hidden="true" />,
      dividerBefore: true,
      onSelect: onPrintPdf,
    },
    {
      id: 'share',
      label: 'Share Invoice File',
      description: 'Send via device share sheet',
      icon: <Share2 className="w-4 h-4" aria-hidden="true" />,
      onSelect: onSharePdf,
    },
  ];

  const accountOptions: DropdownOption[] = user
    ? [
        {
          id: 'vault',
          label: `${t.nav.bankVault} (${vaultCount})`,
          description: 'Manage saved bank & UPI profiles',
          icon: <Lock className="w-4 h-4" aria-hidden="true" />,
          onSelect: onOpenVault,
        },
        {
          id: 'messaging',
          label: t.nav.messagingSetup,
          description: 'Reply-to email, WhatsApp, SMS & cadence',
          icon: <MessageSquare className="w-4 h-4" aria-hidden="true" />,
          onSelect: onOpenMessagingSetup,
        },
        {
          id: 'theme',
          label: theme === 'dark' ? t.nav.lightMode : t.nav.darkMode,
          icon:
            theme === 'dark' ? (
              <Sun className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4" aria-hidden="true" />
            ),
          dividerBefore: true,
          onSelect: onToggleTheme,
        },
        {
          id: 'signout',
          label: t.nav.signOut,
          icon: <LogOut className="w-4 h-4" aria-hidden="true" />,
          danger: true,
          dividerBefore: true,
          onSelect: onSignOut,
        },
      ]
    : [
        {
          id: 'signin',
          label: isSigningIn ? 'Signing in...' : 'Sign in to Sync',
          description: 'Keep invoices & bank vault across devices',
          icon: <LogIn className="w-4 h-4" aria-hidden="true" />,
          onSelect: onOpenSignIn,
        },
        {
          id: 'vault',
          label: `Bank Vault (${vaultCount})`,
          description: 'Stored safely on this device',
          icon: <Lock className="w-4 h-4" aria-hidden="true" />,
          dividerBefore: true,
          onSelect: onOpenVault,
        },
        {
          id: 'messaging',
          label: 'Email, WhatsApp & SMS Setup',
          icon: <MessageSquare className="w-4 h-4" aria-hidden="true" />,
          onSelect: onOpenMessagingSetup,
        },
        {
          id: 'theme',
          label: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
          icon:
            theme === 'dark' ? (
              <Sun className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4" aria-hidden="true" />
            ),
          dividerBefore: true,
          onSelect: onToggleTheme,
        },
      ];

  const handleNavClick = (target: WorkspaceView) => {
    onSelectView(target);
    setMobileMenuOpen(false);
  };

  const renderSidebarContent = (isCollapsed: boolean, isMobile = false) => (
    <div className="flex flex-col h-full bg-[#ECE8DD] dark:bg-[#0D1613] border-r border-[#DDD9CC] dark:border-[#20302A]">
      {/* Brand Row */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-[#DDD9CC] dark:border-[#20302A] shrink-0">
        {!isCollapsed && (
          <button
            type="button"
            onClick={() => handleNavClick('overview')}
            className="font-serif text-[23px] font-semibold tracking-[-0.035em] text-[#0F3D34] dark:text-[#F2F4F1] whitespace-nowrap cursor-pointer"
          >
            settled<span className="text-[#B48232] dark:text-[#D8A857]">.</span>
          </button>
        )}
        {isCollapsed && (
          <button
            type="button"
            onClick={() => handleNavClick('overview')}
            aria-label="Go to Overview"
            className="mx-auto font-serif text-[22px] font-semibold text-[#0F3D34] dark:text-[#F2F4F1] cursor-pointer"
          >
            s<span className="text-[#B48232] dark:text-[#D8A857]">.</span>
          </button>
        )}
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="p-1.5 rounded-md text-[#49544F] dark:text-[#9CA9A3] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        ) : (
          !isCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="p-1.5 rounded-md text-[#5C6761] dark:text-[#9CA9A3] hover:text-[#0F3D34] dark:hover:text-[#F2F4F1] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
            >
              <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
            </button>
          )
        )}
      </div>

      {/* Expand Button when collapsed */}
      {isCollapsed && !isMobile && (
        <div className="px-2 pt-3 flex justify-center">
          <button
            type="button"
            onClick={() => setSidebarCollapsed(false)}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="p-2 rounded-md text-[#5C6761] dark:text-[#9CA9A3] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
          >
            <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Primary CTA */}
      <div className={`px-3 pt-4 pb-2 ${isCollapsed ? 'flex justify-center' : ''}`}>
        {isCollapsed ? (
          <button
            type="button"
            onClick={onCreateBlank}
            aria-label="New blank invoice"
            title="New Invoice"
            className="w-9 h-9 inline-flex items-center justify-center rounded-md bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F] hover:bg-[#165246] dark:hover:bg-[#6EE7B7] cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              onCreateBlank();
              setMobileMenuOpen(false);
            }}
            className="w-full min-h-[38px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-md bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F] text-xs font-semibold hover:bg-[#165246] dark:hover:bg-[#6EE7B7] transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.nav.newInvoice}</span>
          </button>
        )}
      </div>

      {/* Navigation Groups */}
      <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5">
        <div className="space-y-0.5">
          {!isCollapsed && (
            <p className="px-2.5 pb-1.5 text-[11px] font-medium text-[#6F7A74] dark:text-[#72807A]">
              {t.nav.workspaceGroup}
            </p>
          )}
          {primaryNav.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                title={isCollapsed ? item.label : undefined}
                aria-current={active ? 'page' : undefined}
                className={`relative w-full min-h-[38px] flex items-center ${
                  isCollapsed ? 'justify-center px-2' : 'justify-between px-2.5'
                } rounded-md text-[13px] transition-colors cursor-pointer ${
                  active
                    ? 'text-[#0F3D34] dark:text-[#F2F4F1] font-semibold'
                    : 'text-[#3F4A45] dark:text-[#9CA9A3] font-medium hover:bg-white/60 dark:hover:bg-[#182621]/60 hover:text-[#0F3D34] dark:hover:text-[#F2F4F1]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={isMobile ? 'workspace-nav-mobile' : 'workspace-nav-desktop'}
                    transition={{ type: 'spring', stiffness: 460, damping: 35 }}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-md bg-white dark:bg-[#182621] border border-[#DDD9CC] dark:border-[#2B4038] shadow-[0_1px_2px_rgba(15,61,52,0.06)]"
                  />
                )}
                <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                  <span className={`transition-transform duration-150 ${active ? 'text-[#0F3D34] dark:text-[#34D399] scale-105' : ''}`}>
                    {item.icon}
                  </span>
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!isCollapsed && typeof item.count === 'number' && (
                  <span className="relative z-10 font-mono text-[11px] tabular-nums text-[#6F7A74] dark:text-[#72807A]">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="space-y-0.5">
          {!isCollapsed && (
            <p className="px-2.5 pb-1.5 text-[11px] font-medium text-[#6F7A74] dark:text-[#72807A]">
              {t.nav.studioGroup}
            </p>
          )}
          {toolsNav.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                title={isCollapsed ? item.label : undefined}
                aria-current={active ? 'page' : undefined}
                className={`relative w-full min-h-[38px] flex items-center ${
                  isCollapsed ? 'justify-center px-2' : 'justify-between px-2.5'
                } rounded-md text-[13px] transition-colors cursor-pointer ${
                  active
                    ? 'text-[#0F3D34] dark:text-[#F2F4F1] font-semibold'
                    : 'text-[#3F4A45] dark:text-[#9CA9A3] font-medium hover:bg-white/60 dark:hover:bg-[#182621]/60 hover:text-[#0F3D34] dark:hover:text-[#F2F4F1]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={isMobile ? 'workspace-nav-mobile' : 'workspace-nav-desktop'}
                    transition={{ type: 'spring', stiffness: 460, damping: 35 }}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-md bg-white dark:bg-[#182621] border border-[#DDD9CC] dark:border-[#2B4038] shadow-[0_1px_2px_rgba(15,61,52,0.06)]"
                  />
                )}
                <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                  <span className={`transition-transform duration-150 ${active ? 'text-[#0F3D34] dark:text-[#34D399] scale-105' : ''}`}>
                    {item.icon}
                  </span>
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!isCollapsed && typeof item.count === 'number' && (
                  <span
                    className={`relative z-10 font-mono text-[11px] tabular-nums ${
                      item.highlightCount
                        ? 'font-semibold text-[#B48232] dark:text-[#D8A857]'
                        : 'text-[#6F7A74] dark:text-[#72807A]'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              onOpenVault();
              setMobileMenuOpen(false);
            }}
            title={isCollapsed ? 'Bank Vault' : undefined}
            className={`w-full min-h-[36px] flex items-center ${
              isCollapsed ? 'justify-center px-2' : 'justify-between px-2.5'
            } rounded-md text-[13px] font-medium text-[#3F4A45] dark:text-[#9CA9A3] hover:bg-white/60 dark:hover:bg-[#182621]/60 hover:text-[#0F3D34] dark:hover:text-[#F2F4F1] border border-transparent transition-colors cursor-pointer`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
              {!isCollapsed && <span className="truncate">{t.nav.bankVault}</span>}
            </span>
            {!isCollapsed && vaultCount > 0 && (
              <span className="font-mono text-[11px] tabular-nums text-[#6F7A74] dark:text-[#72807A]">
                {vaultCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Bottom Utility Rail */}
      <div className="p-2.5 border-t border-[#DDD9CC] dark:border-[#20302A] space-y-1 shrink-0">
        <LanguageSwitcher variant="sidebar" collapsed={isCollapsed} align="left" />

        <button
          type="button"
          onClick={() => {
            onOpenMessagingSetup();
            setMobileMenuOpen(false);
          }}
          title={isCollapsed ? t.nav.messagingSetup : undefined}
          className={`w-full min-h-[36px] flex items-center ${
            isCollapsed ? 'justify-center px-2' : 'justify-between px-2.5'
          } rounded-md text-xs font-medium text-[#3F4A45] dark:text-[#9CA9A3] hover:bg-white/60 dark:hover:bg-[#182621]/60 hover:text-[#0F3D34] dark:hover:text-[#F2F4F1] transition-colors cursor-pointer`}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
            {!isCollapsed && <span className="truncate">{t.nav.messagingSetup}</span>}
          </span>
          {!isCollapsed && (
            <span className="text-[11px] text-[#6F7A74] dark:text-[#72807A]">
              {messagingConnected ? t.nav.onLabel : t.nav.setupLabel}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          title={isCollapsed ? (theme === 'dark' ? t.nav.lightMode : t.nav.darkMode) : undefined}
          className={`w-full min-h-[36px] flex items-center ${
            isCollapsed ? 'justify-center px-2' : 'gap-2.5 px-2.5'
          } rounded-md text-xs font-medium text-[#3F4A45] dark:text-[#9CA9A3] hover:bg-white/60 dark:hover:bg-[#182621]/60 hover:text-[#0F3D34] dark:hover:text-[#F2F4F1] transition-colors cursor-pointer`}
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <Moon className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          {!isCollapsed && <span>{theme === 'dark' ? t.nav.lightMode : t.nav.darkMode}</span>}
        </button>
      </div>
    </div>
  );

  const meta = viewTitles[view] || VIEW_TITLES[view];

  return (
    <div id="top" className="min-h-screen flex bg-[#F3F0E8] dark:bg-[#0A110F] text-[#141917] dark:text-[#F2F4F1]">
      {/* Desktop Sticky Sidebar */}
      <aside
        className={`no-print hidden lg:block shrink-0 sticky top-0 h-screen transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[68px]' : 'w-[244px]'
        }`}
      >
        {renderSidebarContent(sidebarCollapsed, false)}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div
          className="no-print lg:hidden fixed inset-0 z-50 flex bg-black/45 backdrop-blur-[2px] backdrop-enter"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-[264px] max-w-[85vw] h-full shadow-tint-lg drawer-enter"
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebarContent(false, true)}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 overflow-x-hidden flex flex-col">
        {/* Clean Context Top Header with Working Dropdowns */}
        <header className="no-print sticky top-0 z-30 h-14 px-3 sm:px-6 lg:px-8 bg-[#F3F0E8]/96 dark:bg-[#0A110F]/96 border-b border-[#DDD9CC] dark:border-[#20302A] flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-md text-[#0F3D34] dark:text-[#F2F4F1] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <h1 className="font-serif text-[19px] font-medium tracking-[-0.02em] text-[#0F3D34] dark:text-[#F2F4F1] truncate leading-tight">
                {meta.title}
              </h1>
              <p className="hidden sm:block text-[11px] text-[#5C6761] dark:text-[#9CA9A3] truncate">
                {meta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Language Switcher */}
            <LanguageSwitcher variant="header" align="right" />

            {/* + New Dropdown */}
            <DropdownMenu
              ariaLabel="Create new invoice options"
              options={newInvoiceOptions}
              align="right"
              widthClass="w-60"
              triggerClassName="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md border border-[#C9C4B4] dark:border-[#2B4038] bg-white dark:bg-[#111B18] text-[#0F3D34] dark:text-[#F2F4F1] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621] transition-colors cursor-pointer whitespace-nowrap"
              trigger={
                <>
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">{t.nav.newShort}</span>
                  <ChevronDown className="w-3 h-3 opacity-65" aria-hidden="true" />
                </>
              }
            />

            {/* Primary Highlighted Action: Save Invoice */}
            <button
              type="button"
              onClick={onSaveInvoice}
              className={`min-h-[34px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shadow-xs ${
                justSaved
                  ? 'bg-emerald-700 dark:bg-[#34D399] text-white dark:text-[#06130F]'
                  : 'bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F] hover:bg-[#165246] dark:hover:bg-[#6EE7B7]'
              }`}
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={justSaved ? 'saved' : 'save'}
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.85 }}
                  transition={{ duration: 0.14 }}
                  className="inline-flex items-center gap-1.5"
                >
                  {justSaved ? (
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{justSaved ? t.nav.savedDone : t.nav.saveInvoice}</span>
                </motion.span>
              </AnimatePresence>
            </button>

            {/* Secondary Export / Print Dropdown */}
            <DropdownMenu
              ariaLabel="Export and print options"
              options={exportOptions}
              align="right"
              widthClass="w-56"
              triggerClassName="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-[#C9C4B4] dark:border-[#2B4038] bg-white dark:bg-[#111B18] text-[#0F3D34] dark:text-[#F2F4F1] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621] transition-colors cursor-pointer whitespace-nowrap"
              trigger={
                <>
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">
                    {isExportingPdf ? t.nav.exporting : t.nav.exportShort}
                  </span>
                  <ChevronDown className="w-3 h-3 opacity-65" aria-hidden="true" />
                </>
              }
            />

            {/* Account Dropdown */}
            <DropdownMenu
              ariaLabel="Account and preferences"
              options={accountOptions}
              align="right"
              widthClass="w-60"
              triggerClassName="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-[#DDD9CC] dark:border-[#20302A] bg-white/80 dark:bg-[#111B18] text-[#141917] dark:text-[#F2F4F1] hover:bg-white dark:hover:bg-[#182621] transition-colors cursor-pointer whitespace-nowrap max-w-[170px]"
              trigger={
                <>
                  <span className="truncate hidden md:inline">
                    {user ? user.displayName || user.email?.split('@')[0] || 'Account' : 'Account'}
                  </span>
                  <span className="md:hidden">
                    {user ? (user.displayName || user.email || 'A').slice(0, 1).toUpperCase() : 'In'}
                  </span>
                  <ChevronDown className="w-3 h-3 opacity-60 shrink-0" aria-hidden="true" />
                </>
              }
            />
          </div>
        </header>

        <main className="flex-1 min-w-0 w-full max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 pt-4 sm:py-6 pb-20 lg:pb-6">
          <div key={view} className="view-enter">
            {children}
          </div>
        </main>
      </div>

      {/* Compact Mobile Thumb Navigation Bar (<10% mobile height cap) */}
      <nav
        aria-label="Mobile quick navigation"
        className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-40 h-[56px] bg-[#F3F0E8]/95 dark:bg-[#0D1613]/95 backdrop-blur-md border-t border-[#DDD9CC] dark:border-[#20302A] grid grid-cols-5 items-center px-1"
      >
        {(
          [
            { id: 'overview' as const, label: t.nav.mobileHome, icon: <Home className="w-4 h-4" aria-hidden="true" /> },
            { id: 'builder' as const, label: t.nav.mobileStudio, icon: <FileText className="w-4 h-4" aria-hidden="true" /> },
            { id: 'saved' as const, label: t.nav.mobileBills, icon: <FileSpreadsheet className="w-4 h-4" aria-hidden="true" /> },
            { id: 'templates' as const, label: t.nav.mobileStyles, icon: <LayoutGrid className="w-4 h-4" aria-hidden="true" /> },
          ]
        ).map((tab) => {
          const active = view === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleNavClick(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative h-[46px] flex flex-col items-center justify-center gap-0.5 rounded-md cursor-pointer ${
                active
                  ? 'text-[#0F3D34] dark:text-[#34D399] font-semibold'
                  : 'text-[#5C6761] dark:text-[#9CA9A3] font-medium'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="mobile-bottom-active"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  aria-hidden="true"
                  className="absolute inset-x-2 top-0 h-[2px] rounded-full bg-[#0F3D34] dark:bg-[#34D399]"
                />
              )}
              {tab.icon}
              <span className="text-[10px] leading-none whitespace-nowrap">{tab.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => handleNavClick('followups')}
          aria-current={view === 'followups' ? 'page' : undefined}
          className={`relative h-[46px] flex flex-col items-center justify-center gap-0.5 rounded-md cursor-pointer ${
            view === 'followups'
              ? 'text-[#0F3D34] dark:text-[#34D399] font-semibold'
              : 'text-[#5C6761] dark:text-[#9CA9A3] font-medium'
          }`}
        >
          {view === 'followups' && (
            <motion.span
              layoutId="mobile-bottom-active"
              transition={{ type: 'spring', stiffness: 460, damping: 34 }}
              aria-hidden="true"
              className="absolute inset-x-2 top-0 h-[2px] rounded-full bg-[#0F3D34] dark:bg-[#34D399]"
            />
          )}
          <Send className="w-4 h-4" aria-hidden="true" />
          <span className="text-[10px] leading-none whitespace-nowrap">
            {dueCount > 0 ? `${t.nav.mobileChase} (${dueCount})` : t.nav.mobileFollowUp}
          </span>
        </button>
      </nav>
    </div>
  );
}
