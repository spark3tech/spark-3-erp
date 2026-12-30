import { DocumentData, Product } from '../types/erp';
import { formatINR } from './numberToWords';

/**
 * Trigger browser file download with UTF-8 BOM
 */
export function downloadFile(filename: string, content: string, mimeType = 'text/csv;charset=utf-8;') {
  const blob = new Blob(['\uFEFF' + content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Export Stock Inventory as CSV for Google Sheets / Excel
 */
export function exportStockInventoryToCSV(products: Product[]) {
  const headers = [
    'Product ID',
    'Product Name',
    'Category',
    'HSN/SAC Code',
    'Cost Rate (₹/Ltr)',
    'Selling Rate (₹/Ltr)',
    'Gross Margin (%)',
    'Available Packaging Sizes',
    'Total Stock (Ltrs)',
    'Stock Value Cost (₹)',
    'Stock Value Retail (₹)',
    'Min Stock Alert (Ltrs)',
  ];

  const rows = products.map((p) => {
    const margin = p.costPrice > 0 ? (((p.sellingPrice - p.costPrice) / p.costPrice) * 100).toFixed(1) : '0';
    const totalCostVal = (p.costPrice * p.stockLtrs).toFixed(2);
    const totalRetailVal = (p.sellingPrice * p.stockLtrs).toFixed(2);

    return [
      `"${p.id}"`,
      `"${p.name.replace(/"/g, '""')}"`,
      `"${p.category}"`,
      `"${p.hsn}"`,
      p.costPrice.toFixed(2),
      p.sellingPrice.toFixed(2),
      `"${margin}%"`,
      `"${p.packagingSizes.join(', ')}"`,
      p.stockLtrs,
      totalCostVal,
      totalRetailVal,
      p.minStockAlert,
    ].join(',');
  });

  const csvContent = [headers.join(','), ...rows].join('\r\n');
  const timestamp = new Date().toISOString().split('T')[0];
  downloadFile(`SPARK3_Stock_Inventory_${timestamp}.csv`, csvContent);
}

/**
 * Export Documents Log (Quotations & Tax Invoices) to CSV
 */
export function exportDocumentsToCSV(documents: DocumentData[]) {
  const headers = [
    'Document Type',
    'Document Number',
    'Date',
    'Party Name',
    'Contact Person',
    'Party GSTIN',
    'State Name',
    'Tax Type',
    'Total Items Count',
    'Taxable Subtotal (₹)',
    'IGST 18% (₹)',
    'CGST 9% (₹)',
    'SGST 9% (₹)',
    'Advance Paid (₹)',
    'Final Payable Amount (₹)',
    'Item Summary',
  ];

  const rows = documents.map((doc) => {
    const subtotal = doc.items.reduce((sum, item) => sum + (item.quantity * item.rate), 0);
    const isInterstate = doc.taxType === 'INTERSTATE_IGST';
    const igst = isInterstate ? subtotal * 0.18 : 0;
    const cgst = !isInterstate ? subtotal * 0.09 : 0;
    const sgst = !isInterstate ? subtotal * 0.09 : 0;
    const totalTax = igst + (cgst + sgst);
    const finalAmount = Math.max(0, subtotal + totalTax - (doc.advancePaid || 0) + (doc.roundOff || 0));

    const itemSummary = doc.items
      .map((it) => `${it.description} (${it.quantity} Ltr @ ₹${it.rate})`)
      .join(' | ')
      .replace(/"/g, '""');

    return [
      `"${doc.docType}"`,
      `"${doc.docNumber}"`,
      `"${doc.date}"`,
      `"${doc.partyName.replace(/"/g, '""')}"`,
      `"${doc.contactPerson.replace(/"/g, '""')}"`,
      `"${doc.partyGstin}"`,
      `"${doc.stateName}"`,
      `"${doc.taxType}"`,
      doc.items.length,
      subtotal.toFixed(2),
      igst.toFixed(2),
      cgst.toFixed(2),
      sgst.toFixed(2),
      (doc.advancePaid || 0).toFixed(2),
      finalAmount.toFixed(2),
      `"${itemSummary}"`,
    ].join(',');
  });

  const csvContent = [headers.join(','), ...rows].join('\r\n');
  const timestamp = new Date().toISOString().split('T')[0];
  downloadFile(`SPARK3_Documents_Accounting_Log_${timestamp}.csv`, csvContent);
}

/**
 * Basic CSV parser for importing stock inventory
 */
export function parseStockCSV(csvText: string): Partial<Product>[] {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const products: Partial<Product>[] = [];
  // Skip header line
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    // Simple regex for CSV splitting taking quotes into account
    const tokens = line.match(/(".*?"|[^",\s]+)(?=\s*,|\s*$)/g) || line.split(',');
    const cleanTokens = tokens.map((t) => t.replace(/^"|"$/g, '').trim());

    if (cleanTokens.length >= 5) {
      const name = cleanTokens[1] || cleanTokens[0];
      const hsn = cleanTokens[3] || '3209190';
      const cost = parseFloat(cleanTokens[4]) || 0;
      const sell = parseFloat(cleanTokens[5]) || 0;
      const stock = parseFloat(cleanTokens[8] || cleanTokens[6]) || 0;

      if (name) {
        products.push({
          id: `p-imp-${Date.now()}-${i}`,
          name,
          category: 'Silicates & Primers',
          hsn,
          costPrice: cost,
          sellingPrice: sell,
          packagingSizes: ['10L', '20L'],
          stockLtrs: stock,
          minStockAlert: 50,
        });
      }
    }
  }

  return products;
}

/**
 * Export Accounting Ledger entries to CSV for Excel / Google Sheets
 */
export function exportAccountingLedgerToCSV(
  entries: import('../types/erp').AccountingEntry[],
  periodLabel = 'All_Time'
) {
  const headers = [
    'Date',
    'Type',
    'Category',
    'Description',
    'Party Name',
    'Reference #',
    'Payment Mode',
    'Taxable Amount (₹)',
    'GST %',
    'GST Amount (₹)',
    'Total Amount (₹)',
  ];

  const rows = entries.map((e) =>
    [
      `"${e.date}"`,
      `"${e.type}"`,
      `"${e.category.replace(/"/g, '""')}"`,
      `"${e.description.replace(/"/g, '""')}"`,
      `"${(e.partyName || '').replace(/"/g, '""')}"`,
      `"${(e.referenceNo || '').replace(/"/g, '""')}"`,
      `"${e.paymentMode}"`,
      e.taxableAmount.toFixed(2),
      `${e.gstRate}%`,
      e.gstAmount.toFixed(2),
      e.totalAmount.toFixed(2),
    ].join(',')
  );

  const csvContent = [headers.join(','), ...rows].join('\r\n');
  const safePeriod = periodLabel.replace(/[^a-zA-Z0-9_-]/g, '_');
  const timestamp = new Date().toISOString().split('T')[0];
  downloadFile(`SPARK3_Accounting_Ledger_${safePeriod}_${timestamp}.csv`, csvContent);
}

/**
 * Export Profit & Loss Statement summary to CSV
 */
export function exportProfitAndLossToCSV(params: {
  periodLabel: string;
  totalIncomeTaxable: number;
  totalIncomeGst: number;
  totalExpenseTaxable: number;
  totalExpenseGst: number;
  netProfit: number;
  incomeByCategory: { category: string; amount: number }[];
  expenseByCategory: { category: string; amount: number }[];
}) {
  const rows: string[] = [
    `"SPARK 3 ENTERPRISES - PROFIT & LOSS STATEMENT"`,
    `"Period","${params.periodLabel}"`,
    `"Generated On","${new Date().toISOString().split('T')[0]}"`,
    '',
    '"SECTION","CATEGORY","AMOUNT (₹)"',
    ...params.incomeByCategory.map(
      (i) => `"INCOME","${i.category.replace(/"/g, '""')}",${i.amount.toFixed(2)}`
    ),
    `"TOTAL INCOME (Excl. GST)","",${params.totalIncomeTaxable.toFixed(2)}`,
    `"OUTPUT GST (Collected)","",${params.totalIncomeGst.toFixed(2)}`,
    '',
    ...params.expenseByCategory.map(
      (e) => `"EXPENSE","${e.category.replace(/"/g, '""')}",${e.amount.toFixed(2)}`
    ),
    `"TOTAL EXPENSES (Excl. GST)","",${params.totalExpenseTaxable.toFixed(2)}`,
    `"INPUT GST (Paid)","",${params.totalExpenseGst.toFixed(2)}`,
    '',
    `"NET PROFIT / (LOSS)","",${params.netProfit.toFixed(2)}`,
    `"EST. NET GST PAYABLE / (CREDIT)","",${(params.totalIncomeGst - params.totalExpenseGst).toFixed(2)}`,
  ];

  const safePeriod = params.periodLabel.replace(/[^a-zA-Z0-9_-]/g, '_');
  const timestamp = new Date().toISOString().split('T')[0];
  downloadFile(`SPARK3_Profit_Loss_${safePeriod}_${timestamp}.csv`, rows.join('\r\n'));
}

