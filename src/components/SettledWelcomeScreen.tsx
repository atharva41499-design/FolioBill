import { ArrowDown, ArrowRight, Eye, EyeOff, Lock, Mail, MessageCircle, ShieldCheck, Zap } from 'lucide-react';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import automationEditorialFlow from '../assets/images/automation_editorial_flow_1798222022622.jpg';
import heroStudioPaper from '../assets/images/hero_studio_paper_1798222021538.jpg';
import vaultBrassPlates from '../assets/images/vault_brass_plates_1798222022760.jpg';
import { createInfluencerSampleInvoice } from '../data/presets';
import type { TemplateId } from '../types/invoice';
import { getWelcomeTimings } from '../utils/welcomeSequence';
import { InvoicePreview } from './InvoicePreview';
import { EDITORIAL_EASE, ScrollReveal } from './MotionPrimitives';

interface SettledWelcomeScreenProps {
  authReady: boolean;
  isSigningIn: boolean;
  authError: string | null;
  isReturningVisitor: boolean;
  onLogIn: () => Promise<void>;
  onContinueAsGuest: () => void;
}

const SHOWCASE_TEMPLATES: Array<{
  id: TemplateId;
  label: string;
  accentHex: string;
  dark: boolean;
}> = [
  { id: 'editorial', label: 'Editorial', accentHex: '#0F3D34', dark: false },
  { id: 'sidebar', label: 'Sidebar', accentHex: '#0F3D34', dark: false },
  { id: 'atelier', label: 'Atelier', accentHex: '#B48232', dark: false },
  { id: 'nocturne', label: 'Nocturne', accentHex: '#34D399', dark: true },
];

const PIPELINE_STEPS = [
  { label: 'Issued', timing: 'Day 0', detail: 'PDF & payment link ready' },
  { label: 'Reminder', timing: '−2 days', detail: 'Auto email sent' },
  { label: 'Due date', timing: 'Day 0', detail: 'Email + WhatsApp API' },
  { label: 'Follow-up', timing: '+3 days', detail: 'Polite PDF re-send' },
  { label: 'Final notice', timing: '+14 days', detail: 'Zero manual prompts' },
];

export function SettledWelcomeScreen(props: SettledWelcomeScreenProps) {
  if (!props.authReady) {
    return (
      <div
        data-testid="settled-welcome-screen"
        data-welcome-phase="initializing"
        className="min-h-[100dvh] w-full bg-[#F3F0E8] dark:bg-[#0A110F] text-[#141917] dark:text-[#F2F4F1]"
      />
    );
  }

  return <SettledWelcomeScreenContent {...props} />;
}

