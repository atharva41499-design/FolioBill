import {
  ArrowLeft,
  ArrowRight,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Info,
  Lock,
  MessageCircle,
  Palette,
  Plug,
  Plus,
  Printer,
  QrCode,
  Send,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useState, type ChangeEvent } from 'react';
import { ACCENT_COLORS, TEMPLATE_OPTIONS } from '../data/presets';
import type {
  AccentColorId,
  AutomationCapabilities,
  AutomationConfig,
  CurrencyCode,
  GstRegime,
  InvoiceData,
  LineItem,
  QrMode,
  TaxMode,
  TemplateId,
  WizardStep,
} from '../types/invoice';
import { normalizeHexColor } from '../utils/colorPalette';
import {
  buildEmailDispatchPayload,
  buildWhatsAppDispatchPayload,
  extractContactSnippet,
  extractContactsFromInvoice,
  isValidEmail,
  normalizePhoneForWhatsApp,
} from '../utils/contactExtractor';
import {
  CURRENCY_META,
  calculateInvoiceTotalsFor,
  calculateLineAmount,
  formatCurrency,
  hasAnyBankDetails,
} from '../utils/invoiceMath';
import { processLogoFile } from '../utils/logoProcessor';
import {
  extractUpiId,
  generateUpiQrDataUrl,
  getCachedQrDataUrl,
  resolveAutoUpiUri,
} from '../utils/upiQr';

interface GuidedInvoiceWizardProps {
  step: WizardStep;
  onSelectStep: (step: WizardStep) => void;
  invoice: InvoiceData;
  onChangeInvoice: (updated: InvoiceData) => void;
  onSaveBankDefaults: (options?: { fromNextButton?: boolean }) => void;
  onSaveInvoiceToHistory: () => void;
  onDownloadPdf: () => Promise<void>;
  onSendGmailWithAttachment: (payload: {
    to: string;
    subject: string;
    body: string;
  }) => Promise<void>;
  onShareAttachmentToChannel: (params: {
    title: string;
    text: string;
    fallbackHref: string;
    channelLabel: string;
    format: 'pdf' | 'png';
  }) => Promise<void>;
  onSharePdfFile: () => Promise<void>;
  onPrintPdf: () => void;
  isExportingPdf: boolean;
  defaultCountryCode: string;
  onChangeDefaultCountryCode: (code: string) => void;
  automationCapabilities: AutomationCapabilities;
  automationConfig: AutomationConfig;
  onUpdateAutomationConfig: (next: AutomationConfig) => void;
  onAutoSendEmailApi: (payload: {
    to: string;
    subject: string;
    body: string;
  }) => Promise<void>;
  onAutoSendWhatsAppApi: (payload: {
    toDigits: string;
    caption: string;
  }) => Promise<void>;
  onOpenIntegrations: () => void;
}

const STEPS: Array<{ id: WizardStep; title: string }> = [
  { id: 1, title: '1. Bank' },
  { id: 2, title: '2. Client' },
  { id: 3, title: '3. Items' },
  { id: 4, title: '4. Style & Send' },
];

const inputClass =
  'w-full min-h-[42px] px-3.5 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600';

const compactInputClass =
  'w-full min-h-[38px] px-3 py-1.5 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600';

function TemplateMiniWireframe({ id }: { id: TemplateId }) {
  if (id === 'creator') {
    return (
      <div className="h-7 rounded border border-slate-200 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-900 flex flex-col">
        <div className="h-2.5 bg-blue-600 w-full" />
        <div className="flex-1 p-1 space-y-0.5">
          <div className="h-1 bg-slate-200 dark:bg-slate-700 w-2/3 rounded-xs" />
          <div className="h-1 bg-slate-100 dark:bg-slate-800 w-full rounded-xs" />
        </div>
      </div>
    );
  }
  if (id === 'sidebar') {
    return (
      <div className="h-7 rounded border border-slate-200 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-900 flex">
        <div className="w-1/3 bg-emerald-600 h-full" />
        <div className="flex-1 p-1 space-y-1">
          <div className="h-1 bg-slate-200 dark:bg-slate-700 w-4/5 rounded-xs" />
          <div className="h-1 bg-slate-100 dark:bg-slate-800 w-3/5 rounded-xs" />
        </div>
      </div>
    );
  }
  if (id === 'nocturne') {
    return (
      <div className="h-7 rounded border border-slate-700 overflow-hidden bg-slate-950 p-1 flex flex-col justify-between">
        <div className="flex justify-between">
          <div className="h-1.5 w-6 bg-sky-400 rounded-xs" />
          <div className="h-1.5 w-3 bg-slate-700 rounded-xs" />
        </div>
        <div className="h-1.5 w-full bg-slate-800 rounded-xs" />
      </div>
    );
  }
  if (id === 'swiss') {
    return (
      <div className="h-7 rounded border border-slate-200 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-900 flex flex-col">
        <div className="h-1 bg-slate-900 dark:bg-white w-full" />
        <div className="grid grid-cols-3 gap-0.5 p-1 flex-1">
          <div className="col-span-2 border border-slate-300 dark:border-slate-700" />
          <div className="bg-slate-200 dark:bg-slate-800" />
        </div>
      </div>
    );
  }
  if (id === 'pastel') {
    return (
      <div className="h-7 rounded border border-slate-200 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-900 p-1 space-y-1">
        <div className="h-2.5 bg-rose-100 dark:bg-rose-950/60 rounded-sm" />
        <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-sm" />
      </div>
    );
  }
  if (id === 'classic') {
    return (
      <div className="h-7 rounded border border-slate-300 dark:border-slate-600 overflow-hidden bg-white dark:bg-slate-900 p-1 flex flex-col justify-between">
        <div className="border-b-2 border-double border-slate-400 pb-0.5 flex justify-between">
          <div className="h-1 w-5 bg-slate-700 dark:bg-slate-300" />
          <div className="h-1 w-3 bg-slate-400" />
        </div>
        <div className="h-1.5 border border-slate-200 dark:border-slate-700" />
      </div>
    );
  }
  if (id === 'minimal') {
    return (
      <div className="h-7 rounded border border-slate-200 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-900 p-1 space-y-1">
        <div className="h-1 w-6 bg-slate-900 dark:bg-slate-200" />
        <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-xs" />
      </div>
    );
  }
  return (
    <div className="h-7 rounded border border-slate-200 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-900 p-1 space-y-1">
      <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-700 pb-0.5">
        <div className="h-1.5 w-6 bg-slate-800 dark:bg-slate-200 rounded-xs" />
        <div className="h-1 w-3 bg-blue-600 rounded-xs" />
      </div>
      <div className="h-1 w-full bg-slate-100 dark:bg-slate-800 rounded-xs" />
    </div>
  );
}

