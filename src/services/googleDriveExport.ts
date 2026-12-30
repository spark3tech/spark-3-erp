import { AccountingEntry, CompanyProfile, DocumentData, Product } from '../types/erp';
import { formatINR, numberToIndianWords } from '../utils/numberToWords';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';
const ERP_FOLDER_NAME = 'SPARK 3 ENTERPRISES ERP';

export const MIME_TYPES = {
  FOLDER: 'application/vnd.google-apps.folder',
  SHEET: 'application/vnd.google-apps.spreadsheet',
  DOC: 'application/vnd.google-apps.document',
} as const;

export interface DriveFileSummary {
  id: string;
  name: string;
  mimeType: string;
  webViewLink?: string;
  modifiedTime?: string;
}

export class DriveAuthError extends Error {
  constructor(message = 'Your Google Drive session expired. Please reconnect.') {
    super(message);
    this.name = 'DriveAuthError';
  }
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function csvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function rowsToCsv(rows: unknown[][]): string {
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
}

function todayTag(): string {
  return new Date().toISOString().split('T')[0];
}

async function driveFetch(
  url: string,
  accessToken: string,
  init?: RequestInit
): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.headers || {}),
    },
  });

  if (res.status === 401) {
    throw new DriveAuthError();
  }

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Google Drive API error (${res.status}): ${body.slice(0, 200) || res.statusText}`);
  }

  return res;
}

export async function getOrCreateErpFolder(accessToken: string): Promise<string> {
  const query = encodeURIComponent(
    `name = '${ERP_FOLDER_NAME}' and mimeType = '${MIME_TYPES.FOLDER}' and trashed = false`
  );
  const searchRes = await driveFetch(
    `${DRIVE_API}/files?q=${query}&fields=files(id,name)&pageSize=5`,
    accessToken
  );
  const searchJson = (await searchRes.json()) as { files?: Array<{ id: string; name: string }> };
  if (searchJson.files && searchJson.files.length > 0) {
    return searchJson.files[0].id;
  }

  const createRes = await driveFetch(`${DRIVE_API}/files?fields=id,name`, accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: ERP_FOLDER_NAME,
      mimeType: MIME_TYPES.FOLDER,
    }),
  });
  const created = (await createRes.json()) as { id: string };
  return created.id;
}

async function uploadMultipartConverted(
  accessToken: string,
  name: string,
  targetMimeType: string,
  sourceMimeType: string,
  sourceContent: string
): Promise<DriveFileSummary> {
  const folderId = await getOrCreateErpFolder(accessToken);
  const boundary = `spark3_erp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const metadata = {
    name,
    mimeType: targetMimeType,
    parents: [folderId],
  };

  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${sourceMimeType}; charset=UTF-8\r\n\r\n` +
    `${sourceContent}\r\n` +
    `--${boundary}--`;

  const res = await driveFetch(
    `${DRIVE_UPLOAD_API}/files?uploadType=multipart&fields=id,name,mimeType,webViewLink,modifiedTime`,
    accessToken,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );

  return (await res.json()) as DriveFileSummary;
}

export async function listErpDriveFiles(accessToken: string): Promise<DriveFileSummary[]> {
  const folderQuery = encodeURIComponent(
    `name = '${ERP_FOLDER_NAME}' and mimeType = '${MIME_TYPES.FOLDER}' and trashed = false`
  );
  const folderRes = await driveFetch(
    `${DRIVE_API}/files?q=${folderQuery}&fields=files(id)&pageSize=1`,
    accessToken
  );
  const folderJson = (await folderRes.json()) as { files?: Array<{ id: string }> };
  if (!folderJson.files || folderJson.files.length === 0) {
    return [];
  }
  const folderId = folderJson.files[0].id;
  const filesQuery = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
  const filesRes = await driveFetch(
    `${DRIVE_API}/files?q=${filesQuery}&orderBy=modifiedTime desc&fields=files(id,name,mimeType,webViewLink,modifiedTime)&pageSize=50`,
    accessToken
  );
  const filesJson = (await filesRes.json()) as { files?: DriveFileSummary[] };
  return filesJson.files || [];
}

export async function deleteDriveFile(accessToken: string, fileId: string): Promise<void> {
  await driveFetch(`${DRIVE_API}/files/${encodeURIComponent(fileId)}`, accessToken, {
    method: 'DELETE',
  });
}

// --- GOOGLE SHEETS EXPORTS ---

export async function saveStockSheetToDrive(
  accessToken: string,
  products: Product[]
): Promise<DriveFileSummary> {
  const rows: unknown[][] = [
    [
      'Product ID',
      'Product Name',
      'Category',
      'HSN Code',
      'Cost Rate (INR/Ltr)',
      'Selling Rate (INR/Ltr)',
      'Packaging Sizes',
      'Available Stock (Ltrs)',
      'Min Stock Alert (Ltrs)',
      'Stock Value at Cost (INR)',
      'Stock Value at Selling (INR)',
    ],
    ...products.map((p) => [
      p.id,
      p.name,
      p.category,
      p.hsn,
      p.costPrice,
      p.sellingPrice,
      p.packagingSizes.join(' | '),
      p.stockLtrs,
      p.minStockAlert,
      (p.stockLtrs * p.costPrice).toFixed(2),
      (p.stockLtrs * p.sellingPrice).toFixed(2),
    ]),
  ];

  return uploadMultipartConverted(
    accessToken,
    `Spark3_Stock_Inventory_${todayTag()}`,
    MIME_TYPES.SHEET,
    'text/csv',
    rowsToCsv(rows)
  );
}

export async function saveDocumentsLogSheetToDrive(
  accessToken: string,
  documents: DocumentData[]
): Promise<DriveFileSummary> {
  const rows: unknown[][] = [
    [
      'Document Type',
      'Document No',
      'Date',
      'Party Name',
      'Party GSTIN',
      'State',
      'Tax Type',
      'Items Count',
      'Subtotal (INR)',
      'GST 18% Est. (INR)',
      'Advance Paid (INR)',
      'Round Off (INR)',
      'Final Payable (INR)',
    ],
    ...documents.map((doc) => {
      const subtotal = doc.items.reduce((sum, it) => sum + it.quantity * it.rate, 0);
      const gst = doc.items.reduce(
        (sum, it) => sum + (it.quantity * it.rate * (it.gstRate || 18)) / 100,
        0
      );
      const finalAmt = subtotal + gst - (doc.advancePaid || 0) + (doc.roundOff || 0);
      return [
        doc.docType,
        doc.docNumber,
        doc.date,
        doc.partyName,
        doc.partyGstin,
        doc.stateName,
        doc.taxType,
        doc.items.length,
        subtotal.toFixed(2),
        gst.toFixed(2),
        (doc.advancePaid || 0).toFixed(2),
        (doc.roundOff || 0).toFixed(2),
        finalAmt.toFixed(2),
      ];
    }),
  ];

  return uploadMultipartConverted(
    accessToken,
    `Spark3_Documents_Log_${todayTag()}`,
    MIME_TYPES.SHEET,
    'text/csv',
    rowsToCsv(rows)
  );
}

export async function saveAccountingSheetToDrive(
  accessToken: string,
  entries: AccountingEntry[]
): Promise<DriveFileSummary> {
  const rows: unknown[][] = [
    [
      'Date',
      'Type',
      'Category',
      'Description',
      'Party Name',
      'Payment Mode',
      'Reference No',
      'Taxable Amount (INR)',
      'GST Rate (%)',
      'GST Amount (INR)',
      'Total Amount (INR)',
    ],
    ...entries.map((e) => [
      e.date,
      e.type,
      e.category,
      e.description,
      e.partyName || '',
      e.paymentMode,
      e.referenceNo || '',
      e.taxableAmount.toFixed(2),
      e.gstRate,
      e.gstAmount.toFixed(2),
      e.totalAmount.toFixed(2),
    ]),
  ];

  return uploadMultipartConverted(
    accessToken,
    `Spark3_Accounting_Ledger_${todayTag()}`,
    MIME_TYPES.SHEET,
    'text/csv',
    rowsToCsv(rows)
  );
}

function summarizePnL(entries: AccountingEntry[]) {
  const incomeByCat = new Map<string, number>();
  const expenseByCat = new Map<string, number>();
  let totalIncomeTaxable = 0;
  let totalIncomeGst = 0;
  let totalExpenseTaxable = 0;
  let totalExpenseGst = 0;

  for (const e of entries) {
    if (e.type === 'INCOME') {
      totalIncomeTaxable += e.taxableAmount;
      totalIncomeGst += e.gstAmount;
      incomeByCat.set(e.category, (incomeByCat.get(e.category) || 0) + e.taxableAmount);
    } else {
      totalExpenseTaxable += e.taxableAmount;
      totalExpenseGst += e.gstAmount;
      expenseByCat.set(e.category, (expenseByCat.get(e.category) || 0) + e.taxableAmount);
    }
  }

  return {
    incomeByCat,
    expenseByCat,
    totalIncomeTaxable,
    totalIncomeGst,
    totalExpenseTaxable,
    totalExpenseGst,
    netProfit: totalIncomeTaxable - totalExpenseTaxable,
    netGstPayable: totalIncomeGst - totalExpenseGst,
  };
}

export async function saveProfitLossSheetToDrive(
  accessToken: string,
  entries: AccountingEntry[],
  company: CompanyProfile
): Promise<DriveFileSummary> {
  const s = summarizePnL(entries);
  const rows: unknown[][] = [
    [company.name, 'Profit & Loss Summary', todayTag()],
    ['GSTIN', company.gstin, ''],
    [],
    ['Section', 'Category', 'Amount Excl. GST (INR)'],
    ...Array.from(s.incomeByCat.entries()).map(([cat, amt]) => ['INCOME', cat, amt.toFixed(2)]),
    ['INCOME TOTAL', 'Total Income (Excl. GST)', s.totalIncomeTaxable.toFixed(2)],
    ['GST COLLECTED', 'Output GST on Sales', s.totalIncomeGst.toFixed(2)],
    [],
    ...Array.from(s.expenseByCat.entries()).map(([cat, amt]) => ['EXPENSE', cat, amt.toFixed(2)]),
    ['EXPENSE TOTAL', 'Total Expenses (Excl. GST)', s.totalExpenseTaxable.toFixed(2)],
    ['GST PAID', 'Input GST on Purchases/Expenses', s.totalExpenseGst.toFixed(2)],
    [],
    ['RESULT', s.netProfit >= 0 ? 'NET PROFIT' : 'NET LOSS', s.netProfit.toFixed(2)],
    ['GST SUMMARY', 'Net GST Payable / (Credit)', s.netGstPayable.toFixed(2)],
  ];

  return uploadMultipartConverted(
    accessToken,
    `Spark3_Profit_and_Loss_${todayTag()}`,
    MIME_TYPES.SHEET,
    'text/csv',
    rowsToCsv(rows)
  );
}

// --- GOOGLE DOCS EXPORTS ---

const DOC_LABELS: Record<DocumentData['docType'], string> = {
  QUOTATION: 'RATE QUOTATION',
  TAX_INVOICE: 'TAX INVOICE',
  PROFORMA_INVOICE: 'PROFORMA INVOICE',
  PURCHASE_ORDER: 'PURCHASE ORDER',
};

export async function saveDocumentAsGoogleDoc(
  accessToken: string,
  docData: DocumentData,
  company: CompanyProfile
): Promise<DriveFileSummary> {
  const subtotal = docData.items.reduce((sum, it) => sum + it.quantity * it.rate, 0);
  const totalGst = docData.items.reduce(
    (sum, it) => sum + (it.quantity * it.rate * (it.gstRate || 18)) / 100,
    0
  );
  const halfGst = totalGst / 2;
  const finalPayable =
    subtotal + totalGst - (docData.advancePaid || 0) + (docData.roundOff || 0);

  const label = DOC_LABELS[docData.docType] || docData.docType;
  const showBank =
    docData.docType === 'TAX_INVOICE' || docData.docType === 'PROFORMA_INVOICE';

  const itemRowsHtml = docData.items
    .map(
      (it, idx) => `
      <tr>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${idx + 1}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;">${escapeHtml(it.description)}${
        it.packagingDrumSize ? ` (${escapeHtml(it.packagingDrumSize)})` : ''
      }</td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${escapeHtml(it.hsn)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">${escapeHtml(it.quantity)} ${escapeHtml(it.unit)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">₹${formatINR(it.rate)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${escapeHtml(it.gstRate)}%</td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">₹${formatINR(it.quantity * it.rate)}</td>
      </tr>`
    )
    .join('');

  const taxRowsHtml =
    docData.taxType === 'INTERSTATE_IGST'
      ? `<tr>
          <td colspan="6" style="border:1px solid #cbd5e1;padding:6px;text-align:right;"><strong>IGST</strong></td>
          <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">₹${formatINR(totalGst)}</td>
        </tr>`
      : `<tr>
          <td colspan="6" style="border:1px solid #cbd5e1;padding:6px;text-align:right;"><strong>CGST</strong></td>
          <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">₹${formatINR(halfGst)}</td>
        </tr>
        <tr>
          <td colspan="6" style="border:1px solid #cbd5e1;padding:6px;text-align:right;"><strong>SGST</strong></td>
          <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">₹${formatINR(halfGst)}</td>
        </tr>`;

  const bankHtml = showBank
    ? `<div style="margin-top:16px;border:1px solid #cbd5e1;padding:10px;">
        <p style="margin:0 0 6px 0;"><strong>Bank Details for Payment</strong></p>
        <p style="margin:2px 0;">Bank Name: ${escapeHtml(company.bankDetails.bankName)}</p>
        <p style="margin:2px 0;">Account No: ${escapeHtml(company.bankDetails.accountNo)}</p>
        <p style="margin:2px 0;">IFSC Code: ${escapeHtml(company.bankDetails.ifscCode)}</p>
        <p style="margin:2px 0;">Branch: ${escapeHtml(company.bankDetails.branchName)}</p>
        ${company.bankDetails.upiId ? `<p style="margin:2px 0;">UPI ID: ${escapeHtml(company.bankDetails.upiId)}</p>` : ''}
      </div>`
    : '';

  const html = `<!doctype html>
<html>
<head><meta charset="UTF-8"><title>${escapeHtml(label)} ${escapeHtml(docData.docNumber)}</title></head>
<body style="font-family:Arial,sans-serif;color:#0f172a;font-size:11pt;">
  <h1 style="margin:0;color:#0f172a;font-size:18pt;">${escapeHtml(company.name)}</h1>
  <p style="margin:2px 0;color:#334155;">
    ${escapeHtml(company.addressLine1)} ${escapeHtml(company.addressLine2)}, ${escapeHtml(company.area)}, ${escapeHtml(company.cityStatePin)}<br/>
    <strong>GSTIN:</strong> ${escapeHtml(company.gstin)} | <strong>Email:</strong> ${escapeHtml(company.email)}${
    company.phone ? ` | <strong>Phone:</strong> ${escapeHtml(company.phone)}` : ''
  }
  </p>
  <hr style="border:none;border-top:2px solid #d97706;margin:10px 0;"/>
  <h2 style="margin:6px 0;color:#b45309;font-size:14pt;">${escapeHtml(label)}</h2>
  <table style="width:100%;border-collapse:collapse;margin-bottom:12px;">
    <tr>
      <td style="border:1px solid #cbd5e1;padding:8px;vertical-align:top;width:55%;">
        <strong>Party / Buyer Details:</strong><br/>
        <strong>${escapeHtml(docData.partyName)}</strong><br/>
        ${escapeHtml(docData.partyAddress)}<br/>
        ${escapeHtml(docData.partyCityStateZip)}<br/>
        ${docData.contactPerson ? `Kind Attn: ${escapeHtml(docData.contactPerson)}<br/>` : ''}
        <strong>GSTIN:</strong> ${escapeHtml(docData.partyGstin || 'Unregistered')}<br/>
        <strong>State:</strong> ${escapeHtml(docData.stateName)}${docData.stateCode ? ` (${escapeHtml(docData.stateCode)})` : ''}
      </td>
      <td style="border:1px solid #cbd5e1;padding:8px;vertical-align:top;width:45%;">
        <strong>Document No:</strong> ${escapeHtml(docData.docNumber)}<br/>
        <strong>Date:</strong> ${escapeHtml(docData.date)}<br/>
        <strong>Terms of Delivery:</strong> ${escapeHtml(docData.termsOfDelivery || '-')}<br/>
        ${docData.paymentMode ? `<strong>Payment Mode:</strong> ${escapeHtml(docData.paymentMode)}<br/>` : ''}
        ${docData.buyersOrderNo ? `<strong>Buyer's Order No:</strong> ${escapeHtml(docData.buyersOrderNo)}<br/>` : ''}
        ${docData.destination ? `<strong>Destination:</strong> ${escapeHtml(docData.destination)}<br/>` : ''}
        ${docData.dispatchedThrough ? `<strong>Dispatched Through:</strong> ${escapeHtml(docData.dispatchedThrough)}<br/>` : ''}
      </td>
    </tr>
  </table>

  <table style="width:100%;border-collapse:collapse;">
    <thead>
      <tr style="background:#f1f5f9;">
        <th style="border:1px solid #cbd5e1;padding:6px;">#</th>
        <th style="border:1px solid #cbd5e1;padding:6px;text-align:left;">Description of Goods</th>
        <th style="border:1px solid #cbd5e1;padding:6px;">HSN</th>
        <th style="border:1px solid #cbd5e1;padding:6px;text-align:right;">Qty</th>
        <th style="border:1px solid #cbd5e1;padding:6px;text-align:right;">Rate</th>
        <th style="border:1px solid #cbd5e1;padding:6px;">GST</th>
        <th style="border:1px solid #cbd5e1;padding:6px;text-align:right;">Amount</th>
      </tr>
    </thead>
    <tbody>
      ${itemRowsHtml}
      <tr>
        <td colspan="6" style="border:1px solid #cbd5e1;padding:6px;text-align:right;"><strong>Taxable Subtotal</strong></td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">₹${formatINR(subtotal)}</td>
      </tr>
      ${taxRowsHtml}
      ${
        docData.advancePaid
          ? `<tr>
              <td colspan="6" style="border:1px solid #cbd5e1;padding:6px;text-align:right;"><strong>Less: Advance Paid</strong></td>
              <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">-₹${formatINR(docData.advancePaid)}</td>
            </tr>`
          : ''
      }
      ${
        docData.roundOff
          ? `<tr>
              <td colspan="6" style="border:1px solid #cbd5e1;padding:6px;text-align:right;"><strong>Round Off</strong></td>
              <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">₹${formatINR(docData.roundOff)}</td>
            </tr>`
          : ''
      }
      <tr style="background:#fef3c7;">
        <td colspan="6" style="border:1px solid #cbd5e1;padding:8px;text-align:right;"><strong>Final Payable Amount</strong></td>
        <td style="border:1px solid #cbd5e1;padding:8px;text-align:right;"><strong>₹${formatINR(finalPayable)}</strong></td>
      </tr>
    </tbody>
  </table>

  <p style="margin-top:10px;"><strong>Amount in Words:</strong> ${escapeHtml(numberToIndianWords(finalPayable))}</p>
  ${docData.notes ? `<p style="margin-top:6px;"><strong>Notes:</strong> ${escapeHtml(docData.notes)}</p>` : ''}
  ${bankHtml}
  <div style="margin-top:24px;text-align:right;">
    <p style="margin:0;">For <strong>${escapeHtml(company.name)}</strong></p>
    <p style="margin:28px 0 0 0;"><strong>${escapeHtml(docData.signatoryTitle || company.authorizedSignatoryText)}</strong></p>
  </div>
</body>
</html>`;

  const safeDocNo = docData.docNumber.replace(/[^a-zA-Z0-9_-]+/g, '_');
  return uploadMultipartConverted(
    accessToken,
    `${label.replace(/\s+/g, '_')}_${safeDocNo}_${docData.date}`,
    MIME_TYPES.DOC,
    'text/html',
    html
  );
}

export async function saveProfitLossAsGoogleDoc(
  accessToken: string,
  entries: AccountingEntry[],
  company: CompanyProfile
): Promise<DriveFileSummary> {
  const s = summarizePnL(entries);

  const incomeRows =
    s.incomeByCat.size > 0
      ? Array.from(s.incomeByCat.entries())
          .map(
            ([cat, amt]) => `
            <tr>
              <td style="border:1px solid #cbd5e1;padding:6px;">${escapeHtml(cat)}</td>
              <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">₹${formatINR(amt)}</td>
            </tr>`
          )
          .join('')
      : `<tr><td colspan="2" style="border:1px solid #cbd5e1;padding:6px;color:#64748b;">No income entries recorded.</td></tr>`;

  const expenseRows =
    s.expenseByCat.size > 0
      ? Array.from(s.expenseByCat.entries())
          .map(
            ([cat, amt]) => `
            <tr>
              <td style="border:1px solid #cbd5e1;padding:6px;">${escapeHtml(cat)}</td>
              <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">₹${formatINR(amt)}</td>
            </tr>`
          )
          .join('')
      : `<tr><td colspan="2" style="border:1px solid #cbd5e1;padding:6px;color:#64748b;">No expense entries recorded.</td></tr>`;

  const html = `<!doctype html>
<html>
<head><meta charset="UTF-8"><title>Profit & Loss Statement</title></head>
<body style="font-family:Arial,sans-serif;color:#0f172a;font-size:11pt;">
  <h1 style="margin:0;">${escapeHtml(company.name)}</h1>
  <p style="margin:2px 0;color:#475569;">GSTIN: ${escapeHtml(company.gstin)} | Generated: ${todayTag()}</p>
  <hr style="border:none;border-top:2px solid #d97706;margin:10px 0;"/>
  <h2 style="margin:6px 0;color:#b45309;">Profit &amp; Loss Statement (Excl. GST)</h2>

  <h3 style="margin:14px 0 6px 0;color:#047857;">Income</h3>
  <table style="width:100%;border-collapse:collapse;">
    <thead>
      <tr style="background:#ecfdf5;">
        <th style="border:1px solid #cbd5e1;padding:6px;text-align:left;">Category</th>
        <th style="border:1px solid #cbd5e1;padding:6px;text-align:right;">Amount (INR)</th>
      </tr>
    </thead>
    <tbody>
      ${incomeRows}
      <tr style="background:#d1fae5;">
        <td style="border:1px solid #cbd5e1;padding:6px;"><strong>Total Income</strong></td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;"><strong>₹${formatINR(s.totalIncomeTaxable)}</strong></td>
      </tr>
    </tbody>
  </table>

  <h3 style="margin:14px 0 6px 0;color:#b91c1c;">Expenses</h3>
  <table style="width:100%;border-collapse:collapse;">
    <thead>
      <tr style="background:#fef2f2;">
        <th style="border:1px solid #cbd5e1;padding:6px;text-align:left;">Category</th>
        <th style="border:1px solid #cbd5e1;padding:6px;text-align:right;">Amount (INR)</th>
      </tr>
    </thead>
    <tbody>
      ${expenseRows}
      <tr style="background:#fee2e2;">
        <td style="border:1px solid #cbd5e1;padding:6px;"><strong>Total Expenses</strong></td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;"><strong>₹${formatINR(s.totalExpenseTaxable)}</strong></td>
      </tr>
    </tbody>
  </table>

  <table style="width:100%;border-collapse:collapse;margin-top:16px;">
    <tr style="background:${s.netProfit >= 0 ? '#ecfdf5' : '#fef2f2'};">
      <td style="border:1px solid #cbd5e1;padding:8px;"><strong>${s.netProfit >= 0 ? 'Net Profit' : 'Net Loss'}</strong></td>
      <td style="border:1px solid #cbd5e1;padding:8px;text-align:right;"><strong>₹${formatINR(Math.abs(s.netProfit))}</strong></td>
    </tr>
    <tr>
      <td style="border:1px solid #cbd5e1;padding:6px;">Output GST Collected</td>
      <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">₹${formatINR(s.totalIncomeGst)}</td>
    </tr>
    <tr>
      <td style="border:1px solid #cbd5e1;padding:6px;">Input GST Paid</td>
      <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">₹${formatINR(s.totalExpenseGst)}</td>
    </tr>
    <tr>
      <td style="border:1px solid #cbd5e1;padding:6px;"><strong>Net GST Payable / (Credit)</strong></td>
      <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;"><strong>₹${formatINR(s.netGstPayable)}</strong></td>
    </tr>
  </table>
</body>
</html>`;

  return uploadMultipartConverted(
    accessToken,
    `Spark3_Profit_and_Loss_${todayTag()}`,
    MIME_TYPES.DOC,
    'text/html',
    html
  );
}
