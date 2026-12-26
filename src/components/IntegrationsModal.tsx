import type { User } from 'firebase/auth';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Mail,
  MessageCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  AutomationCapabilities,
  AutomationConfig,
} from '../types/invoice';
import { LanguageSwitcher } from './LanguageSwitcher';

interface IntegrationsModalProps {
  open: boolean;
  user: User | null;
  capabilities: AutomationCapabilities;
  isRefreshing: boolean;
  onClose: () => void;
  onRefreshCapabilities: () => Promise<void>;
  onConnectGmail: () => Promise<void>;
  onTestWhatsApp: () => Promise<{
    verifiedName: string;
    displayPhoneNumber: string;
    qualityRating: string;
  }>;
  onTestEmailApi: () => Promise<{ recipient: string; messageId: string }>;
  onTestWebhook: () => Promise<{ statusCode: number; targetHost: string }>;
  onOpenSignIn: () => void;
  senderName?: string;
  senderEmail?: string;
  senderPhone?: string;
  defaultCountryCode?: string;
  automationConfig?: AutomationConfig;
  onSaveBasicSetup?: (payload: {
    senderName: string;
    senderEmail: string;
    senderPhone: string;
    defaultCountryCode: string;
    toneNote: string;
    enableScheduledReminders: boolean;
    remindBeforeDueDays: number;
    remindOnDueDate: boolean;
    remind3DaysOverdue: boolean;
    remind7DaysOverdue: boolean;
    remind14DaysOverdue: boolean;
  }) => void;
}

const TONE_PRESETS = [
  {
    id: 'friendly',
    label: 'Warm & friendly',
    note: 'Thanks again for working together! Let me know if you need anything else.',
  },
  {
    id: 'professional',
    label: 'Clear & professional',
    note: 'Please reply if you need a revised copy or updated payment receipt.',
  },
  {
    id: 'direct',
    label: 'Short & direct',
    note: 'Kindly confirm once payment is processed.',
  },
];