export function GuidedInvoiceWizard({
  step,
  onSelectStep,
  invoice,
  onChangeInvoice,
  onSaveBankDefaults,
  onSaveInvoiceToHistory,
  onDownloadPdf,
  onSendGmailWithAttachment,
  onShareAttachmentToChannel,
  onSharePdfFile,
  onPrintPdf,
  isExportingPdf,
  defaultCountryCode,
  onChangeDefaultCountryCode,
  automationCapabilities,
  automationConfig,
  onUpdateAutomationConfig,
  onAutoSendEmailApi,
  onAutoSendWhatsAppApi,
  onOpenIntegrations,
}: GuidedInvoiceWizardProps) {
  const [showExtraSender, setShowExtraSender] = useState(false);
  const [showBriefParser, setShowBriefParser] = useState(false);
  const [rawBriefText, setRawBriefText] = useState('');
  const [parseFeedback, setParseFeedback] = useState<string | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [isProcessingLogo, setIsProcessingLogo] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);
  const [isProcessingQr, setIsProcessingQr] = useState(false);
  const [showTaxGuide, setShowTaxGuide] = useState(true);
  const [hideAccountNumber, setHideAccountNumber] = useState(false);
  const [showDiscountAndNotes, setShowDiscountAndNotes] = useState(
    invoice.discountValue > 0 || Boolean(invoice.notes.trim())
  );

  const detected = extractContactsFromInvoice(invoice, defaultCountryCode);
  const [recipientEmail, setRecipientEmail] = useState(detected.primaryEmail || '');
  const [recipientPhone, setRecipientPhone] = useState(
    detected.primaryPhone?.formatted || ''
  );
  const [copiedState, setCopiedState] = useState<'email' | 'wa' | null>(null);

  useEffect(() => {
    const fresh = extractContactsFromInvoice(invoice, defaultCountryCode);
    if (fresh.primaryEmail) {
      setRecipientEmail(fresh.primaryEmail);
    }
    if (fresh.primaryPhone) {
      setRecipientPhone(fresh.primaryPhone.formatted);
    }
  }, [
    invoice.client.email,
    invoice.client.phone,
    invoice.client.address,
    invoice.notes,
    defaultCountryCode,
  ]);

  const bankReady = hasAnyBankDetails(invoice.bank);
  const totals = calculateInvoiceTotalsFor(invoice);
  const detectedUpiId = extractUpiId(invoice.bank.upiOrHandle);
  const autoUpi = resolveAutoUpiUri(invoice, totals.netPayable);
  const autoUpiUri = autoUpi?.uri || '';
  const [step1QrDataUrl, setStep1QrDataUrl] = useState<string | null>(() =>
    autoUpiUri ? getCachedQrDataUrl(autoUpiUri) : null
  );

  useEffect(() => {
    if (!autoUpiUri) {
      setStep1QrDataUrl(null);
      return;
    }
    const cached = getCachedQrDataUrl(autoUpiUri);
    if (cached) {
      setStep1QrDataUrl(cached);
      return;
    }
    let cancelled = false;
    void generateUpiQrDataUrl(autoUpiUri)
      .then((url) => {
        if (!cancelled) setStep1QrDataUrl(url);
      })
      .catch(() => {
        // ignore QR errors
      });
    return () => {
      cancelled = true;
    };
  }, [autoUpiUri]);

  const updateBank = (patch: Partial<InvoiceData['bank']>) => {
    onChangeInvoice({
      ...invoice,
      bank: { ...invoice.bank, ...patch },
      updatedAt: new Date().toISOString(),
    });
  };

  const updateSender = (patch: Partial<InvoiceData['sender']>) => {
    onChangeInvoice({
      ...invoice,
      sender: { ...invoice.sender, ...patch },
      updatedAt: new Date().toISOString(),
    });
  };

  const updateClient = (patch: Partial<InvoiceData['client']>) => {
    onChangeInvoice({
      ...invoice,
      client: { ...invoice.client, ...patch },
      updatedAt: new Date().toISOString(),
    });
  };

  const updateItem = (id: string, patch: Partial<LineItem>) => {
    onChangeInvoice({
      ...invoice,
      items: invoice.items.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
      updatedAt: new Date().toISOString(),
    });
  };

  const addItem = () => {
    const newItem: LineItem = {
      id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      description: '',
      details: '',
      quantity: 1,
      rate: 0,
    };
    onChangeInvoice({
      ...invoice,
      items: [...invoice.items, newItem],
      updatedAt: new Date().toISOString(),
    });
  };

  const removeItem = (id: string) => {
    if (invoice.items.length <= 1) {
      onChangeInvoice({
        ...invoice,
        items: [{ id: 'item_1', description: '', details: '', quantity: 1, rate: 0 }],
        updatedAt: new Date().toISOString(),
      });
      return;
    }
    onChangeInvoice({
      ...invoice,
      items: invoice.items.filter((item) => item.id !== id),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoError(null);
    setIsProcessingLogo(true);
    try {
      const processedUrl = await processLogoFile(file);
      updateSender({ logoDataUrl: processedUrl });
    } catch (err) {
      setLogoError(
        err instanceof Error ? err.message : 'Unable to upload that logo file.'
      );
    } finally {
      setIsProcessingLogo(false);
    }
  };

  const handleQrUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setQrError(null);
    setIsProcessingQr(true);
    try {
      const processedUrl = await processLogoFile(file);
      updateBank({ qrMode: 'upload', qrCodeDataUrl: processedUrl });
    } catch (err) {
      setQrError(
        err instanceof Error ? err.message : 'Unable to process that QR image.'
      );
    } finally {
      setIsProcessingQr(false);
    }
  };

  const handleParseBrief = () => {
    if (!rawBriefText.trim()) return;
    const extracted = extractContactSnippet(rawBriefText);
    const nextClient = { ...invoice.client };
    const found: string[] = [];

    if (extracted.email) {
      nextClient.email = extracted.email;
      found.push(`email (${extracted.email})`);
    }
    if (extracted.phone) {
      nextClient.phone = extracted.phone;
      found.push(`phone (${extracted.phone})`);
    }
    if (extracted.companyOrName && !nextClient.company && !nextClient.name) {
      nextClient.company = extracted.companyOrName;
      found.push(`name (${extracted.companyOrName})`);
    }

    onChangeInvoice({
      ...invoice,
      client: nextClient,
      updatedAt: new Date().toISOString(),
    });

    if (found.length > 0) {
      setParseFeedback(`Found ${found.join(', ')}.`);
      setShowBriefParser(false);
      setRawBriefText('');
    } else {
      setParseFeedback('Could not find an email or phone number in that text.');
    }
  };

  const emailValid = isValidEmail(recipientEmail);
  const normalizedPhone = normalizePhoneForWhatsApp(
    recipientPhone,
    defaultCountryCode
  );
  const emailPayload = buildEmailDispatchPayload(invoice, totals, recipientEmail);
  const waPayload = buildWhatsAppDispatchPayload(
    invoice,
    totals,
    normalizedPhone?.e164Digits || ''
  );

  const copyText = async (text: string, kind: 'email' | 'wa') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedState(kind);
      window.setTimeout(() => setCopiedState(null), 2000);
    } catch {
      // ignore
    }
  };

  const activeHex =
    invoice.accentColor === 'custom'
      ? normalizeHexColor(invoice.customAccentHex, '#1D4ED8')
      : ACCENT_COLORS[invoice.accentColor]?.primaryHex || '#1D4ED8';

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden transition-colors">
      {/* Friendly 4-Step Progress Strip */}
      <nav
        aria-label="Invoice creation steps"
        className="grid grid-cols-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60"
      >
        {STEPS.map((s) => {
          const isCurrent = step === s.id;
          const isCompleted =
            (s.id === 1 && bankReady) ||
            (s.id === 2 &&
              Boolean(
                invoice.client.name.trim() || invoice.client.company.trim()
              )) ||
            (s.id === 3 &&
              invoice.items.some((i) => i.description.trim() || i.rate > 0));

          return (
            <button
              key={s.id}
              type="button"
              onClick={() => onSelectStep(s.id)}
              aria-current={isCurrent ? 'step' : undefined}
              className={`relative py-3.5 px-2 text-center text-xs font-medium transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 ${
                isCurrent
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-slate-800/50'
              }`}
            >
              <span className="block truncate">{s.title}</span>
              {isCurrent && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-0.5 bg-slate-900 dark:bg-white"
                />
              )}
              {!isCurrent && isCompleted && (
                <span className="sr-only"> (completed)</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Step Content */}
      <div className="p-6 sm:p-7 space-y-6">
        {/* STEP 1: YOUR BANK & IDENTITY */}
        {step === 1 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
                Where should clients pay you?
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Add your bank details and brand logo once. Saved to your profile for future invoices.
              </p>
            </div>

            {/* Dedicated Visible Logo Upload & Preview Box */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                {invoice.sender.logoDataUrl ? (
                  <div className="w-14 h-14 rounded-xl bg-white border border-slate-200 dark:border-slate-700 p-1 flex items-center justify-center shrink-0">
                    <img
                      src={invoice.sender.logoDataUrl}
                      alt="Uploaded brand logo preview"
                      className="w-full h-full object-contain"
                    />
                  </div>
                ) : (
                  <div className="w-14 h-14 rounded-xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-600 flex items-center justify-center text-slate-400 shrink-0">
                    <ImageIcon className="w-5 h-5" aria-hidden="true" />
                  </div>
                )}
                <div>
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    Brand / Studio Logo
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {invoice.sender.logoDataUrl
                      ? 'Active on your invoice header & PDF export.'
                      : 'PNG, JPG, WebP, or SVG — automatically optimized.'}
                  </p>
                  {logoError && (
                    <p className="text-xs text-red-600 dark:text-red-400 mt-1" role="alert">
                      {logoError}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <label className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer">
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  {isProcessingLogo
                    ? 'Processing...'
                    : invoice.sender.logoDataUrl
                    ? 'Change Logo'
                    : 'Upload Logo'}
                  <input
                    type="file"
                    aria-label="Upload brand logo"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={handleLogoUpload}
                    className="sr-only"
                  />
                </label>

                {invoice.sender.logoDataUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setLogoError(null);
                      updateSender({ logoDataUrl: '' });
                    }}
                    aria-label="Remove logo"
                    className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                    Remove
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label
                  htmlFor="step1-sender-name"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Your Name or Business / Creator Name
                </label>
                <input
                  id="step1-sender-name"
                  type="text"
                  value={invoice.sender.businessName}
                  onChange={(e) =>
                    updateSender({ businessName: e.target.value })
                  }
                  placeholder="e.g. Maya Lin Creative"
                  className={inputClass}
                />
              </div>

              <div>
                <label
                  htmlFor="step1-account-holder"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Bank Account Holder Name
                </label>
                <input
                  id="step1-account-holder"
                  type="text"
                  value={invoice.bank.accountHolder}
                  onChange={(e) =>
                    updateBank({ accountHolder: e.target.value })
                  }
                  placeholder="e.g. Maya Lin Creative LLC"
                  className={inputClass}
                />
              </div>

              <div>
                <label
                  htmlFor="step1-bank-name"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Bank Name
                </label>
                <input
                  id="step1-bank-name"
                  type="text"
                  value={invoice.bank.bankName}
                  onChange={(e) => updateBank({ bankName: e.target.value })}
                  placeholder="e.g. Mercury, Chase, HDFC"
                  className={inputClass}
                />
              </div>

              <div>
                <label
                  htmlFor="step1-account-number"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Account Number / IBAN
                </label>
                <div className="relative">
                  <input
                    id="step1-account-number"
                    type={hideAccountNumber ? 'password' : 'text'}
                    autoComplete="off"
                    value={invoice.bank.accountNumber}
                    onChange={(e) =>
                      updateBank({ accountNumber: e.target.value })
                    }
                    placeholder="e.g. 202499817402"
                    className={`${inputClass} pr-10 font-mono tabular-nums`}
                  />
                  <button
                    type="button"
                    onClick={() => setHideAccountNumber((prev) => !prev)}
                    aria-label={
                      hideAccountNumber
                        ? 'Show account number'
                        : 'Hide account number'
                    }
                    aria-pressed={hideAccountNumber}
                    title={
                      hideAccountNumber
                        ? 'Show account number'
                        : 'Hide account number'
                    }
                    className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-r-lg"
                  >
                    {hideAccountNumber ? (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="step1-routing-code"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Routing / IFSC / SWIFT Code
                </label>
                <input
                  id="step1-routing-code"
                  type="text"
                  value={invoice.bank.routingCode}
                  onChange={(e) => updateBank({ routingCode: e.target.value })}
                  placeholder="e.g. 021000021"
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="step1-upi"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  UPI ID / PayPal / Zelle Handle (Optional)
                </label>
                <input
                  id="step1-upi"
                  type="text"
                  value={invoice.bank.upiOrHandle}
                  onChange={(e) => updateBank({ upiOrHandle: e.target.value })}
                  placeholder="e.g. maya@okaxis or paypal.me/studio"
                  className={inputClass}
                />
              </div>

              {/* Payment QR Code Controls & Live Preview */}
              <div className="sm:col-span-2 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <QrCode
                      className="w-4 h-4 text-slate-600 dark:text-slate-300"
                      aria-hidden="true"
                    />
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      Payment QR Code on Invoice
                    </span>
                  </div>
                  <div
                    role="group"
                    aria-label="Payment QR code mode"
                    className="inline-flex p-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {(
                      [
                        { id: 'auto', label: 'Auto from UPI' },
                        { id: 'upload', label: 'Upload QR' },
                        { id: 'none', label: 'Off' },
                      ] as Array<{ id: QrMode; label: string }>
                    ).map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        aria-pressed={invoice.bank.qrMode === mode.id}
                        onClick={() => updateBank({ qrMode: mode.id })}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                          invoice.bank.qrMode === mode.id
                            ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>
                </div>

                {invoice.bank.qrMode === 'auto' && (
                  <div className="flex items-center gap-3.5">
                    {detectedUpiId && step1QrDataUrl ? (
                      <div className="w-16 h-16 rounded-lg bg-white border border-slate-200 p-1 flex items-center justify-center shrink-0">
                        <img
                          src={step1QrDataUrl}
                          alt={`UPI QR preview for ${detectedUpiId}`}
                          className="w-full h-full object-contain"
                        />
                      </div>
                    ) : (
                      <div className="w-16 h-16 rounded-lg bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-600 flex items-center justify-center text-slate-400 shrink-0">
                        <QrCode className="w-5 h-5" aria-hidden="true" />
                      </div>
                    )}
                    <div className="text-xs space-y-1">
                      {detectedUpiId ? (
                        <>
                          <p className="font-semibold text-slate-800 dark:text-slate-100">
                            Scannable UPI QR ready ({detectedUpiId})
                          </p>
                          <p className="text-slate-500 dark:text-slate-400">
                            {invoice.currency === 'INR' && totals.netPayable > 0
                              ? `Pre-fills ${formatCurrency(totals.netPayable, 'INR')} net payable in GPay, PhonePe, or Paytm.`
                              : 'Clients scan to pay your UPI ID directly (INR invoices pre-fill the exact amount).'}
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="font-medium text-slate-700 dark:text-slate-200">
                            Waiting for a UPI ID
                          </p>
                          <p className="text-slate-500 dark:text-slate-400">
                            Enter a UPI ID like <span className="font-mono">maya@okaxis</span> above to auto-generate a QR code, or switch to Upload QR.
                          </p>
                        </>
                      )}
                    </div>
                  </div>
                )}

                {invoice.bank.qrMode === 'upload' && (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5">
                      {invoice.bank.qrCodeDataUrl ? (
                        <div className="w-16 h-16 rounded-lg bg-white border border-slate-200 p-1 flex items-center justify-center shrink-0">
                          <img
                            src={invoice.bank.qrCodeDataUrl}
                            alt="Uploaded payment QR preview"
                            className="w-full h-full object-contain"
                          />
                        </div>
                      ) : (
                        <div className="w-16 h-16 rounded-lg bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-600 flex items-center justify-center text-slate-400 shrink-0">
                          <QrCode className="w-5 h-5" aria-hidden="true" />
                        </div>
                      )}
                      <div className="text-xs space-y-0.5">
                        <p className="font-medium text-slate-800 dark:text-slate-100">
                          {invoice.bank.qrCodeDataUrl
                            ? 'Custom QR active on your invoice'
                            : 'Upload your payment QR screenshot'}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400">
                          Works with GPay, PhonePe, Paytm, Wise, or PayPal QR images.
                        </p>
                        {qrError && (
                          <p className="text-red-600 dark:text-red-400" role="alert">
                            {qrError}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer">
                        <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                        {isProcessingQr
                          ? 'Processing...'
                          : invoice.bank.qrCodeDataUrl
                          ? 'Change QR'
                          : 'Upload QR'}
                        <input
                          type="file"
                          aria-label="Upload payment QR code"
                          accept="image/png,image/jpeg,image/webp,image/svg+xml"
                          onChange={handleQrUpload}
                          className="sr-only"
                        />
                      </label>
                      {invoice.bank.qrCodeDataUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setQrError(null);
                            updateBank({ qrCodeDataUrl: '' });
                          }}
                          aria-label="Remove uploaded QR"
                          className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {invoice.bank.qrMode === 'none' && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    QR code is hidden from the invoice preview and PDF export.
                  </p>
                )}
              </div>
            </div>

            {/* Extra Sender Details Disclosure */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-4">
              <button
                type="button"
                onClick={() => setShowExtraSender((v) => !v)}
                aria-expanded={showExtraSender}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                {showExtraSender ? (
                  <ChevronUp className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4" aria-hidden="true" />
                )}
                Add your email, address, tagline &amp; social handle (optional)
              </button>

              {showExtraSender && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <div>
                    <label
                      htmlFor="step1-sender-email"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Your Email
                    </label>
                    <input
                      id="step1-sender-email"
                      type="email"
                      value={invoice.sender.email}
                      onChange={(e) => updateSender({ email: e.target.value })}
                      placeholder="you@studio.com"
                      className={compactInputClass}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="step1-sender-tagline"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Tagline / Role
                    </label>
                    <input
                      id="step1-sender-tagline"
                      type="text"
                      value={invoice.sender.tagline}
                      onChange={(e) =>
                        updateSender({ tagline: e.target.value })
                      }
                      placeholder="e.g. UGC Creator & Brand Studio"
                      className={compactInputClass}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="step1-sender-social"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Social Handle / Website
                    </label>
                    <input
                      id="step1-sender-social"
                      type="text"
                      value={invoice.sender.websiteOrSocial}
                      onChange={(e) =>
                        updateSender({ websiteOrSocial: e.target.value })
                      }
                      placeholder="@mayalin.creates"
                      className={compactInputClass}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="step1-sender-tax"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Tax ID / GSTIN / EIN
                    </label>
                    <input
                      id="step1-sender-tax"
                      type="text"
                      value={invoice.sender.taxId}
                      onChange={(e) => updateSender({ taxId: e.target.value })}
                      placeholder="Optional"
                      className={`${compactInputClass} font-mono`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="step1-sender-address"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Your Address
                    </label>
                    <input
                      id="step1-sender-address"
                      type="text"
                      value={invoice.sender.address}
                      onChange={(e) =>
                        updateSender({ address: e.target.value })
                      }
                      placeholder="City, State, Country"
                      className={compactInputClass}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 text-xs text-slate-600 dark:text-slate-400">
              <Lock
                className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <p>
                Your bank details stay private to your signed-in account or strictly on this device—never shared with other users.
              </p>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onSaveBankDefaults()}
                className="min-h-[42px] px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
              >
                Save Defaults
              </button>
              <button
                type="button"
                onClick={() => {
                  onSaveBankDefaults({ fromNextButton: true });
                  onSelectStep(2);
                }}
                className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                Next: Client Details
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: CLIENT DETAILS */}
        {step === 2 && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
                  Who is this invoice for?
                </h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  We automatically detect emails and WhatsApp numbers from any field here.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowBriefParser((v) => !v);
                  setParseFeedback(null);
                }}
                aria-expanded={showBriefParser}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 hover:text-blue-800 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                {showBriefParser ? 'Hide Auto-Fill' : 'Paste Email / DM to Auto-Fill'}
              </button>
            </div>

            {showBriefParser && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
                <label
                  htmlFor="step2-brief-paste"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Paste a brand brief, email signature, or WhatsApp message
                </label>
                <textarea
                  id="step2-brief-paste"
                  rows={3}
                  value={rawBriefText}
                  onChange={(e) => setRawBriefText(e.target.value)}
                  placeholder="e.g. Solstice Skincare — reach Elena at partnerships@solstice.com or +1 310 555 0198"
                  className={compactInputClass}
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowBriefParser(false)}
                    className="min-h-[36px] px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleParseBrief}
                    className="min-h-[36px] px-3.5 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer"
                  >
                    Extract Contact Info
                  </button>
                </div>
              </div>
            )}

            {parseFeedback && (
              <p className="text-xs text-blue-700 dark:text-blue-400 font-medium" role="status">
                {parseFeedback}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="step2-client-company"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Brand or Company Name
                </label>
                <input
                  id="step2-client-company"
                  type="text"
                  value={invoice.client.company}
                  onChange={(e) => updateClient({ company: e.target.value })}
                  placeholder="e.g. Solstice Botanicals LLC"
                  className={inputClass}
                />
              </div>

              <div>
                <label
                  htmlFor="step2-client-name"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Contact Person
                </label>
                <input
                  id="step2-client-name"
                  type="text"
                  value={invoice.client.name}
                  onChange={(e) => updateClient({ name: e.target.value })}
                  placeholder="e.g. Elena Rostova"
                  className={inputClass}
                />
              </div>

              <div>
                <label
                  htmlFor="step2-client-email"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Client Email
                </label>
                <input
                  id="step2-client-email"
                  type="email"
                  value={invoice.client.email}
                  onChange={(e) => updateClient({ email: e.target.value })}
                  placeholder="accounts@clientbrand.com"
                  className={inputClass}
                />
              </div>

              <div>
                <label
                  htmlFor="step2-client-phone"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  WhatsApp / Phone Number
                </label>
                <input
                  id="step2-client-phone"
                  type="tel"
                  value={invoice.client.phone}
                  onChange={(e) => updateClient({ phone: e.target.value })}
                  placeholder="+1 310 555 0198"
                  className={inputClass}
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="step2-client-address"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Billing Address (Optional)
                </label>
                <input
                  id="step2-client-address"
                  type="text"
                  value={invoice.client.address}
                  onChange={(e) => updateClient({ address: e.target.value })}
                  placeholder="Street, City, State / Postal Code"
                  className={inputClass}
                />
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onSelectStep(1)}
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                Back
              </button>
              <button
                type="button"
                onClick={() => onSelectStep(3)}
                className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                Next: Deliverables
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: DELIVERABLES & PRICING */}
        {step === 3 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
                What did you deliver?
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Set your invoice number, currency, and line items. The preview updates live as you type.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label
                  htmlFor="step3-inv-number"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Invoice #
                </label>
                <input
                  id="step3-inv-number"
                  type="text"
                  value={invoice.invoiceNumber}
                  onChange={(e) =>
                    onChangeInvoice({
                      ...invoice,
                      invoiceNumber: e.target.value,
                    })
                  }
                  placeholder="INV-001"
                  className={`${compactInputClass} font-mono tabular-nums`}
                />
              </div>

              <div>
                <label
                  htmlFor="step3-currency"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Currency
                </label>
                <select
                  id="step3-currency"
                  value={invoice.currency}
                  onChange={(e) =>
                    onChangeInvoice({
                      ...invoice,
                      currency: e.target.value as CurrencyCode,
                    })
                  }
                  className={compactInputClass}
                >
                  {(Object.keys(CURRENCY_META) as CurrencyCode[]).map((code) => (
                    <option key={code} value={code}>
                      {CURRENCY_META[code].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="step3-issue-date"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Issued
                </label>
                <input
                  id="step3-issue-date"
                  type="date"
                  value={invoice.issueDate}
                  onChange={(e) =>
                    onChangeInvoice({ ...invoice, issueDate: e.target.value })
                  }
                  className={`${compactInputClass} text-xs font-mono tabular-nums`}
                />
              </div>

              <div>
                <label
                  htmlFor="step3-due-date"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Due Date
                </label>
                <input
                  id="step3-due-date"
                  type="date"
                  value={invoice.dueDate}
                  onChange={(e) =>
                    onChangeInvoice({ ...invoice, dueDate: e.target.value })
                  }
                  className={`${compactInputClass} text-xs font-mono tabular-nums`}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="step3-project-title"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Project or Campaign Name (Optional)
              </label>
              <input
                id="step3-project-title"
                type="text"
                value={invoice.projectTitle}
                onChange={(e) =>
                  onChangeInvoice({ ...invoice, projectTitle: e.target.value })
                }
                placeholder="e.g. Holiday Skincare Launch — Reels & Story Package"
                className={inputClass}
              />
            </div>

            {/* Line Items */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Deliverables / Line Items
                </span>
                <button
                  type="button"
                  onClick={addItem}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Add Deliverable
                </button>
              </div>

              {invoice.items.map((item, idx) => {
                const amount = calculateLineAmount(item);
                return (
                  <div
                    key={item.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 space-y-3"
                  >
                    <div className="flex items-start gap-2">
                      <div className="flex-1 space-y-2">
                        <input
                          id={`step3-item-desc-${item.id}`}
                          aria-label={`Deliverable ${idx + 1} title`}
                          type="text"
                          value={item.description}
                          onChange={(e) =>
                            updateItem(item.id, { description: e.target.value })
                          }
                          placeholder={`Deliverable or service #${idx + 1}`}
                          className={compactInputClass}
                        />
                        <input
                          id={`step3-item-details-${item.id}`}
                          aria-label={`Deliverable ${idx + 1} description`}
                          type="text"
                          value={item.details}
                          onChange={(e) =>
                            updateItem(item.id, { details: e.target.value })
                          }
                          placeholder="Optional detail (usage rights, hours, dimensions)"
                          className="w-full min-h-[34px] px-3 py-1 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        aria-label={`Remove deliverable ${idx + 1}`}
                        className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-3 items-end">
                      <div>
                        <label
                          htmlFor={`step3-qty-${item.id}`}
                          className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                        >
                          Qty
                        </label>
                        <input
                          id={`step3-qty-${item.id}`}
                          type="number"
                          min="0"
                          step="any"
                          value={item.quantity}
                          onChange={(e) =>
                            updateItem(item.id, {
                              quantity: Math.max(
                                0,
                                parseFloat(e.target.value) || 0
                              ),
                            })
                          }
                          className={`${compactInputClass} font-mono tabular-nums`}
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`step3-rate-${item.id}`}
                          className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                        >
                          Rate
                        </label>
                        <input
                          id={`step3-rate-${item.id}`}
                          type="number"
                          min="0"
                          step="any"
                          value={item.rate}
                          onChange={(e) =>
                            updateItem(item.id, {
                              rate: Math.max(
                                0,
                                parseFloat(e.target.value) || 0
                              ),
                            })
                          }
                          className={`${compactInputClass} font-mono tabular-nums`}
                        />
                      </div>

                      <div className="text-right pb-2">
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                          Total
                        </span>
                        <span className="text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                          {formatCurrency(amount, invoice.currency)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Dedicated GST, Tax & TDS Section */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">
                    Taxes, GST &amp; TDS
                  </span>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Add standard tax, Indian GST (CGST+SGST / IGST), or client TDS withholding.
                  </p>
                </div>

                <div
                  role="group"
                  aria-label="Tax calculation mode"
                  className="inline-flex p-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {(
                    [
                      { id: 'simple', label: 'Simple Tax' },
                      { id: 'gst', label: 'GST (India)' },
                    ] as Array<{ id: TaxMode; label: string }>
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      aria-pressed={invoice.taxMode === mode.id}
                      onClick={() =>
                        onChangeInvoice({
                          ...invoice,
                          taxMode: mode.id,
                          taxRate:
                            mode.id === 'gst' && invoice.taxRate === 0
                              ? 18
                              : invoice.taxRate,
                        })
                      }
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                        invoice.taxMode === mode.id
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>

              {invoice.taxMode === 'simple' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <label
                      htmlFor="step3-tax-rate"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Tax Rate (%)
                    </label>
                    <input
                      id="step3-tax-rate"
                      type="number"
                      min="0"
                      max="100"
                      step="any"
                      value={invoice.taxRate}
                      onChange={(e) =>
                        onChangeInvoice({
                          ...invoice,
                          taxRate: Math.max(
                            0,
                            Math.min(100, parseFloat(e.target.value) || 0)
                          ),
                        })
                      }
                      className={`${compactInputClass} font-mono tabular-nums`}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 pb-2">
                    Switch to <span className="font-medium">GST (India)</span> for CGST+SGST or IGST breakdown.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Supply Type
                      </span>
                      <div
                        role="group"
                        aria-label="GST supply type"
                        className="grid grid-cols-2 gap-1.5"
                      >
                        {(
                          [
                            { id: 'cgst_sgst', label: 'CGST + SGST', sub: 'Same state' },
                            { id: 'igst', label: 'IGST', sub: 'Other state / export' },
                          ] as Array<{ id: GstRegime; label: string; sub: string }>
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            aria-pressed={invoice.gstRegime === opt.id}
                            onClick={() =>
                              onChangeInvoice({ ...invoice, gstRegime: opt.id })
                            }
                            className={`px-2.5 py-2 text-left rounded-lg border transition-colors cursor-pointer ${
                              invoice.gstRegime === opt.id
                                ? 'border-slate-900 dark:border-white bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                                : 'border-slate-200 dark:border-slate-700 bg-white/60 dark:bg-slate-900/50 text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            <span className="block text-xs font-semibold">
                              {opt.label}
                            </span>
                            <span className="block text-[10px] opacity-80">
                              {opt.sub}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="step3-tax-rate"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                      >
                        GST Slab (%)
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {[0, 5, 12, 18, 28].map((slab) => (
                          <button
                            key={slab}
                            type="button"
                            onClick={() =>
                              onChangeInvoice({ ...invoice, taxRate: slab })
                            }
                            className={`min-h-[34px] px-2.5 py-1 text-xs font-mono font-medium rounded-lg border transition-colors cursor-pointer ${
                              invoice.taxRate === slab
                                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {slab}%
                          </button>
                        ))}
                        <input
                          id="step3-tax-rate"
                          aria-label="Custom GST rate percentage"
                          type="number"
                          min="0"
                          max="100"
                          step="any"
                          value={invoice.taxRate}
                          onChange={(e) =>
                            onChangeInvoice({
                              ...invoice,
                              taxRate: Math.max(
                                0,
                                Math.min(100, parseFloat(e.target.value) || 0)
                              ),
                            })
                          }
                          className="w-16 min-h-[34px] px-2 py-1 text-xs font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="step3-gstin"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Your GSTIN (Optional — printed on header)
                    </label>
                    <input
                      id="step3-gstin"
                      type="text"
                      value={invoice.sender.taxId}
                      onChange={(e) =>
                        updateSender({ taxId: e.target.value.toUpperCase() })
                      }
                      placeholder="e.g. 27AABCU9603R1ZM"
                      className={`${compactInputClass} font-mono uppercase`}
                    />
                  </div>
                </div>
              )}

              {/* TDS Toggle & Rate */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-700 space-y-3">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    id="step3-tds-toggle"
                    type="checkbox"
                    checked={invoice.tdsEnabled}
                    onChange={(e) =>
                      onChangeInvoice({
                        ...invoice,
                        tdsEnabled: e.target.checked,
                        tdsRate:
                          e.target.checked && invoice.tdsRate === 0
                            ? 10
                            : invoice.tdsRate,
                      })
                    }
                    className="mt-0.5 w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-slate-900 cursor-pointer"
                  />
                  <span>
                    <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">
                      Client deducts TDS (Tax Deducted at Source)
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                      Calculated on your pre-GST fee; client deposits TDS against your PAN.
                    </span>
                  </span>
                </label>

                {invoice.tdsEnabled && (
                  <div className="flex flex-wrap items-center gap-2 pl-6">
                    {[
                      { rate: 1, label: '1% · 194C Ind.' },
                      { rate: 2, label: '2% · 194C Co.' },
                      { rate: 10, label: '10% · 194J Creator / Prof.' },
                    ].map((preset) => (
                      <button
                        key={preset.rate}
                        type="button"
                        onClick={() =>
                          onChangeInvoice({ ...invoice, tdsRate: preset.rate })
                        }
                        className={`min-h-[32px] px-2.5 py-1 text-[11px] font-medium rounded-lg border transition-colors cursor-pointer ${
                          invoice.tdsRate === preset.rate
                            ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                    <div className="inline-flex items-center gap-1.5">
                      <label htmlFor="step3-tds-rate" className="text-[11px] text-slate-500 dark:text-slate-400">
                        Custom %:
                      </label>
                      <input
                        id="step3-tds-rate"
                        type="number"
                        min="0"
                        max="100"
                        step="any"
                        value={invoice.tdsRate}
                        onChange={(e) =>
                          onChangeInvoice({
                            ...invoice,
                            tdsRate: Math.max(
                              0,
                              Math.min(100, parseFloat(e.target.value) || 0)
                            ),
                          })
                        }
                        className="w-16 min-h-[32px] px-2 py-1 text-xs font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Plain-English GST & TDS Instructions */}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-2.5">
                <button
                  type="button"
                  onClick={() => setShowTaxGuide((v) => !v)}
                  aria-expanded={showTaxGuide}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  <Info className="w-3.5 h-3.5" aria-hidden="true" />
                  {showTaxGuide
                    ? 'Hide GST & TDS guide'
                    : 'How GST & TDS affect your payout'}
                </button>

                {showTaxGuide && (
                  <div className="p-3.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    <p>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        1. When GST applies:
                      </span>{' '}
                      Add GST only if you are GST-registered. Bill{' '}
                      <span className="font-medium">CGST + SGST</span> (split 50/50) when your client is in the same state, or{' '}
                      <span className="font-medium">IGST</span> for another state or exports. Your client pays this GST to you, and you remit it to the government.
                    </p>
                    <p>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        2. How TDS works:
                      </span>{' '}
                      Business clients deduct TDS (typically <span className="font-medium">10% under Sec 194J</span> for creators/consultants, or <span className="font-medium">1–2% under Sec 194C</span> for contractors) strictly on your{' '}
                      <span className="font-medium">pre-GST base fee</span>—never on top of GST—and deposit it against your PAN (claimable in Form 26AS / AIS).
                    </p>
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono tabular-nums">
                      <div>
                        <span className="block text-slate-400 font-sans">Base Fee</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {formatCurrency(totals.taxableAmount, invoice.currency)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-slate-400 font-sans">
                          + {invoice.taxMode === 'gst' ? 'GST' : 'Tax'}
                        </span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {formatCurrency(totals.taxAmount, invoice.currency)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-slate-400 font-sans">− TDS</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {formatCurrency(totals.tdsAmount, invoice.currency)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-slate-400 font-sans">Net to Bank</span>
                        <span className="font-bold text-blue-700 dark:text-blue-400">
                          {formatCurrency(totals.netPayable, invoice.currency)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Optional Discount, Terms & Notes Disclosure */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-4">
              <button
                type="button"
                onClick={() => setShowDiscountAndNotes((v) => !v)}
                aria-expanded={showDiscountAndNotes}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                {showDiscountAndNotes ? (
                  <ChevronUp className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4" aria-hidden="true" />
                )}
                Add discount, payment terms or notes
              </button>

              {showDiscountAndNotes && (
                <div className="space-y-4 pt-1">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="step3-discount-type"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                      >
                        Discount Type
                      </label>
                      <select
                        id="step3-discount-type"
                        value={invoice.discountType}
                        onChange={(e) =>
                          onChangeInvoice({
                            ...invoice,
                            discountType: e.target.value as 'percent' | 'fixed',
                          })
                        }
                        className={compactInputClass}
                      >
                        <option value="percent">Percent (%)</option>
                        <option value="fixed">Fixed</option>
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="step3-discount-val"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                      >
                        Discount
                      </label>
                      <input
                        id="step3-discount-val"
                        type="number"
                        min="0"
                        step="any"
                        value={invoice.discountValue}
                        onChange={(e) =>
                          onChangeInvoice({
                            ...invoice,
                            discountValue: Math.max(
                              0,
                              parseFloat(e.target.value) || 0
                            ),
                          })
                        }
                        className={`${compactInputClass} font-mono tabular-nums`}
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="step3-terms"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Payment Terms
                    </label>
                    <input
                      id="step3-terms"
                      type="text"
                      value={invoice.paymentTerms}
                      onChange={(e) =>
                        onChangeInvoice({
                          ...invoice,
                          paymentTerms: e.target.value,
                        })
                      }
                      placeholder="e.g. Payment due within 14 days via bank transfer."
                      className={compactInputClass}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="step3-notes"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Notes
                    </label>
                    <textarea
                      id="step3-notes"
                      rows={2}
                      value={invoice.notes}
                      onChange={(e) =>
                        onChangeInvoice({ ...invoice, notes: e.target.value })
                      }
                      placeholder="Thank you for your business!"
                      className={compactInputClass}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onSelectStep(2)}
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                Back
              </button>
              <button
                type="button"
                onClick={() => onSelectStep(4)}
                className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                Next: Pick Template
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: CHOOSE TEMPLATE, COLOR & SEND */}
        {step === 4 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
                Pick a design &amp; send the invoice
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Choose a layout, customize your palette, and export or send the actual invoice PDF/image.
              </p>
            </div>

            {/* 8 Architecturally Distinct Templates */}
            <div className="space-y-2.5">
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Design Template (8 Layouts)
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                {TEMPLATE_OPTIONS.map((tpl) => {
                  const isSelected = invoice.templateId === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() =>
                        onChangeInvoice({
                          ...invoice,
                          templateId: tpl.id as TemplateId,
                          surfaceTone: tpl.id === 'nocturne' ? 'dark' : invoice.surfaceTone === 'dark' && invoice.templateId === 'nocturne' ? 'light' : invoice.surfaceTone,
                        })
                      }
                      aria-pressed={isSelected}
                      className={`text-left p-3 rounded-xl border transition-colors cursor-pointer space-y-2 ${
                        isSelected
                          ? 'border-slate-900 dark:border-white bg-slate-50 dark:bg-slate-800'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <TemplateMiniWireframe id={tpl.id} />
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {tpl.name}
                        </span>
                        {isSelected && (
                          <Check
                            className="w-3.5 h-3.5 text-slate-900 dark:text-white shrink-0"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                        {tpl.audience}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Full Color Theme Picker + Surface Tone */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Brand Palette &amp; Sheet Tone
                </span>
                <div
                  role="group"
                  aria-label="Invoice sheet tone"
                  className="inline-flex p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg"
                >
                  <button
                    type="button"
                    onClick={() =>
                      onChangeInvoice({ ...invoice, surfaceTone: 'light' })
                    }
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer transition-colors ${
                      invoice.surfaceTone === 'light' && invoice.templateId !== 'nocturne'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Light Sheet
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeInvoice({ ...invoice, surfaceTone: 'dark' })
                    }
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer transition-colors ${
                      invoice.surfaceTone === 'dark' || invoice.templateId === 'nocturne'
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Dark Sheet
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(Object.keys(ACCENT_COLORS) as Array<Exclude<AccentColorId, 'custom'>>).map(
                  (key) => {
                    const swatch = ACCENT_COLORS[key];
                    const selected = invoice.accentColor === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() =>
                          onChangeInvoice({
                            ...invoice,
                            accentColor: key,
                            customAccentHex: swatch.primaryHex,
                          })
                        }
                        aria-pressed={selected}
                        className={`min-h-[36px] inline-flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                          selected
                            ? 'border-slate-900 dark:border-white bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="w-3 h-3 rounded-full border border-black/15"
                          style={{ backgroundColor: swatch.primaryHex }}
                        />
                        {swatch.label}
                      </button>
                    );
                  }
                )}

                {/* Custom Hex Color Picker */}
                <label
                  className={`min-h-[36px] inline-flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    invoice.accentColor === 'custom'
                      ? 'border-slate-900 dark:border-white bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Palette className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Custom</span>
                  <input
                    type="color"
                    aria-label="Pick custom invoice color"
                    value={activeHex}
                    onChange={(e) =>
                      onChangeInvoice({
                        ...invoice,
                        accentColor: 'custom',
                        customAccentHex: normalizeHexColor(e.target.value),
                      })
                    }
                    className="w-5 h-5 rounded border-0 p-0 bg-transparent cursor-pointer"
                  />
                  <span className="font-mono text-[11px]">{activeHex}</span>
                </label>
              </div>
            </div>

            <hr className="border-slate-100 dark:border-slate-800" />

            {/* Export PDF + Share + Save */}
            <div className="space-y-3">
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Save to Device &amp; App History
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void onDownloadPdf()}
                  disabled={isExportingPdf}
                  className="min-h-[42px] flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-100 disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  {isExportingPdf ? 'Preparing PDF...' : 'Save PDF to Device'}
                </button>
                <button
                  type="button"
                  onClick={() => void onSharePdfFile()}
                  disabled={isExportingPdf}
                  title="Share or save PDF to Apple Files / iCloud Drive"
                  className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Share2 className="w-4 h-4" aria-hidden="true" />
                  Share / iCloud
                </button>
                <button
                  type="button"
                  onClick={onPrintPdf}
                  className="min-h-[42px] inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Printer className="w-4 h-4" aria-hidden="true" />
                  Print
                </button>
                <button
                  type="button"
                  onClick={onSaveInvoiceToHistory}
                  className="min-h-[42px] inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  <BookmarkPlus className="w-4 h-4" aria-hidden="true" />
                  Save
                </button>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Saves to your device storage automatically. On iPhone/Mac, tap Share / iCloud to store straight into Apple Files / iCloud Drive.
              </p>
            </div>

            <hr className="border-slate-100 dark:border-slate-800" />

            {/* Automated Invoice Dispatch via Email & WhatsApp */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Auto-Send Invoice (PDF Attached Automatically)
                  </span>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Generates your PDF and dispatches it directly—no manual file attaching.
                  </p>
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={automationConfig.enableScheduledReminders}
                    onChange={(e) =>
                      onUpdateAutomationConfig({
                        ...automationConfig,
                        enableScheduledReminders: e.target.checked,
                      })
                    }
                    className="w-3.5 h-3.5 rounded border-slate-300"
                  />
                  Auto-schedule follow-ups
                </label>
              </div>

              {/* Email row */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
                <div>
                  <label
                    htmlFor="step4-email-to"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Recipient Email
                  </label>
                  <input
                    id="step4-email-to"
                    type="email"
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    placeholder="client@brand.com"
                    className={compactInputClass}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!emailValid || isExportingPdf}
                    onClick={() => {
                      if (
                        automationConfig.preferredEmailEngine === 'email-api' &&
                        automationCapabilities.emailApiConfigured
                      ) {
                        void onAutoSendEmailApi({
                          to: emailPayload.to,
                          subject: emailPayload.subject,
                          body: emailPayload.body,
                        });
                      } else {
                        void onSendGmailWithAttachment({
                          to: emailPayload.to,
                          subject: emailPayload.subject,
                          body: emailPayload.body,
                        });
                      }
                    }}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors bg-blue-700 hover:bg-blue-800 text-white disabled:opacity-40 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    {automationConfig.preferredEmailEngine === 'email-api' &&
                    automationCapabilities.emailApiConfigured
                      ? 'Auto-Send via Email API + PDF'
                      : 'Auto-Send via Gmail + PDF'}
                  </button>
                  {automationCapabilities.emailApiConfigured &&
                    automationConfig.preferredEmailEngine !== 'email-api' && (
                      <button
                        type="button"
                        disabled={!emailValid || isExportingPdf}
                        onClick={() =>
                          void onAutoSendEmailApi({
                            to: emailPayload.to,
                            subject: emailPayload.subject,
                            body: emailPayload.body,
                          })
                        }
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 transition-colors cursor-pointer"
                      >
                        <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                        Email API
                      </button>
                    )}
                  <button
                    type="button"
                    disabled={!emailValid || isExportingPdf}
                    onClick={() =>
                      void onShareAttachmentToChannel({
                        title: emailPayload.subject,
                        text: emailPayload.body,
                        fallbackHref: emailPayload.mailtoHref,
                        channelLabel: 'Email App',
                        format: 'pdf',
                      })
                    }
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    Mail App Fallback
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void copyText(
                        `Subject: ${emailPayload.subject}\n\n${emailPayload.body}`,
                        'email'
                      )
                    }
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    {copiedState === 'email' ? (
                      <>
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        Copied Note
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        Copy Note
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* WhatsApp row */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="step4-wa-phone"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      WhatsApp Number
                    </label>
                    <input
                      id="step4-wa-phone"
                      type="tel"
                      value={recipientPhone}
                      onChange={(e) => setRecipientPhone(e.target.value)}
                      placeholder="+1 310 555 0198"
                      className={`${compactInputClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="step4-wa-country"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Country
                    </label>
                    <select
                      id="step4-wa-country"
                      value={defaultCountryCode}
                      onChange={(e) =>
                        onChangeDefaultCountryCode(e.target.value)
                      }
                      className={compactInputClass}
                    >
                      <option value="1">+1 (US/CA)</option>
                      <option value="44">+44 (UK)</option>
                      <option value="91">+91 (IN)</option>
                      <option value="61">+61 (AU)</option>
                      <option value="971">+971 (UAE)</option>
                      <option value="65">+65 (SG)</option>
                    </select>
                  </div>
                </div>

                {!automationCapabilities.whatsappCloudConfigured && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300 bg-slate-100/80 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2">
                    <span>
                      Personal browser WhatsApp links cannot attach PDFs or auto-send on their own. Connect Meta WhatsApp Cloud API or Webhooks for direct sending.
                    </span>
                    <button
                      type="button"
                      onClick={onOpenIntegrations}
                      className="inline-flex items-center gap-1 font-semibold text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
                    >
                      <Plug className="w-3 h-3" aria-hidden="true" />
                      Connect WhatsApp / Pro APIs
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  {automationCapabilities.whatsappCloudConfigured && (
                    <button
                      type="button"
                      disabled={!waPayload.phoneDigits || isExportingPdf}
                      onClick={() =>
                        void onAutoSendWhatsAppApi({
                          toDigits: waPayload.phoneDigits,
                          caption: waPayload.message,
                        })
                      }
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 rounded-lg transition-colors cursor-pointer"
                    >
                      <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                      Auto-Send WhatsApp + PDF Now
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isExportingPdf}
                    onClick={() =>
                      void onShareAttachmentToChannel({
                        title: `Invoice ${invoice.invoiceNumber || ''}`,
                        text: waPayload.message,
                        fallbackHref: waPayload.whatsappHref,
                        channelLabel: 'WhatsApp',
                        format: 'pdf',
                      })
                    }
                    className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer disabled:opacity-50 ${
                      automationCapabilities.whatsappCloudConfigured
                        ? 'border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                        : 'text-white bg-emerald-700 hover:bg-emerald-800'
                    }`}
                  >
                    <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    Manual WhatsApp Fallback (PDF)
                  </button>
                  <button
                    type="button"
                    disabled={isExportingPdf}
                    onClick={() =>
                      void onShareAttachmentToChannel({
                        title: `Invoice ${invoice.invoiceNumber || ''}`,
                        text: waPayload.message,
                        fallbackHref: waPayload.whatsappHref,
                        channelLabel: 'WhatsApp',
                        format: 'png',
                      })
                    }
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                  >
                    Manual Image Card (.png)
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <button
                type="button"
                onClick={() => onSelectStep(3)}
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                Back to Items
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
