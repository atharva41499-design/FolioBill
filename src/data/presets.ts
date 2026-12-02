import { ACCENT_COLORS } from '../utils/colorPalette';
import type {
  AccentColorId,
  BankDetails,
  InvoiceData,
  SenderProfile,
  SurfaceTone,
  TemplateId,
} from '../types/invoice';

export { ACCENT_COLORS };

export const TEMPLATE_OPTIONS: Array<{
  id: TemplateId;
  name: string;
  audience: string;
  description: string;
  tag: string;
}> = [
  {
    id: 'editorial',
    name: 'Editorial Studio',
    audience: 'Photographers, Stylists & Agencies',
    description: 'Serif display masthead with hairline dividers and airy whitespace.',
    tag: 'Serif',
  },
  {
    id: 'creator',
    name: 'Creator Bold',
    audience: 'Micro-Influencers & UGC Creators',
    description: 'Full-bleed color banner header with vibrant brand bar and social strip.',
    tag: 'Banner',
  },
  {
    id: 'sidebar',
    name: 'Split Sidebar',
    audience: 'Creative Directors & Studios',
    description: 'Vertical colored side column holding logo, brand info & bank details.',
    tag: '2-Column',
  },
  {
    id: 'swiss',
    name: 'Swiss Grid',
    audience: 'Designers, Architects & Tech',
    description: 'Geometric block header, bold rules & colored ledger table header.',
    tag: 'Geometric',
  },
  {
    id: 'pastel',
    name: 'Soft Studio',
    audience: 'Boutiques, Wellness & Lifestyle',
    description: 'Rounded tinted cards, soft accent panels & modern approachable layout.',
    tag: 'Carded',
  },
  {
    id: 'nocturne',
    name: 'Nocturne Dark',
    audience: 'Video Editors, 3D & Nightlife',
    description: 'Sleek dark obsidian sheet with luminous accent headers and dark remittance card.',
    tag: 'Dark Sheet',
  },
  {
    id: 'classic',
    name: 'Classic Ledger',
    audience: 'Small Businesses & Consultants',
    description: 'Double-ruled formal accounting layout with shaded header & framed total.',
    tag: 'Formal',
  },
  {
    id: 'minimal',
    name: 'Minimalist Mono',
    audience: 'Developers, Writers & Advisors',
    description: 'Clean typographic grid with subtle tinted metadata bar & tabular figures.',
    tag: 'Minimal',
  },
];

export const EMPTY_BANK_DETAILS: BankDetails = {
  accountHolder: '',
  bankName: '',
  accountNumber: '',
  routingCode: '',
  accountType: 'Checking',
  upiOrHandle: '',
  bankBranchOrAddress: '',
  qrMode: 'auto',
  qrCodeDataUrl: '',
};

export const EMPTY_SENDER_PROFILE: SenderProfile = {
  businessName: '',
  tagline: '',
  email: '',
  phone: '',
  address: '',
  taxId: '',
  websiteOrSocial: '',
  logoDataUrl: '',
};

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function getDueDateIso(daysAhead = 14): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return d.toISOString().slice(0, 10);
}

