export type TemplateId =
  | 'editorial'
  | 'minimal'
  | 'creator'
  | 'classic'
  | 'nocturne'
  | 'swiss'
  | 'pastel'
  | 'sidebar';

export type AccentColorId =
  | 'slate'
  | 'cobalt'
  | 'emerald'
  | 'clay'
  | 'plum'
  | 'rose'
  | 'amber'
  | 'custom';

export type SurfaceTone = 'light' | 'dark';

export type ThemeMode = 'light' | 'dark';

export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'INR' | 'CAD' | 'AUD' | 'SGD';

export type InvoiceStatus = 'draft' | 'sent' | 'paid';

export type TaxMode = 'simple' | 'gst';

export type GstRegime = 'cgst_sgst' | 'igst';

export type QrMode = 'auto' | 'upload' | 'none';

export type WizardStep = 1 | 2 | 3 | 4;

export type WorkspaceView = 'builder' | 'saved';

export interface BankDetails {
  accountHolder: string;
  bankName: string;
  accountNumber: string;
  routingCode: string;
  accountType: string;
  upiOrHandle: string;
  bankBranchOrAddress: string;
  qrMode: QrMode;
  qrCodeDataUrl: string;
}

export interface SenderProfile {
  businessName: string;
  tagline: string;
  email: string;
  phone: string;
  address: string;
  taxId: string;
  websiteOrSocial: string;
  logoDataUrl: string;
}

export interface ClientDetails {
  name: string;
  company: string;
  email: string;
  phone: string;
  address: string;
}

export interface LineItem {
  id: string;
  description: string;
  details: string;
  quantity: number;
  rate: number;
}

export interface InvoiceData {
  id: string;
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  currency: CurrencyCode;
  projectTitle: string;
  sender: SenderProfile;
  client: ClientDetails;
  bank: BankDetails;
  items: LineItem[];
  discountType: 'percent' | 'fixed';
  discountValue: number;
  taxRate: number;
  taxMode: TaxMode;
  gstRegime: GstRegime;
  tdsEnabled: boolean;
  tdsRate: number;
  notes: string;
  paymentTerms: string;
  templateId: TemplateId;
  accentColor: AccentColorId;
  customAccentHex: string;
  surfaceTone: SurfaceTone;
  status: InvoiceStatus;
  exportedAt?: string;
  paidAt?: string;
  updatedAt: string;
}

export interface InvoiceTotals {
  subtotal: number;
  discountAmount: number;
  taxableAmount: number;
  taxAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  total: number;
  tdsAmount: number;
  netPayable: number;
}

export interface DetectedEmail {
  email: string;
  source: string;
  priority: number;
}

export interface DetectedPhone {
  raw: string;
  e164Digits: string;
  formatted: string;
  source: string;
  priority: number;
}

export interface ContactExtractionResult {
  emails: DetectedEmail[];
  phones: DetectedPhone[];
  primaryEmail: string | null;
  primaryPhone: DetectedPhone | null;
}
