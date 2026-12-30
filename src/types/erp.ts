export type DocumentType = 'QUOTATION' | 'TAX_INVOICE' | 'PROFORMA_INVOICE' | 'PURCHASE_ORDER';

export type PackagingSize = '5L' | '10L' | '16L' | '20L' | '200L' | 'Bulk';

export interface Product {
  id: string;
  name: string;
  category: 'Silicates & Primers' | 'Finishes & Paints' | 'Thinners' | 'Specialty Coatings';
  hsn: string;
  costPrice: number; // My Rate / Cost Price
  sellingPrice: number; // Selling Rate
  packagingSizes: string[];
  stockLtrs: number;
  minStockAlert: number;
  lastUpdated?: string;
}

export interface InvoiceItem {
  id: string;
  productId?: string;
  description: string;
  hsn: string;
  quantity: number;
  unit: string; // e.g. "LTR"
  packagingDrumSize?: string;
  rate: number; // ₹/Ltr
  gstRate: number; // e.g. 18 (%)
  amount: number; // calculated: quantity * rate
}

export type TaxType = 'INTERSTATE_IGST' | 'INTRASTATE_CGST_SGST';

export interface DocumentData {
  id: string;
  docType: DocumentType;
  docNumber: string; // e.g. SE/26-27/QT/02, SE/26-27/INV/01, S3E/26-27/022, SE/26-27/PO/026
  date: string; // YYYY-MM-DD
  partyName: string;
  partyAddress: string;
  partyCityStateZip: string;
  contactPerson: string; // "Kind Attention : MURTUZA ALI SIR"
  partyGstin: string;
  stateName: string;
  stateCode?: string;
  termsOfDelivery: string;
  items: InvoiceItem[];
  taxType: TaxType;
  advancePaid: number;
  roundOff: number;
  createdAt: string;
  notes?: string;

  // Additional fields for PO & Proforma Invoice
  deliveryNote?: string;
  paymentMode?: string; // e.g. "RTGS", "30 days after reciept of material"
  supplierRef?: string;
  ourRef?: string;
  buyersOrderNo?: string;
  buyersOrderDate?: string;
  dispatchDocNo?: string;
  deliveryNoteDate?: string;
  dispatchedThrough?: string;
  destination?: string; // e.g. "Pithampur"
  billOfLading?: string; // Bill of Lading / LR-RR No.
  motorVehicleNo?: string;
  shipToName?: string;
  shipToAddress?: string; // Delivery address / Consignee
  placeOfSupply?: string; // e.g. "Madhya Pradesh"
  refNoAndDate?: string; // e.g. "S3E/26-27/022 dt. 7-Oct-26"
  otherReferences?: string;
  signatoryTitle?: string; // e.g. "(Proprietor)" or "Authorised Signatory"
}

export interface BankDetails {
  bankName: string;
  accountNo: string;
  ifscCode: string;
  branchName: string;
  accountType?: string;
  upiId?: string;
}

export interface CompanyProfile {
  name: string;
  gstin: string;
  addressLine1: string;
  addressLine2: string;
  area: string;
  cityStatePin: string;
  email: string;
  phone: string;
  logoUrl?: string;
  bankDetails: BankDetails;
  termsDefault: string;
  authorizedSignatoryText: string;
  signatureUrl?: string;
  googleAppsScriptUrl?: string;
}

export type AccountingEntryType = 'INCOME' | 'EXPENSE';

export type AccountingPaymentMode =
  | 'Cash'
  | 'Bank Transfer / NEFT'
  | 'UPI'
  | 'RTGS'
  | 'Cheque';

export interface AccountingEntry {
  id: string;
  date: string; // YYYY-MM-DD
  type: AccountingEntryType;
  category: string;
  description: string;
  partyName?: string;
  paymentMode: AccountingPaymentMode;
  referenceNo?: string;
  taxableAmount: number;
  gstRate: number; // e.g. 0, 5, 12, 18, 28
  gstAmount: number;
  totalAmount: number;
  sourceDocId?: string; // Links back to a DocumentData item to prevent duplicate import
  createdAt: string;
}

export const INCOME_CATEGORIES = [
  'Product Sales',
  'Advance Received',
  'Coating / Job Work',
  'Interest / Discount Received',
  'Other Income',
] as const;

export const EXPENSE_CATEGORIES = [
  'Raw Material / Paint Purchase',
  'Packaging & Drums',
  'Freight & Transport',
  'Labour & Wages',
  'Rent & Utilities',
  'Fuel & Conveyance',
  'Staff Salary',
  'Marketing & Commission',
  'Office & Maintenance',
  'Bank Charges & Misc',
] as const;

export const PAYMENT_MODES: AccountingPaymentMode[] = [
  'Bank Transfer / NEFT',
  'RTGS',
  'UPI',
  'Cash',
  'Cheque',
];

