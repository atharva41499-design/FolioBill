import type { User } from 'firebase/auth';
import {
  Check,
  CheckCircle2,
  Copy,
  Mail,
  MessageCircle,
  Plug,
  RefreshCw,
  Send,
  ShieldCheck,
  Webhook,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AutomationCapabilities } from '../types/invoice';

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
}

interface SecretRow {
  name: string;
  hint: string;
}

const WHATSAPP_SECRETS: SecretRow[] = [
  {
    name: 'WHATSAPP_ACCESS_TOKEN',
    hint: 'Permanent system-user token from Meta Business Suite',
  },
  {
    name: 'WHATSAPP_PHONE_NUMBER_ID',
    hint: 'Numeric Phone Number ID from WhatsApp -> API Setup',
  },
  {
    name: 'WHATSAPP_API_VERSION',
    hint: 'Optional Graph version (defaults to v21.0)',
  },
];

const RESEND_SECRETS: SecretRow[] = [
  {
    name: 'RESEND_API_KEY',
    hint: 'Server API key from resend.com/api-keys',
  },
  {
    name: 'RESEND_FROM_EMAIL',
    hint: 'Verified sender (e.g. Billing <billing@yourdomain.com>)',
  },
];

const WEBHOOK_SECRETS: SecretRow[] = [
  {
    name: 'AUTOMATION_WEBHOOK_URL',
    hint: 'HTTPS endpoint from Zapier, Make, n8n, or your WhatsApp BSP',
  },
  {
    name: 'AUTOMATION_WEBHOOK_SECRET',
    hint: 'Optional signing key for X-Settled-Signature (HMAC-SHA256)',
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
}: IntegrationsModalProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<
    'gmail' | 'whatsapp' | 'email' | 'webhook' | null
  >(null);
  const [waResult, setWaResult] = useState<string | null>(null);
  const [emailResult, setEmailResult] = useState<string | null>(null);
  const [webhookResult, setWebhookResult] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const copySecretName = async (name: string) => {
    try {
      await navigator.clipboard.writeText(name);
      setCopiedKey(name);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === name ? null : prev));
      }, 2000);
    } catch {
      // Clipboard blocked in non-HTTPS contexts
    }
  };

  const renderSecretChips = (rows: SecretRow[]) => (
    <div className="space-y-1.5">
      {rows.map((row) => (
        <div
          key={row.name}
          className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700"
        >
          <div className="min-w-0">
            <code className="block text-[11px] font-mono font-semibold text-slate-900 dark:text-slate-100">
              {row.name}
            </code>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400">
              {row.hint}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void copySecretName(row.name)}
            className="min-h-[28px] inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-md cursor-pointer shrink-0"
          >
            {copiedKey === row.name ? (
              <>
                <Check className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                Copied
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" aria-hidden="true" />
                Copy Key
              </>
            )}
          </button>
        </div>
      ))}
    </div>
  );

  const handleRunTest = async (
    kind: 'gmail' | 'whatsapp' | 'email' | 'webhook'
  ) => {
    setErrorBanner(null);
    setBusyAction(kind);
    try {
      if (kind === 'gmail') {
        await onConnectGmail();
      } else if (kind === 'whatsapp') {
        const res = await onTestWhatsApp();
        setWaResult(
          `Verified: ${res.verifiedName}${
            res.displayPhoneNumber ? ` (${res.displayPhoneNumber})` : ''
          } · Quality: ${res.qualityRating}`
        );
      } else if (kind === 'email') {
        const res = await onTestEmailApi();
        setEmailResult(`Test PDF emailed to ${res.recipient}.`);
      } else {
        const res = await onTestWebhook();
        setWebhookResult(
          `Webhook delivered HTTP ${res.statusCode} to ${res.targetHost}.`
        );
      }
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Connection test failed.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="integrations-modal-title"
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Plug className="w-4 h-4 text-blue-700 dark:text-blue-400" aria-hidden="true" />
              <h2
                id="integrations-modal-title"
                className="text-base font-semibold text-slate-900 dark:text-white"
              >
                Channels &amp; Pro API Connections
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Gmail auto-send works immediately after Google login. Professionals can optionally connect WhatsApp Business Cloud API, Resend Email API, or Webhooks via server Secrets—your credentials never enter the browser.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isRefreshing}
              onClick={() => void onRefreshCapabilities()}
              className="min-h-[32px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh Status
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close channels and API connections"
              className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="p-6 overflow-y-auto space-y-4">
          {errorBanner && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-xs text-red-800 dark:text-red-200"
            >
              {errorBanner}
            </div>
          )}

          {!user?.emailVerified && (
            <div className="px-3.5 py-2.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 flex flex-wrap items-center justify-between gap-2 text-xs text-blue-900 dark:text-blue-100">
              <span>
                Sign in with a verified account to run live WhatsApp/Email/Webhook connection tests.
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSignIn();
                }}
                className="min-h-[28px] px-2.5 py-1 font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
              >
                Sign In
              </button>
            </div>
          )}

          {/* 1. Gmail Direct */}
          <section className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Gmail Direct Send (No API Keys Required)
                </h3>
              </div>
              <span className="px-2 py-0.5 text-[11px] font-medium rounded border bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800">
                {user ? 'Ready on Google OAuth' : 'Connect with Google Login'}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Attaches the rendered invoice PDF and sends directly through your own Gmail account—ideal for everyday creators and freelancers.
            </p>
            <div>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleRunTest('gmail')}
                className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-white bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                {busyAction === 'gmail' ? 'Connecting...' : 'Authorize / Refresh Gmail Permission'}
              </button>
            </div>
          </section>

          {/* 2. WhatsApp Business Cloud API */}
          <section className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  WhatsApp Business Cloud API (Meta)
                </h3>
              </div>
              <span
                className={`px-2 py-0.5 text-[11px] font-medium rounded border ${
                  capabilities.whatsappCloudConfigured
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                {capabilities.whatsappCloudConfigured
                  ? `Connected (${capabilities.whatsappPhoneIdMasked || 'Active'})`
                  : 'Optional · Not Connected'}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Unlocks zero-touch WhatsApp PDF delivery without opening personal WhatsApp chat. Create a WhatsApp Business App in{' '}
              <span className="font-medium">developers.facebook.com</span>, generate a permanent token, and add these keys under{' '}
              <span className="font-semibold">Settings → Secrets</span>:
            </p>
            {renderSecretChips(WHATSAPP_SECRETS)}
            {waResult && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                {waResult}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={
                  !capabilities.whatsappCloudConfigured ||
                  !user?.emailVerified ||
                  busyAction !== null
                }
                onClick={() => void handleRunTest('whatsapp')}
                className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 rounded-lg cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                {busyAction === 'whatsapp' ? 'Verifying...' : 'Verify Meta Connection'}
              </button>
              {!capabilities.whatsappCloudConfigured && (
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Add keys in Settings → Secrets, then click Refresh Status.
                </span>
              )}
            </div>
          </section>

          {/* 3. Unattended Server Email API */}
          <section className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Send className="w-4 h-4 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Unattended Email API (Resend — 24/7 Background Scheduler)
                </h3>
              </div>
              <span
                className={`px-2 py-0.5 text-[11px] font-medium rounded border ${
                  capabilities.emailApiConfigured
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                {capabilities.emailApiConfigured
                  ? `Connected (${capabilities.emailFromMasked || 'Active'})`
                  : 'Optional · Not Connected'}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Lets scheduled due-date and overdue reminders fire automatically on the server even after you close the browser.
            </p>
            {renderSecretChips(RESEND_SECRETS)}
            {emailResult && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                {emailResult}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={
                  !capabilities.emailApiConfigured ||
                  !user?.emailVerified ||
                  busyAction !== null
                }
                onClick={() => void handleRunTest('email')}
                className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-40 rounded-lg cursor-pointer"
              >
                <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                {busyAction === 'email' ? 'Sending...' : 'Send Test Email to Me'}
              </button>
            </div>
          </section>

          {/* 4. Automation Webhook (Zapier / Make / n8n / Custom BSP) */}
          <section className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Webhook className="w-4 h-4 text-slate-700 dark:text-slate-300" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Automation Webhook (Zapier, Make, n8n, Twilio, Interakt)
                </h3>
              </div>
              <span
                className={`px-2 py-0.5 text-[11px] font-medium rounded border ${
                  capabilities.webhookConfigured
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                {capabilities.webhookConfigured ? 'Connected (HTTPS)' : 'Optional · Not Connected'}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Receives signed HTTPS JSON events (<code className="font-mono">invoice.sent</code>, <code className="font-mono">invoice.paid</code>, <code className="font-mono">invoice.scheduled_sent</code>) so any external CRM or WhatsApp BSP workflow stays in sync.
            </p>
            {renderSecretChips(WEBHOOK_SECRETS)}
            {webhookResult && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                {webhookResult}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={
                  !capabilities.webhookConfigured ||
                  !user?.emailVerified ||
                  busyAction !== null
                }
                onClick={() => void handleRunTest('webhook')}
                className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-white bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 rounded-lg cursor-pointer"
              >
                <Webhook className="w-3.5 h-3.5" aria-hidden="true" />
                {busyAction === 'webhook' ? 'Sending...' : 'Send Test Webhook'}
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