export function IntegrationsModal({
  open,
  user,
  capabilities,
  isRefreshing,
  onClose,
  onRefreshCapabilities,
  onConnectGmail,
  onTestWhatsApp,
  onTestEmailApi,
  onTestWebhook,
  onOpenSignIn,
  senderName = '',
  senderEmail = '',
  senderPhone = '',
  defaultCountryCode = '1',
  automationConfig,
  onSaveBasicSetup,
}: IntegrationsModalProps) {
  const [nameVal, setNameVal] = useState(senderName);
  const [emailVal, setEmailVal] = useState(senderEmail);
  const [countryVal, setCountryVal] = useState(defaultCountryCode);
  const [phoneVal, setPhoneVal] = useState(senderPhone);
  const [toneId, setToneId] = useState('friendly');
  const [enableSchedule, setEnableSchedule] = useState(
    automationConfig?.enableScheduledReminders ?? true
  );
  const [beforeDue, setBeforeDue] = useState(
    (automationConfig?.remindBeforeDueDays ?? 2) > 0
  );
  const [onDue, setOnDue] = useState(automationConfig?.remindOnDueDate ?? true);
  const [after3, setAfter3] = useState(automationConfig?.remind3DaysOverdue ?? true);
  const [after7, setAfter7] = useState(automationConfig?.remind7DaysOverdue ?? true);
  const [after14, setAfter14] = useState(automationConfig?.remind14DaysOverdue ?? false);
  const [savedFeedback, setSavedFeedback] = useState(false);

  const [busyAction, setBusyAction] = useState<
    'gmail' | 'whatsapp' | 'email' | 'webhook' | null
  >(null);
  const [testNotice, setTestNotice] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setNameVal(senderName);
    setEmailVal(senderEmail);
    setCountryVal(defaultCountryCode || '1');
    setPhoneVal(senderPhone);
    setEnableSchedule(automationConfig?.enableScheduledReminders ?? true);
    setBeforeDue((automationConfig?.remindBeforeDueDays ?? 2) > 0);
    setOnDue(automationConfig?.remindOnDueDate ?? true);
    setAfter3(automationConfig?.remind3DaysOverdue ?? true);
    setAfter7(automationConfig?.remind7DaysOverdue ?? true);
    setAfter14(automationConfig?.remind14DaysOverdue ?? false);
    setSavedFeedback(false);
    setErrorBanner(null);
    setTestNotice(null);
  }, [open, senderName, senderEmail, senderPhone, defaultCountryCode, automationConfig]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSaveSetup = (e: React.FormEvent) => {
    e.preventDefault();
    const chosenTone = TONE_PRESETS.find((t) => t.id === toneId) || TONE_PRESETS[0];
    onSaveBasicSetup?.({
      senderName: nameVal.trim(),
      senderEmail: emailVal.trim(),
      senderPhone: phoneVal.trim(),
      defaultCountryCode: countryVal.trim() || '1',
      toneNote: chosenTone.note,
      enableScheduledReminders: enableSchedule,
      remindBeforeDueDays: beforeDue ? 2 : 0,
      remindOnDueDate: onDue,
      remind3DaysOverdue: after3,
      remind7DaysOverdue: after7,
      remind14DaysOverdue: after14,
    });
    setSavedFeedback(true);
    window.setTimeout(() => setSavedFeedback(false), 2600);
  };

  const runOwnerTest = async (
    kind: 'gmail' | 'whatsapp' | 'email' | 'webhook'
  ) => {
    setErrorBanner(null);
    setTestNotice(null);
    setBusyAction(kind);
    try {
      if (kind === 'gmail') {
        await onConnectGmail();
        setTestNotice('Gmail connected — invoices can now send straight from your inbox.');
      } else if (kind === 'whatsapp') {
        const res = await onTestWhatsApp();
        setTestNotice(`WhatsApp verified: ${res.verifiedName} (${res.displayPhoneNumber}).`);
      } else if (kind === 'email') {
        const res = await onTestEmailApi();
        setTestNotice(`Test email sent to ${res.recipient}.`);
      } else if (kind === 'webhook') {
        const res = await onTestWebhook();
        setTestNotice(`Webhook reached ${res.targetHost} (HTTP ${res.statusCode}).`);
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyAction(null);
    }
  };

  const backgroundEmailReady = capabilities.emailApiConfigured;
  const backgroundWhatsAppReady = capabilities.whatsappCloudConfigured;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="messaging-setup-title"
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl max-h-[90vh] flex flex-col bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg shadow-2xl overflow-hidden view-enter">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#DDD9CC] dark:border-[#20302A] flex items-start justify-between gap-4">
          <div>
            <h2
              id="messaging-setup-title"
              className="font-serif text-xl font-medium tracking-[-0.02em] text-[#0F3D34] dark:text-[#F2F4F1]"
            >
              Email &amp; WhatsApp Setup
            </h2>
            <p className="mt-1 text-xs text-[#5C6761] dark:text-[#9CA9A3]">
              Enter your basic details once. No API keys or technical setup required for everyday use.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close messaging setup"
            className="p-1.5 rounded-md text-[#6F7A74] hover:text-[#0F3D34] dark:hover:text-[#F2F4F1] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSaveSetup} className="p-6 overflow-y-auto space-y-6 text-xs">
          {/* 1. One-Click Email Connection */}
          <section className="space-y-3 pb-5 border-b border-[#EBE7DC] dark:border-[#20302A]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-sm text-[#0F3D34] dark:text-[#F2F4F1]">
                <Mail className="w-4 h-4" aria-hidden="true" />
                <span>1. Your Email</span>
              </div>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void runOwnerTest('gmail')}
                className="min-h-[32px] inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F] font-semibold hover:bg-[#165246] dark:hover:bg-[#6EE7B7] disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-3 h-3" aria-hidden="true" />
                {busyAction === 'gmail' ? 'Connecting...' : 'Connect Gmail (1-click)'}
              </button>
            </div>
            <p className="text-[#5C6761] dark:text-[#9CA9A3] leading-relaxed">
              Connect Gmail once and your PDF invoices send straight from your own inbox when you click Send — no copy-pasting or technical setup.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label
                  htmlFor="setup-sender-name"
                  className="block font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1"
                >
                  Your Name or Brand
                </label>
                <input
                  id="setup-sender-name"
                  type="text"
                  value={nameVal}
                  onChange={(e) => setNameVal(e.target.value)}
                  placeholder="e.g. Maya Lin Creative"
                  className="w-full min-h-[38px] px-3 py-1.5 bg-[#F8F6F0] dark:bg-[#0D1613] border border-[#DDD9CC] dark:border-[#20302A] rounded-md text-[#141917] dark:text-[#F2F4F1] focus:outline-none focus:border-[#0F3D34] dark:focus:border-[#34D399]"
                />
              </div>
              <div>
                <label
                  htmlFor="setup-sender-email"
                  className="block font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1"
                >
                  Reply-To Email
                </label>
                <input
                  id="setup-sender-email"
                  type="email"
                  value={emailVal}
                  onChange={(e) => setEmailVal(e.target.value)}
                  placeholder="you@yourdomain.com"
                  className="w-full min-h-[38px] px-3 py-1.5 bg-[#F8F6F0] dark:bg-[#0D1613] border border-[#DDD9CC] dark:border-[#20302A] rounded-md text-[#141917] dark:text-[#F2F4F1] focus:outline-none focus:border-[#0F3D34] dark:focus:border-[#34D399]"
                />
              </div>
            </div>
          </section>

          {/* 2. Your WhatsApp Number & Tone */}
          <section className="space-y-3 pb-5 border-b border-[#EBE7DC] dark:border-[#20302A]">
            <div className="flex items-center gap-2 font-semibold text-sm text-[#0F3D34] dark:text-[#F2F4F1]">
              <MessageCircle className="w-4 h-4" aria-hidden="true" />
              <span>2. Your WhatsApp Number</span>
            </div>
            <p className="text-[#5C6761] dark:text-[#9CA9A3] leading-relaxed">
              Just tell us the phone number clients know you by and how you like reminders to sound.
            </p>

            <div className="grid grid-cols-3 gap-3 pt-1">
              <div>
                <label
                  htmlFor="setup-cc"
                  className="block font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1"
                >
                  Country Code
                </label>
                <select
                  id="setup-cc"
                  value={countryVal}
                  onChange={(e) => setCountryVal(e.target.value)}
                  className="w-full min-h-[38px] px-2.5 py-1.5 bg-[#F8F6F0] dark:bg-[#0D1613] border border-[#DDD9CC] dark:border-[#20302A] rounded-md text-[#141917] dark:text-[#F2F4F1] focus:outline-none focus:border-[#0F3D34] dark:focus:border-[#34D399]"
                >
                  <option value="91">+91 (IN)</option>
                  <option value="1">+1 (US/CA)</option>
                  <option value="44">+44 (UK)</option>
                  <option value="61">+61 (AU)</option>
                  <option value="65">+65 (SG)</option>
                  <option value="971">+971 (UAE)</option>
                </select>
              </div>
              <div className="col-span-2">
                <label
                  htmlFor="setup-phone"
                  className="block font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1"
                >
                  Your WhatsApp Phone Number
                </label>
                <input
                  id="setup-phone"
                  type="tel"
                  value={phoneVal}
                  onChange={(e) => setPhoneVal(e.target.value)}
                  placeholder="98765 43210"
                  className="w-full min-h-[38px] px-3 py-1.5 bg-[#F8F6F0] dark:bg-[#0D1613] border border-[#DDD9CC] dark:border-[#20302A] rounded-md font-mono tabular-nums text-[#141917] dark:text-[#F2F4F1] focus:outline-none focus:border-[#0F3D34] dark:focus:border-[#34D399]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="setup-tone"
                className="block font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1"
              >
                Reminder Tone
              </label>
              <select
                id="setup-tone"
                value={toneId}
                onChange={(e) => setToneId(e.target.value)}
                className="w-full min-h-[38px] px-3 py-1.5 bg-[#F8F6F0] dark:bg-[#0D1613] border border-[#DDD9CC] dark:border-[#20302A] rounded-md text-[#141917] dark:text-[#F2F4F1] focus:outline-none focus:border-[#0F3D34] dark:focus:border-[#34D399]"
              >
                {TONE_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.label} — {preset.note}
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-2 border-t border-[#EBE7DC] dark:border-[#20302A]">
              <LanguageSwitcher variant="inline" />
            </div>
          </section>

          {/* 3. Simple Reminder Schedule */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-sm text-[#0F3D34] dark:text-[#F2F4F1]">
                3. Automatic Follow-up Timing
              </span>
              <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-[#0F3D34] dark:text-[#34D399]">
                <input
                  type="checkbox"
                  checked={enableSchedule}
                  onChange={(e) => setEnableSchedule(e.target.checked)}
                  className="w-3.5 h-3.5 accent-[#0F3D34]"
                />
                Enabled
              </label>
            </div>

            <div className={`grid grid-cols-1 sm:grid-cols-2 gap-2 ${enableSchedule ? '' : 'opacity-45 pointer-events-none'}`}>
              {[
                { label: '2 days before due date', checked: beforeDue, set: setBeforeDue },
                { label: 'On the due date', checked: onDue, set: setOnDue },
                { label: '3 days overdue (gentle nudge)', checked: after3, set: setAfter3 },
                { label: '7 days overdue (follow-up)', checked: after7, set: setAfter7 },
                { label: '14 days overdue (final reminder)', checked: after14, set: setAfter14 },
              ].map((item) => (
                <label
                  key={item.label}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-md border border-[#EBE7DC] dark:border-[#20302A] bg-[#F8F6F0]/70 dark:bg-[#0D1613] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={(e) => item.set(e.target.checked)}
                    className="w-3.5 h-3.5 accent-[#0F3D34]"
                  />
                  <span className="text-[#141917] dark:text-[#F2F4F1]">{item.label}</span>
                </label>
              ))}
            </div>

            {/* Plain-English Background Status */}
            <div className="mt-3 p-3.5 rounded-md bg-[#E5ECE8]/70 dark:bg-[#15221E] border border-[#0F3D34]/15 dark:border-[#34D399]/20 space-y-1.5 text-[11px] text-[#2E3834] dark:text-[#C9D3CE]">
              <div className="flex items-center gap-1.5 font-semibold text-[#0F3D34] dark:text-[#34D399]">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Sending Status</span>
              </div>
              <p>
                <strong>Gmail direct PDF send:</strong> Ready right now with 1-click Google sign-in.
              </p>
              <p>
                <strong>Messages (SMS / iMessage) &amp; WhatsApp Share:</strong> Ready now from your phone or desktop.
              </p>
              <p>
                <strong>Background email (when app is closed):</strong>{' '}
                {backgroundEmailReady ? 'Active' : 'Waiting for site owner activation'}.
              </p>
              <p>
                <strong>Automated WhatsApp PDF delivery:</strong>{' '}
                {backgroundWhatsAppReady ? 'Active' : 'Waiting for site owner activation'}.
              </p>
            </div>
          </section>

          {testNotice && (
            <p className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              {testNotice}
            </p>
          )}
          {errorBanner && (
            <p role="alert" className="text-rose-700 dark:text-rose-400 font-medium">
              {errorBanner}
            </p>
          )}

          {/* Save Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EBE7DC] dark:border-[#20302A]">
            {savedFeedback ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                <Check className="w-4 h-4" aria-hidden="true" />
                Preferences saved
              </span>
            ) : (
              <span className="text-[#6F7A74] dark:text-[#72807A]">
                {user ? 'Syncs to your account' : 'Saved on this device'}
              </span>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[38px] px-3.5 py-1.5 font-medium rounded-md border border-[#C9C4B4] dark:border-[#2B4038] text-[#2E3834] dark:text-[#E5EBE7] hover:bg-[#EBE7DC] dark:hover:bg-[#182621] cursor-pointer"
              >
                Close
              </button>
              <button
                type="submit"
                className="min-h-[38px] px-4 py-1.5 font-semibold rounded-md bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F] hover:bg-[#165246] dark:hover:bg-[#6EE7B7] cursor-pointer"
              >
                Save Setup
              </button>
            </div>
          </div>

          {/* Collapsed Site-Owner Only Technical Area */}
          <details className="pt-3 border-t border-[#EBE7DC] dark:border-[#20302A] group">
            <summary className="list-none flex items-center justify-between cursor-pointer text-[11px] font-medium text-[#6F7A74] dark:text-[#72807A] hover:text-[#0F3D34] dark:hover:text-[#F2F4F1]">
              <span>Site owner technical options (not needed by clients)</span>
              <ChevronDown className="w-3.5 h-3.5 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="mt-3 p-3.5 rounded-md bg-[#F8F6F0] dark:bg-[#0D1613] border border-[#DDD9CC] dark:border-[#20302A] space-y-3 text-[11px] text-[#5C6761] dark:text-[#9CA9A3]">
              <p>
                Everyday users should never enter API keys. To unlock 24/7 background sending across all your users, the site owner can configure hosting environment variables once and run checks below.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isRefreshing}
                  onClick={() => void onRefreshCapabilities()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#C9C4B4] dark:border-[#2B4038] bg-white dark:bg-[#111B18] text-[#0F3D34] dark:text-[#F2F4F1] cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
                  Refresh status
                </button>
                {user ? (
                  <>
                    <button
                      type="button"
                      disabled={!backgroundEmailReady || busyAction !== null}
                      onClick={() => void runOwnerTest('email')}
                      className="px-2.5 py-1 rounded border border-[#C9C4B4] dark:border-[#2B4038] bg-white dark:bg-[#111B18] disabled:opacity-40 cursor-pointer"
                    >
                      Test email server
                    </button>
                    <button
                      type="button"
                      disabled={!backgroundWhatsAppReady || busyAction !== null}
                      onClick={() => void runOwnerTest('whatsapp')}
                      className="px-2.5 py-1 rounded border border-[#C9C4B4] dark:border-[#2B4038] bg-white dark:bg-[#111B18] disabled:opacity-40 cursor-pointer"
                    >
                      Test WhatsApp server
                    </button>
                    <button
                      type="button"
                      disabled={!capabilities.webhookConfigured || busyAction !== null}
                      onClick={() => void runOwnerTest('webhook')}
                      className="px-2.5 py-1 rounded border border-[#C9C4B4] dark:border-[#2B4038] bg-white dark:bg-[#111B18] disabled:opacity-40 cursor-pointer"
                    >
                      Test webhook
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSignIn();
                    }}
                    className="underline font-medium text-[#0F3D34] dark:text-[#34D399] cursor-pointer"
                  >
                    Sign in to run server checks
                  </button>
                )}
              </div>
            </div>
          </details>
        </form>
      </div>
    </div>
  );
}
