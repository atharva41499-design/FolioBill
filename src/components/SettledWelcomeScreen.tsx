import {
  ArrowDown,
  ArrowRight,
  CheckCheck,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Mail,
  MessageCircle,
  MessageSquare,
  QrCode,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import indianAudioProducer from '../assets/images/indian_audio_producer_1798241928999.jpg';
import indianBakeryCounter from '../assets/images/indian_bakery_counter_1798240336843.jpg';
import indianBoutiqueTailor from '../assets/images/indian_boutique_tailor_1798241905195.jpg';
import indianCafeBandGig from '../assets/images/indian_cafe_band_gig_1798240337389.jpg';
import indianCarpenterWork from '../assets/images/indian_carpenter_work_1798239338474.jpg';
import indianInfluencerShoot from '../assets/images/indian_influencer_shoot_1798240337729.jpg';
import indianMakeupStylist from '../assets/images/indian_makeup_stylist_1798241906011.jpg';
import indianTechnicianRepair from '../assets/images/indian_technician_repair_1798239338075.jpg';
import indianWeddingPhotographer from '../assets/images/indian_wedding_photographer_1798241905245.jpg';
import indianYogaCoach from '../assets/images/indian_yoga_coach_1798241906702.jpg';
import vaultBrassPlates from '../assets/images/vault_brass_plates_1798222022760.jpg';
import { createBlankInvoice } from '../data/presets';
import type { TemplateId } from '../types/invoice';
import { getWelcomeTimings } from '../utils/welcomeSequence';
import { EDITORIAL_EASE, ScrollReveal } from './MotionPrimitives';
import { ScaledInvoiceSheet } from './ScaledInvoiceSheet';

interface SettledWelcomeScreenProps {
  authReady: boolean;
  isSigningIn: boolean;
  authError: string | null;
  isReturningVisitor: boolean;
  onLogIn: () => Promise<void>;
  onContinueAsGuest: () => void;
}

type IndustryCategory = 'all' | 'creators' | 'events_food' | 'style_wellness' | 'trades';

interface IndustryProfile {
  key: string;
  category: Exclude<IndustryCategory, 'all'>;
  tabLabel: string;
  shortDesc: string;
  roleTitle: string;
  styleSubtitle: string;
  photo: string;
  alt: string;
  inHero?: boolean;
  templateId: TemplateId;
  templateLabel: string;
  accentHex: string;
  dark: boolean;
  invoiceNumber: string;
  senderExample: string;
  senderEmail: string;
  senderCity: string;
  clientExample: string;
  clientEmail: string;
  clientCity: string;
  projectTitle: string;
  itemDesc: string;
  itemDetails: string;
  itemRate: number;
  advanceAmount: number;
  taxLabel: string;
  upiHandle: string;
  workflowSummary: string;
  nudgeText: string;
}

const INDUSTRY_PROFILES: IndustryProfile[] = [
  {
    key: 'influencer',
    category: 'creators',
    tabLabel: 'Micro-Influencers',
    shortDesc: 'Sponsored reels, stories and usage rights',
    roleTitle: 'Brand reels and creator collabs',
    styleSubtitle: 'Cyber Neon, Dark Sheet',
    photo: indianInfluencerShoot,
    alt: 'Indian micro-influencer looking directly at her mirrorless camera screen while framing a product shoot',
    inHero: true,
    templateId: 'cyber-neon',
    templateLabel: 'Cyber Neon',
    accentHex: '#39FF14',
    dark: true,
    invoiceNumber: 'INV 247',
    senderExample: 'Your Creator Handle',
    senderEmail: 'collab@yourhandle.in',
    senderCity: 'Mumbai, Maharashtra',
    clientExample: 'Partner Brand / Agency',
    clientEmail: 'accounts@brandclient.in',
    clientCity: 'Bandra West, Mumbai',
    projectTitle: 'IG Reel and 3 Story Cutdowns',
    itemDesc: 'Sponsored reel production, lighting and 30 day brand usage',
    itemDetails: 'Deliverables approved and live',
    itemRate: 28500,
    advanceAmount: 10000,
    taxLabel: 'Optional 18% GST or simple bill',
    upiHandle: 'yourhandle@okaxis',
    workflowSummary:
      'Match your invoice style to your creative feed while automatic WhatsApp and Gmail follow ups keep marketing agencies on schedule.',
    nudgeText:
      'Hi team, sharing Invoice INV 247 for the reel deliverable. Balance due after advance is Rs. 18,500.00. UPI QR is on page 1.',
  },
  {
    key: 'band',
    category: 'events_food',
    tabLabel: 'Live Bands & Acts',
    shortDesc: 'Cafe sets, concerts and sound bookings',
    roleTitle: 'Cafe gigs, live sets and wedding nights',
    styleSubtitle: 'Bold Brutalist, Fast Advance Log',
    photo: indianCafeBandGig,
    alt: 'Indian indie rock band singing and playing electric guitar on an intimate cafe stage',
    inHero: true,
    templateId: 'brutalist',
    templateLabel: 'Bold Brutalist',
    accentHex: '#FF5500',
    dark: false,
    invoiceNumber: 'GIG 108',
    senderExample: 'Your Band / Collective',
    senderEmail: 'bookings@yourband.in',
    senderCity: 'Bengaluru, Karnataka',
    clientExample: 'Cafe / Event Venue',
    clientEmail: 'events@cafevenue.in',
    clientCity: 'Indiranagar, Bengaluru',
    projectTitle: 'Friday Night Live Set (90 mins)',
    itemDesc: 'Live band performance, backline setup and soundcheck',
    itemDetails: 'Two 45 minute sets completed',
    itemRate: 22000,
    advanceAmount: 8000,
    taxLabel: 'No GST required for small collectives',
    upiHandle: 'band@upi',
    workflowSummary:
      'Log the booking deposit at soundcheck and let Settled message the venue manager politely the morning after your show.',
    nudgeText:
      'Hey team, thanks for having us last night! Attaching the settled balance bill for Rs. 14,000.00 with our band UPI QR.',
  },
  {
    key: 'photography',
    category: 'events_food',
    tabLabel: 'Wedding & Event Photo',
    shortDesc: 'Full day shoots, edits and album delivery',
    roleTitle: 'Candid photography and milestone billing',
    styleSubtitle: 'Editorial Serif, Clean Split',
    photo: indianWeddingPhotographer,
    alt: 'Indian wedding photographer looking through his DSLR camera viewfinder in golden outdoor garden light',
    inHero: true,
    templateId: 'editorial',
    templateLabel: 'Editorial Teak',
    accentHex: '#0F3D34',
    dark: false,
    invoiceNumber: 'CAM 402',
    senderExample: 'Your Photography Crew',
    senderEmail: 'desk@yourlens.in',
    senderCity: 'Udaipur, Rajasthan',
    clientExample: 'Family / Event Planner',
    clientEmail: 'planner@celebration.in',
    clientCity: 'Jaipur, Rajasthan',
    projectTitle: 'Two Day Sangeet and Ceremony Coverage',
    itemDesc: 'Lead photographer, candid second shooter and colour grade gallery',
    itemDetails: 'Raw previews delivered within 72 hours',
    itemRate: 65000,
    advanceAmount: 25000,
    taxLabel: 'Advance and milestone splits tracked clearly',
    upiHandle: 'lenscrew@okicici',
    workflowSummary:
      'Record your booking advance, event day instalment, and final gallery payment against one invoice so nobody loses track.',
    nudgeText:
      'Hi, sharing the updated gallery bill CAM 402 after your booking advance. Final balance of Rs. 40,000.00 can be paid via UPI QR.',
  },
  {
    key: 'bakery',
    category: 'events_food',
    tabLabel: 'Bakeries & Kitchens',
    shortDesc: 'Custom cakes, corporate trays and hampers',
    roleTitle: 'Custom box orders and repeat cafe buyers',
    styleSubtitle: 'Modern Receipt, Repeat Buyers',
    photo: indianBakeryCounter,
    alt: 'Indian independent bakery owner packing fresh croissants and cupcakes into kraft pastry boxes',
    inHero: true,
    templateId: 'receipt',
    templateLabel: 'Modern Receipt',
    accentHex: '#D97706',
    dark: false,
    invoiceNumber: 'ORD 088',
    senderExample: 'Your Bakery / Kitchen',
    senderEmail: 'orders@yourbakery.in',
    senderCity: 'Pune, Maharashtra',
    clientExample: 'Studio / Office Pantry',
    clientEmail: 'admin@clientoffice.in',
    clientCity: 'Koregaon Park, Pune',
    projectTitle: 'Weekend Event Pastry Box Order',
    itemDesc: '80 butter croissants and frosted cupcakes in kraft boxes',
    itemDetails: 'Delivered fresh at 9:00 AM',
    itemRate: 19400,
    advanceAmount: 7000,
    taxLabel: 'Supports 5% or 18% CGST / SGST breakdown',
    upiHandle: 'bakery@okhdfcbank',
    workflowSummary:
      'Keep your repeat corporate pantry clients saved, apply GST when asked, and put a scannable UPI QR on every packing slip.',
    nudgeText:
      'Morning! Sharing Invoice ORD 088 for today pastry trays. Balance due is Rs. 12,400.00. Scan the attached UPI QR to close.',
  },
  {
    key: 'audio',
    category: 'creators',
    tabLabel: 'Audio & Video Editors',
    shortDesc: 'Mixing, mastering, podcasts and reels',
    roleTitle: 'Sound mixing, podcasts and post work',
    styleSubtitle: 'Retro Arcade, Dark Mode',
    photo: indianAudioProducer,
    alt: 'Indian independent audio producer adjusting a fader on a compact desk mixer beside a waveform screen',
    inHero: false,
    templateId: 'retro-arcade',
    templateLabel: 'Retro Arcade',
    accentHex: '#F43F5E',
    dark: true,
    invoiceNumber: 'MIX 119',
    senderExample: 'Your Sound Desk',
    senderEmail: 'audio@yourmix.in',
    senderCity: 'Chennai, Tamil Nadu',
    clientExample: 'Podcast / Ad Agency',
    clientEmail: 'produce@mediahouse.in',
    clientCity: 'Nungambakkam, Chennai',
    projectTitle: '4 Episode Audio Mix and Master',
    itemDesc: 'Dialogue cleanup, loudness mastering and final WAV stems',
    itemDetails: 'Master links sent with final invoice',
    itemRate: 16000,
    advanceAmount: 0,
    taxLabel: 'Quick zero tax or GST toggle',
    upiHandle: 'sounddesk@upi',
    workflowSummary:
      'Create the bill while stems upload, attach direct PDF downloads, and let overdue SMS reminders follow up on Net 15 dates.',
    nudgeText:
      'Hi, attaching final WAV bill MIX 119 for Rs. 16,000.00. Payment details and UPI QR are right on the first page.',
  },
  {
    key: 'makeup',
    category: 'style_wellness',
    tabLabel: 'Makeup & Hair Artists',
    shortDesc: 'Bridal bookings, trials and event styling',
    roleTitle: 'Bridal slots, hair trials and kit charges',
    styleSubtitle: 'Atelier Linen, Quiet Luxury',
    photo: indianMakeupStylist,
    alt: 'Indian freelance makeup artist carefully applying finishing brush work to a seated bride in daylight',
    inHero: true,
    templateId: 'atelier',
    templateLabel: 'Atelier Linen',
    accentHex: '#9A744B',
    dark: false,
    invoiceNumber: 'MUA 214',
    senderExample: 'Your Beauty Studio',
    senderEmail: 'bookings@yourartistry.in',
    senderCity: 'New Delhi',
    clientExample: 'Bridal Client',
    clientEmail: 'client@familyevent.in',
    clientCity: 'South Extension, Delhi',
    projectTitle: 'Bridal Makeup, Draping and Hair Trial',
    itemDesc: 'Full bridal look, airbrush finish, lashes and venue travel',
    itemDetails: 'Booking slot locked with initial advance',
    itemRate: 32000,
    advanceAmount: 12000,
    taxLabel: 'Slot advance clearly subtracted from total',
    upiHandle: 'artistry@okaxis',
    workflowSummary:
      'Lock wedding calendar dates with a clean receipt showing the advance paid today and the exact venue day balance.',
    nudgeText:
      'Hi, sharing your booking summary MUA 214 showing Rs. 12,000.00 received and Rs. 20,000.00 due on the ceremony morning.',
  },
  {
    key: 'boutique',
    category: 'style_wellness',
    tabLabel: 'Tailors & Boutiques',
    shortDesc: 'Custom stitching, alterations and bridal wear',
    roleTitle: 'Bespoke fitting, fabric and handwork',
    styleSubtitle: 'Y2K Chrome, Expressive Fit',
    photo: indianBoutiqueTailor,
    alt: 'Indian boutique tailor pinning and measuring embroidered silk fabric onto a dress form in sunlit workshop',
    inHero: false,
    templateId: 'y2k-chrome',
    templateLabel: 'Y2K Chrome',
    accentHex: '#7C3AED',
    dark: false,
    invoiceNumber: 'FIT 063',
    senderExample: 'Your Bespoke Boutique',
    senderEmail: 'studio@yourtailor.in',
    senderCity: 'Ahmedabad, Gujarat',
    clientExample: 'Bespoke Client',
    clientEmail: 'orders@client.in',
    clientCity: 'Navrangpura, Ahmedabad',
    projectTitle: 'Custom Embroidered Lehenga Stitching',
    itemDesc: 'Pattern drafting, hand embroidery finishing and two trial fittings',
    itemDetails: 'Ready for pickup after final trial',
    itemRate: 18500,
    advanceAmount: 6500,
    taxLabel: 'Partial advance tracked until final pickup',
    upiHandle: 'boutique@upi',
    workflowSummary:
      'Stop losing paper measurement slips. Track fabric advances and send a tidy WhatsApp pickup message with the remaining balance.',
    nudgeText:
      'Your outfit is fitted and ready for pickup! Balance on FIT 063 is Rs. 12,000.00. UPI QR is attached if you want to pay ahead.',
  },
  {
    key: 'yoga',
    category: 'style_wellness',
    tabLabel: 'Yoga & Fitness Coaches',
    shortDesc: 'Monthly packages, 1 on 1 coaching and workshops',
    roleTitle: 'Monthly coaching retainers and group classes',
    styleSubtitle: 'Minimalist Mono, Calm Grid',
    photo: indianYogaCoach,
    alt: 'Indian yoga and fitness coach adjusting wooden blocks beside a mat in a sunlit timber floor studio',
    inHero: false,
    templateId: 'minimal',
    templateLabel: 'Minimalist Mono',
    accentHex: '#0F3D34',
    dark: false,
    invoiceNumber: 'FIT 091',
    senderExample: 'Your Movement Practice',
    senderEmail: 'classes@yourpractice.in',
    senderCity: 'Hyderabad, Telangana',
    clientExample: 'Monthly Member',
    clientEmail: 'member@client.in',
    clientCity: 'Jubilee Hills, Hyderabad',
    projectTitle: '12 Session Private Strength and Mobility Plan',
    itemDesc: 'Monthly 1 on 1 sessions plus custom home mobility plan',
    itemDetails: 'January cycle',
    itemRate: 15000,
    advanceAmount: 0,
    taxLabel: 'Clean zero clutter monthly receipt',
    upiHandle: 'movement@okicici',
    workflowSummary:
      'Renew monthly clients effortlessly on the first of every month without awkward WhatsApp voice notes asking for class fees.',
    nudgeText:
      'Hey! Sharing your January 12 session bill FIT 091 for Rs. 15,000.00. Scan the UPI QR whenever you get a minute before class.',
  },
  {
    key: 'electrical',
    category: 'trades',
    tabLabel: 'Electricians & Repair',
    shortDesc: 'Wiring, inverter setup, parts and site calls',
    roleTitle: 'Service visits, spares and clear labour',
    styleSubtitle: 'Minimalist Mono, Partial Cash',
    photo: indianTechnicianRepair,
    alt: 'Indian electrical technician testing an apartment switchboard cleanly with a digital multimeter',
    inHero: true,
    templateId: 'minimal',
    templateLabel: 'Minimalist Mono',
    accentHex: '#0F172A',
    dark: false,
    invoiceNumber: 'SVC 312',
    senderExample: 'Your Electrical Service',
    senderEmail: 'service@yourwork.in',
    senderCity: 'Kochi, Kerala',
    clientExample: 'Apartment / Office Desk',
    clientEmail: 'facility@building.in',
    clientCity: 'Panampilly Nagar, Kochi',
    projectTitle: 'Switchboard Rewiring and MCB Fix',
    itemDesc: 'MCB replacement spares, load balancing and site testing',
    itemDetails: 'Same day callout completed',
    itemRate: 3800,
    advanceAmount: 1000,
    taxLabel: 'Show parts plus labour separately',
    upiHandle: 'service@upi',
    workflowSummary:
      'Add parts cost and service charges in twenty seconds on your phone, collect cash or UPI on site, and follow up on pending society bills automatically.',
    nudgeText:
      'Hello, sharing repair bill SVC 312 for Rs. 2,800.00 remaining after Rs. 1,000.00 cash advance. UPI QR is on the attached PDF.',
  },
  {
    key: 'carpentry',
    category: 'trades',
    tabLabel: 'Carpentry & Custom Builds',
    shortDesc: 'Wardrobes, woodwork, materials and labour',
    roleTitle: 'Site measurements, timber and custom builds',
    styleSubtitle: 'Modern Receipt, Instant UPI QR',
    photo: indianCarpenterWork,
    alt: 'Indian carpenter measuring a hand planed wood plank with a steel tape measure inside a timber workshop',
    inHero: false,
    templateId: 'receipt',
    templateLabel: 'Modern Receipt',
    accentHex: '#D97706',
    dark: false,
    invoiceNumber: 'JOB 104',
    senderExample: 'Your Carpentry Workshop',
    senderEmail: 'work@yourtrade.in',
    senderCity: 'Jaipur, Rajasthan',
    clientExample: 'Homeowner / Site Lead',
    clientEmail: 'home@client.in',
    clientCity: 'C Scheme, Jaipur',
    projectTitle: 'Teak Wardrobe Fitting and Hinges',
    itemDesc: 'Timber measurement, workshop planing and full day site installation',
    itemDetails: 'Hardware and hinges included',
    itemRate: 14500,
    advanceAmount: 5000,
    taxLabel: 'Track material advances easily',
    upiHandle: 'workshop@upi',
    workflowSummary:
      'Keep half finished site quotes safe in drafts, track material advances paid in cash, and send clean balance receipts over WhatsApp.',
    nudgeText:
      'Namaste, wardrobe work JOB 104 is finished. Sharing remaining balance bill for Rs. 9,500.00 with our workshop UPI QR attached.',
  },
];

const HERO_PROFILES = INDUSTRY_PROFILES.filter((p) => p.inHero);

const INDUSTRY_CATEGORIES: Array<{ id: IndustryCategory; label: string }> = [
  { id: 'all', label: 'All Industries' },
  { id: 'creators', label: 'Creators & Audio' },
  { id: 'events_food', label: 'Bands, Photo & Bakeries' },
  { id: 'style_wellness', label: 'Makeup, Fashion & Yoga' },
  { id: 'trades', label: 'Electrical & Carpentry' },
];

const SHOWCASE_GALLERY: Array<{
  id: TemplateId;
  label: string;
  vibe: string;
  accentHex: string;
  dark: boolean;
}> = [
  { id: 'cyber-neon', label: 'Cyber Neon', vibe: 'Electric on obsidian', accentHex: '#39FF14', dark: true },
  { id: 'brutalist', label: 'Brutalist', vibe: 'Thick ink and attitude', accentHex: '#FF5500', dark: false },
  { id: 'y2k-chrome', label: 'Y2K Chrome', vibe: 'Pop and gloss energy', accentHex: '#8B5CF6', dark: false },
  { id: 'editorial', label: 'Editorial', vibe: 'Quiet teak and serif', accentHex: '#0F3D34', dark: false },
  { id: 'retro-arcade', label: 'Retro Arcade', vibe: '8 bit pixel punk', accentHex: '#F43F5E', dark: true },
  { id: 'receipt', label: 'Modern Receipt', vibe: 'Crisp one page gig bill', accentHex: '#D97706', dark: false },
];

type ChannelDemoKey = 'whatsapp' | 'sms' | 'gmail';
type DispatchStageKey = 'upcoming' | 'overdue' | 'partial';

const DISPATCH_STAGES: Array<{
  key: DispatchStageKey;
  label: string;
  badgeText: string;
  amountLabel: string;
  whatsappText: string;
  smsText: string;
  gmailSubject: string;
}> = [
  {
    key: 'upcoming',
    label: 'Due tomorrow',
    badgeText: '1 day before due date',
    amountLabel: 'Rs. 28,500.00',
    whatsappText:
      'Hi team, quick heads up that Invoice INV 247 for Rs. 28,500.00 is due tomorrow. Attaching the PDF with UPI QR below whenever convenient!',
    smsText:
      'Friendly reminder on Invoice INV 247 (Rs. 28,500.00 due tomorrow). Sent the PDF with UPI details. Thank you!',
    gmailSubject: 'Friendly Reminder: Invoice INV 247 (Rs. 28,500.00)',
  },
  {
    key: 'overdue',
    label: '3 days overdue',
    badgeText: '3 days past due date',
    amountLabel: 'Rs. 28,500.00',
    whatsappText:
      'Hi team, checking in politely on Invoice INV 247 for Rs. 28,500.00 which passed due date 3 days ago. Re-attaching the PDF with scan to pay UPI QR.',
    smsText:
      'Quick follow up on open Invoice INV 247 for Rs. 28,500.00 (3 days past due). UPI handle is on page 1 of the bill.',
    gmailSubject: 'Payment Follow Up: Invoice INV 247 (Rs. 28,500.00)',
  },
  {
    key: 'partial',
    label: 'Advance received',
    badgeText: 'Balance remaining',
    amountLabel: 'Rs. 18,500.00 balance',
    whatsappText:
      'Thank you for the Rs. 10,000.00 advance! Sharing the updated Invoice INV 247 showing Rs. 18,500.00 remaining balance due on delivery.',
    smsText:
      'Updated Invoice INV 247: Rs. 10,000.00 received, Rs. 18,500.00 balance remaining. Scan UPI QR inside whenever ready.',
    gmailSubject: 'Updated Balance Receipt: Invoice INV 247 (Rs. 18,500.00)',
  },
];

const PIPELINE_STEPS = [
  { label: 'Created', timing: 'Same day', detail: 'Saved with UPI QR' },
  { label: 'Gentle heads up', timing: '2 days before', detail: 'Warm calendar ping' },
  { label: 'Due day', timing: 'On due date', detail: 'Gmail and WhatsApp' },
  { label: 'Follow up', timing: '3 days late', detail: 'Normal Messages SMS' },
  { label: 'Final note', timing: '14 days late', detail: 'Polite PDF resend' },
];

function buildPreviewInvoice(profile: IndustryProfile, idPrefix: string) {
  const base = createBlankInvoice();
  return {
    ...base,
    id: `${idPrefix}_${profile.key}`,
    currency: 'INR' as const,
    invoiceNumber: profile.invoiceNumber,
    issueDate: '2026-12-26',
    dueDate: '2027-01-09',
    templateId: profile.templateId,
    accentColor: 'custom' as const,
    customAccentHex: profile.accentHex,
    surfaceTone: profile.dark ? ('dark' as const) : ('light' as const),
    sender: {
      ...base.sender,
      businessName: profile.senderExample,
      tagline: profile.styleSubtitle,
      email: profile.senderEmail,
      phone: '+91 98000 00000',
      address: profile.senderCity,
      website: '',
      socialHandle: '',
      taxId: '',
    },
    client: {
      ...base.client,
      name: profile.clientExample,
      company: profile.clientExample,
      email: profile.clientEmail,
      phone: '+91 98111 11111',
      address: profile.clientCity,
    },
    projectTitle: profile.projectTitle,
    bank: {
      ...base.bank,
      accountHolder: profile.senderExample,
      bankName: 'HDFC Bank',
      accountNumber: 'XXXX XXXX 7890',
      routingCode: 'HDFC0000123',
      upiOrHandle: profile.upiHandle,
      includeUpiQr: true,
      paymentNote: 'Scan UPI QR or settle via NEFT / IMPS',
    },
    paymentTerms: 'Net 14 days',
    items: [
      {
        id: `${idPrefix}-item-1`,
        description: profile.itemDesc,
        details: profile.itemDetails,
        quantity: 1,
        rate: profile.itemRate,
      },
    ],
  };
}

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

  const [activeHeroKey, setActiveHeroKey] = useState<string>(HERO_PROFILES[0].key);
  const [heroDeckMode, setHeroDeckMode] = useState<'invoice' | 'nudge'>('invoice');

  const [selectedCategory, setSelectedCategory] = useState<IndustryCategory>('all');
  const [inspectedIndustryKey, setInspectedIndustryKey] = useState<string>(INDUSTRY_PROFILES[2].key);

  const [activeChannelDemo, setActiveChannelDemo] = useState<ChannelDemoKey>('whatsapp');
  const [dispatchStageKey, setDispatchStageKey] = useState<DispatchStageKey>('upcoming');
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
  const invoiceParallaxY = useTransform(heroScroll, [0, 1], [0, prefersReduced ? 0 : 24]);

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

  const activeHeroProfile = useMemo(
    () => HERO_PROFILES.find((p) => p.key === activeHeroKey) || HERO_PROFILES[0],
    [activeHeroKey]
  );

  const showcaseInvoice = useMemo(
    () => buildPreviewInvoice(activeHeroProfile, 'hero'),
    [activeHeroProfile]
  );

  const filteredIndustries = useMemo(() => {
    if (selectedCategory === 'all') return INDUSTRY_PROFILES;
    return INDUSTRY_PROFILES.filter((item) => item.category === selectedCategory);
  }, [selectedCategory]);

  const inspectedIndustry = useMemo(
    () => INDUSTRY_PROFILES.find((p) => p.key === inspectedIndustryKey) || INDUSTRY_PROFILES[0],
    [inspectedIndustryKey]
  );

  const activeStage = useMemo(
    () => DISPATCH_STAGES.find((s) => s.key === dispatchStageKey) || DISPATCH_STAGES[0],
    [dispatchStageKey]
  );

  const galleryRibbonInvoices = useMemo(() => {
    const base = createBlankInvoice();
    return SHOWCASE_GALLERY.map((meta) => ({
      meta,
      invoice: {
        ...base,
        id: `gallery_${meta.id}`,
        currency: 'INR' as const,
        invoiceNumber: 'INV 108',
        issueDate: '2026-12-26',
        dueDate: '2027-01-09',
        templateId: meta.id,
        accentColor: 'custom' as const,
        customAccentHex: meta.accentHex,
        surfaceTone: meta.dark ? ('dark' as const) : ('light' as const),
        sender: {
          ...base.sender,
          businessName: 'Your Name / Brand',
          tagline: meta.vibe,
          email: 'hello@yourwork.in',
          phone: '+91 98000 00000',
          address: 'Bengaluru, India',
          website: '',
          socialHandle: '',
          taxId: '',
        },
        client: {
          ...base.client,
          name: 'Client / Venue Name',
          company: 'Client / Venue Name',
          email: 'billing@client.in',
          phone: '+91 98111 11111',
          address: 'Mumbai, India',
        },
        projectTitle: 'Project / Live Set / Order',
        bank: {
          ...base.bank,
          accountHolder: 'Your Name / Brand',
          bankName: 'ICICI Bank',
          accountNumber: 'XXXX XXXX 4120',
          routingCode: 'ICIC0000412',
          upiOrHandle: 'yourwork@upi',
          includeUpiQr: true,
        },
        items: [
          {
            id: 'gal-1',
            description: 'Gig deliverables and service fee',
            details: 'Completed as agreed',
            quantity: 1,
            rate: 32000,
          },
        ],
      },
    }));
  }, []);

  const formattedHeroTotal = `Rs. ${activeHeroProfile.itemRate.toLocaleString('en-IN')}.00`;
  const inspectedBalance = Math.max(0, inspectedIndustry.itemRate - inspectedIndustry.advanceAmount);

  return (
    <div
      data-testid="settled-welcome-screen"
      data-welcome-phase={actionsInteractive ? 'ready' : 'entering'}
      data-reduced-motion={prefersReduced ? 'true' : 'false'}
      className="min-h-[100dvh] w-full bg-[#F3F0E8] dark:bg-[#0A110F] text-[#141917] dark:text-[#F2F4F1] antialiased selection:bg-[#0F3D34] selection:text-[#F3F0E8]"
    >
      {/* Top Scroll Reading Hairline */}
      <motion.div
        aria-hidden="true"
        className="fixed top-0 left-0 right-0 h-[2px] bg-[#0F3D34] dark:bg-[#34D399] origin-left z-50 pointer-events-none"
        style={{ scaleX: smoothProgress }}
      />

      {/* Sticky Navigation Bar */}
      <header className="sticky top-0 z-40 bg-[#F3F0E8]/92 dark:bg-[#0A110F]/92 backdrop-blur-md border-b border-[#DDD9CC] dark:border-[#20302A]">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-10 h-16 flex items-center justify-between gap-6">
          <a
            href="#hero"
            className="font-serif text-[22px] font-semibold tracking-[-0.02em] text-[#0F3D34] dark:text-[#F2F4F1] whitespace-nowrap shrink-0"
          >
            settled<span className="text-[#B48232] dark:text-[#D8A857]">.</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-[13px] font-medium text-[#49544F] dark:text-[#9CA9A3]">
            <a
              href="#industries"
              className="hover:text-[#0F3D34] dark:hover:text-[#F2F4F1] transition-colors whitespace-nowrap shrink-0"
            >
              Industries
            </a>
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
              Follow Ups
            </a>
            <a
              href="#templates"
              className="hover:text-[#0F3D34] dark:hover:text-[#F2F4F1] transition-colors whitespace-nowrap shrink-0"
            >
              Templates
            </a>
          </nav>

          <button
            type="button"
            disabled={isSigningIn}
            onClick={() => void onLogIn()}
            className="min-h-[38px] px-4 py-1.5 rounded-md bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F] text-[13px] font-medium tracking-[-0.01em] hover:bg-[#165246] dark:hover:bg-[#6EE7B7] disabled:opacity-50 transition-all active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isSigningIn ? 'Signing in...' : 'Sign in'}
          </button>
        </div>
      </header>

      {/* SECTION 1: HERO AND LIVE GIG STAGE */}
      <section
        id="hero"
        ref={heroSectionRef}
        onClick={() => {
          if (!actionsInteractive) handleSkip();
        }}
        className="relative overflow-hidden border-b border-[#DDD9CC] dark:border-[#20302A]"
      >
        <div className="relative max-w-[1320px] mx-auto px-5 sm:px-10 py-10 sm:py-16 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Argument */}
          <div className="lg:col-span-5 flex flex-col items-start text-left">
            <motion.p
              initial={prefersReduced ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: EDITORIAL_EASE }}
              className="text-xs font-medium tracking-[0.04em] text-[#0F3D34] dark:text-[#34D399]"
            >
              Built for independent work across India · Free to start
            </motion.p>

            <motion.div
              initial={prefersReduced ? false : { scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.6, delay: 0.08, ease: EDITORIAL_EASE }}
              style={{ transformOrigin: '0% 50%' }}
              aria-hidden="true"
              className="mt-4 mb-5 w-14 h-[2px] bg-[#B48232] dark:bg-[#D8A857]"
            />

            <motion.h1
              initial={prefersReduced ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.12, ease: EDITORIAL_EASE }}
              style={{ textWrap: 'balance' }}
              className="font-serif font-medium text-[2.4rem] sm:text-[3.5rem] leading-[1.03] tracking-[-0.032em] text-[#0F3D34] dark:text-[#F2F4F1] max-w-[13ch]"
            >
              Your work deserves to get paid.
            </motion.h1>

            <motion.p
              initial={prefersReduced ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.2, ease: EDITORIAL_EASE }}
              className="mt-5 text-[15px] sm:text-[16px] leading-[1.7] text-[#3F4A45] dark:text-[#A9B7AF] max-w-[44ch]"
            >
              Whether you shot a brand reel, played a cafe gig, baked event trays, dressed a bride, or rewired a switchboard, sending a bill and chasing late dues should take twenty seconds, not ten awkward texts.
            </motion.p>

            <motion.p
              initial={prefersReduced ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.26, ease: EDITORIAL_EASE }}
              className="mt-3 text-[15px] leading-[1.65] text-[#5C6761] dark:text-[#8E9C95] max-w-[44ch]"
            >
              Build expressive or simple A4 bills on your phone, generate a scan to pay UPI QR automatically, log partial cash advances, and let WhatsApp, SMS, and Gmail follow up cleanly.
            </motion.p>

            <motion.div
              initial={prefersReduced ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.3, ease: EDITORIAL_EASE }}
              className={`mt-8 w-full max-w-[420px] flex flex-col sm:flex-row items-stretch gap-3 ${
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
                className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F] text-[13px] font-semibold tracking-[-0.01em] hover:bg-[#165246] dark:hover:bg-[#6EE7B7] disabled:opacity-50 transition-all active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer shadow-[0_14px_30px_-16px_rgba(15,61,52,0.7)]"
              >
                <span>{isSigningIn ? 'Opening...' : 'Start for free'}</span>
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
                className="flex-1 min-h-[48px] px-5 py-2.5 rounded-md bg-white/85 dark:bg-[#111B18]/85 border border-[#0F3D34]/25 dark:border-[#34D399]/30 text-[#0F3D34] dark:text-[#F2F4F1] text-[13px] font-medium tracking-[-0.01em] hover:bg-white dark:hover:bg-[#182621] disabled:opacity-50 transition-all active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Try without sign in
              </button>
            </motion.div>

            {authError && (
              <p role="alert" className="mt-3 text-xs text-rose-700 dark:text-rose-400">
                {authError}
              </p>
            )}

            <a
              href="#industries"
              className="mt-8 inline-flex items-center gap-2 text-xs font-medium text-[#49544F] dark:text-[#9CA9A3] hover:text-[#0F3D34] dark:hover:text-[#F2F4F1] transition-colors"
            >
              <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Explore all 10 industries</span>
            </a>
          </div>

          {/* Right Column: Interactive Role Switcher + Photo + Live Unclipped A4 Bill */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Choose a gig preview"
                className="inline-flex flex-wrap items-center gap-1 p-1 rounded-md bg-[#EBE7DC] dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A]"
              >
                {HERO_PROFILES.map((story) => {
                  const active = story.key === activeHeroProfile.key;
                  return (
                    <button
                      key={story.key}
                      role="tab"
                      type="button"
                      aria-selected={active}
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveHeroKey(story.key);
                      }}
                      className={`relative px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'text-[#F7F5EF] dark:text-[#06130F]'
                          : 'text-[#49544F] dark:text-[#9CA9A3] hover:text-[#0F3D34] dark:hover:text-[#F2F4F1]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId={prefersReduced ? undefined : 'hero-creator-tab'}
                          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                          aria-hidden="true"
                          className="absolute inset-0 rounded bg-[#0F3D34] dark:bg-[#34D399]"
                        />
                      )}
                      <span className="relative z-10">{story.tabLabel}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setHeroDeckMode((m) => (m === 'invoice' ? 'nudge' : 'invoice'));
                }}
                className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-md border border-[#DDD9CC] dark:border-[#20302A] bg-white/85 dark:bg-[#111B18] text-[11px] font-medium text-[#0F3D34] dark:text-[#34D399] hover:border-[#0F3D34] transition-all active:scale-[0.97] cursor-pointer"
              >
                <Sparkles className="w-3 h-3" aria-hidden="true" />
                {heroDeckMode === 'invoice' ? 'Preview reminder text' : 'View live A4 bill'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-stretch">
              {/* Interactive Portrait Frame */}
              <motion.figure
                key={activeHeroProfile.key}
                initial={prefersReduced ? false : { opacity: 0.72, scale: 0.985 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.28, ease: EDITORIAL_EASE }}
                className="sm:col-span-5 rounded-lg overflow-hidden border border-[#DDD9CC] dark:border-[#20302A] bg-[#EBE7DC] dark:bg-[#111B18] flex flex-col"
              >
                <div className="aspect-[3/4] relative overflow-hidden flex-1">
                  <img
                    src={activeHeroProfile.photo}
                    alt={activeHeroProfile.alt}
                    className="w-full h-full object-cover object-top"
                  />
                  <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/88 via-black/50 to-transparent pointer-events-none" />
                  <figcaption className="absolute inset-x-0 bottom-0 p-4 text-[#F7F5EF] space-y-1.5">
                    <p className="text-[11px] leading-snug text-white/90">
                      {activeHeroProfile.workflowSummary}
                    </p>
                    <div className="pt-1.5 border-t border-white/15">
                      <p className="font-serif text-[15px] leading-snug">
                        {activeHeroProfile.roleTitle}
                      </p>
                      <p className="text-[11px] text-white/75">
                        {activeHeroProfile.styleSubtitle}
                      </p>
                    </div>
                  </figcaption>
                </div>
              </motion.figure>

              {/* Responsive ResizeObserver Fitted Specimen */}
              <motion.div
                style={{ y: invoiceParallaxY }}
                className={`sm:col-span-7 w-full aspect-[794/980] rounded-lg border border-[#DDD9CC] dark:border-[#20302A] overflow-hidden relative select-none shadow-[0_32px_70px_-34px_rgba(15,61,52,0.42)] ${
                  heroDeckMode === 'invoice' && activeHeroProfile.dark
                    ? 'bg-[#090B10]'
                    : 'bg-white dark:bg-[#111B18]'
                }`}
              >
                <AnimatePresence mode="wait">
                  {heroDeckMode === 'invoice' ? (
                    <motion.div
                      key={`sheet-${activeHeroProfile.key}`}
                      initial={prefersReduced ? false : { opacity: 0, scale: 0.985 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={prefersReduced ? undefined : { opacity: 0, scale: 1.01 }}
                      transition={{ duration: 0.24, ease: EDITORIAL_EASE }}
                      className="w-full h-full"
                    >
                      <ScaledInvoiceSheet
                        invoice={showcaseInvoice}
                        insetPx={0}
                        className="h-full"
                      />
                    </motion.div>
                  ) : (
                    <motion.div
                      key={`nudge-${activeHeroProfile.key}`}
                      initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReduced ? undefined : { opacity: 0, y: -8 }}
                      transition={{ duration: 0.22, ease: EDITORIAL_EASE }}
                      className="p-6 h-full flex flex-col justify-between bg-[#F7F5EF] dark:bg-[#111B18] text-left"
                    >
                      <div className="space-y-4">
                        <div className="flex items-center justify-between border-b border-[#DDD9CC] dark:border-[#20302A] pb-3">
                          <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#B48232] dark:text-[#D8A857]">
                            Zero awkwardness nudge
                          </span>
                          <span className="font-mono text-[11px] text-[#5C6761] dark:text-[#9CA9A3]">
                            {activeHeroProfile.invoiceNumber}
                          </span>
                        </div>

                        <div className="p-4 rounded-lg bg-white dark:bg-[#182621] border border-[#DDD9CC] dark:border-[#20302A] space-y-2">
                          <div className="flex items-center gap-2 text-xs font-semibold text-[#0F3D34] dark:text-[#34D399]">
                            <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            WhatsApp &amp; Messages
                          </div>
                          <p className="text-xs leading-relaxed text-[#2E3834] dark:text-[#E5EBE7]">
                            &ldquo;{activeHeroProfile.nudgeText}&rdquo;
                          </p>
                        </div>

                        <div className="p-4 rounded-lg bg-white dark:bg-[#182621] border border-[#DDD9CC] dark:border-[#20302A] space-y-2">
                          <div className="flex items-center gap-2 text-xs font-semibold text-[#0F3D34] dark:text-[#F2F4F1]">
                            <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                            Gmail Subject (cleanly formatted)
                          </div>
                          <p className="font-mono text-[11px] text-[#2E3834] dark:text-[#C9D3CE]">
                            Friendly Reminder: Invoice {activeHeroProfile.invoiceNumber} ({formattedHeroTotal})
                          </p>
                        </div>
                      </div>

                      <div className="pt-4 border-t border-[#DDD9CC] dark:border-[#20302A] flex items-center justify-between gap-3">
                        <span className="text-xs text-[#5C6761] dark:text-[#9CA9A3]">
                          Template: {activeHeroProfile.templateLabel}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onContinueAsGuest();
                          }}
                          className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F] text-xs font-semibold cursor-pointer active:scale-[0.97]"
                        >
                          Use this setup
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {heroDeckMode === 'invoice' && (
                  <div
                    className={`absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t to-transparent pointer-events-none ${
                      activeHeroProfile.dark
                        ? 'from-[#090B10]/95 via-[#090B10]/60'
                        : 'from-white/95 via-white/65'
                    }`}
                  />
                )}
              </motion.div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: INTERACTIVE MULTI-INDUSTRY EXPLORER & WORKFLOW INSPECTOR */}
      <section
        id="industries"
        className="max-w-[1320px] mx-auto px-5 sm:px-10 py-20 sm:py-28 border-b border-[#DDD9CC] dark:border-[#20302A]"
      >
        <ScrollReveal className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
          <div>
            <p className="font-mono text-xs text-[#B48232] dark:text-[#D8A857] tracking-[0.04em]">
              Built for real work
            </p>
            <h2
              style={{ textWrap: 'balance' }}
              className="mt-2 font-serif text-[2rem] sm:text-[2.75rem] leading-[1.06] tracking-[-0.025em] text-[#0F3D34] dark:text-[#F2F4F1] max-w-[22ch]"
            >
              Tap any industry to see how your bill, advance, and follow up work.
            </h2>
          </div>
          <p className="text-[15px] leading-[1.7] text-[#49544F] dark:text-[#9CA9A3] max-w-[46ch]">
            Settled adapts to the way you get hired, whether that is a cafe stage split, bridal booking deposit, monthly coaching plan, custom pastry box, or electrical callout.
          </p>
        </ScrollReveal>

        {/* Category Filter Strip */}
        <div
          role="tablist"
          aria-label="Filter industries"
          className="flex flex-wrap items-center gap-2 mb-8"
        >
          {INDUSTRY_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => {
                  setSelectedCategory(cat.id);
                  const firstMatch =
                    cat.id === 'all'
                      ? INDUSTRY_PROFILES[0]
                      : INDUSTRY_PROFILES.find((p) => p.category === cat.id);
                  if (firstMatch) setInspectedIndustryKey(firstMatch.key);
                }}
                className={`min-h-[38px] px-4 py-1.5 rounded-md text-xs font-medium transition-all active:scale-[0.97] cursor-pointer ${
                  active
                    ? 'bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F]'
                    : 'bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] text-[#3F4A45] dark:text-[#A9B7AF] hover:border-[#0F3D34]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Split Interactive Stage: Left Photo Directory + Right Live Workflow Inspector */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Tappable Industry Photograph Grid */}
          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-4">
            {filteredIndustries.map((item) => {
              const isSelected = item.key === inspectedIndustry.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setInspectedIndustryKey(item.key)}
                  className={`group text-left rounded-lg overflow-hidden border transition-all cursor-pointer bg-white dark:bg-[#111B18] active:scale-[0.98] ${
                    isSelected
                      ? 'border-[#0F3D34] dark:border-[#34D399] ring-2 ring-[#0F3D34]/20 dark:ring-[#34D399]/25'
                      : 'border-[#DDD9CC] dark:border-[#20302A] hover:border-[#0F3D34]/60'
                  }`}
                >
                  <div className="aspect-[3/4] overflow-hidden bg-[#EBE7DC] dark:bg-[#182621] relative">
                    <img
                      src={item.photo}
                      alt={item.alt}
                      className="w-full h-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                    />
                    <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/75 via-black/30 to-transparent pointer-events-none" />
                    <span className="absolute left-3 bottom-2.5 right-3 font-serif text-[15px] text-white leading-tight">
                      {item.tabLabel}
                    </span>
                  </div>
                  <div className="px-3 py-2.5">
                    <p className="text-[11px] leading-snug text-[#49544F] dark:text-[#9CA9A3] line-clamp-2">
                      {item.shortDesc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Live Sticky Industry Workflow Inspector */}
          <div className="lg:col-span-5 lg:sticky lg:top-24">
            <AnimatePresence mode="wait">
              <motion.div
                key={inspectedIndustry.key}
                initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReduced ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.2, ease: EDITORIAL_EASE }}
                className="rounded-lg border border-[#DDD9CC] dark:border-[#20302A] bg-white dark:bg-[#111B18] overflow-hidden shadow-[0_24px_60px_-34px_rgba(15,61,52,0.3)]"
              >
                <div className="p-5 sm:p-6 border-b border-[#DDD9CC] dark:border-[#20302A] flex items-start justify-between gap-4 bg-[#F7F5EF]/70 dark:bg-[#15221D]">
                  <div>
                    <p className="font-mono text-[11px] text-[#B48232] dark:text-[#D8A857]">
                      {inspectedIndustry.invoiceNumber} · {inspectedIndustry.templateLabel}
                    </p>
                    <h3 className="mt-1 font-serif text-2xl text-[#0F3D34] dark:text-[#F2F4F1] leading-tight">
                      {inspectedIndustry.tabLabel}
                    </h3>
                    <p className="mt-1 text-xs text-[#5C6761] dark:text-[#9CA9A3]">
                      {inspectedIndustry.senderCity}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="block text-[10px] uppercase tracking-[0.06em] text-[#6F7A74] dark:text-[#72807A]">
                      Sample Total
                    </span>
                    <span className="font-mono text-lg font-semibold text-[#0F3D34] dark:text-[#34D399] tabular-nums">
                      Rs. {inspectedIndustry.itemRate.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                <div className="p-5 sm:p-6 space-y-5 text-sm">
                  {/* How Billing Works for This Trade */}
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#5C6761] dark:text-[#9CA9A3]">
                      How billing works here
                    </p>
                    <p className="mt-1.5 text-[14px] leading-relaxed text-[#2E3834] dark:text-[#E5EBE7]">
                      {inspectedIndustry.workflowSummary}
                    </p>
                  </div>

                  {/* Real Line Item & Deposit Split Breakdown */}
                  <div className="rounded-md border border-[#DDD9CC] dark:border-[#20302A] bg-[#F7F5EF]/60 dark:bg-[#0D1613] p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-[#0F3D34] dark:text-[#F2F4F1]">
                          {inspectedIndustry.projectTitle}
                        </p>
                        <p className="mt-0.5 text-xs text-[#5C6761] dark:text-[#9CA9A3]">
                          {inspectedIndustry.itemDesc}
                        </p>
                      </div>
                      <QrCode className="w-5 h-5 text-[#0F3D34] dark:text-[#34D399] shrink-0" aria-hidden="true" />
                    </div>

                    <div className="pt-2.5 border-t border-[#DDD9CC] dark:border-[#20302A] grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
                      <div>
                        <span className="block text-[10px] text-[#6F7A74] dark:text-[#72807A]">Total</span>
                        <span className="font-semibold text-[#141917] dark:text-[#F2F4F1]">
                          Rs. {inspectedIndustry.itemRate.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-[#6F7A74] dark:text-[#72807A]">Advance paid</span>
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                          Rs. {inspectedIndustry.advanceAmount.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-[#6F7A74] dark:text-[#72807A]">Balance due</span>
                        <span className="font-semibold text-[#B48232] dark:text-[#D8A857]">
                          Rs. {inspectedBalance.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-[#5C6761] dark:text-[#9CA9A3]">
                      {inspectedIndustry.taxLabel}
                    </p>
                  </div>

                  {/* Ready Follow Up Preview */}
                  <div className="rounded-md border border-[#DDD9CC] dark:border-[#20302A] p-3.5 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F3D34] dark:text-[#34D399]">
                      <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      Ready WhatsApp and SMS reminder
                    </div>
                    <p className="text-xs leading-relaxed text-[#3F4A45] dark:text-[#C9D3CE]">
                      &ldquo;{inspectedIndustry.nudgeText}&rdquo;
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={onContinueAsGuest}
                      className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F] text-xs font-semibold hover:bg-[#165246] dark:hover:bg-[#6EE7B7] transition-all active:scale-[0.97] cursor-pointer"
                    >
                      Build a {inspectedIndustry.tabLabel.toLowerCase()} bill
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </section>

      {/* SECTION 3: PRIVATE BANK VAULT */}
      <section
        id="vault"
        className="max-w-[1320px] mx-auto px-5 sm:px-10 py-20 sm:py-28 border-b border-[#DDD9CC] dark:border-[#20302A]"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
          <ScrollReveal className="lg:col-span-6 order-2 lg:order-1">
            <div className="relative rounded-lg overflow-hidden border border-[#DDD9CC] dark:border-[#20302A] bg-[#EBE7DC] dark:bg-[#111B18] aspect-[4/3]">
              <img
                src={vaultBrassPlates}
                alt="Frosted green architectural glass plates beside a brushed brass cylinder on travertine stone"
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
                      Primary Payout Account
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDemoRevealed((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium bg-white/10 hover:bg-white/20 transition-all active:scale-[0.96] cursor-pointer whitespace-nowrap shrink-0"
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
                      {demoRevealed ? 'yourname@okaxis' : 'yo•••@okaxis'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </ScrollReveal>

          <ScrollReveal delay={0.1} className="lg:col-span-6 order-1 lg:order-2 space-y-5">
            <p className="font-mono text-xs text-[#B48232] dark:text-[#D8A857] tracking-[0.04em]">
              Saved Payout Vault
            </p>
            <h2
              style={{ textWrap: 'balance' }}
              className="font-serif text-[2rem] sm:text-[2.65rem] leading-[1.08] tracking-[-0.025em] text-[#0F3D34] dark:text-[#F2F4F1]"
            >
              Type your IFSC and UPI once. Never hunt for them again.
            </h2>
            <p className="text-[15px] leading-[1.7] text-[#49544F] dark:text-[#9CA9A3] max-w-[50ch]">
              Keep your personal savings or current account tucked safely inside your private vault. Every new invoice starts pre filled with your UPI QR, while account numbers stay masked until you tap reveal.
            </p>
            <div className="pt-3 space-y-3 text-sm text-[#141917] dark:text-[#F2F4F1]">
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-4 h-4 mt-0.5 text-[#0F3D34] dark:text-[#34D399] shrink-0" aria-hidden="true" />
                <span>Private to your signed in account and synced safely.</span>
              </div>
              <div className="flex items-start gap-3">
                <Lock className="w-4 h-4 mt-0.5 text-[#0F3D34] dark:text-[#34D399] shrink-0" aria-hidden="true" />
                <span>Masked cleanly on screen whenever you share your screen with clients.</span>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* SECTION 4: INTERACTIVE FOLLOW UP ROUTER & CHANNEL SIMULATOR */}
      <section
        id="automation"
        className="max-w-[1320px] mx-auto px-5 sm:px-10 py-20 sm:py-28 border-b border-[#DDD9CC] dark:border-[#20302A]"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
          <ScrollReveal className="lg:col-span-6 space-y-5">
            <p className="font-mono text-xs text-[#B48232] dark:text-[#D8A857] tracking-[0.04em]">
              Automatic Payment Follow Ups
            </p>
            <h2
              style={{ textWrap: 'balance' }}
              className="font-serif text-[2rem] sm:text-[2.65rem] leading-[1.08] tracking-[-0.025em] text-[#0F3D34] dark:text-[#F2F4F1]"
            >
              Follow up across WhatsApp, Gmail, and normal Messages without sounding pushy.
            </h2>
            <p className="text-[15px] leading-[1.7] text-[#49544F] dark:text-[#9CA9A3] max-w-[50ch]">
              Test how Settled adapts each reminder as an invoice moves from upcoming to overdue or partial advance received.
            </p>

            {/* Reminder Timing Stage Switcher */}
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#5C6761] dark:text-[#9CA9A3]">
                1. Pick payment situation
              </p>
              <div className="flex flex-wrap gap-2">
                {DISPATCH_STAGES.map((stage) => {
                  const active = stage.key === dispatchStageKey;
                  return (
                    <button
                      key={stage.key}
                      type="button"
                      onClick={() => setDispatchStageKey(stage.key)}
                      className={`min-h-[36px] px-3.5 py-1.5 rounded-md text-xs font-medium transition-all active:scale-[0.97] cursor-pointer ${
                        active
                          ? 'bg-[#B48232] dark:bg-[#D8A857] text-[#F7F5EF] dark:text-[#06130F]'
                          : 'bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] text-[#2E3834] dark:text-[#C9D3CE] hover:border-[#B48232]'
                      }`}
                    >
                      {stage.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Channel Tester */}
            <div className="rounded-lg border border-[#DDD9CC] dark:border-[#20302A] bg-white dark:bg-[#111B18] p-4 space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#5C6761] dark:text-[#9CA9A3]">
                2. Choose delivery channel
              </p>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { key: 'whatsapp', label: 'WhatsApp', icon: MessageCircle },
                    { key: 'sms', label: 'Messages (SMS)', icon: MessageSquare },
                    { key: 'gmail', label: 'Gmail PDF', icon: Mail },
                  ] as const
                ).map((ch) => {
                  const Icon = ch.icon;
                  const active = activeChannelDemo === ch.key;
                  return (
                    <button
                      key={ch.key}
                      type="button"
                      onClick={() => setActiveChannelDemo(ch.key)}
                      className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all active:scale-[0.96] cursor-pointer ${
                        active
                          ? 'bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F]'
                          : 'bg-[#F3F0E8] dark:bg-[#182621] text-[#2E3834] dark:text-[#C9D3CE] hover:bg-[#EBE7DC]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                      {ch.label}
                    </button>
                  );
                })}
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={`${activeChannelDemo}-${dispatchStageKey}`}
                  initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReduced ? undefined : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.16, ease: EDITORIAL_EASE }}
                  className="p-3.5 rounded-md bg-[#F7F5EF] dark:bg-[#0D1613] border border-[#DDD9CC] dark:border-[#20302A] text-xs space-y-1.5"
                >
                  {activeChannelDemo === 'whatsapp' && (
                    <>
                      <p className="font-semibold text-emerald-800 dark:text-emerald-400">
                        WhatsApp + PDF ready ({activeStage.badgeText})
                      </p>
                      <p className="text-[#2E3834] dark:text-[#E5EBE7] leading-relaxed">
                        &ldquo;{activeStage.whatsappText}&rdquo;
                      </p>
                    </>
                  )}
                  {activeChannelDemo === 'sms' && (
                    <>
                      <p className="font-semibold text-[#0F3D34] dark:text-[#34D399]">
                        Android Messages &amp; iMessage ({activeStage.badgeText})
                      </p>
                      <p className="text-[#2E3834] dark:text-[#E5EBE7] leading-relaxed">
                        &ldquo;{activeStage.smsText}&rdquo;
                      </p>
                    </>
                  )}
                  {activeChannelDemo === 'gmail' && (
                    <>
                      <p className="font-semibold text-[#0F3D34] dark:text-[#F2F4F1]">
                        Subject: {activeStage.gmailSubject}
                      </p>
                      <p className="text-[#5C6761] dark:text-[#9CA9A3] leading-relaxed">
                        Sent from your own Gmail inbox with INV 247.pdf attached automatically and clean Rs. subject headers.
                      </p>
                    </>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </ScrollReveal>

          {/* Interactive Live Follow Up Dispatch Feed */}
          <ScrollReveal delay={0.1} className="lg:col-span-6 space-y-5">
            <div className="rounded-lg border border-[#DDD9CC] dark:border-[#20302A] bg-[#0F3D34] dark:bg-[#0D1714] p-4 sm:p-6 space-y-3 shadow-[0_24px_60px_-32px_rgba(15,61,52,0.55)]">
              <div className="flex items-center justify-between border-b border-white/15 pb-3">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#D8A857]">
                    Live Follow Up Dispatch · {activeStage.badgeText}
                  </p>
                  <p className="text-sm font-medium text-[#F7F5EF]">
                    Every reminder includes exact balance and PDF
                  </p>
                </div>
                <span className="font-mono text-[11px] text-[#A8BCB5]">
                  {activeStage.amountLabel}
                </span>
              </div>

              {/* 1. WhatsApp Card */}
              <button
                type="button"
                onClick={() => setActiveChannelDemo('whatsapp')}
                className={`w-full text-left rounded-md p-3.5 transition-all cursor-pointer border ${
                  activeChannelDemo === 'whatsapp'
                    ? 'bg-white text-[#141917] border-[#34D399] shadow-lg'
                    : 'bg-white/90 text-[#141917] border-transparent opacity-85 hover:opacity-100'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-emerald-800">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    WhatsApp
                  </span>
                  <span className="font-mono text-[10px] text-emerald-700 inline-flex items-center gap-1">
                    10:15 AM <CheckCheck className="w-3 h-3" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-[#2E3834] leading-relaxed">
                  {activeStage.whatsappText}
                </p>
                <div className="mt-2 inline-flex items-center gap-1.5 px-2 py-1 rounded bg-[#F3F0E8] text-[10px] font-mono text-[#0F3D34]">
                  <FileText className="w-3 h-3" aria-hidden="true" />
                  INV 247.pdf · UPI QR embedded
                </div>
              </button>

              {/* 2. Messages (SMS) Card */}
              <button
                type="button"
                onClick={() => setActiveChannelDemo('sms')}
                className={`w-full text-left rounded-md p-3.5 transition-all cursor-pointer border ${
                  activeChannelDemo === 'sms'
                    ? 'bg-white text-[#141917] border-[#34D399] shadow-lg'
                    : 'bg-white/90 text-[#141917] border-transparent opacity-85 hover:opacity-100'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#0F3D34]">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                    Normal Messages (SMS)
                  </span>
                  <span className="font-mono text-[10px] text-[#5C6761]">
                    Direct SMS tap
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-[#2E3834] leading-relaxed">
                  {activeStage.smsText}
                </p>
              </button>

              {/* 3. Gmail Clean Subject Card */}
              <button
                type="button"
                onClick={() => setActiveChannelDemo('gmail')}
                className={`w-full text-left rounded-md p-3.5 transition-all cursor-pointer border ${
                  activeChannelDemo === 'gmail'
                    ? 'bg-white text-[#141917] border-[#34D399] shadow-lg'
                    : 'bg-white/90 text-[#141917] border-transparent opacity-85 hover:opacity-100'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#141917]">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <Mail className="w-3.5 h-3.5 text-[#B48232]" aria-hidden="true" />
                    Gmail Dispatch
                  </span>
                  <span className="font-mono text-[10px] text-[#5C6761]">
                    Clean Rs. Subject
                  </span>
                </div>
                <p className="mt-1 font-mono text-[11px] font-semibold text-[#0F3D34]">
                  {activeStage.gmailSubject}
                </p>
                <p className="mt-1 text-xs text-[#49544F]">
                  Sent from your own Gmail with the crisp A4 PDF attached.
                </p>
              </button>
            </div>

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

      {/* SECTION 5: EXPRESSIVE TEMPLATE GALLERY (ZERO CLIPPING) */}
      <section
        id="templates"
        className="max-w-[1320px] mx-auto px-5 sm:px-10 py-20 sm:py-28"
      >
        <ScrollReveal className="flex flex-wrap items-end justify-between gap-4 mb-10">
          <div>
            <p className="font-mono text-xs text-[#B48232] dark:text-[#D8A857] tracking-[0.04em]">
              Expressive A4 Templates
            </p>
            <h2 className="mt-2 font-serif text-[2rem] sm:text-[2.65rem] leading-[1.08] tracking-[-0.025em] text-[#0F3D34] dark:text-[#F2F4F1]">
              Minimal when you want calm. Loud when you want sparks.
            </h2>
          </div>
          <p className="text-sm text-[#49544F] dark:text-[#9CA9A3] max-w-[44ch]">
            Tap any look to open it inside the studio. Switch from neon on black cyber sheets and retro pixel receipts to warm editorial serif in one tap.
          </p>
        </ScrollReveal>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {galleryRibbonInvoices.map(({ meta, invoice }, idx) => (
            <ScrollReveal key={meta.id} delay={idx * 0.05}>
              <motion.button
                type="button"
                whileHover={prefersReduced ? undefined : { y: -5 }}
                whileTap={prefersReduced ? undefined : { scale: 0.98 }}
                transition={{ duration: 0.2, ease: EDITORIAL_EASE }}
                onClick={onContinueAsGuest}
                className="w-full text-left rounded-lg border border-[#DDD9CC] dark:border-[#20302A] bg-white dark:bg-[#111B18] overflow-hidden cursor-pointer group hover:border-[#0F3D34] dark:hover:border-[#34D399] transition-colors"
              >
                <div className="relative h-[265px] overflow-hidden bg-[#EBE7DC]/70 dark:bg-[#0A110F] border-b border-[#DDD9CC] dark:border-[#20302A]">
                  <ScaledInvoiceSheet
                    invoice={invoice}
                    insetPx={10}
                    className="h-full"
                  />
                  <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#EBE7DC]/90 to-transparent dark:from-[#0A110F]/90 pointer-events-none" />
                </div>
                <div className="px-4 py-3.5 flex items-center justify-between gap-2">
                  <div>
                    <span className="block font-serif text-[16px] font-medium text-[#0F3D34] dark:text-[#F2F4F1]">
                      {meta.label}
                    </span>
                    <span className="text-[11px] text-[#6F7A74] dark:text-[#72807A]">
                      {meta.vibe}
                    </span>
                  </div>
                  <span className="text-xs font-medium text-[#0F3D34] dark:text-[#34D399] group-hover:translate-x-0.5 transition-transform inline-flex items-center gap-1">
                    Open <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </span>
                </div>
              </motion.button>
            </ScrollReveal>
          ))}
        </div>
      </section>

      {/* SECTION 6: FULL BLEED PROMISE & HOMELY INDIAN SIGNATURE */}
      <section
        id="free-tier"
        className="bg-[#0F3D34] dark:bg-[#111B18] text-[#F7F5EF] border-t border-[#165246] dark:border-[#20302A]"
      >
        <div className="max-w-[1320px] mx-auto px-5 sm:px-10 py-16 sm:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <ScrollReveal className="lg:col-span-7 space-y-4">
            <p className="font-mono text-xs text-[#D8A857] tracking-[0.04em]">
              Our promise
            </p>
            <h2
              style={{ textWrap: 'balance' }}
              className="font-serif text-[2rem] sm:text-[2.75rem] leading-[1.08] tracking-[-0.025em]"
            >
              Managing your payments shouldn&apos;t come with a payment.
            </h2>
            <p className="text-[15px] leading-[1.7] text-[#C6D4CF] max-w-[54ch]">
              Create and save invoices without limits, keep drafts safely when interrupted halfway, attach your UPI QR automatically, and nudge clients across Gmail, WhatsApp, and Messages without subscriptions or hidden cuts.
            </p>
          </ScrollReveal>

          <ScrollReveal delay={0.08} className="lg:col-span-5 flex flex-col sm:flex-row lg:flex-col xl:flex-row gap-3 lg:justify-end">
            <button
              type="button"
              disabled={isSigningIn}
              onClick={() => void onLogIn()}
              className="min-h-[48px] px-6 py-2.5 rounded-md bg-[#F3F0E8] text-[#0F3D34] text-[13px] font-semibold hover:bg-white transition-all active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign in and save to cloud
            </button>
            <button
              type="button"
              disabled={isSigningIn}
              onClick={onContinueAsGuest}
              className="min-h-[48px] px-6 py-2.5 rounded-md border border-white/30 text-[#F7F5EF] text-[13px] font-medium hover:bg-white/10 transition-all active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Start right now
            </button>
          </ScrollReveal>
        </div>

        <footer className="border-t border-white/10">
          <div className="max-w-[1320px] mx-auto px-5 sm:px-10 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#C6D4CF]">
            <div className="flex items-center gap-3">
              <span className="font-serif text-base text-[#F7F5EF]">
                settled<span className="text-[#D8A857]">.</span>
              </span>
              <span className="text-white/35">·</span>
              <span className="font-medium text-[#F7F5EF]">
                Crafted with love in India, for Indians.
              </span>
            </div>
            <span className="text-[#A8BCB5] text-center sm:text-right">
              Built for creators, bands, photographers, bakeries, stylists, trades and anyone getting paid for their work.
            </span>
          </div>
        </footer>
      </section>
    </div>
  );
}
