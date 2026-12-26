import {
  ArrowLeft,
  ArrowRight,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Info,
  Lock,
  MessageCircle,
  MessageSquare,
  Palette,
  Plus,
  Printer,
  QrCode,
  Send,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useState, type ChangeEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { TEMPLATE_OPTIONS } from '../data/presets';
import { NumericInput } from './NumericInput';
import { useLanguage } from '../context/LanguageContext';
import type {
  AutomationCapabilities,
  AutomationConfig,
  CornerStyle,
  CurrencyCode,
  GstRegime,
  InvoiceData,
  InvoiceFontStyle,
  LineItem,
  QrMode,
  SavedPayoutProfile,
  SheetDensity,
  TaxMode,
  TemplateId,
  WizardStep,
} from '../types/invoice';
import {
  ACCENT_COLORS,
  CURATED_SWATCHES,
  getContrastingTextHex,
  normalizeHexColor,
} from '../utils/colorPalette';
import {
  buildEmailDispatchPayload,
  buildSmsDispatchPayload,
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
import {
  isValidPaymentLinkInput,
  sanitizePaymentLinkUrl,
} from '../utils/payments';
import { maskAccountNumber } from '../utils/masking';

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
  onOpenTemplatesGallery?: () => void;
  onOpenFollowUps?: () => void;
  onOpenPayments?: () => void;
  savedPayoutProfiles?: SavedPayoutProfile[];
  onApplyPayoutProfile?: (profile: SavedPayoutProfile) => void;
  onOpenVault?: () => void;
}

const STEPS: Array<{ id: WizardStep; title: string }> = [
  { id: 1, title: '1. Bank' },
  { id: 2, title: '2. Client' },
  { id: 3, title: '3. Items' },
  { id: 4, title: '4. Style & Send' },
];

const inputClass =
  'w-full min-h-[40px] px-3 py-2 text-[13px] bg-white dark:bg-[#0D1613] border border-[#DDD9CC] dark:border-[#20302A] rounded-md text-[#0F3D34] dark:text-[#F2F4F1] placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-[#0F3D34] dark:focus:border-[#34D399] transition-colors';

const compactInputClass =
  'w-full min-h-[36px] px-2.5 py-1.5 text-[13px] bg-white dark:bg-[#0D1613] border border-[#DDD9CC] dark:border-[#20302A] rounded-md text-[#0F3D34] dark:text-[#F2F4F1] placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-[#0F3D34] dark:focus:border-[#34D399] transition-colors';

function TemplateMiniWireframe({ id }: { id: TemplateId }) {
  if (id === 'cyber-neon') {
    return (
      <div className="h-7 rounded border-2 border-[#39FF14] overflow-hidden bg-[#05070E] p-1 flex flex-col justify-between">
        <div className="flex justify-between items-center">
          <div className="h-1.5 w-6 bg-[#39FF14] rounded-xs" />
          <div className="h-1.5 w-3 bg-[#00E5FF] rounded-xs" />
        </div>
        <div className="h-1 w-full bg-[#39FF14]/40 rounded-xs" />
      </div>
    );
  }
  if (id === 'brutalist') {
    return (
      <div className="h-7 border-2 border-black overflow-hidden bg-[#FFFEF7] flex flex-col shadow-[2px_2px_0px_#000]">
        <div className="h-3 bg-[#FACC15] border-b-2 border-black px-1 flex items-center">
          <div className="h-1 w-6 bg-black" />
        </div>
        <div className="flex-1 p-1">
          <div className="h-1 bg-black w-3/4" />
        </div>
      </div>
    );
  }
  if (id === 'y2k-chrome') {
    return (
      <div className="h-7 rounded-lg border border-[#FF1E8A]/40 overflow-hidden bg-white dark:bg-[#111B18] flex flex-col">
        <div
          className="h-3 w-full"
          style={{ background: 'linear-gradient(135deg, #FF1E8A, #8B5CF6, #06B6D4)' }}
        />
        <div className="flex-1 p-1">
          <div className="h-1.5 bg-pink-100 dark:bg-pink-950/50 rounded-full w-4/5" />
        </div>
      </div>
    );
  }
  if (id === 'acid-zine') {
    return (
      <div className="h-7 rounded border border-zinc-700 overflow-hidden bg-[#0B0B0F] flex">
        <div className="w-1.5 bg-[#00E5FF] h-full" />
        <div className="flex-1 p-1 flex flex-col justify-between">
          <div className="h-1.5 w-7 bg-[#00E5FF] -rotate-2" />
          <div className="h-1 w-full bg-zinc-700" />
        </div>
      </div>
    );
  }
  if (id === 'candy-gradient') {
    return (
      <div className="h-7 rounded-md border border-orange-300 overflow-hidden bg-white dark:bg-[#111B18] flex flex-col">
        <div
          className="h-3 w-full"
          style={{ background: 'linear-gradient(120deg, #FF5500, #EC4899, #F59E0B)' }}
        />
        <div className="flex-1 p-1 grid grid-cols-3 gap-0.5">
          <div className="bg-orange-100 dark:bg-orange-950/50 rounded-xs" />
          <div className="bg-pink-100 dark:bg-pink-950/50 rounded-xs" />
          <div className="bg-amber-200 dark:bg-amber-900/60 rounded-xs" />
        </div>
      </div>
    );
  }
  if (id === 'retro-arcade') {
    return (
      <div className="h-7 border-2 border-[#A855F7] overflow-hidden bg-[#090514] p-1 flex flex-col justify-between">
        <div className="h-1.5 w-full border border-[#A855F7] bg-[#1D0F3A]" />
        <div className="h-1 w-2/3 bg-[#A855F7]" />
      </div>
    );
  }
  if (id === 'hype-drop') {
    return (
      <div className="h-7 rounded border border-[#EF4444] overflow-hidden bg-white dark:bg-[#111B18] flex flex-col">
        <div className="h-3.5 bg-[#EF4444] px-1 flex items-center justify-between">
          <div className="h-1.5 w-7 bg-white" />
          <div className="h-1 w-3 bg-white/70" />
        </div>
        <div className="flex-1 p-1">
          <div className="h-1 bg-zinc-800 dark:bg-zinc-200 w-3/5" />
        </div>
      </div>
    );
  }
  if (id === 'bubble-studio') {
    return (
      <div className="h-7 rounded-xl border-2 border-[#F43F5E] overflow-hidden bg-white dark:bg-[#111B18] p-1 flex flex-col justify-between">
        <div className="h-2 rounded-full bg-[#F43F5E]" />
        <div className="h-1.5 rounded-full bg-rose-100 dark:bg-rose-950/60 w-4/5" />
      </div>
    );
  }
  if (id === 'creator') {
    return (
      <div className="h-7 rounded border border-[#DDD9CC] dark:border-[#20302A] overflow-hidden bg-white dark:bg-[#111B18] flex flex-col">
        <div className="h-2.5 bg-blue-600 w-full" />
        <div className="flex-1 p-1 space-y-0.5">
          <div className="h-1 bg-zinc-200 dark:bg-[#182621] w-2/3 rounded-xs" />
          <div className="h-1 bg-[#EBE7DC] dark:bg-[#182621] w-full rounded-xs" />
        </div>
      </div>
    );
  }
  if (id === 'sidebar') {
    return (
      <div className="h-7 rounded border border-[#DDD9CC] dark:border-[#20302A] overflow-hidden bg-white dark:bg-[#111B18] flex">
        <div className="w-1/3 bg-emerald-600 h-full" />
        <div className="flex-1 p-1 space-y-1">
          <div className="h-1 bg-zinc-200 dark:bg-[#182621] w-4/5 rounded-xs" />
          <div className="h-1 bg-[#EBE7DC] dark:bg-[#182621] w-3/5 rounded-xs" />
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
        <div className="h-1.5 w-full bg-zinc-800 rounded-xs" />
      </div>
    );
  }
  if (id === 'swiss') {
    return (
      <div className="h-7 rounded border border-[#DDD9CC] dark:border-[#20302A] overflow-hidden bg-white dark:bg-[#111B18] flex flex-col">
        <div className="h-1 bg-zinc-900 dark:bg-white w-full" />
        <div className="grid grid-cols-3 gap-0.5 p-1 flex-1">
          <div className="col-span-2 border border-[#C9C4B4] dark:border-[#20302A]" />
          <div className="bg-zinc-200 dark:bg-[#182621]" />
        </div>
      </div>
    );
  }
  if (id === 'pastel') {
    return (
      <div className="h-7 rounded border border-[#DDD9CC] dark:border-[#20302A] overflow-hidden bg-white dark:bg-[#111B18] p-1 space-y-1">
        <div className="h-2.5 bg-rose-100 dark:bg-rose-950/60 rounded-sm" />
        <div className="h-1.5 bg-[#EBE7DC] dark:bg-[#182621] rounded-sm" />
      </div>
    );
  }
  if (id === 'classic') {
    return (
      <div className="h-7 rounded border border-[#C9C4B4] dark:border-[#2B4038] overflow-hidden bg-white dark:bg-[#111B18] p-1 flex flex-col justify-between">
        <div className="border-b-2 border-double border-slate-400 pb-0.5 flex justify-between">
          <div className="h-1 w-5 bg-slate-700 dark:bg-slate-300" />
          <div className="h-1 w-3 bg-slate-400" />
        </div>
        <div className="h-1.5 border border-[#DDD9CC] dark:border-[#20302A]" />
      </div>
    );
  }
  if (id === 'minimal') {
    return (
      <div className="h-7 rounded border border-[#DDD9CC] dark:border-[#20302A] overflow-hidden bg-white dark:bg-[#111B18] p-1 space-y-1">
        <div className="h-1 w-6 bg-zinc-900 dark:bg-zinc-200" />
        <div className="h-2 bg-[#EBE7DC] dark:bg-[#182621] rounded-xs" />
      </div>
    );
  }
  if (id === 'executive') {
    return (
      <div className="h-7 rounded border border-[#DDD9CC] dark:border-[#20302A] overflow-hidden bg-white dark:bg-[#111B18] flex flex-col">
        <div className="h-2.5 bg-zinc-900 dark:bg-zinc-200 w-full" />
        <div className="flex-1 p-1 space-y-0.5">
          <div className="h-1 bg-slate-300 dark:bg-[#182621] w-1/2 rounded-xs" />
          <div className="h-1 bg-[#EBE7DC] dark:bg-[#182621] w-full rounded-xs" />
        </div>
      </div>
    );
  }
  if (id === 'split-header') {
    return (
      <div className="h-7 rounded border border-[#DDD9CC] dark:border-[#20302A] overflow-hidden bg-white dark:bg-[#111B18] flex flex-col">
        <div className="h-3 flex">
          <div className="w-3/5 bg-[#EBE7DC] dark:bg-[#182621]" />
          <div className="w-2/5 bg-[#0F3D34] dark:bg-[#34D399] dark:text-[#06130F]" />
        </div>
        <div className="flex-1 p-1">
          <div className="h-1 bg-zinc-200 dark:bg-[#182621] w-full rounded-xs" />
        </div>
      </div>
    );
  }
  if (id === 'ledger-pro') {
    return (
      <div className="h-7 rounded border border-[#C9C4B4] dark:border-[#20302A] overflow-hidden bg-white dark:bg-[#111B18] p-1 space-y-0.5">
        <div className="h-1 bg-zinc-800 dark:bg-zinc-200 w-1/3" />
        <div className="h-3 border border-[#C9C4B4] dark:border-[#20302A] grid grid-cols-3 divide-x divide-zinc-200 dark:divide-slate-700" />
      </div>
    );
  }
  if (id === 'atelier') {
    return (
      <div className="h-7 rounded border border-amber-200/80 dark:border-[#20302A] overflow-hidden bg-[#FAF7F2] dark:bg-[#111B18] p-1 flex flex-col items-center justify-center gap-0.5">
        <div className="h-1 w-6 bg-amber-800/70 rounded-xs" />
        <div className="h-px w-10 bg-amber-300" />
        <div className="h-1 w-8 bg-slate-300 dark:bg-[#182621] rounded-xs" />
      </div>
    );
  }
  if (id === 'architect') {
    return (
      <div className="h-7 rounded border border-[#C9C4B4] dark:border-[#20302A] overflow-hidden bg-white dark:bg-[#111B18] p-1 flex flex-col gap-0.5">
        <div className="grid grid-cols-4 gap-0.5 flex-1">
          <div className="col-span-3 border border-dashed border-[#C9C4B4] dark:border-[#2B4038]" />
          <div className="border border-slate-400 dark:border-slate-500 bg-[#EBE7DC] dark:bg-[#182621]" />
        </div>
        <div className="h-1 bg-zinc-200 dark:bg-[#182621] w-full" />
      </div>
    );
  }
  if (id === 'bold-poster') {
    return (
      <div className="h-7 rounded border border-[#DDD9CC] dark:border-[#20302A] overflow-hidden bg-white dark:bg-[#111B18] flex flex-col">
        <div className="h-3.5 bg-rose-700 px-1 flex items-center">
          <div className="h-1.5 w-8 bg-white/90 rounded-xs" />
        </div>
        <div className="flex-1 p-1">
          <div className="h-1 bg-slate-300 dark:bg-[#182621] w-2/3" />
        </div>
      </div>
    );
  }
  if (id === 'receipt') {
    return (
      <div className="h-7 rounded border border-dashed border-[#C9C4B4] dark:border-[#2B4038] overflow-hidden bg-zinc-50 dark:bg-[#111B18] p-1 flex flex-col items-center justify-between">
        <div className="h-1 w-5 bg-zinc-800 dark:bg-zinc-200" />
        <div className="w-full border-t border-dashed border-[#C9C4B4] dark:border-[#2B4038]" />
        <div className="h-1 w-7 bg-slate-400" />
      </div>
    );
  }
  if (id === 'heritage') {
    return (
      <div className="h-7 rounded border border-amber-300/80 dark:border-[#20302A] overflow-hidden bg-[#FFFDF8] dark:bg-[#111B18] p-0.5">
        <div className="h-full w-full border border-amber-400/60 p-0.5 flex flex-col items-center justify-center gap-0.5">
          <div className="h-1 w-5 bg-amber-900/80" />
          <div className="h-px w-full bg-amber-300/70" />
        </div>
      </div>
    );
  }
  return (
    <div className="h-7 rounded border border-[#DDD9CC] dark:border-[#20302A] overflow-hidden bg-white dark:bg-[#111B18] p-1 space-y-1">
      <div className="flex justify-between items-center border-b border-[#DDD9CC] dark:border-[#20302A] pb-0.5">
        <div className="h-1.5 w-6 bg-zinc-800 dark:bg-zinc-200 rounded-xs" />
        <div className="h-1 w-3 bg-blue-600 rounded-xs" />
      </div>
      <div className="h-1 w-full bg-[#EBE7DC] dark:bg-[#182621] rounded-xs" />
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
  onOpenTemplatesGallery,
  onOpenFollowUps,
  onOpenPayments,
  savedPayoutProfiles = [],
  onApplyPayoutProfile,
  onOpenVault,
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
  const [hideAccountNumber, setHideAccountNumber] = useState(true);
  const [showDiscountAndNotes, setShowDiscountAndNotes] = useState(
    invoice.discountValue > 0 || Boolean(invoice.notes.trim())
  );

  const { language } = useLanguage();
  const detected = extractContactsFromInvoice(invoice, defaultCountryCode);
  const [recipientEmail, setRecipientEmail] = useState(detected.primaryEmail || '');
  const [recipientPhone, setRecipientPhone] = useState(
    detected.primaryPhone?.formatted || ''
  );
  const [copiedState, setCopiedState] = useState<'email' | 'wa' | 'sms' | null>(null);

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

  const safePaymentLink = sanitizePaymentLinkUrl(invoice.paymentLink);
  const paymentLinkInputValid = isValidPaymentLinkInput(invoice.paymentLink);
  const qrSourceUri =
    invoice.bank.qrMode === 'payment-link'
      ? safePaymentLink
      : autoUpiUri;

  useEffect(() => {
    if (!qrSourceUri) {
      setStep1QrDataUrl(null);
      return;
    }
    const cached = getCachedQrDataUrl(qrSourceUri);
    if (cached) {
      setStep1QrDataUrl(cached);
      return;
    }
    let cancelled = false;
    void generateUpiQrDataUrl(qrSourceUri)
      .then((url) => {
        if (!cancelled) setStep1QrDataUrl(url);
      })
      .catch(() => {
        // ignore QR errors
      });
    return () => {
      cancelled = true;
    };
  }, [qrSourceUri]);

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
  const emailPayload = buildEmailDispatchPayload(
    invoice,
    totals,
    recipientEmail,
    language
  );
  const waPayload = buildWhatsAppDispatchPayload(
    invoice,
    totals,
    normalizedPhone?.e164Digits || '',
    language
  );
  const smsPayload = buildSmsDispatchPayload(
    invoice,
    totals,
    normalizedPhone?.e164Digits || '',
    language
  );

  const copyText = async (text: string, kind: 'email' | 'wa' | 'sms') => {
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
    <div className="bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg overflow-hidden transition-colors">
      {/* Minimal 4-Step Rail */}
      <nav
        aria-label="Invoice creation steps"
        className="grid grid-cols-4 border-b border-[#DDD9CC] dark:border-[#20302A] bg-[#F8F6F0] dark:bg-[#0D1613]"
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
              className={`relative py-3.5 px-2 text-center text-[12px] tracking-[-0.01em] transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[#0F3D34] dark:focus-visible:ring-[#34D399] ${
                isCurrent
                  ? 'bg-white dark:bg-[#111B18] text-[#0F3D34] dark:text-[#F2F4F1] font-semibold'
                  : 'text-[#5C6761] dark:text-[#9CA9A3] font-medium hover:text-[#0F3D34] dark:hover:text-[#F2F4F1]'
              }`}
            >
              <span className="block truncate">{s.title}</span>
              {isCurrent && (
                <motion.span
                  layoutId="wizard-active-step-bar"
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-[#0F3D34] dark:bg-[#34D399]"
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
      <div className="p-5 sm:p-6">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -8 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-6"
          >
            {/* STEP 1: YOUR BANK & IDENTITY */}
            {step === 1 && (
              <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-serif text-[22px] font-medium tracking-[-0.02em] text-[#0F3D34] dark:text-[#F2F4F1]">
                  Where should clients pay you?
                </h2>
                <p className="mt-1 text-xs text-[#5C6761] dark:text-[#9CA9A3]">
                  Save your account details once to reuse across every invoice. Numbers stay masked by default.
                </p>
              </div>
              {onOpenVault && (
                <button
                  type="button"
                  onClick={onOpenVault}
                  className="min-h-[30px] inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-[#2E3834] dark:text-[#C9D3CE] border border-zinc-200 dark:border-[#2B4038] hover:bg-[#EBE7DC] dark:hover:bg-[#182621] rounded-md cursor-pointer whitespace-nowrap"
                >
                  <Lock className="w-3 h-3" aria-hidden="true" />
                  Vault{savedPayoutProfiles.length > 0 ? ` (${savedPayoutProfiles.length})` : ''}
                </button>
              )}
            </div>

            {/* Reusable Saved Payout Profiles Switcher */}
            {savedPayoutProfiles.length > 0 && onApplyPayoutProfile && (
              <div className="pb-4 border-b border-[#DDD9CC] dark:border-[#20302A] space-y-2">
                <span className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5C6761] dark:text-[#9CA9A3]">
                  Saved Accounts — Click to Fill
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {savedPayoutProfiles.map((profile) => (
                    <button
                      key={profile.id}
                      type="button"
                      onClick={() => onApplyPayoutProfile(profile)}
                      className="min-h-[32px] inline-flex items-center gap-2 px-2.5 py-1 text-xs font-medium rounded-md border border-zinc-200 dark:border-[#2B4038] bg-[#EBE7DC]/60 dark:bg-[#15221E] text-[#141917] dark:text-[#E5EBE7] hover:border-[#0F3D34] dark:hover:border-[#34D399] transition-colors cursor-pointer"
                    >
                      <span>{profile.label}</span>
                      {profile.bank.accountNumber && (
                        <span className="font-mono text-[10px] text-zinc-400 tabular-nums">
                          {maskAccountNumber(profile.bank.accountNumber)}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Dedicated Visible Logo Upload & Preview Box */}
            <div className="py-3.5 border-y border-[#DDD9CC] dark:border-[#20302A] flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                {invoice.sender.logoDataUrl ? (
                  <div className="w-14 h-14 rounded-md bg-white border border-[#DDD9CC] dark:border-[#20302A] p-1 flex items-center justify-center shrink-0">
                    <img
                      src={invoice.sender.logoDataUrl}
                      alt="Uploaded brand logo preview"
                      className="w-full h-full object-contain"
                    />
                  </div>
                ) : (
                  <div className="w-14 h-14 rounded-md bg-white dark:bg-[#111B18] border border-dashed border-[#C9C4B4] dark:border-[#2B4038] flex items-center justify-center text-zinc-400 shrink-0">
                    <ImageIcon className="w-5 h-5" aria-hidden="true" />
                  </div>
                )}
                <div>
                  <p className="text-xs font-semibold text-[#141917] dark:text-[#F2F4F1]">
                    Brand / Studio Logo
                  </p>
                  <p className="text-xs text-[#5C6761] dark:text-[#9CA9A3]">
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
                <label className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#141917] dark:text-[#F2F4F1] bg-white dark:bg-[#182621] border border-zinc-200 dark:border-[#2B4038] hover:bg-[#EBE7DC] dark:hover:bg-[#182621] rounded-lg transition-colors cursor-pointer">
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
                    className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#5C6761] dark:text-[#9CA9A3] hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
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
                  className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1.5"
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
                  className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1.5"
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
                  className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1.5"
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
                  className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1.5"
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
                    className="absolute inset-y-0 right-0 px-3 flex items-center text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 rounded-r-lg"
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
                  className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1.5"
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
                  className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1.5"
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

              <div className="sm:col-span-2">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="step1-payment-link"
                    className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE]"
                  >
                    Direct Payment Link — PayPal, Wise, or Bank Page (Optional)
                  </label>
                  {onOpenPayments && (
                    <button
                      type="button"
                      onClick={onOpenPayments}
                      className="text-[11px] font-medium text-[#0F3D34] dark:text-[#F2F4F1] hover:underline cursor-pointer"
                    >
                      Payments &amp; Receipts
                    </button>
                  )}
                </div>
                <input
                  id="step1-payment-link"
                  type="url"
                  value={invoice.paymentLink || ''}
                  onChange={(e) =>
                    onChangeInvoice({
                      ...invoice,
                      paymentLink: e.target.value,
                      updatedAt: new Date().toISOString(),
                    })
                  }
                  placeholder="https://paypal.me/yourstudio or https://wise.com/pay/..."
                  className={inputClass}
                />
                {!paymentLinkInputValid && (
                  <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400" role="alert">
                    Enter a valid https:// payment link URL.
                  </p>
                )}
              </div>

              {/* Payment QR Code Controls & Live Preview */}
              <div className="sm:col-span-2 p-4 rounded-md bg-zinc-50 dark:bg-[#182621]/60 border border-[#DDD9CC] dark:border-[#20302A] space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <QrCode
                      className="w-4 h-4 text-zinc-600 dark:text-zinc-300"
                      aria-hidden="true"
                    />
                    <span className="text-xs font-semibold text-[#141917] dark:text-[#F2F4F1]">
                      Payment QR Code on Invoice
                    </span>
                  </div>
                  <div
                    role="group"
                    aria-label="Payment QR code mode"
                    className="inline-flex flex-wrap p-0.5 bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg"
                  >
                    {(
                      [
                        { id: 'auto', label: 'Auto UPI' },
                        { id: 'payment-link', label: 'Link QR' },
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
                            ? 'bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F]'
                            : 'text-[#49544F] dark:text-[#9CA9A3] hover:text-zinc-900 dark:hover:text-white'
                        }`}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>
                </div>

                {invoice.bank.qrMode === 'payment-link' && (
                  <div className="flex items-center gap-3.5">
                    {safePaymentLink && step1QrDataUrl ? (
                      <div className="w-16 h-16 rounded-lg bg-white border border-zinc-200 p-1 flex items-center justify-center shrink-0">
                        <img
                          src={step1QrDataUrl}
                          alt="Online payment link QR preview"
                          className="w-full h-full object-contain"
                        />
                      </div>
                    ) : (
                      <div className="w-16 h-16 rounded-lg bg-white dark:bg-[#111B18] border border-dashed border-[#C9C4B4] dark:border-[#2B4038] flex items-center justify-center text-zinc-400 shrink-0">
                        <QrCode className="w-5 h-5" aria-hidden="true" />
                      </div>
                    )}
                    <div className="text-xs space-y-1">
                      {safePaymentLink ? (
                        <>
                          <p className="font-semibold text-[#141917] dark:text-[#F2F4F1]">
                            Scannable checkout link QR ready
                          </p>
                          <p className="text-[#5C6761] dark:text-[#9CA9A3]">
                            Scanning opens your HTTPS payment link directly on the client&apos;s phone.
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="font-medium text-[#2E3834] dark:text-[#E5EBE7]">
                            Waiting for an HTTPS payment link
                          </p>
                          <p className="text-[#5C6761] dark:text-[#9CA9A3]">
                            Paste a Stripe, Razorpay, PayPal, or Wise URL above—or generate one from Payments.
                          </p>
                        </>
                      )}
                    </div>
                  </div>
                )}

                {invoice.bank.qrMode === 'auto' && (
                  <div className="flex items-center gap-3.5">
                    {detectedUpiId && step1QrDataUrl ? (
                      <div className="w-16 h-16 rounded-lg bg-white border border-zinc-200 p-1 flex items-center justify-center shrink-0">
                        <img
                          src={step1QrDataUrl}
                          alt={`UPI QR preview for ${detectedUpiId}`}
                          className="w-full h-full object-contain"
                        />
                      </div>
                    ) : (
                      <div className="w-16 h-16 rounded-lg bg-white dark:bg-[#111B18] border border-dashed border-[#C9C4B4] dark:border-[#2B4038] flex items-center justify-center text-zinc-400 shrink-0">
                        <QrCode className="w-5 h-5" aria-hidden="true" />
                      </div>
                    )}
                    <div className="text-xs space-y-1">
                      {detectedUpiId ? (
                        <>
                          <p className="font-semibold text-[#141917] dark:text-[#F2F4F1]">
                            Scannable UPI QR ready ({detectedUpiId})
                          </p>
                          <p className="text-[#5C6761] dark:text-[#9CA9A3]">
                            {invoice.currency === 'INR' && totals.netPayable > 0
                              ? `Pre-fills ${formatCurrency(totals.netPayable, 'INR')} net payable in GPay, PhonePe, or Paytm.`
                              : 'Clients scan to pay your UPI ID directly (INR invoices pre-fill the exact amount).'}
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="font-medium text-[#2E3834] dark:text-[#E5EBE7]">
                            Waiting for a UPI ID
                          </p>
                          <p className="text-[#5C6761] dark:text-[#9CA9A3]">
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
                        <div className="w-16 h-16 rounded-lg bg-white border border-zinc-200 p-1 flex items-center justify-center shrink-0">
                          <img
                            src={invoice.bank.qrCodeDataUrl}
                            alt="Uploaded payment QR preview"
                            className="w-full h-full object-contain"
                          />
                        </div>
                      ) : (
                        <div className="w-16 h-16 rounded-lg bg-white dark:bg-[#111B18] border border-dashed border-[#C9C4B4] dark:border-[#2B4038] flex items-center justify-center text-zinc-400 shrink-0">
                          <QrCode className="w-5 h-5" aria-hidden="true" />
                        </div>
                      )}
                      <div className="text-xs space-y-0.5">
                        <p className="font-medium text-[#141917] dark:text-[#F2F4F1]">
                          {invoice.bank.qrCodeDataUrl
                            ? 'Custom QR active on your invoice'
                            : 'Upload your payment QR screenshot'}
                        </p>
                        <p className="text-[#5C6761] dark:text-[#9CA9A3]">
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
                      <label className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#141917] dark:text-[#F2F4F1] bg-white dark:bg-[#182621] border border-zinc-200 dark:border-[#2B4038] hover:bg-[#EBE7DC] dark:hover:bg-[#182621] rounded-lg transition-colors cursor-pointer">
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
                          className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#5C6761] dark:text-[#9CA9A3] hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {invoice.bank.qrMode === 'none' && (
                  <p className="text-xs text-[#5C6761] dark:text-[#9CA9A3]">
                    QR code is hidden from the invoice preview and PDF export.
                  </p>
                )}
              </div>
            </div>

            {/* Extra Sender Details Disclosure */}
            <div className="pt-2 border-t border-zinc-200/70 dark:border-[#20302A] space-y-4">
              <button
                type="button"
                onClick={() => setShowExtraSender((v) => !v)}
                aria-expanded={showExtraSender}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#49544F] dark:text-[#9CA9A3] hover:text-zinc-900 dark:hover:text-white cursor-pointer"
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
                      className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1.5"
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
                      className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1.5"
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
                      className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1.5"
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
                      className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1.5"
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
                      className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1.5"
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

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#DDD9CC] dark:border-[#20302A] text-xs text-[#5C6761] dark:text-[#9CA9A3]">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                Owner-only private vault · account numbers masked by default.
              </span>
              {onOpenVault && (
                <button
                  type="button"
                  onClick={onOpenVault}
                  className="font-medium text-[#0F3D34] dark:text-[#F2F4F1] underline underline-offset-2 cursor-pointer"
                >
                  Save or manage accounts
                </button>
              )}
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onSaveBankDefaults()}
                className="min-h-[38px] px-4 py-2 text-[13px] font-medium text-[#141917] dark:text-[#E5EBE7] border border-[#C9C4B4] dark:border-[#2B4038] hover:bg-[#EBE7DC] dark:hover:bg-[#182621] rounded-md transition-colors cursor-pointer"
              >
                Save to Profile
              </button>
              <button
                type="button"
                onClick={() => {
                  onSaveBankDefaults({ fromNextButton: true });
                  onSelectStep(2);
                }}
                className="min-h-[38px] inline-flex items-center gap-2 px-5 py-2 text-[13px] font-medium text-[#F7F5EF] dark:text-[#06130F] bg-[#0F3D34] dark:bg-[#34D399] hover:bg-[#165246] dark:hover:bg-[#6EE7B7] rounded-md transition-colors cursor-pointer"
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
                <h2 className="text-xl font-semibold text-[#0F3D34] dark:text-[#F2F4F1]">
                  Who is this invoice for?
                </h2>
                <p className="mt-1 text-sm text-[#5C6761] dark:text-[#9CA9A3]">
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
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F3D34] dark:text-[#F2F4F1] hover:text-blue-800 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                {showBriefParser ? 'Hide Auto-Fill' : 'Paste Email / DM to Auto-Fill'}
              </button>
            </div>

            {showBriefParser && (
              <div className="p-4 rounded-md bg-zinc-50 dark:bg-[#182621]/70 border border-[#DDD9CC] dark:border-[#20302A] space-y-3">
                <label
                  htmlFor="step2-brief-paste"
                  className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE]"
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
                    className="min-h-[36px] px-3 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleParseBrief}
                    className="min-h-[36px] px-3.5 py-1.5 text-xs font-medium text-white bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white rounded-lg transition-colors cursor-pointer"
                  >
                    Extract Contact Info
                  </button>
                </div>
              </div>
            )}

            {parseFeedback && (
              <p className="text-xs text-[#0F3D34] dark:text-[#F2F4F1] font-medium" role="status">
                {parseFeedback}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="step2-client-company"
                  className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1.5"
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
                  className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1.5"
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
                  className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1.5"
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
                  className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1.5"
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
                  className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1.5"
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

            <div className="pt-4 border-t border-zinc-200/70 dark:border-[#20302A] flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onSelectStep(1)}
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#2E3834] dark:text-[#E5EBE7] bg-[#EBE7DC] dark:bg-[#182621] hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                Back
              </button>
              <button
                type="button"
                onClick={() => onSelectStep(3)}
                className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-[#F7F5EF] dark:text-[#06130F] bg-[#0F3D34] dark:bg-[#34D399] hover:bg-[#165246] dark:hover:bg-[#6EE7B7] rounded-lg transition-colors cursor-pointer"
              >
                Next: Work &amp; Amount
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: WORK & PRICING */}
        {step === 3 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-semibold text-[#0F3D34] dark:text-[#F2F4F1]">
                What job or work did you complete?
              </h2>
              <p className="mt-1 text-sm text-[#5C6761] dark:text-[#9CA9A3]">
                Add the work done, quantity or hours, and rate. The preview updates live as you type.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label
                  htmlFor="step3-inv-number"
                  className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1.5"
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
                  className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1.5"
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
                  className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1.5"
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
                  className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1.5"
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
                className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1.5"
              >
                Job or Project Name (Optional)
              </label>
              <input
                id="step3-project-title"
                type="text"
                value={invoice.projectTitle}
                onChange={(e) =>
                  onChangeInvoice({ ...invoice, projectTitle: e.target.value })
                }
                placeholder="e.g. Wardrobe Carpentry, Electrical Fitting, Material Haul, or Shoot"
                className={inputClass}
              />
            </div>

            {/* Line Items */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#2E3834] dark:text-[#C9D3CE]">
                  Work Done / Line Items
                </span>
                <button
                  type="button"
                  onClick={addItem}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F3D34] dark:text-[#F2F4F1] bg-[#EBE7DC] dark:bg-[#182621] hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Add Work / Item
                </button>
              </div>

              {invoice.items.map((item, idx) => {
                const amount = calculateLineAmount(item);
                return (
                  <div
                    key={item.id}
                    className="p-4 rounded-md border border-[#DDD9CC] dark:border-[#20302A] bg-zinc-50/60 dark:bg-[#182621]/40 space-y-3"
                  >
                    <div className="flex items-start gap-2">
                      <div className="flex-1 space-y-2">
                        <input
                          id={`step3-item-desc-${item.id}`}
                          aria-label={`Item ${idx + 1} title`}
                          type="text"
                          value={item.description}
                          onChange={(e) =>
                            updateItem(item.id, { description: e.target.value })
                          }
                          placeholder={`Job, repair, trip, or service #${idx + 1}`}
                          className={compactInputClass}
                        />
                        <input
                          id={`step3-item-details-${item.id}`}
                          aria-label={`Item ${idx + 1} description`}
                          type="text"
                          value={item.details}
                          onChange={(e) =>
                            updateItem(item.id, { details: e.target.value })
                          }
                          placeholder="Optional detail (hours, units, materials, or trip notes)"
                          className="w-full min-h-[34px] px-3 py-1 text-xs bg-white dark:bg-[#182621] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg text-[#2E3834] dark:text-[#C9D3CE] placeholder:text-zinc-400 focus:outline-none focus:border-[#0F3D34] dark:focus:border-[#34D399]"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        aria-label={`Remove deliverable ${idx + 1}`}
                        className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-3 items-end">
                      <div>
                        <label
                          htmlFor={`step3-qty-${item.id}`}
                          className="block text-[11px] font-medium text-[#49544F] dark:text-[#9CA9A3] mb-1"
                        >
                          Qty
                        </label>
                        <NumericInput
                          id={`step3-qty-${item.id}`}
                          ariaLabel={`Deliverable ${idx + 1} quantity`}
                          min={0}
                          value={item.quantity}
                          placeholder="1"
                          onChange={(qty) => updateItem(item.id, { quantity: qty })}
                          className={`${compactInputClass} font-mono tabular-nums`}
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`step3-rate-${item.id}`}
                          className="block text-[11px] font-medium text-[#49544F] dark:text-[#9CA9A3] mb-1"
                        >
                          Rate
                        </label>
                        <NumericInput
                          id={`step3-rate-${item.id}`}
                          ariaLabel={`Deliverable ${idx + 1} rate`}
                          min={0}
                          value={item.rate}
                          placeholder="0"
                          onChange={(rate) => updateItem(item.id, { rate })}
                          className={`${compactInputClass} font-mono tabular-nums`}
                        />
                      </div>

                      <div className="text-right pb-2">
                        <span className="block text-[11px] text-[#5C6761] dark:text-[#9CA9A3]">
                          Total
                        </span>
                        <span className="text-sm font-semibold font-mono tabular-nums text-[#0F3D34] dark:text-[#F2F4F1]">
                          {formatCurrency(amount, invoice.currency)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Dedicated GST, Tax & TDS Section */}
            <div className="p-4 rounded-md border border-[#DDD9CC] dark:border-[#20302A] bg-zinc-50/70 dark:bg-[#182621]/40 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="block text-xs font-semibold text-[#141917] dark:text-[#F2F4F1]">
                    Taxes, GST &amp; TDS
                  </span>
                  <p className="text-[11px] text-[#5C6761] dark:text-[#9CA9A3]">
                    Add standard tax, Indian GST (CGST+SGST / IGST), or client TDS withholding.
                  </p>
                </div>

                <div
                  role="group"
                  aria-label="Tax calculation mode"
                  className="inline-flex p-0.5 bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg"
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
                          ? 'bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F]'
                          : 'text-[#49544F] dark:text-[#9CA9A3] hover:text-zinc-900 dark:hover:text-white'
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
                      className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1.5"
                    >
                      Tax Rate (%)
                    </label>
                    <NumericInput
                      id="step3-tax-rate"
                      min={0}
                      max={100}
                      value={invoice.taxRate}
                      placeholder="0"
                      onChange={(taxRate) =>
                        onChangeInvoice({ ...invoice, taxRate })
                      }
                      className={`${compactInputClass} font-mono tabular-nums`}
                    />
                  </div>
                  <p className="text-[11px] text-[#5C6761] dark:text-[#9CA9A3] pb-2">
                    Switch to <span className="font-medium">GST (India)</span> for CGST+SGST or IGST breakdown.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <span className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1.5">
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
                                ? 'border-zinc-900 dark:border-white bg-white dark:bg-[#111B18] text-[#0F3D34] dark:text-[#F2F4F1]'
                                : 'border-[#DDD9CC] dark:border-[#20302A] bg-white/60 dark:bg-[#111B18]/50 text-[#49544F] dark:text-[#9CA9A3]'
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
                        className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1.5"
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
                                ? 'bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F] border-transparent'
                                : 'bg-white dark:bg-[#111B18] text-[#2E3834] dark:text-[#C9D3CE] border-[#DDD9CC] dark:border-[#20302A]'
                            }`}
                          >
                            {slab}%
                          </button>
                        ))}
                        <NumericInput
                          id="step3-tax-rate"
                          ariaLabel="Custom GST rate percentage"
                          min={0}
                          max={100}
                          value={invoice.taxRate}
                          placeholder="0"
                          onChange={(taxRate) =>
                            onChangeInvoice({ ...invoice, taxRate })
                          }
                          className="w-16 min-h-[34px] px-2 py-1 text-xs font-mono tabular-nums bg-white dark:bg-[#182621] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg text-[#0F3D34] dark:text-[#F2F4F1] focus:outline-none focus:border-[#0F3D34] dark:focus:border-[#34D399]"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="step3-gstin"
                      className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1"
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
              <div className="pt-3 border-t border-[#DDD9CC] dark:border-[#20302A] space-y-3">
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
                    className="mt-0.5 w-4 h-4 rounded border-[#C9C4B4] dark:border-[#2B4038] text-zinc-900 cursor-pointer"
                  />
                  <span>
                    <span className="block text-xs font-semibold text-[#141917] dark:text-[#F2F4F1]">
                      Client deducts TDS (Tax Deducted at Source)
                    </span>
                    <span className="block text-[11px] text-[#5C6761] dark:text-[#9CA9A3]">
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
                            ? 'bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F] border-transparent'
                            : 'bg-white dark:bg-[#111B18] text-[#2E3834] dark:text-[#C9D3CE] border-[#DDD9CC] dark:border-[#20302A]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                    <div className="inline-flex items-center gap-1.5">
                      <label htmlFor="step3-tds-rate" className="text-[11px] text-[#5C6761] dark:text-[#9CA9A3]">
                        Custom %:
                      </label>
                      <NumericInput
                        id="step3-tds-rate"
                        min={0}
                        max={100}
                        value={invoice.tdsRate}
                        placeholder="0"
                        onChange={(tdsRate) =>
                          onChangeInvoice({ ...invoice, tdsRate })
                        }
                        className="w-16 min-h-[32px] px-2 py-1 text-xs font-mono tabular-nums bg-white dark:bg-[#182621] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg text-[#0F3D34] dark:text-[#F2F4F1] focus:outline-none focus:border-[#0F3D34] dark:focus:border-[#34D399]"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Plain-English GST & TDS Instructions */}
              <div className="pt-2 border-t border-[#DDD9CC] dark:border-[#20302A] space-y-2.5">
                <button
                  type="button"
                  onClick={() => setShowTaxGuide((v) => !v)}
                  aria-expanded={showTaxGuide}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F3D34] dark:text-[#F2F4F1] hover:underline cursor-pointer"
                >
                  <Info className="w-3.5 h-3.5" aria-hidden="true" />
                  {showTaxGuide
                    ? 'Hide GST & TDS guide'
                    : 'How GST & TDS affect your payout'}
                </button>

                {showTaxGuide && (
                  <div className="p-3.5 rounded-lg bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] space-y-2.5 text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    <p>
                      <span className="font-semibold text-[#0F3D34] dark:text-[#F2F4F1]">
                        1. When GST applies:
                      </span>{' '}
                      Add GST only if you are GST-registered. Bill{' '}
                      <span className="font-medium">CGST + SGST</span> (split 50/50) when your client is in the same state, or{' '}
                      <span className="font-medium">IGST</span> for another state or exports. Your client pays this GST to you, and you remit it to the government.
                    </p>
                    <p>
                      <span className="font-semibold text-[#0F3D34] dark:text-[#F2F4F1]">
                        2. How TDS works:
                      </span>{' '}
                      Business clients deduct TDS (typically <span className="font-medium">10% under Sec 194J</span> for creators/consultants, or <span className="font-medium">1–2% under Sec 194C</span> for contractors) strictly on your{' '}
                      <span className="font-medium">pre-GST base fee</span>—never on top of GST—and deposit it against your PAN (claimable in Form 26AS / AIS).
                    </p>
                    <div className="pt-2 border-t border-zinc-200/70 dark:border-[#20302A] grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono tabular-nums">
                      <div>
                        <span className="block text-zinc-400 font-sans">Base Fee</span>
                        <span className="font-semibold text-[#141917] dark:text-[#E5EBE7]">
                          {formatCurrency(totals.taxableAmount, invoice.currency)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-zinc-400 font-sans">
                          + {invoice.taxMode === 'gst' ? 'GST' : 'Tax'}
                        </span>
                        <span className="font-semibold text-[#141917] dark:text-[#E5EBE7]">
                          {formatCurrency(totals.taxAmount, invoice.currency)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-zinc-400 font-sans">− TDS</span>
                        <span className="font-semibold text-[#141917] dark:text-[#E5EBE7]">
                          {formatCurrency(totals.tdsAmount, invoice.currency)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-zinc-400 font-sans">Net to Bank</span>
                        <span className="font-bold text-[#0F3D34] dark:text-[#F2F4F1]">
                          {formatCurrency(totals.netPayable, invoice.currency)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Optional Discount, Terms & Notes Disclosure */}
            <div className="pt-2 border-t border-zinc-200/70 dark:border-[#20302A] space-y-4">
              <button
                type="button"
                onClick={() => setShowDiscountAndNotes((v) => !v)}
                aria-expanded={showDiscountAndNotes}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#49544F] dark:text-[#9CA9A3] hover:text-zinc-900 dark:hover:text-white cursor-pointer"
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
                        className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1.5"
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
                        className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1.5"
                      >
                        Discount
                      </label>
                      <NumericInput
                        id="step3-discount-val"
                        min={0}
                        value={invoice.discountValue}
                        placeholder="0"
                        onChange={(discountValue) =>
                          onChangeInvoice({ ...invoice, discountValue })
                        }
                        className={`${compactInputClass} font-mono tabular-nums`}
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="step3-terms"
                      className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1.5"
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
                      className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1.5"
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

            <div className="pt-4 border-t border-zinc-200/70 dark:border-[#20302A] flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onSelectStep(2)}
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#2E3834] dark:text-[#E5EBE7] bg-[#EBE7DC] dark:bg-[#182621] hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                Back
              </button>
              <button
                type="button"
                onClick={() => onSelectStep(4)}
                className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-[#F7F5EF] dark:text-[#06130F] bg-[#0F3D34] dark:bg-[#34D399] hover:bg-[#165246] dark:hover:bg-[#6EE7B7] rounded-lg transition-colors cursor-pointer"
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
              <h2 className="text-xl font-semibold text-[#0F3D34] dark:text-[#F2F4F1]">
                Pick a design &amp; send the invoice
              </h2>
              <p className="mt-1 text-sm text-[#5C6761] dark:text-[#9CA9A3]">
                Choose a layout, customize your palette, and export or send the actual invoice PDF/image.
              </p>
            </div>

            {/* 24 Architecturally Distinct Templates */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#2E3834] dark:text-[#C9D3CE]">
                  Design Template ({TEMPLATE_OPTIONS.length} Layouts)
                </span>
                {onOpenTemplatesGallery && (
                  <button
                    type="button"
                    onClick={onOpenTemplatesGallery}
                    className="text-xs font-medium text-[#0F3D34] dark:text-[#F2F4F1] underline decoration-zinc-300 dark:decoration-zinc-700 underline-offset-2 hover:underline cursor-pointer"
                  >
                    Browse full gallery
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2 max-h-[296px] overflow-y-auto pr-1">
                {TEMPLATE_OPTIONS.map((tpl) => {
                  const isSelected = invoice.templateId === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        const isDarkTpl =
                          tpl.id === 'nocturne' ||
                          tpl.id === 'cyber-neon' ||
                          tpl.id === 'retro-arcade' ||
                          tpl.id === 'acid-zine';
                        const wasDarkTpl =
                          invoice.templateId === 'nocturne' ||
                          invoice.templateId === 'cyber-neon' ||
                          invoice.templateId === 'retro-arcade' ||
                          invoice.templateId === 'acid-zine';
                        onChangeInvoice({
                          ...invoice,
                          templateId: tpl.id as TemplateId,
                          surfaceTone: isDarkTpl
                            ? 'dark'
                            : wasDarkTpl
                            ? 'light'
                            : invoice.surfaceTone,
                        });
                      }}
                      aria-pressed={isSelected}
                      className={`text-left p-2.5 rounded-md border transition-[border-color,background-color,transform] duration-150 hover:-translate-y-0.5 active:scale-[0.97] cursor-pointer space-y-1.5 ${
                        isSelected
                          ? 'border-zinc-900 dark:border-white bg-zinc-50 dark:bg-[#182621]'
                          : 'border-[#DDD9CC] dark:border-[#20302A] bg-white dark:bg-[#111B18] hover:border-zinc-300 dark:hover:border-zinc-700'
                      }`}
                    >
                      <TemplateMiniWireframe id={tpl.id} />
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold text-[#0F3D34] dark:text-[#F2F4F1] truncate">
                          {tpl.name}
                        </span>
                        {isSelected && (
                          <Check
                            className="w-3.5 h-3.5 text-[#0F3D34] dark:text-[#F2F4F1] shrink-0"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                      <p className="text-[11px] text-[#5C6761] dark:text-[#9CA9A3] line-clamp-1">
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
                <span className="text-xs font-semibold text-[#2E3834] dark:text-[#C9D3CE]">
                  Brand Palette &amp; Sheet Tone
                </span>
                <div
                  role="group"
                  aria-label="Invoice sheet tone"
                  className="inline-flex p-0.5 bg-[#EBE7DC] dark:bg-[#182621] rounded-lg"
                >
                  <button
                    type="button"
                    onClick={() =>
                      onChangeInvoice({ ...invoice, surfaceTone: 'light' })
                    }
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer transition-colors ${
                      invoice.surfaceTone === 'light' &&
                      invoice.templateId !== 'nocturne' &&
                      invoice.templateId !== 'cyber-neon' &&
                      invoice.templateId !== 'retro-arcade'
                        ? 'bg-white dark:bg-[#182621] text-[#0F3D34] dark:text-[#F2F4F1] shadow-xs'
                        : 'text-[#49544F] dark:text-[#9CA9A3]'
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
                      invoice.surfaceTone === 'dark' ||
                      invoice.templateId === 'nocturne' ||
                      invoice.templateId === 'cyber-neon' ||
                      invoice.templateId === 'retro-arcade'
                        ? 'bg-zinc-900 text-white shadow-xs'
                        : 'text-[#49544F] dark:text-[#9CA9A3]'
                    }`}
                  >
                    Dark Sheet
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-6 sm:grid-cols-8 gap-2">
                {CURATED_SWATCHES.map((swatch) => {
                  const selected =
                    invoice.customAccentHex.toUpperCase() === swatch.hex.toUpperCase() ||
                    (swatch.accentId !== 'custom' && invoice.accentColor === swatch.accentId);
                  return (
                    <button
                      key={`${swatch.accentId}-${swatch.hex}`}
                      type="button"
                      onClick={() =>
                        onChangeInvoice({
                          ...invoice,
                          accentColor: swatch.accentId,
                          customAccentHex: swatch.hex,
                        })
                      }
                      title={swatch.label}
                      aria-label={`Color ${swatch.label}`}
                      aria-pressed={selected}
                      className={`group flex flex-col items-center gap-1 p-1.5 rounded-lg border transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#0F3D34] dark:border-[#34D399] bg-[#E5ECE8]/50 dark:bg-[#182621]'
                          : 'border-[#DDD9CC] dark:border-[#20302A] bg-white dark:bg-[#111B18] hover:border-[#0F3D34]/40'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="w-6 h-6 rounded-full border border-black/15 flex items-center justify-center"
                        style={{ backgroundColor: swatch.hex }}
                      >
                        {selected && (
                          <Check
                            className="w-3 h-3"
                            style={{ color: getContrastingTextHex(swatch.hex) }}
                            aria-hidden="true"
                          />
                        )}
                      </span>
                      <span className="text-[9px] leading-none text-[#49544F] dark:text-[#9CA9A3] truncate w-full text-center">
                        {swatch.label.split(' ')[1] || swatch.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {/* Custom Hex Color Picker */}
                <label
                  className={`min-h-[34px] inline-flex items-center gap-2 px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    invoice.accentColor === 'custom'
                      ? 'border-[#0F3D34] dark:border-[#34D399] bg-zinc-50 dark:bg-[#182621] text-[#0F3D34] dark:text-[#F2F4F1]'
                      : 'border-[#DDD9CC] dark:border-[#20302A] bg-white dark:bg-[#111B18] text-[#2E3834] dark:text-[#C9D3CE]'
                  }`}
                >
                  <Palette className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Custom hex</span>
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

              {/* Document UI & Typography Options */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
                <div className="space-y-1">
                  <label htmlFor="step4-font-style" className="block text-[11px] font-medium text-[#5C6761] dark:text-[#9CA9A3]">
                    Typography
                  </label>
                  <select
                    id="step4-font-style"
                    value={invoice.fontStyle || 'sans'}
                    onChange={(e) =>
                      onChangeInvoice({
                        ...invoice,
                        fontStyle: e.target.value as InvoiceFontStyle,
                        updatedAt: new Date().toISOString(),
                      })
                    }
                    className="w-full min-h-[34px] px-2 py-1 text-xs font-medium bg-white dark:bg-[#182621] border border-[#DDD9CC] dark:border-[#2B4038] rounded-md text-[#0F3D34] dark:text-[#F2F4F1]"
                  >
                    <option value="sans">Modern Sans</option>
                    <option value="serif">Editorial Serif</option>
                    <option value="mono">Technical Mono</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="step4-density" className="block text-[11px] font-medium text-[#5C6761] dark:text-[#9CA9A3]">
                    Spacing
                  </label>
                  <select
                    id="step4-density"
                    value={invoice.sheetDensity || 'balanced'}
                    onChange={(e) =>
                      onChangeInvoice({
                        ...invoice,
                        sheetDensity: e.target.value as SheetDensity,
                        updatedAt: new Date().toISOString(),
                      })
                    }
                    className="w-full min-h-[34px] px-2 py-1 text-xs font-medium bg-white dark:bg-[#182621] border border-[#DDD9CC] dark:border-[#2B4038] rounded-md text-[#0F3D34] dark:text-[#F2F4F1]"
                  >
                    <option value="airy">Airy</option>
                    <option value="balanced">Balanced</option>
                    <option value="compact">Compact</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="step4-corners" className="block text-[11px] font-medium text-[#5C6761] dark:text-[#9CA9A3]">
                    Corners
                  </label>
                  <select
                    id="step4-corners"
                    value={invoice.cornerStyle || 'rounded'}
                    onChange={(e) =>
                      onChangeInvoice({
                        ...invoice,
                        cornerStyle: e.target.value as CornerStyle,
                        updatedAt: new Date().toISOString(),
                      })
                    }
                    className="w-full min-h-[34px] px-2 py-1 text-xs font-medium bg-white dark:bg-[#182621] border border-[#DDD9CC] dark:border-[#2B4038] rounded-md text-[#0F3D34] dark:text-[#F2F4F1]"
                  >
                    <option value="rounded">Soft Rounded</option>
                    <option value="sharp">Sharp Print</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="step4-accent-bar" className="block text-[11px] font-medium text-[#5C6761] dark:text-[#9CA9A3]">
                    Top Accent Bar
                  </label>
                  <button
                    id="step4-accent-bar"
                    type="button"
                    onClick={() =>
                      onChangeInvoice({
                        ...invoice,
                        showAccentBar: invoice.showAccentBar === false ? true : false,
                        updatedAt: new Date().toISOString(),
                      })
                    }
                    aria-pressed={invoice.showAccentBar !== false}
                    className={`w-full min-h-[34px] px-2.5 py-1 text-xs font-medium rounded-md border cursor-pointer transition-colors ${
                      invoice.showAccentBar !== false
                        ? 'border-[#0F3D34] dark:border-[#34D399] bg-[#E5ECE8]/60 dark:bg-[#182621] text-[#0F3D34] dark:text-[#F2F4F1]'
                        : 'border-[#DDD9CC] dark:border-[#2B4038] bg-white dark:bg-[#111B18] text-[#5C6761] dark:text-[#9CA9A3]'
                    }`}
                  >
                    {invoice.showAccentBar !== false ? 'Shown' : 'Hidden'}
                  </button>
                </div>
              </div>
            </div>

            <hr className="border-zinc-200/70 dark:border-[#20302A]" />

            {/* PRIMARY ACTION: Save to Saved Invoices */}
            <div className="space-y-3">
              <span className="block text-xs font-semibold text-[#2E3834] dark:text-[#C9D3CE]">
                Save to Your Invoices
              </span>
              <button
                type="button"
                onClick={onSaveInvoiceToHistory}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#F7F5EF] dark:text-[#06130F] bg-[#0F3D34] dark:bg-[#34D399] hover:bg-[#165246] dark:hover:bg-[#6EE7B7] rounded-lg transition-colors cursor-pointer shadow-sm"
              >
                <BookmarkPlus className="w-4 h-4" aria-hidden="true" />
                Save Invoice to Saved Invoices
              </button>
              <p className="text-[11px] text-[#5C6761] dark:text-[#9CA9A3]">
                Register this invoice first so you can revisit it anytime, track partial or full payments, turn on auto-reminders, or manually send a follow-up later.
              </p>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void onDownloadPdf()}
                  disabled={isExportingPdf}
                  className="min-h-[38px] flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2E3834] dark:text-[#E5EBE7] bg-white dark:bg-[#182621] border border-[#DDD9CC] dark:border-[#2B4038] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#20302A] disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  {isExportingPdf ? 'Preparing PDF...' : 'Download PDF'}
                </button>
                <button
                  type="button"
                  onClick={() => void onSharePdfFile()}
                  disabled={isExportingPdf}
                  title="Share or save PDF to Apple Files / iCloud Drive"
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2E3834] dark:text-[#E5EBE7] bg-white dark:bg-[#182621] border border-[#DDD9CC] dark:border-[#2B4038] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#20302A] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Share
                </button>
                <button
                  type="button"
                  onClick={onPrintPdf}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2E3834] dark:text-[#E5EBE7] bg-white dark:bg-[#182621] border border-[#DDD9CC] dark:border-[#2B4038] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#20302A] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                  Print
                </button>
              </div>
            </div>

            <hr className="border-zinc-200/70 dark:border-[#20302A]" />

            {/* Payments & Direct Link */}
            <div className="p-4 rounded-md bg-zinc-50 dark:bg-[#182621]/50 border border-[#DDD9CC] dark:border-[#20302A] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-[#2E3834] dark:text-[#C9D3CE]" aria-hidden="true" />
                  <span className="text-xs font-semibold text-[#141917] dark:text-[#F2F4F1]">
                    Direct Payment Link &amp; Receipts
                  </span>
                </div>
                {onOpenPayments && (
                  <button
                    type="button"
                    onClick={onOpenPayments}
                    className="text-xs font-medium text-[#0F3D34] dark:text-[#34D399] hover:underline cursor-pointer"
                  >
                    Manage Payments
                  </button>
                )}
              </div>

              {safePaymentLink ? (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] text-xs">
                  <span className="font-mono text-[#2E3834] dark:text-[#E5EBE7] truncate max-w-[320px]">
                    {safePaymentLink}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={safePaymentLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[#0F3D34] dark:text-[#F2F4F1] hover:underline"
                    >
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      Open
                    </a>
                    <button
                      type="button"
                      onClick={() => void copyText(safePaymentLink, 'email')}
                      className="text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                    >
                      Copy
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#5C6761] dark:text-[#9CA9A3]">
                  Want to include a PayPal, Wise, or bank payment URL? Add it in Step 1 or inside Manage Payments.
                </p>
              )}
            </div>

            <hr className="border-zinc-200/70 dark:border-[#20302A]" />

            {/* Multi-Channel Invoice Dispatch: Email, WhatsApp & Messages (SMS) */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="block text-xs font-semibold uppercase tracking-[0.06em] text-[#5C6761] dark:text-[#9CA9A3]">
                    Send Invoice &amp; Follow-Ups
                  </span>
                  <p className="mt-1 text-xs text-[#5C6761] dark:text-[#9CA9A3]">
                    Send straight via Gmail, WhatsApp, or normal Messages (SMS / iMessage) with your PDF ready to share.
                  </p>
                </div>
                {onOpenFollowUps && (
                  <button
                    type="button"
                    onClick={onOpenFollowUps}
                    className="text-xs font-medium text-[#0F3D34] dark:text-[#F2F4F1] underline underline-offset-2 cursor-pointer"
                  >
                    Follow-up schedule
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#2E3834] dark:text-[#C9D3CE]">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={automationConfig.autoSendOnFinalize}
                    onChange={(e) =>
                      onUpdateAutomationConfig({
                        ...automationConfig,
                        autoSendOnFinalize: e.target.checked,
                      })
                    }
                    className="w-3.5 h-3.5 rounded border-[#C9C4B4] dark:border-[#2B4038]"
                  />
                  Auto-send when finalizing
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={automationConfig.enableScheduledReminders}
                    onChange={(e) =>
                      onUpdateAutomationConfig({
                        ...automationConfig,
                        enableScheduledReminders: e.target.checked,
                      })
                    }
                    className="w-3.5 h-3.5 rounded border-[#C9C4B4] dark:border-[#2B4038]"
                  />
                  Schedule automatic reminders
                </label>
              </div>

              {/* Email row */}
              <div className="py-4 border-t border-[#DDD9CC] dark:border-[#20302A] space-y-3">
                <div>
                  <label
                    htmlFor="step4-email-to"
                    className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1"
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
                <div className="flex flex-wrap items-center gap-2.5">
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
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-lg transition-colors bg-zinc-900 dark:bg-zinc-100 hover:bg-[#165246] dark:hover:bg-[#6EE7B7] text-white dark:text-zinc-950 disabled:opacity-40 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    {automationConfig.preferredEmailEngine === 'email-api' &&
                    automationCapabilities.emailApiConfigured
                      ? 'Send Invoice + PDF Automatically'
                      : 'Send via Gmail + PDF'}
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
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#C9C4B4] dark:border-[#2B4038] text-[#0F3D34] dark:text-[#F2F4F1] hover:bg-[#EBE7DC] dark:hover:bg-[#182621] disabled:opacity-40 transition-colors cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" aria-hidden="true" />
                        Send via Auto Email
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() =>
                      void copyText(
                        `Subject: ${emailPayload.subject}\n\n${emailPayload.body}`,
                        'email'
                      )
                    }
                    className="min-h-[34px] inline-flex items-center gap-1 px-2.5 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                  >
                    {copiedState === 'email' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        Copy text
                      </>
                    )}
                  </button>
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
                    className="text-[11px] text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 underline underline-offset-2 disabled:opacity-40 cursor-pointer"
                  >
                    Share to Email app
                  </button>
                </div>
              </div>

              {/* Phone Channels: WhatsApp + Normal Messages (SMS / iMessage) */}
              <div className="py-4 border-t border-[#DDD9CC] dark:border-[#20302A] space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="step4-wa-phone"
                      className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1"
                    >
                      Client Phone (WhatsApp &amp; Messages)
                    </label>
                    <input
                      id="step4-wa-phone"
                      type="tel"
                      value={recipientPhone}
                      onChange={(e) => setRecipientPhone(e.target.value)}
                      placeholder="+91 98765 43210 or +1 310 555 0198"
                      className={`${compactInputClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="step4-wa-country"
                      className="block text-xs font-medium text-[#2E3834] dark:text-[#C9D3CE] mb-1"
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

                {/* WhatsApp actions */}
                <div className="space-y-2">
                  <span className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-emerald-800 dark:text-emerald-400">
                    WhatsApp
                  </span>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {automationCapabilities.whatsappCloudConfigured ? (
                      <button
                        type="button"
                        disabled={!waPayload.phoneDigits || isExportingPdf}
                        onClick={() =>
                          void onAutoSendWhatsAppApi({
                            toDigits: waPayload.phoneDigits,
                            caption: waPayload.message,
                          })
                        }
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 rounded-lg transition-colors cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        Send via WhatsApp + PDF
                      </button>
                    ) : (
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
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 rounded-lg transition-colors cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        Send on WhatsApp + PDF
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
                          format: 'png',
                        })
                      }
                      className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#DDD9CC] dark:border-[#2B4038] text-[#2E3834] dark:text-[#E5EBE7] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621] disabled:opacity-40 cursor-pointer"
                    >
                      Share card (.png)
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyText(waPayload.message, 'wa')}
                      className="min-h-[34px] inline-flex items-center gap-1 px-2 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                    >
                      {copiedState === 'wa' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          Copy text
                        </>
                      )}
                    </button>
                    {!automationCapabilities.whatsappCloudConfigured && (
                      <button
                        type="button"
                        onClick={onOpenIntegrations}
                        className="text-[11px] text-[#5C6761] dark:text-[#9CA9A3] hover:text-[#0F3D34] dark:hover:text-[#F2F4F1] underline underline-offset-2 cursor-pointer"
                      >
                        Messaging setup
                      </button>
                    )}
                  </div>
                </div>

                {/* Normal Messages (SMS / iMessage) actions */}
                <div className="pt-3 border-t border-zinc-200/70 dark:border-[#20302A] space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[#0F3D34] dark:text-[#34D399]">
                      Messages (SMS / iMessage)
                    </span>
                    <span className="text-[11px] text-[#6F7A74] dark:text-[#72807A]">
                      Works directly with Android Messages &amp; iMessage
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={isExportingPdf}
                      onClick={() =>
                        void onShareAttachmentToChannel({
                          title: `Invoice ${invoice.invoiceNumber || ''}`,
                          text: smsPayload.message,
                          fallbackHref: smsPayload.smsHref,
                          channelLabel: 'Messages',
                          format: 'pdf',
                        })
                      }
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-lg bg-[#0F3D34] dark:bg-[#34D399] hover:bg-[#165246] dark:hover:bg-[#6EE7B7] text-[#F7F5EF] dark:text-[#06130F] disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                      Send via Messages + PDF
                    </button>
                    <a
                      href={smsPayload.smsHref}
                      className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#DDD9CC] dark:border-[#2B4038] bg-white dark:bg-[#182621] text-[#2E3834] dark:text-[#E5EBE7] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#20302A] transition-colors"
                    >
                      Open SMS text
                    </a>
                    <button
                      type="button"
                      onClick={() => void copyText(smsPayload.message, 'sms')}
                      className="min-h-[34px] inline-flex items-center gap-1 px-2 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                    >
                      {copiedState === 'sms' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          Copy SMS
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-zinc-200/70 dark:border-[#20302A] flex items-center justify-between">
              <button
                type="button"
                onClick={() => onSelectStep(3)}
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#2E3834] dark:text-[#E5EBE7] bg-[#EBE7DC] dark:bg-[#182621] hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                Back to Items
              </button>
            </div>
          </div>
        )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