function SettledWelcomeScreenContent({
  authReady,
  isSigningIn,
  authError,
  isReturningVisitor,
  onLogIn,
  onContinueAsGuest,
}: SettledWelcomeScreenProps) {
  const prefersReduced = useReducedMotion() ?? false;
  const [skipped, setSkipped] = useState(false);
  const [activeShowcaseId, setActiveShowcaseId] = useState<TemplateId>('editorial');
  const [demoRevealed, setDemoRevealed] = useState(false);

  const heroSectionRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 32,
    restDelta: 0.001,
  });

  const { scrollYProgress: heroScroll } = useScroll({
    target: heroSectionRef,
    offset: ['start start', 'end start'],
  });
  const invoiceParallaxY = useTransform(heroScroll, [0, 1], [0, prefersReduced ? 0 : 48]);
  const backdropParallaxY = useTransform(heroScroll, [0, 1], [0, prefersReduced ? 0 : 60]);
  const backdropScale = useTransform(heroScroll, [0, 1], [1, prefersReduced ? 1 : 1.07]);

  const visitorType = isReturningVisitor ? 'returning' : 'first';
  const isInstant = prefersReduced || skipped;
  const timings = getWelcomeTimings(visitorType, isInstant);
  const [actionsInteractive, setActionsInteractive] = useState<boolean>(() => isInstant);

  useEffect(() => {
    if (!authReady) return;
    if (isInstant || timings.actionsInteractableMs <= 0) {
      setActionsInteractive(true);
      return;
    }
    const timer = window.setTimeout(() => {
      setActionsInteractive(true);
    }, Math.min(timings.actionsInteractableMs, 550));
    return () => window.clearTimeout(timer);
  }, [authReady, isInstant, timings.actionsInteractableMs]);

  const handleSkip = useCallback(() => {
    if (!authReady || skipped) return;
    setSkipped(true);
    setActionsInteractive(true);
  }, [authReady, skipped]);

  useEffect(() => {
    if (!authReady || actionsInteractive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
      handleSkip();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authReady, actionsInteractive, handleSkip]);

  const selectedShowcaseMeta = useMemo(
    () =>
      SHOWCASE_TEMPLATES.find((t) => t.id === activeShowcaseId) || SHOWCASE_TEMPLATES[0],
    [activeShowcaseId]
  );

  const showcaseInvoice = useMemo(() => {
    const sample = createInfluencerSampleInvoice();
    return {
      ...sample,
      templateId: selectedShowcaseMeta.id,
      accentColor: 'custom' as const,
      customAccentHex: selectedShowcaseMeta.accentHex,
      surfaceTone: selectedShowcaseMeta.dark ? ('dark' as const) : ('light' as const),
    };
  }, [selectedShowcaseMeta]);

  const galleryRibbonInvoices = useMemo(() => {
    const base = createInfluencerSampleInvoice();
    return SHOWCASE_TEMPLATES.map((meta) => ({
      meta,
      invoice: {
        ...base,
        templateId: meta.id,
        accentColor: 'custom' as const,
        customAccentHex: meta.accentHex,
        surfaceTone: meta.dark ? ('dark' as const) : ('light' as const),
      },
    }));
  }, []);

  return (
    <div
      data-testid="settled-welcome-screen"
      data-welcome-mode={timings.mode}
      data-actions-ready={actionsInteractive ? 'true' : 'false'}
      className="min-h-[100dvh] w-full bg-[#F3F0E8] dark:bg-[#0A110F] text-[#141917] dark:text-[#F2F4F1] overflow-x-clip"
    >
      {/* Top Scroll Progress Brass Hairline */}
      {!prefersReduced && (
        <motion.div
          style={{ scaleX: smoothProgress, transformOrigin: '0% 50%' }}
          aria-hidden="true"
          className="fixed top-0 inset-x-0 h-[2px] z-50 bg-[#B48232] dark:bg-[#D8A857]"
        />
      )}

      {/* Clean Editorial Header */}
      <header className="sticky top-0 z-40 bg-[#F3F0E8]/85 dark:bg-[#0A110F]/85 backdrop-blur-md border-b border-[#DDD9CC] dark:border-[#20302A]">
        <div className="max-w-[1320px] mx-auto px-6 sm:px-10 h-16 flex items-center justify-between gap-8">
          <a
            href="#hero"
            className="font-serif font-semibold text-[25px] leading-none tracking-[-0.035em] text-[#0F3D34] dark:text-[#F2F4F1] whitespace-nowrap shrink-0"
          >
            settled<span className="text-[#B48232] dark:text-[#D8A857]">.</span>
          </a>

          <nav
            aria-label="Overview sections"
            className="hidden md:flex items-center gap-7 text-[13px] font-medium text-[#49544F] dark:text-[#9CA9A3]"
          >
            <a
              href="#vault"
              className="hover:text-[#0F3D34] dark:hover:text-[#F2F4F1] transition-colors whitespace-nowrap shrink-0"
            >
              Bank Vault
            </a>
            <a
              href="#automation"
              className="hover:text-[#0F3D34] dark:hover:text-[#F2F4F1] transition-colors whitespace-nowrap shrink-0"
            >
              Automation
            </a>
            <a
              href="#templates"
              className="hover:text-[#0F3D34] dark:hover:text-[#F2F4F1] transition-colors whitespace-nowrap shrink-0"
            >
              24 Templates
            </a>
            <a
              href="#free-tier"
              className="hover:text-[#0F3D34] dark:hover:text-[#F2F4F1] transition-colors whitespace-nowrap shrink-0"
            >
              Free Setup
            </a>
          </nav>

          <button
            type="button"
            disabled={isSigningIn}
            onClick={() => void onLogIn()}
            className="min-h-[38px] px-4 py-1.5 rounded-md bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F] text-[13px] font-medium tracking-[-0.01em] hover:bg-[#165246] dark:hover:bg-[#6EE7B7] disabled:opacity-50 transition-all active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isSigningIn ? 'Signing in...' : 'Sign in'}
          </button>
        </div>
      </header>

      {/* SECTION 1: HERO — Forest Spruce Architectural Backdrop + Live Interactive Invoice */}
      <section
        id="hero"
        ref={heroSectionRef}
        onClick={() => {
          if (!actionsInteractive) handleSkip();
        }}
        className="relative overflow-hidden border-b border-[#DDD9CC] dark:border-[#20302A]"
      >
        {/* Full-bleed generated studio paper backdrop with subtle parallax & protective scrim */}
        <motion.div
          style={{ y: backdropParallaxY, scale: backdropScale }}
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
        >
          <img
            src={heroStudioPaper}
            alt=""
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-left opacity-45 dark:opacity-25"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#F3F0E8]/94 via-[#F3F0E8]/82 to-[#F3F0E8]/92 dark:from-[#0A110F]/94 dark:via-[#0A110F]/84 dark:to-[#0A110F]/92" />
        </motion.div>

        <div className="relative max-w-[1320px] mx-auto px-6 sm:px-10 py-14 sm:py-20 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-center">
          {/* Left Editorial Column */}
          <div className="lg:col-span-6 flex flex-col items-start text-left">
            <motion.p
              initial={prefersReduced ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: EDITORIAL_EASE }}
              className="text-xs font-medium tracking-[0.04em] text-[#0F3D34] dark:text-[#34D399]"
            >
              Private invoicing studio · $0 to start
            </motion.p>

            <motion.div
              initial={prefersReduced ? false : { scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.6, delay: 0.08, ease: EDITORIAL_EASE }}
              style={{ transformOrigin: '0% 50%' }}
              aria-hidden="true"
              className="mt-4 mb-6 w-14 h-[2px] bg-[#B48232] dark:bg-[#D8A857]"
            />

            <motion.h1
              initial={prefersReduced ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.12, ease: EDITORIAL_EASE }}
              style={{ textWrap: 'balance' }}
              className="font-serif font-medium text-[2.65rem] sm:text-[3.75rem] leading-[1.03] tracking-[-0.032em] text-[#0F3D34] dark:text-[#F2F4F1] max-w-[13ch]"
            >
              Your work deserves to get paid.
            </motion.h1>

            <motion.p
              initial={prefersReduced ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.2, ease: EDITORIAL_EASE }}
              className="mt-6 text-[15px] sm:text-[17px] leading-[1.65] text-[#49544F] dark:text-[#9CA9A3] max-w-[46ch]"
            >
              Sixteen architectural A4 templates, reusable bank accounts secured in a private masked vault, and truly automated email and WhatsApp follow-ups without manual drafts.
            </motion.p>

            <motion.div
              initial={prefersReduced ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.28, ease: EDITORIAL_EASE }}
              className={`mt-9 w-full max-w-[420px] flex flex-col sm:flex-row items-stretch gap-3 ${
                actionsInteractive ? 'pointer-events-auto' : 'pointer-events-none'
              }`}
            >
              <button
                type="button"
                tabIndex={actionsInteractive ? 0 : -1}
                disabled={isSigningIn}
                onClick={(e) => {
                  e.stopPropagation();
                  void onLogIn();
                }}
                className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F] text-[13px] font-semibold tracking-[-0.01em] hover:bg-[#165246] dark:hover:bg-[#6EE7B7] disabled:opacity-50 transition-all active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer shadow-[0_14px_30px_-16px_rgba(15,61,52,0.7)]"
              >
                <span>{isSigningIn ? 'Signing in...' : 'Open workspace'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                tabIndex={actionsInteractive ? 0 : -1}
                disabled={isSigningIn}
                onClick={(e) => {
                  e.stopPropagation();
                  onContinueAsGuest();
                }}
                className="flex-1 min-h-[46px] px-5 py-2.5 rounded-md bg-white/75 dark:bg-[#111B18]/80 border border-[#0F3D34]/25 dark:border-[#34D399]/30 text-[#0F3D34] dark:text-[#F2F4F1] text-[13px] font-medium tracking-[-0.01em] hover:bg-white dark:hover:bg-[#182621] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Continue on device
              </button>
            </motion.div>

            {authError && (
              <p role="alert" className="mt-3 text-xs text-rose-700 dark:text-rose-400">
                {authError}
              </p>
            )}

            {/* Quiet scroll prompt */}
            <a
              href="#vault"
              className="mt-10 inline-flex items-center gap-2 text-xs font-medium text-[#49544F] dark:text-[#9CA9A3] hover:text-[#0F3D34] dark:hover:text-[#F2F4F1] transition-colors"
            >
              <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Explore vault, automation &amp; templates</span>
            </a>
          </div>

          {/* Right Interactive Live Specimen Preview */}
          <div className="lg:col-span-6 flex flex-col items-center lg:items-end gap-4">
            {/* Live Template Switcher */}
            <div
              role="tablist"
              aria-label="Preview invoice template style"
              className="inline-flex items-center gap-1 p-1 rounded-md bg-[#EBE7DC] dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A]"
            >
              {SHOWCASE_TEMPLATES.map((tpl) => {
                const active = tpl.id === activeShowcaseId;
                return (
                  <button
                    key={tpl.id}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveShowcaseId(tpl.id);
                    }}
                    className={`relative px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'text-[#F7F5EF] dark:text-[#06130F]'
                        : 'text-[#49544F] dark:text-[#9CA9A3] hover:text-[#0F3D34] dark:hover:text-[#F2F4F1]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId={prefersReduced ? undefined : 'welcome-tpl-pill'}
                        transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                        aria-hidden="true"
                        className="absolute inset-0 rounded bg-[#0F3D34] dark:bg-[#34D399]"
                      />
                    )}
                    <span className="relative z-10">{tpl.label}</span>
                  </button>
                );
              })}
            </div>

            <motion.div
              style={{ y: invoiceParallaxY }}
              initial={prefersReduced ? false : { opacity: 0, y: 24, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.65, delay: 0.18, ease: EDITORIAL_EASE }}
              className="w-full max-w-[440px] aspect-[794/920] rounded-lg border border-[#DDD9CC] dark:border-[#20302A] bg-white overflow-hidden relative pointer-events-none select-none shadow-[0_32px_70px_-34px_rgba(15,61,52,0.42)]"
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={selectedShowcaseMeta.id}
                  initial={prefersReduced ? false : { opacity: 0, scale: 0.985 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={prefersReduced ? undefined : { opacity: 0, scale: 1.01 }}
                  transition={{ duration: 0.25, ease: EDITORIAL_EASE }}
                  className="origin-top-left w-[794px]"
                  style={{ transform: 'scale(0.554)' }}
                >
                  <InvoicePreview invoice={showcaseInvoice} forExport={true} />
                </motion.div>
              </AnimatePresence>
              <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-white/95 via-white/70 to-transparent pointer-events-none" />
            </motion.div>
          </div>
        </div>
      </section>

      {/* SECTION 2: 01. PRIVATE BANK VAULT */}
      <section
        id="vault"
        className="max-w-[1320px] mx-auto px-6 sm:px-10 py-20 sm:py-28 border-b border-[#DDD9CC] dark:border-[#20302A]"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
          <ScrollReveal className="lg:col-span-6 order-2 lg:order-1">
            <div className="relative rounded-lg overflow-hidden border border-[#DDD9CC] dark:border-[#20302A] bg-[#EBE7DC] dark:bg-[#111B18] aspect-[4/3]">
              <img
                src={vaultBrassPlates}
                alt="Minimalist frosted green architectural glass plates beside a brushed brass cylinder on travertine stone"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              {/* Interactive Masked Bank Card Overlay */}
              <div className="absolute inset-x-4 bottom-4 sm:inset-x-6 sm:bottom-6 p-4 sm:p-5 rounded-md bg-[#0F3D34]/95 dark:bg-[#0A110F]/95 backdrop-blur-md text-[#F7F5EF] border border-white/10 shadow-xl">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[11px] font-medium tracking-[0.04em] text-[#D8A857]">
                      Saved default account
                    </p>
                    <p className="mt-1 font-serif text-lg leading-tight">
                      Studio Operating Account
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDemoRevealed((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium bg-white/10 hover:bg-white/20 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {demoRevealed ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                        Hide
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        Reveal
                      </>
                    )}
                  </button>
                </div>

                <div className="mt-4 pt-3 border-t border-white/10 grid grid-cols-2 gap-4 font-mono text-xs tabular-nums">
                  <div>
                    <span className="block text-[10px] text-white/55">Account number</span>
                    <span className="mt-0.5 block tracking-wider">
                      {demoRevealed ? '4892 1034 7890' : '•••• •••• 7890'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-white/55">UPI handle</span>
                    <span className="mt-0.5 block truncate">
                      {demoRevealed ? 'studio@okaxis' : 'st•••@okaxis'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </ScrollReveal>

          <ScrollReveal delay={0.1} className="lg:col-span-6 order-1 lg:order-2 space-y-5">
            <p className="font-mono text-xs text-[#B48232] dark:text-[#D8A857] tracking-[0.04em]">
              01. Private Bank Vault
            </p>
            <h2
              style={{ textWrap: 'balance' }}
              className="font-serif text-[2rem] sm:text-[2.65rem] leading-[1.08] tracking-[-0.025em] text-[#0F3D34] dark:text-[#F2F4F1]"
            >
              Type your bank details once. Reuse them everywhere.
            </h2>
            <p className="text-[15px] leading-[1.7] text-[#49544F] dark:text-[#9CA9A3] max-w-[50ch]">
              Save multiple bank accounts, IFSC/SWIFT codes, and UPI handles to your personal vault. Set a default profile and every blank invoice pre-fills cleanly — while sensitive numbers remain masked until you choose to reveal them.
            </p>
            <div className="pt-3 space-y-3 text-sm text-[#141917] dark:text-[#F2F4F1]">
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-4 h-4 mt-0.5 text-[#0F3D34] dark:text-[#34D399] shrink-0" aria-hidden="true" />
                <span>Owner-only database isolation — strictly scoped to your verified account path.</span>
              </div>
              <div className="flex items-start gap-3">
                <Lock className="w-4 h-4 mt-0.5 text-[#0F3D34] dark:text-[#34D399] shrink-0" aria-hidden="true" />
                <span>Masked by default inside the builder, saved vault, and invoice previews.</span>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* SECTION 3: 02. AUTOMATED FOLLOW-UPS */}
      <section
        id="automation"
        className="max-w-[1320px] mx-auto px-6 sm:px-10 py-20 sm:py-28 border-b border-[#DDD9CC] dark:border-[#20302A]"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
          <ScrollReveal className="lg:col-span-6 space-y-5">
            <p className="font-mono text-xs text-[#B48232] dark:text-[#D8A857] tracking-[0.04em]">
              02. Automated Follow-ups
            </p>
            <h2
              style={{ textWrap: 'balance' }}
              className="font-serif text-[2rem] sm:text-[2.65rem] leading-[1.08] tracking-[-0.025em] text-[#0F3D34] dark:text-[#F2F4F1]"
            >
              Reminders that actually send — without compose prompts.
            </h2>
            <p className="text-[15px] leading-[1.7] text-[#49544F] dark:text-[#9CA9A3] max-w-[50ch]">
              Send PDF invoices straight through Gmail API, schedule unattended server-side emails on Resend&apos;s free tier, and attach PDFs directly via Meta&apos;s official WhatsApp Cloud API. Manual links stay tucked away strictly as optional backups.
            </p>
            <div className="pt-3 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="p-3.5 rounded-md bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A]">
                <Mail className="w-4 h-4 text-[#0F3D34] dark:text-[#34D399]" aria-hidden="true" />
                <p className="mt-2 font-semibold text-[#141917] dark:text-[#F2F4F1]">Gmail &amp; Resend</p>
                <p className="mt-0.5 text-[#49544F] dark:text-[#9CA9A3]">Direct PDF dispatch</p>
              </div>
              <div className="p-3.5 rounded-md bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A]">
                <MessageCircle className="w-4 h-4 text-[#0F3D34] dark:text-[#34D399]" aria-hidden="true" />
                <p className="mt-2 font-semibold text-[#141917] dark:text-[#F2F4F1]">WhatsApp API</p>
                <p className="mt-0.5 text-[#49544F] dark:text-[#9CA9A3]">Automated PDF chat</p>
              </div>
              <div className="p-3.5 rounded-md bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A]">
                <Zap className="w-4 h-4 text-[#B48232] dark:text-[#D8A857]" aria-hidden="true" />
                <p className="mt-2 font-semibold text-[#141917] dark:text-[#F2F4F1]">Smart Schedule</p>
                <p className="mt-0.5 text-[#49544F] dark:text-[#9CA9A3]">Pre-due &amp; overdue</p>
              </div>
            </div>
          </ScrollReveal>

          <ScrollReveal delay={0.1} className="lg:col-span-6 space-y-5">
            <div className="rounded-lg overflow-hidden border border-[#DDD9CC] dark:border-[#20302A] aspect-[4/3] bg-[#0F3D34]">
              <img
                src={automationEditorialFlow}
                alt="Four matte ivory cotton envelopes arranged in ascending sequence on a deep spruce surface with a brass ruler"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>

            {/* Animated Automation Pipeline Strip */}
            <div className="p-4 sm:p-5 rounded-md bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A]">
              <div className="grid grid-cols-5 gap-2">
                {PIPELINE_STEPS.map((stage, idx) => (
                  <motion.div
                    key={stage.label}
                    initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.3 }}
                    transition={{ delay: idx * 0.08, duration: 0.4, ease: EDITORIAL_EASE }}
                    className="relative pt-3"
                  >
                    <div
                      aria-hidden="true"
                      className={`h-[3px] w-full rounded-full ${
                        idx < 3
                          ? 'bg-[#0F3D34] dark:bg-[#34D399]'
                          : 'bg-[#B48232] dark:bg-[#D8A857]'
                      }`}
                    />
                    <p className="mt-2 font-mono text-[10px] text-[#6F7A74] dark:text-[#72807A] tabular-nums">
                      {stage.timing}
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-[#141917] dark:text-[#F2F4F1] truncate">
                      {stage.label}
                    </p>
                    <p className="hidden sm:block mt-0.5 text-[11px] text-[#49544F] dark:text-[#9CA9A3] leading-snug">
                      {stage.detail}
                    </p>
                  </motion.div>
                ))}
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* SECTION 4: 03. ARCHITECTURAL TEMPLATE GALLERY */}
      <section
        id="templates"
        className="max-w-[1320px] mx-auto px-6 sm:px-10 py-20 sm:py-28"
      >
        <ScrollReveal className="flex flex-wrap items-end justify-between gap-4 mb-10">
          <div>
            <p className="font-mono text-xs text-[#B48232] dark:text-[#D8A857] tracking-[0.04em]">
              03. Print-Ready Library
            </p>
            <h2 className="mt-2 font-serif text-[2rem] sm:text-[2.65rem] leading-[1.08] tracking-[-0.025em] text-[#0F3D34] dark:text-[#F2F4F1]">
              Twenty-four distinctive A4 layouts.
            </h2>
          </div>
          <p className="text-sm text-[#49544F] dark:text-[#9CA9A3] max-w-[38ch]">
            Switch styles live without re-typing a single line item. GST, TDS, multi-currency, and UPI QR codes adapt cleanly.
          </p>
        </ScrollReveal>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {galleryRibbonInvoices.map(({ meta, invoice }, idx) => (
            <ScrollReveal key={meta.id} delay={idx * 0.06}>
              <motion.button
                type="button"
                whileHover={prefersReduced ? undefined : { y: -6 }}
                transition={{ duration: 0.22, ease: EDITORIAL_EASE }}
                onClick={() => {
                  setActiveShowcaseId(meta.id);
                  onContinueAsGuest();
                }}
                className="w-full text-left rounded-lg border border-[#DDD9CC] dark:border-[#20302A] bg-white dark:bg-[#111B18] overflow-hidden cursor-pointer group hover:border-[#0F3D34] dark:hover:border-[#34D399] transition-colors"
              >
                <div className="relative h-[260px] overflow-hidden bg-[#EBE7DC]/70 dark:bg-[#0A110F] border-b border-[#DDD9CC] dark:border-[#20302A]">
                  <div className="w-[794px] origin-top-left scale-[0.34] translate-x-2.5 translate-y-2.5 pointer-events-none select-none">
                    <InvoicePreview invoice={invoice} forExport={true} />
                  </div>
                </div>
                <div className="px-4 py-3 flex items-center justify-between gap-2">
                  <span className="font-serif text-[16px] font-medium text-[#0F3D34] dark:text-[#F2F4F1]">
                    {meta.label}
                  </span>
                  <span className="text-xs text-[#6F7A74] dark:text-[#72807A] group-hover:text-[#0F3D34] dark:group-hover:text-[#34D399] transition-colors inline-flex items-center gap-1">
                    Use <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </span>
                </div>
              </motion.button>
            </ScrollReveal>
          ))}
        </div>
      </section>

      {/* SECTION 5: FULL-BLEED FOREST SPRUCE FREE-TIER PROMISE CTA */}
      <section
        id="free-tier"
        className="bg-[#0F3D34] dark:bg-[#111B18] text-[#F7F5EF] border-t border-[#165246] dark:border-[#20302A]"
      >
        <div className="max-w-[1320px] mx-auto px-6 sm:px-10 py-16 sm:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <ScrollReveal className="lg:col-span-7 space-y-4">
            <p className="font-mono text-xs text-[#D8A857] tracking-[0.04em]">
              $0 monthly cost to start
            </p>
            <h2
              style={{ textWrap: 'balance' }}
              className="font-serif text-[2rem] sm:text-[2.75rem] leading-[1.08] tracking-[-0.025em]"
            >
              Every core feature works free — with a plain-English setup guide for APIs.
            </h2>
            <p className="text-[15px] leading-[1.65] text-[#C6D4CF] max-w-[52ch]">
              No credit card required. Inside the workspace, the API guide explains every optional environment key — what it is, where to grab it on free tiers, and when you even need it.
            </p>
          </ScrollReveal>

          <ScrollReveal delay={0.08} className="lg:col-span-5 flex flex-col sm:flex-row lg:flex-col xl:flex-row gap-3 lg:justify-end">
            <button
              type="button"
              disabled={isSigningIn}
              onClick={() => void onLogIn()}
              className="min-h-[46px] px-6 py-2.5 rounded-md bg-[#F3F0E8] text-[#0F3D34] text-[13px] font-semibold hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign in to workspace
            </button>
            <button
              type="button"
              disabled={isSigningIn}
              onClick={onContinueAsGuest}
              className="min-h-[46px] px-6 py-2.5 rounded-md border border-white/30 text-[#F7F5EF] text-[13px] font-medium hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Try on this device
            </button>
          </ScrollReveal>
        </div>

        <footer className="border-t border-white/10">
          <div className="max-w-[1320px] mx-auto px-6 sm:px-10 py-5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#A8BCB5]">
            <span className="font-serif text-base text-[#F7F5EF]">
              settled<span className="text-[#D8A857]">.</span>
            </span>
            <span>Built for independent creators, freelancers, and small studios.</span>
          </div>
        </footer>
      </section>
    </div>
  );
}
