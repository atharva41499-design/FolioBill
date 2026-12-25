import { ACCENT_COLORS } from '../utils/colorPalette';
import type {
  AccentColorId,
  BankDetails,
  InvoiceData,
  SenderProfile,
  SurfaceTone,
  TemplateCategory,
  TemplateId,
} from '../types/invoice';

export { ACCENT_COLORS };

export const TEMPLATE_OPTIONS: Array<{
  id: TemplateId;
  name: string;
  category: TemplateCategory;
  audience: string;
  description: string;
  tag: string;
  defaultAccent?: AccentColorId;
  defaultHex?: string;
  defaultTone?: SurfaceTone;
}> = [
  {
    id: 'cyber-neon',
    name: 'Cyber Neon',
    category: 'Dark',
    audience: 'Streamers, DJs, Gaming & Nightlife',
    description: 'Pitch-black obsidian canvas with electric neon glow borders and HUD counters.',
    tag: 'Neon Dark',
    defaultAccent: 'custom',
    defaultHex: '#39FF14',
    defaultTone: 'dark',
  },
  {
    id: 'brutalist',
    name: 'Neo-Brutalist',
    category: 'Neon & Pop',
    audience: 'Streetwear, Indie Designers & Skate Brands',
    description: 'Heavy 3px black borders, hard offset drop shadows & loud block color.',
    tag: 'Brutalist',
    defaultAccent: 'custom',
    defaultHex: '#FACC15',
    defaultTone: 'light',
  },
  {
    id: 'y2k-chrome',
    name: 'Y2K Pop Chrome',
    category: 'Neon & Pop',
    audience: 'Micro-Influencers, UGC & Merch Drops',
    description: 'Glossy multi-stop gradient banner, bubbly pill badges & high-energy layout.',
    tag: 'Y2K Gradient',
    defaultAccent: 'custom',
    defaultHex: '#FF1E8A',
    defaultTone: 'light',
  },
  {
    id: 'acid-zine',
    name: 'Acid Zine',
    category: 'Neon & Pop',
    audience: 'Tattoo Artists, Illustrators & Rave Promoters',
    description: 'Tilted stamp masthead, bold side stripe & punchy underground poster energy.',
    tag: 'Loud Zine',
    defaultAccent: 'custom',
    defaultHex: '#00E5FF',
    defaultTone: 'dark',
  },
  {
    id: 'candy-gradient',
    name: 'Sunset Pop',
    category: 'Neon & Pop',
    audience: 'TikTok Creators, Beauty & Lifestyle Brands',
    description: 'Warm saturated gradient hero, vivid stat pills & bold creator total badge.',
    tag: 'Vibrant',
    defaultAccent: 'custom',
    defaultHex: '#FF5500',
    defaultTone: 'light',
  },
  {
    id: 'retro-arcade',
    name: 'Retro Arcade',
    category: 'Dark',
    audience: 'Twitch Creators, Esports & Motion Editors',
    description: 'Deep dark CRT frame, stepped double pixel border & scoreboard total HUD.',
    tag: 'Arcade HUD',
    defaultAccent: 'custom',
    defaultHex: '#A855F7',
    defaultTone: 'dark',
  },
  {
    id: 'hype-drop',
    name: 'Hype Drop',
    category: 'Agency',
    audience: 'Sneaker Artists, Fashion Drops & Producers',
    description: 'Oversized color-blocked hero band, industrial spec strip & bold price slab.',
    tag: 'Street Drop',
    defaultAccent: 'custom',
    defaultHex: '#EF4444',
    defaultTone: 'light',
  },
  {
    id: 'bubble-studio',
    name: 'Bubble Studio',
    category: 'Neon & Pop',
    audience: 'Etsy Makers, Nail/Beauty Studios & Pop Shops',
    description: 'Cheerful thick-bordered rounded cards, playful stickers & colorful row pills.',
    tag: 'Playful Pop',
    defaultAccent: 'custom',
    defaultHex: '#F43F5E',
    defaultTone: 'light',
  },
  {
    id: 'editorial',
    name: 'Editorial Studio',
    category: 'Editorial',
    audience: 'Photographers, Stylists & Agencies',
    description: 'Serif display masthead with hairline dividers and airy whitespace.',
    tag: 'Serif',
    defaultAccent: 'slate',
    defaultHex: '#0F172A',
    defaultTone: 'light',
  },
  {
    id: 'atelier',
    name: 'Luxury Atelier',
    category: 'Editorial',
    audience: 'Fashion, Interiors & Creative Houses',
    description: 'Centered serif crest framed by double hairlines and generous margins.',
    tag: 'Framed',
    defaultAccent: 'custom',
    defaultHex: '#7C4F2B',
    defaultTone: 'light',
  },
  {
    id: 'heritage',
    name: 'Heritage Crest',
    category: 'Editorial',
    audience: 'Architecture, Editorial & Hospitality',
    description: 'Tinted top crest, serif numerals & structured remittance footer.',
    tag: 'Crest',
    defaultAccent: 'custom',
    defaultHex: '#1E3A5F',
    defaultTone: 'light',
  },
  {
    id: 'creator',
    name: 'Creator Bold',
    category: 'Agency',
    audience: 'Micro-Influencers & UGC Creators',
    description: 'Full-bleed color banner header with vibrant brand bar and social strip.',
    tag: 'Banner',
    defaultAccent: 'plum',
    defaultHex: '#6D28D9',
    defaultTone: 'light',
  },
  {
    id: 'bold-poster',
    name: 'Agency Poster',
    category: 'Agency',
    audience: 'Brand Studios, Film & Production',
    description: 'Oversized display INVOICE masthead paired with a high-contrast total bar.',
    tag: 'Display',
    defaultAccent: 'rose',
    defaultHex: '#BE123C',
    defaultTone: 'light',
  },
  {
    id: 'split-header',
    name: 'Dual-Tone Split',
    category: 'Agency',
    audience: 'Consultancies & Digital Agencies',
    description: '50/50 split header highlighting the brand alongside the payable balance.',
    tag: 'Split',
    defaultAccent: 'cobalt',
    defaultHex: '#1D4ED8',
    defaultTone: 'light',
  },
  {
    id: 'sidebar',
    name: 'Split Sidebar',
    category: 'Modern',
    audience: 'Creative Directors & Studios',
    description: 'Vertical colored side column holding logo, brand info & bank details.',
    tag: '2-Column',
    defaultAccent: 'emerald',
    defaultHex: '#0F766E',
    defaultTone: 'light',
  },
  {
    id: 'swiss',
    name: 'Swiss Grid',
    category: 'Modern',
    audience: 'Designers, Architects & Tech',
    description: 'Geometric block header, bold rules & colored ledger table header.',
    tag: 'Geometric',
    defaultAccent: 'slate',
    defaultHex: '#0F172A',
    defaultTone: 'light',
  },
  {
    id: 'pastel',
    name: 'Soft Studio',
    category: 'Modern',
    audience: 'Boutiques, Wellness & Lifestyle',
    description: 'Rounded tinted cards, soft accent panels & modern approachable layout.',
    tag: 'Carded',
    defaultAccent: 'rose',
    defaultHex: '#BE123C',
    defaultTone: 'light',
  },
  {
    id: 'architect',
    name: 'Blueprint Mono',
    category: 'Modern',
    audience: 'Engineers, Product & Technical Studios',
    description: 'Crisp 0px corners, coordinate metadata grid & technical monospace figures.',
    tag: 'Mono Grid',
    defaultAccent: 'custom',
    defaultHex: '#0E7490',
    defaultTone: 'light',
  },
  {
    id: 'executive',
    name: 'Executive Letterhead',
    category: 'Formal',
    audience: 'B2B Firms, Legal & Advisory',
    description: 'Structured corporate letterhead, reference strip & authorized signature block.',
    tag: 'Corporate',
    defaultAccent: 'custom',
    defaultHex: '#1E3A5F',
    defaultTone: 'light',
  },
  {
    id: 'classic',
    name: 'Classic Ledger',
    category: 'Formal',
    audience: 'Small Businesses & Consultants',
    description: 'Double-ruled formal accounting layout with shaded header & framed total.',
    tag: 'Formal',
    defaultAccent: 'slate',
    defaultHex: '#0F172A',
    defaultTone: 'light',
  },
  {
    id: 'ledger-pro',
    name: 'Accounting Grid',
    category: 'Formal',
    audience: 'GST Businesses, Wholesalers & CPAs',
    description: 'Full-border numbered spreadsheet table with itemized tax summary grid.',
    tag: 'Grid Table',
    defaultAccent: 'emerald',
    defaultHex: '#0F766E',
    defaultTone: 'light',
  },
  {
    id: 'nocturne',
    name: 'Nocturne Dark',
    category: 'Dark',
    audience: 'Video Editors, 3D & Nightlife',
    description: 'Sleek dark obsidian sheet with luminous accent headers and dark remittance card.',
    tag: 'Dark Sheet',
    defaultAccent: 'cobalt',
    defaultHex: '#38BDF8',
    defaultTone: 'dark',
  },
  {
    id: 'minimal',
    name: 'Minimalist Mono',
    category: 'Compact',
    audience: 'Developers, Writers & Advisors',
    description: 'Clean typographic grid with subtle tinted metadata bar & tabular figures.',
    tag: 'Minimal',
    defaultAccent: 'slate',
    defaultHex: '#0F172A',
    defaultTone: 'light',
  },
  {
    id: 'receipt',
    name: 'Modern Receipt',
    category: 'Compact',
    audience: 'Freelancers, Coaching & Quick Gigs',
    description: 'Focused ticket layout with perforated dividers and bold summary total.',
    tag: 'Compact',
    defaultAccent: 'amber',
    defaultHex: '#D97706',
    defaultTone: 'light',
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
    paymentTerms: '',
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

export function createGigJobSampleInvoice(
  savedBank?: BankDetails,
  savedSender?: SenderProfile
): InvoiceData {
  const hasSavedBank =
    savedBank &&
    (savedBank.bankName.trim() ||
      savedBank.accountNumber.trim() ||
      savedBank.accountHolder.trim() ||
      savedBank.upiOrHandle.trim());

  const hasSavedSender =
    savedSender && (savedSender.businessName.trim() || savedSender.email.trim());

  return {
    id: `inv_sample_gig_${Date.now()}`,
    invoiceNumber: 'JOB-108',
    issueDate: getTodayIso(),
    dueDate: getDueDateIso(7),
    currency: 'INR',
    projectTitle: 'Timber Haulage, Unloading & Site Fitting',
    sender: hasSavedSender
      ? { ...EMPTY_SENDER_PROFILE, ...savedSender }
      : {
          businessName: 'Your Work / Service Name',
          tagline: 'Independent Trades & Gig Work',
          email: '',
          phone: '',
          address: '',
          taxId: '',
          websiteOrSocial: '',
          logoDataUrl: savedSender?.logoDataUrl || '',
        },
    client: {
      name: 'Client / Contractor Name',
      company: 'Site or Homeowner',
      email: '',
      phone: '',
      address: '',
    },
    bank: hasSavedBank
      ? { ...EMPTY_BANK_DETAILS, ...savedBank }
      : {
          accountHolder: 'Your Name',
          bankName: 'Your Bank',
          accountNumber: '',
          routingCode: '',
          accountType: 'Savings / Current',
          upiOrHandle: 'yournumber@upi',
          bankBranchOrAddress: '',
          qrMode: 'auto',
          qrCodeDataUrl: '',
        },
    items: [
      {
        id: 'item_gig_1',
        description: 'Material pickup, loading & transport (2 trips)',
        details: 'Includes unloading at ground floor',
        quantity: 2,
        rate: 1400,
      },
      {
        id: 'item_gig_2',
        description: 'On-site fitting & labour charge',
        details: 'Full day work + hardware screws',
        quantity: 1,
        rate: 1800,
      },
    ],
    discountType: 'percent',
    discountValue: 0,
    taxRate: 0,
    taxMode: 'simple',
    gstRegime: 'cgst_sgst',
    tdsEnabled: false,
    tdsRate: 10,
    notes: 'Scan the UPI QR code above to pay directly to bank account.',
    paymentTerms: 'Due within 7 days of job completion.',
    templateId: 'receipt',
    accentColor: 'amber',
    customAccentHex: '#D97706',
    surfaceTone: 'light',
    status: 'draft',
    exportedAt: '',
    paidAt: '',
    updatedAt: new Date().toISOString(),
  };
}