export function createBlankInvoice(
  savedBank?: BankDetails,
  savedSender?: SenderProfile,
  invoiceNumber = 'INV-001',
  templateId: TemplateId = 'editorial',
  accentColor: AccentColorId = 'cobalt',
  customAccentHex = '#1D4ED8',
  surfaceTone: SurfaceTone = 'light'
): InvoiceData {
  return {
    id: `inv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    invoiceNumber,
    issueDate: getTodayIso(),
    dueDate: getDueDateIso(14),
    currency: 'USD',
    projectTitle: '',
    sender: {
      ...EMPTY_SENDER_PROFILE,
      ...(savedSender || {}),
    },
    client: {
      name: '',
      company: '',
      email: '',
      phone: '',
      address: '',
    },
    bank: {
      ...EMPTY_BANK_DETAILS,
      ...(savedBank || {}),
    },
    items: [
      {
        id: 'item_1',
        description: '',
        details: '',
        quantity: 1,
        rate: 0,
      },
    ],
    discountType: 'percent',
    discountValue: 0,
    taxRate: 0,
    taxMode: 'simple',
    gstRegime: 'cgst_sgst',
    tdsEnabled: false,
    tdsRate: 10,
    notes: '',
    paymentTerms: 'Payment due within 14 days via bank transfer.',
    templateId,
    accentColor,
    customAccentHex,
    surfaceTone,
    status: 'draft',
    exportedAt: '',
    paidAt: '',
    updatedAt: new Date().toISOString(),
  };
}

export function createInfluencerSampleInvoice(
  savedBank?: BankDetails,
  savedSender?: SenderProfile
): InvoiceData {
  const hasSavedBank =
    savedBank &&
    (savedBank.bankName.trim() ||
      savedBank.accountNumber.trim() ||
      savedBank.accountHolder.trim());

  const hasSavedSender =
    savedSender && (savedSender.businessName.trim() || savedSender.email.trim());

  return {
    id: `inv_sample_creator_${Date.now()}`,
    invoiceNumber: 'INV-2026-014',
    issueDate: getTodayIso(),
    dueDate: getDueDateIso(14),
    currency: 'USD',
    projectTitle: 'Holiday Skincare Launch — Reels & Story Package',
    sender: hasSavedSender
      ? { ...EMPTY_SENDER_PROFILE, ...savedSender }
      : {
          businessName: 'Maya Lin Creative',
          tagline: 'UGC Creator & Lifestyle Partnerships',
          email: 'maya@mayalin.studio',
          phone: '+1 415 555 0143',
          address: '742 Valencia St, San Francisco, CA 94110',
          taxId: '',
          websiteOrSocial: '@mayalin.creates',
          logoDataUrl: savedSender?.logoDataUrl || '',
        },
    client: {
      name: 'Elena Rostova',
      company: 'Solstice Botanicals LLC',
      email: 'partnerships@solsticebotanicals.com',
      phone: '+1 310 555 0198',
      address: '890 Abbot Kinney Blvd, Venice, CA 90291',
    },
    bank: hasSavedBank
      ? { ...EMPTY_BANK_DETAILS, ...savedBank }
      : {
          accountHolder: 'Maya Lin Creative LLC',
          bankName: 'Mercury / Choice Financial Group',
          accountNumber: '202499817402',
          routingCode: '091311229',
          accountType: 'Business Checking',
          upiOrHandle: 'maya@mayalin.studio (Zelle)',
          bankBranchOrAddress: 'San Francisco, CA',
          qrMode: 'auto',
          qrCodeDataUrl: '',
        },
    items: [
      {
        id: 'item_creator_1',
        description: '2x Instagram Reels (60s Vertical Video)',
        details: 'Concept, scripting, filming, color grading & 30-day organic posting',
        quantity: 2,
        rate: 650,
      },
      {
        id: 'item_creator_2',
        description: '4-Frame Instagram Story Sequence with Link Sticker',
        details: 'Unboxing + morning routine integration',
        quantity: 1,
        rate: 300,
      },
      {
        id: 'item_creator_3',
        description: '90-Day Paid Usage & Whitelisting Rights',
        details: 'Raw 4K clean-feed assets delivered via Drive',
        quantity: 1,
        rate: 450,
      },
    ],
    discountType: 'percent',
    discountValue: 0,
    taxRate: 0,
    taxMode: 'simple',
    gstRegime: 'cgst_sgst',
    tdsEnabled: false,
    tdsRate: 10,
    notes:
      'Campaign assets delivered and approved. Please reference INV-2026-014 on your wire/ACH transfer.',
    paymentTerms: 'Net 14 days from issue date.',
    templateId: 'creator',
    accentColor: 'plum',
    customAccentHex: '#6D28D9',
    surfaceTone: 'light',
    status: 'draft',
    exportedAt: '',
    paidAt: '',
    updatedAt: new Date().toISOString(),
  };
}

export function createSmallBusinessSampleInvoice(
  savedBank?: BankDetails,
  savedSender?: SenderProfile
): InvoiceData {
  const hasSavedBank =
    savedBank &&
    (savedBank.bankName.trim() ||
      savedBank.accountNumber.trim() ||
      savedBank.accountHolder.trim());

  const hasSavedSender =
    savedSender && (savedSender.businessName.trim() || savedSender.email.trim());

  return {
    id: `inv_sample_biz_${Date.now()}`,
    invoiceNumber: 'INV-1042',
    issueDate: getTodayIso(),
    dueDate: getDueDateIso(15),
    currency: 'USD',
    projectTitle: 'Monthly Brand Identity & Packaging Retainer',
    sender: hasSavedSender
      ? { ...EMPTY_SENDER_PROFILE, ...savedSender }
      : {
          businessName: 'Alder & Co. Design',
          tagline: 'Small Business Branding Studio',
          email: 'billing@alderandco.design',
          phone: '+1 212 555 0175',
          address: '45 Crosby St, Suite 4B, New York, NY 10012',
          taxId: 'EIN 84-2910482',
          websiteOrSocial: 'alderandco.design',
          logoDataUrl: savedSender?.logoDataUrl || '',
        },
    client: {
      name: 'Marcus Vance',
      company: 'Hearthstone Roasters',
      email: 'accounts@hearthstoneroasters.com',
      phone: '+1 503 555 0164',
      address: '1218 NW Glisan St, Portland, OR 97209',
    },
    bank: hasSavedBank
      ? { ...EMPTY_BANK_DETAILS, ...savedBank }
      : {
          accountHolder: 'Alder & Co. Design LLC',
          bankName: 'Chase Business Banking',
          accountNumber: '884102938471',
          routingCode: '021000021',
          accountType: 'Business Checking',
          upiOrHandle: '',
          bankBranchOrAddress: 'New York, NY',
          qrMode: 'auto',
          qrCodeDataUrl: '',
        },
    items: [
      {
        id: 'item_biz_1',
        description: 'Holiday Blend Coffee Bag Packaging Design',
        details: 'Print-ready dielines, typography & foil stamp specs (3 SKUs)',
        quantity: 3,
        rate: 420,
      },
      {
        id: 'item_biz_2',
        description: 'Wholesale Line Sheet PDF & Menu Update',
        details: 'Interactive PDF + print export',
        quantity: 1,
        rate: 380,
      },
    ],
    discountType: 'fixed',
    discountValue: 100,
    taxRate: 0,
    taxMode: 'simple',
    gstRegime: 'cgst_sgst',
    tdsEnabled: false,
    tdsRate: 10,
    notes: 'Loyalty retainer credit ($100) applied. Thank you for partnering with us!',
    paymentTerms: 'Due within 15 days via ACH or Wire.',
    templateId: 'sidebar',
    accentColor: 'emerald',
    customAccentHex: '#0F766E',
    surfaceTone: 'light',
    status: 'draft',
    exportedAt: '',
    paidAt: '',
    updatedAt: new Date().toISOString(),
  };
}
