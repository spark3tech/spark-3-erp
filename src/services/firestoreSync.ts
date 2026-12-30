import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AccountingEntry,
  AccountingPaymentMode,
  CompanyProfile,
  DocumentData,
  InvoiceItem,
  Product,
} from '../types/erp';
import { db, handleFirestoreError, OperationType } from '../firebase';

const MAX_LIST_LIMIT = 200;

export function sanitizeFirestoreId(rawId: string, fallbackPrefix = 'item'): string {
  const cleaned = (rawId || '')
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 128);
  return cleaned.length > 0 ? cleaned : `${fallbackPrefix}-${Date.now()}`;
}

function clampStr(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback.slice(0, maxLen);
  return value.slice(0, maxLen);
}

function clampNum(value: unknown, min: number, max: number, fallback = 0): number {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function stripOptionalString(
  obj: Record<string, unknown>,
  key: string,
  value: unknown,
  maxLen: number
) {
  if (typeof value === 'string' && value.length > 0) {
    obj[key] = value.slice(0, maxLen);
  }
}

function buildCompanyPayload(company: CompanyProfile): Record<string, unknown> {
  const bankDetails: Record<string, unknown> = {
    bankName: clampStr(company.bankDetails?.bankName, 120),
    accountNo: clampStr(company.bankDetails?.accountNo, 60),
    ifscCode: clampStr(company.bankDetails?.ifscCode, 30),
    branchName: clampStr(company.bankDetails?.branchName, 120),
  };
  stripOptionalString(bankDetails, 'accountType', company.bankDetails?.accountType, 60);
  stripOptionalString(bankDetails, 'upiId', company.bankDetails?.upiId, 120);

  const payload: Record<string, unknown> = {
    name: clampStr(company.name, 200, 'SPARK 3 ENTERPRISES') || 'SPARK 3 ENTERPRISES',
    gstin: clampStr(company.gstin, 20),
    addressLine1: clampStr(company.addressLine1, 200),
    addressLine2: clampStr(company.addressLine2, 200),
    area: clampStr(company.area, 200),
    cityStatePin: clampStr(company.cityStatePin, 200),
    email: clampStr(company.email, 200),
    phone: clampStr(company.phone, 40),
    bankDetails,
    termsDefault: clampStr(company.termsDefault, 1000),
    authorizedSignatoryText: clampStr(company.authorizedSignatoryText, 120),
  };
  stripOptionalString(payload, 'googleAppsScriptUrl', company.googleAppsScriptUrl, 500);
  return payload;
}

const VALID_PRODUCT_CATEGORIES: Product['category'][] = [
  'Silicates & Primers',
  'Finishes & Paints',
  'Thinners',
  'Specialty Coatings',
];

function buildProductPayload(product: Product): Record<string, unknown> {
  const category = VALID_PRODUCT_CATEGORIES.includes(product.category)
    ? product.category
    : 'Silicates & Primers';

  const packagingSizes = Array.isArray(product.packagingSizes)
    ? product.packagingSizes
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .map((s) => s.slice(0, 20))
        .slice(0, 10)
    : [];

  const payload: Record<string, unknown> = {
    name: clampStr(product.name, 200, 'Industrial Coating') || 'Industrial Coating',
    category,
    hsn: clampStr(product.hsn, 20, '3209190'),
    costPrice: clampNum(product.costPrice, 0, 10000000, 0),
    sellingPrice: clampNum(product.sellingPrice, 0, 10000000, 0),
    packagingSizes,
    stockLtrs: clampNum(product.stockLtrs, 0, 100000000, 0),
    minStockAlert: clampNum(product.minStockAlert, 0, 100000000, 0),
  };
  stripOptionalString(payload, 'lastUpdated', product.lastUpdated, 40);
  return payload;
}

function sanitizeInvoiceItem(item: InvoiceItem, index: number): Record<string, unknown> {
  const clean: Record<string, unknown> = {
    id: sanitizeFirestoreId(item.id || `it-${index}`, 'it'),
    description: clampStr(item.description, 300),
    hsn: clampStr(item.hsn, 20),
    quantity: clampNum(item.quantity, 0, 10000000, 0),
    unit: clampStr(item.unit, 20, 'LTR'),
    rate: clampNum(item.rate, 0, 100000000, 0),
    gstRate: clampNum(item.gstRate, 0, 100, 18),
    amount: clampNum(item.amount, 0, 10000000000, 0),
  };
  stripOptionalString(clean, 'productId', item.productId, 128);
  stripOptionalString(clean, 'packagingDrumSize', item.packagingDrumSize, 40);
  return clean;
}

function buildDocumentPayload(docData: DocumentData): Record<string, unknown> {
  const items = Array.isArray(docData.items)
    ? docData.items.slice(0, 100).map((it, idx) => sanitizeInvoiceItem(it, idx))
    : [];

  const payload: Record<string, unknown> = {
    docType: ['QUOTATION', 'TAX_INVOICE', 'PROFORMA_INVOICE', 'PURCHASE_ORDER'].includes(
      docData.docType
    )
      ? docData.docType
      : 'QUOTATION',
    docNumber: clampStr(docData.docNumber, 80, 'SE/26-27/QT/01') || 'SE/26-27/QT/01',
    date: clampStr(docData.date, 20),
    partyName: clampStr(docData.partyName, 200),
    partyAddress: clampStr(docData.partyAddress, 400),
    partyCityStateZip: clampStr(docData.partyCityStateZip, 200),
    contactPerson: clampStr(docData.contactPerson, 200),
    partyGstin: clampStr(docData.partyGstin, 30),
    stateName: clampStr(docData.stateName, 80),
    termsOfDelivery: clampStr(docData.termsOfDelivery, 500),
    items,
    taxType:
      docData.taxType === 'INTERSTATE_IGST' || docData.taxType === 'INTRASTATE_CGST_SGST'
        ? docData.taxType
        : 'INTRASTATE_CGST_SGST',
    advancePaid: clampNum(docData.advancePaid, 0, 10000000000, 0),
    roundOff: clampNum(docData.roundOff, -1000, 1000, 0),
  };

  stripOptionalString(payload, 'stateCode', docData.stateCode, 10);
  stripOptionalString(payload, 'notes', docData.notes, 1000);
  stripOptionalString(payload, 'deliveryNote', docData.deliveryNote, 200);
  stripOptionalString(payload, 'paymentMode', docData.paymentMode, 200);
  stripOptionalString(payload, 'supplierRef', docData.supplierRef, 200);
  stripOptionalString(payload, 'ourRef', docData.ourRef, 200);
  stripOptionalString(payload, 'buyersOrderNo', docData.buyersOrderNo, 120);
  stripOptionalString(payload, 'buyersOrderDate', docData.buyersOrderDate, 40);
  stripOptionalString(payload, 'dispatchDocNo', docData.dispatchDocNo, 120);
  stripOptionalString(payload, 'deliveryNoteDate', docData.deliveryNoteDate, 40);
  stripOptionalString(payload, 'dispatchedThrough', docData.dispatchedThrough, 160);
  stripOptionalString(payload, 'destination', docData.destination, 160);
  stripOptionalString(payload, 'billOfLading', docData.billOfLading, 120);
  stripOptionalString(payload, 'motorVehicleNo', docData.motorVehicleNo, 60);
  stripOptionalString(payload, 'shipToName', docData.shipToName, 200);
  stripOptionalString(payload, 'shipToAddress', docData.shipToAddress, 400);
  stripOptionalString(payload, 'placeOfSupply', docData.placeOfSupply, 100);
  stripOptionalString(payload, 'refNoAndDate', docData.refNoAndDate, 200);
  stripOptionalString(payload, 'otherReferences', docData.otherReferences, 200);
  stripOptionalString(payload, 'signatoryTitle', docData.signatoryTitle, 120);
  return payload;
}

const VALID_PAYMENT_MODES: AccountingPaymentMode[] = [
  'Cash',
  'Bank Transfer / NEFT',
  'UPI',
  'RTGS',
  'Cheque',
];

function buildAccountingPayload(entry: AccountingEntry): Record<string, unknown> {
  const paymentMode = VALID_PAYMENT_MODES.includes(entry.paymentMode)
    ? entry.paymentMode
    : 'Bank Transfer / NEFT';

  const payload: Record<string, unknown> = {
    date: clampStr(entry.date, 20),
    type: entry.type === 'EXPENSE' ? 'EXPENSE' : 'INCOME',
    category: clampStr(entry.category, 100, 'Other Income') || 'Other Income',
    description: clampStr(entry.description, 400),
    paymentMode,
    taxableAmount: clampNum(entry.taxableAmount, 0, 10000000000, 0),
    gstRate: clampNum(entry.gstRate, 0, 100, 0),
    gstAmount: clampNum(entry.gstAmount, 0, 10000000000, 0),
    totalAmount: clampNum(entry.totalAmount, 0, 10000000000, 0),
  };
  stripOptionalString(payload, 'partyName', entry.partyName, 200);
  stripOptionalString(payload, 'referenceNo', entry.referenceNo, 100);
  stripOptionalString(payload, 'sourceDocId', entry.sourceDocId, 128);
  return payload;
}

export interface LoadedCloudData {
  company: Partial<CompanyProfile> | null;
  products: Product[];
  documents: DocumentData[];
  accountingEntries: AccountingEntry[];
  hasCloudData: boolean;
}

export async function loadUserCloudData(uid: string): Promise<LoadedCloudData> {
  const profilePath = `users/${uid}/profile/company`;
  const productsPath = `users/${uid}/products`;
  const documentsPath = `users/${uid}/documents`;
  const accountingPath = `users/${uid}/accounting`;

  let company: Partial<CompanyProfile> | null = null;
  try {
    const profileSnap = await getDoc(doc(db, 'users', uid, 'profile', 'company'));
    if (profileSnap.exists()) {
      const data = profileSnap.data();
      company = {
        name: data.name,
        gstin: data.gstin,
        addressLine1: data.addressLine1,
        addressLine2: data.addressLine2,
        area: data.area,
        cityStatePin: data.cityStatePin,
        email: data.email,
        phone: data.phone,
        bankDetails: data.bankDetails,
        termsDefault: data.termsDefault,
        authorizedSignatoryText: data.authorizedSignatoryText,
        ...(typeof data.googleAppsScriptUrl === 'string'
          ? { googleAppsScriptUrl: data.googleAppsScriptUrl }
          : {}),
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }

  let products: Product[] = [];
  try {
    const q = query(
      collection(db, 'users', uid, 'products'),
      where('ownerId', '==', uid),
      limit(MAX_LIST_LIMIT)
    );
    const snap = await getDocs(q);
    products = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: data.id || d.id,
        name: data.name,
        category: data.category,
        hsn: data.hsn,
        costPrice: data.costPrice,
        sellingPrice: data.sellingPrice,
        packagingSizes: Array.isArray(data.packagingSizes) ? data.packagingSizes : [],
        stockLtrs: data.stockLtrs,
        minStockAlert: data.minStockAlert,
        ...(typeof data.lastUpdated === 'string' ? { lastUpdated: data.lastUpdated } : {}),
      } as Product;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, productsPath);
  }

  let documents: DocumentData[] = [];
  try {
    const q = query(
      collection(db, 'users', uid, 'documents'),
      where('ownerId', '==', uid),
      limit(MAX_LIST_LIMIT)
    );
    const snap = await getDocs(q);
    documents = snap.docs.map((d) => {
      const data = d.data();
      const { ownerId: _o, updatedAt: _u, createdAt, ...rest } = data;
      return {
        ...rest,
        id: data.id || d.id,
        createdAt: toIsoString(createdAt),
      } as DocumentData;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, documentsPath);
  }

  let accountingEntries: AccountingEntry[] = [];
  try {
    const q = query(
      collection(db, 'users', uid, 'accounting'),
      where('ownerId', '==', uid),
      limit(MAX_LIST_LIMIT)
    );
    const snap = await getDocs(q);
    accountingEntries = snap.docs.map((d) => {
      const data = d.data();
      const { ownerId: _o, updatedAt: _u, createdAt, ...rest } = data;
      return {
        ...rest,
        id: data.id || d.id,
        createdAt: toIsoString(createdAt),
      } as AccountingEntry;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, accountingPath);
  }

  return {
    company,
    products,
    documents,
    accountingEntries,
    hasCloudData:
      company !== null ||
      products.length > 0 ||
      documents.length > 0 ||
      accountingEntries.length > 0,
  };
}

export async function upsertCompanyProfile(
  uid: string,
  company: CompanyProfile,
  existsHint: boolean
): Promise<void> {
  const ref = doc(db, 'users', uid, 'profile', 'company');
  const path = `users/${uid}/profile/company`;
  const payload = buildCompanyPayload(company);
  try {
    if (existsHint) {
      await updateDoc(ref, { ...payload, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, {
        ...payload,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    if (existsHint && error instanceof Error && error.message.toLowerCase().includes('no document to update')) {
      try {
        await setDoc(ref, {
          ...payload,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return;
      } catch (createError) {
        handleFirestoreError(createError, OperationType.CREATE, path);
      }
    }
    handleFirestoreError(error, existsHint ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function upsertProduct(
  uid: string,
  product: Product,
  existsHint: boolean
): Promise<string> {
  const cleanId = sanitizeFirestoreId(product.id, 'prod');
  const ref = doc(db, 'users', uid, 'products', cleanId);
  const path = `users/${uid}/products/${cleanId}`;
  const payload = buildProductPayload(product);
  try {
    if (existsHint) {
      await updateDoc(ref, { ...payload, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, {
        ...payload,
        ownerId: uid,
        id: cleanId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return cleanId;
  } catch (error) {
    if (existsHint && error instanceof Error && error.message.toLowerCase().includes('no document to update')) {
      try {
        await setDoc(ref, {
          ...payload,
          ownerId: uid,
          id: cleanId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return cleanId;
      } catch (createError) {
        handleFirestoreError(createError, OperationType.CREATE, path);
      }
    }
    handleFirestoreError(error, existsHint ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function adjustProductStockCloud(
  uid: string,
  productId: string,
  stockLtrs: number,
  lastUpdated: string
): Promise<void> {
  const cleanId = sanitizeFirestoreId(productId, 'prod');
  const ref = doc(db, 'users', uid, 'products', cleanId);
  const path = `users/${uid}/products/${cleanId}`;
  try {
    await updateDoc(ref, {
      stockLtrs: clampNum(stockLtrs, 0, 100000000, 0),
      lastUpdated: clampStr(lastUpdated, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProductCloud(uid: string, productId: string): Promise<void> {
  const cleanId = sanitizeFirestoreId(productId, 'prod');
  const path = `users/${uid}/products/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'products', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertDocumentCloud(
  uid: string,
  docData: DocumentData,
  existsHint: boolean
): Promise<string> {
  const cleanId = sanitizeFirestoreId(docData.id, 'doc');
  const ref = doc(db, 'users', uid, 'documents', cleanId);
  const path = `users/${uid}/documents/${cleanId}`;
  const payload = buildDocumentPayload(docData);
  try {
    if (existsHint) {
      await updateDoc(ref, { ...payload, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, {
        ...payload,
        ownerId: uid,
        id: cleanId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return cleanId;
  } catch (error) {
    if (existsHint && error instanceof Error && error.message.toLowerCase().includes('no document to update')) {
      try {
        await setDoc(ref, {
          ...payload,
          ownerId: uid,
          id: cleanId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return cleanId;
      } catch (createError) {
        handleFirestoreError(createError, OperationType.CREATE, path);
      }
    }
    handleFirestoreError(error, existsHint ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteDocumentCloud(uid: string, docId: string): Promise<void> {
  const cleanId = sanitizeFirestoreId(docId, 'doc');
  const path = `users/${uid}/documents/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'documents', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertAccountingEntryCloud(
  uid: string,
  entry: AccountingEntry,
  existsHint: boolean
): Promise<string> {
  const cleanId = sanitizeFirestoreId(entry.id, 'acc');
  const ref = doc(db, 'users', uid, 'accounting', cleanId);
  const path = `users/${uid}/accounting/${cleanId}`;
  const payload = buildAccountingPayload(entry);
  try {
    if (existsHint) {
      await updateDoc(ref, { ...payload, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, {
        ...payload,
        ownerId: uid,
        id: cleanId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return cleanId;
  } catch (error) {
    if (existsHint && error instanceof Error && error.message.toLowerCase().includes('no document to update')) {
      try {
        await setDoc(ref, {
          ...payload,
          ownerId: uid,
          id: cleanId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return cleanId;
      } catch (createError) {
        handleFirestoreError(createError, OperationType.CREATE, path);
      }
    }
    handleFirestoreError(error, existsHint ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteAccountingEntryCloud(uid: string, entryId: string): Promise<void> {
  const cleanId = sanitizeFirestoreId(entryId, 'acc');
  const path = `users/${uid}/accounting/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'accounting', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncLocalSnapshotToCloud(
  uid: string,
  company: CompanyProfile,
  products: Product[],
  documents: DocumentData[],
  accountingEntries: AccountingEntry[],
  knownIds: {
    hasProfile: boolean;
    products: Set<string>;
    documents: Set<string>;
    accounting: Set<string>;
  }
): Promise<{
  products: Set<string>;
  documents: Set<string>;
  accounting: Set<string>;
}> {
  const nextProducts = new Set(knownIds.products);
  const nextDocs = new Set(knownIds.documents);
  const nextAcc = new Set(knownIds.accounting);

  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

  ops.push((batch) => {
    const ref = doc(db, 'users', uid, 'profile', 'company');
    const payload = buildCompanyPayload(company);
    if (knownIds.hasProfile) {
      batch.update(ref, { ...payload, updatedAt: serverTimestamp() });
    } else {
      batch.set(ref, {
        ...payload,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  });

  for (const product of products.slice(0, MAX_LIST_LIMIT)) {
    const cleanId = sanitizeFirestoreId(product.id, 'prod');
    const exists = nextProducts.has(cleanId);
    nextProducts.add(cleanId);
    ops.push((batch) => {
      const ref = doc(db, 'users', uid, 'products', cleanId);
      const payload = buildProductPayload(product);
      if (exists) {
        batch.update(ref, { ...payload, updatedAt: serverTimestamp() });
      } else {
        batch.set(ref, {
          ...payload,
          ownerId: uid,
          id: cleanId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });
  }

  for (const docItem of documents.slice(0, MAX_LIST_LIMIT)) {
    const cleanId = sanitizeFirestoreId(docItem.id, 'doc');
    const exists = nextDocs.has(cleanId);
    nextDocs.add(cleanId);
    ops.push((batch) => {
      const ref = doc(db, 'users', uid, 'documents', cleanId);
      const payload = buildDocumentPayload(docItem);
      if (exists) {
        batch.update(ref, { ...payload, updatedAt: serverTimestamp() });
      } else {
        batch.set(ref, {
          ...payload,
          ownerId: uid,
          id: cleanId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });
  }

  for (const entry of accountingEntries.slice(0, MAX_LIST_LIMIT)) {
    const cleanId = sanitizeFirestoreId(entry.id, 'acc');
    const exists = nextAcc.has(cleanId);
    nextAcc.add(cleanId);
    ops.push((batch) => {
      const ref = doc(db, 'users', uid, 'accounting', cleanId);
      const payload = buildAccountingPayload(entry);
      if (exists) {
        batch.update(ref, { ...payload, updatedAt: serverTimestamp() });
      } else {
        batch.set(ref, {
          ...payload,
          ownerId: uid,
          id: cleanId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });
  }

  const CHUNK_SIZE = 400;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const chunk = ops.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    chunk.forEach((fn) => fn(batch));
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
    }
  }

  return {
    products: nextProducts,
    documents: nextDocs,
    accounting: nextAcc,
  };
}
