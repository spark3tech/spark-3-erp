import { CompanyProfile, DocumentData, Product } from '../types/erp';

/**
 * Generates the full standalone single-file Spark_ERP.html
 * containing complete HTML, CSS, and Vanilla JavaScript with no external dependencies!
 * Can run locally offline from file:// protocol or any browser.
 */
export function generateStandaloneHtml(
  company: CompanyProfile,
  products: Product[],
  sampleDoc: DocumentData
): string {
  const companyJson = JSON.stringify(company).replace(/</g, '\\u003c');
  const productsJson = JSON.stringify(products).replace(/</g, '\\u003c');
  const docJson = JSON.stringify(sampleDoc).replace(/</g, '\\u003c');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Spark 3 ERP - Industrial Paints & Primers Standalone ERP</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; background-color: #f1f5f9; color: #1e293b; }
    .no-print { display: block; }
    .header-bar { background-color: #0f172a; color: white; padding: 1rem 1.5rem; display: flex; justify-content: space-between; align-items: center; }
    .header-bar h1 { font-size: 1.25rem; font-weight: 700; }
    .nav-tabs { display: flex; gap: 0.5rem; background: #e2e8f0; padding: 0.5rem 1.5rem; border-bottom: 1px solid #cbd5e1; }
    .nav-tab { padding: 0.5rem 1rem; border-radius: 0.375rem; border: none; font-size: 0.875rem; font-weight: 600; cursor: pointer; background: transparent; color: #475569; }
    .nav-tab.active { background: #d97706; color: white; }
    .container { max-width: 1300px; margin: 1.5rem auto; padding: 0 1rem; }
    .card { background: white; border-radius: 0.5rem; border: 1px solid #e2e8f0; padding: 1.25rem; margin-bottom: 1.5rem; box-shadow: 0 1px 3px rgba(0,0,0,0.05); }
    .btn { padding: 0.5rem 1rem; border-radius: 0.375rem; font-size: 0.8125rem; font-weight: 600; cursor: pointer; border: 1px solid transparent; transition: all 0.2s; }
    .btn-primary { background: #d97706; color: white; }
    .btn-primary:hover { background: #b45309; }
    .btn-dark { background: #0f172a; color: white; }
    .btn-outline { background: white; border-color: #cbd5e1; color: #334155; }
    .btn-outline:hover { background: #f8fafc; }
    .form-group { margin-bottom: 1rem; }
    .form-group label { display: block; font-size: 0.75rem; font-weight: 600; color: #475569; margin-bottom: 0.25rem; }
    .form-control { width: 100%; padding: 0.5rem 0.75rem; font-size: 0.8125rem; border: 1px solid #cbd5e1; border-radius: 0.375rem; outline: none; }
    .grid-2 { display: grid; grid-cols: 1fr; gap: 1rem; }
    @media(min-width: 768px) { .grid-2 { grid-template-columns: 1fr 1fr; } }
    .table { width: 100%; border-collapse: collapse; font-size: 0.8125rem; }
    .table th, .table td { padding: 0.625rem; border-bottom: 1px solid #e2e8f0; text-align: left; }
    .table th { background: #f8fafc; color: #475569; font-size: 0.75rem; text-transform: uppercase; }
    
    /* PRINT A4 SPEC */
    .print-sheet { width: 210mm; min-height: 290mm; margin: 1rem auto; padding: 10mm 12mm; background: white; border: 1px solid #000; color: #000; font-size: 11px; line-height: 1.3; box-shadow: 0 4px 12px rgba(0,0,0,0.1); }
    .print-sheet table { width: 100%; border-collapse: collapse; }
    .border-black { border: 1px solid #000 !important; }
    .border-b-black { border-bottom: 1px solid #000 !important; }
    .border-r-black { border-right: 1px solid #000 !important; }
    .bg-title { background-color: #cbe2f8 !important; }
    .text-right { text-align: right; }
    .text-center { text-align: center; }
    .font-bold { font-weight: bold; }
    .font-mono { font-family: monospace; }
    
    @media print {
      @page { size: A4 portrait; margin: 8mm; }
      body { background: white !important; color: black !important; }
      .no-print { display: none !important; }
      .print-sheet { border: 1px solid #000 !important; box-shadow: none !important; margin: 0 !important; padding: 0 !important; width: 100% !important; }
    }
  </style>
</head>
<body>
  <div class="header-bar no-print">
    <div>
      <h1>SPARK 3 ENTERPRISES ERP</h1>
      <span style="font-size:0.75rem; opacity:0.8;">Industrial Paints, Silicates & Primers Management System</span>
    </div>
    <div style="display:flex; gap:0.5rem;">
      <button class="btn btn-outline" onclick="window.print()">Print A4 Document</button>
      <button class="btn btn-primary" onclick="exportStockCSV()">Export Stock CSV</button>
    </div>
  </div>

  <div class="nav-tabs no-print">
    <button class="nav-tab active" onclick="switchTab('quote')">Quotation & Invoice Studio</button>
    <button class="nav-tab" onclick="switchTab('stock')">Stock Inventory</button>
    <button class="nav-tab" onclick="switchTab('settings')">Settings & Profile</button>
  </div>

  <div class="container no-print" id="editor-tab">
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1rem;">
      <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
        <button id="btn-type-quote" class="btn btn-primary" onclick="setDocType('QUOTATION')">Quotation</button>
        <button id="btn-type-inv" class="btn btn-outline" onclick="setDocType('TAX_INVOICE')">Tax Invoice</button>
        <button id="btn-type-pi" class="btn btn-outline" onclick="setDocType('PROFORMA_INVOICE')">Proforma Invoice</button>
        <button id="btn-type-po" class="btn btn-outline" onclick="setDocType('PURCHASE_ORDER')">Purchase Order</button>
      </div>
      <button class="btn btn-dark" onclick="window.print()">Print Document</button>
    </div>
  </div>

  <!-- A4 PRINTABLE DOCUMENT -->
  <div class="print-sheet" id="print-sheet">
    <div class="border-black text-center" style="padding: 8px;">
      <div class="font-bold" style="font-size: 16px; text-transform: uppercase;" id="view-company-name">SPARK 3 ENTERPRISES</div>
      <div id="view-company-addr1">Flat No 55-G, Khajur Wala Road,</div>
      <div id="view-company-addr2">Nearby Masjid E Ya Rasool Allah / Fatima Apartment,</div>
      <div id="view-company-area">Green Park Colony,</div>
      <div class="font-bold" id="view-company-city">Indore (Madhya Pradesh) - 452006</div>
      <div class="font-bold" style="margin-top:2px;" id="view-company-gst">GST No.: 23LFVPS1948J1ZH</div>
    </div>

    <div class="border-black bg-title text-center font-bold" style="padding: 4px; font-size: 13px; text-transform: uppercase; margin-top:-1px;" id="view-doc-title">
      Quotation
    </div>

    <table style="width:100%; border-collapse:collapse; margin-top:-1px;" class="border-black">
      <tr>
        <td style="width:50%; vertical-align:top; padding:6px;" class="border-r-black">
          <div class="font-bold" style="text-decoration:underline; font-size:10px;">Party Name</div>
          <div class="font-bold" style="font-size:11px;" id="view-party-name">OPTIMISTIC BUILDING SOLUTION</div>
          <div id="view-party-addr" style="font-size:10px; white-space:pre-line;">299, NOORANI NAGAR, DHAR ROAD\\nINDORE, MADHYA PRADESH 452002</div>
          <div style="margin-top:8px; font-size:10px;">
            <div class="font-bold" id="view-kind-attn">Kind Attention : MURTUZA ALI SIR</div>
            <div><span class="font-bold">GSTIN/UIN: </span><span id="view-party-gst">23DFSPB5868D1ZB</span></div>
            <div><span class="font-bold">State Name : </span><span id="view-party-state">Haryana</span></div>
          </div>
        </td>
        <td style="width:50%; vertical-align:top; padding:0;">
          <table style="width:100%; border-collapse:collapse;">
            <tr class="border-b-black">
              <td style="padding:4px; width:50%; font-size:10px;" class="border-r-black">
                <div class="font-bold" style="display:flex; justify-content:space-between; align-items:center;">
                  <span id="view-ref-label">QT No.</span>
                  <span class="no-print" style="font-size:8px; background:#fef3c7; color:#92400e; padding:1px 3px; border-radius:2px;">Editable</span>
                </div>
                <input type="text" id="view-doc-num" class="font-bold font-mono" style="border:none; border-bottom:1px dashed #cbd5e1; font-size:11px; width:100%; outline:none; background:transparent;" oninput="updateDocNumFromSheet(this.value)" value="SE/26-27/QT/02" title="Edit Quotation / Invoice Code" />
              </td>
              <td style="padding:4px; font-size:10px;">
                <div class="font-bold">Dated</div>
                <div class="font-bold" id="view-doc-date">28/9/2026</div>
              </td>
            </tr>
            <tr>
              <td colspan="2" style="padding:6px; font-size:10px;">
                <div class="font-bold" style="margin-bottom:2px;">Terms of Delivery</div>
                <div id="view-doc-terms" style="white-space:pre-line;">1. Advance Against Invoice\\n2. this rate is valid till one month</div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    <table class="border-black" style="width:100%; border-collapse:collapse; margin-top:-1px;" id="items-table">
      <thead>
        <tr class="border-b-black font-bold" style="background:#f8fafc; font-size:10px;">
          <th style="padding:4px; width:6%;" class="border-r-black text-center">Sl No.</th>
          <th style="padding:4px; width:44%;" class="border-r-black">Description of Goods</th>
          <th style="padding:4px; width:12%;" class="border-r-black text-center">HSN/SAC</th>
          <th style="padding:4px; width:10%;" class="border-r-black text-center">Quantity Ltr.</th>
          <th style="padding:4px; width:9%;" class="border-r-black text-right">Rate</th>
          <th style="padding:4px; width:6%;" class="border-r-black text-center">Per Ltr</th>
          <th style="padding:4px; width:6%;" class="border-r-black text-center">Gst Rate</th>
          <th style="padding:4px; width:7%;" class="text-right">Amount</th>
        </tr>
      </thead>
      <tbody id="items-tbody"></tbody>
    </table>

    <div class="border-black font-bold" style="padding:6px; font-size:10px; margin-top:-1px; text-transform:uppercase;" id="view-words-box">
      Amount in Words: <span style="text-decoration:underline;" id="view-words">Two Lakh Twelve Thousand Four Hundred Rupees Only</span>
    </div>

    <table style="width:100%; border-collapse:collapse; margin-top:-1px;" class="border-black">
      <tr>
        <td style="width:50%; vertical-align:top; padding:8px; font-size:10px;" class="border-r-black">
          <div class="font-bold" style="text-decoration:underline;">Bank Details:</div>
          <div>Bank Name: <span class="font-bold" id="view-bank-name">HDFC BANK LTD</span></div>
          <div>Account No: <span class="font-bold font-mono" id="view-bank-acc">50200084729103</span></div>
          <div>IFSC Code: <span class="font-bold font-mono" id="view-bank-ifsc">HDFC0001742</span></div>
          <div>Branch: <span id="view-bank-branch">Dhar Road, Indore, MP</span></div>
        </td>
        <td style="width:50%; vertical-align:bottom; padding:8px; text-align:right;">
          <div class="font-bold" id="view-for-company">For Spark 3 Enterprises</div>
          <div style="height:35px;"></div>
          <div class="font-bold" style="border-top:1px dotted #666; display:inline-block; padding-top:2px;">Authorized Signatory</div>
        </td>
      </tr>
    </table>
  </div>

  <script>
    let company = ${companyJson};
    let products = ${productsJson};
    let currentDoc = ${docJson};

    function renderDocument() {
      let title = 'Quotation';
      let refLabel = 'QT No.';
      if (currentDoc.docType === 'TAX_INVOICE') { title = 'Tax Invoice'; refLabel = 'Invoice No.'; }
      else if (currentDoc.docType === 'PROFORMA_INVOICE') { title = 'Proforma Invoice'; refLabel = 'Invoice No.'; }
      else if (currentDoc.docType === 'PURCHASE_ORDER') { title = 'Purchase Order'; refLabel = 'PO No.'; }

      document.getElementById('view-doc-title').innerText = title;
      document.getElementById('view-ref-label').innerText = refLabel;
      const viewDocNumEl = document.getElementById('view-doc-num');
      if (viewDocNumEl && document.activeElement !== viewDocNumEl) viewDocNumEl.value = currentDoc.docNumber;
      document.getElementById('view-doc-date').innerText = currentDoc.date;
      document.getElementById('view-party-name').innerText = currentDoc.partyName;
      document.getElementById('view-party-addr').innerText = currentDoc.partyAddress + '\\n' + currentDoc.partyCityStateZip;
      document.getElementById('view-kind-attn').innerText = currentDoc.contactPerson;
      document.getElementById('view-party-gst').innerText = currentDoc.partyGstin;
      document.getElementById('view-party-state').innerText = currentDoc.stateName;
      document.getElementById('view-doc-terms').innerText = currentDoc.termsOfDelivery;

      // Table rows
      let subtotal = 0;
      let html = '';
      currentDoc.items.forEach((item, idx) => {
        const amt = item.quantity * item.rate;
        subtotal += amt;
        html += '<tr class="border-b-black" style="font-size:10px;">';
        html += '<td class="border-r-black text-center" style="padding:4px;">' + (idx+1) + '</td>';
        html += '<td class="border-r-black" style="padding:4px;"><strong>' + item.description + '</strong></td>';
        html += '<td class="border-r-black text-center font-mono" style="padding:4px;">' + item.hsn + '</td>';
        html += '<td class="border-r-black text-center font-mono" style="padding:4px;"><strong>' + item.quantity + '</strong></td>';
        html += '<td class="border-r-black text-right font-mono" style="padding:4px;">' + item.rate.toFixed(2) + '</td>';
        html += '<td class="border-r-black text-center" style="padding:4px;">LTR</td>';
        html += '<td class="border-r-black text-center font-mono" style="padding:4px;">' + item.gstRate + '%</td>';
        html += '<td class="text-right font-mono font-bold" style="padding:4px;">' + amt.toLocaleString('en-IN', {minimumFractionDigits: 2}) + '</td>';
        html += '</tr>';
      });

      const isInter = currentDoc.taxType === 'INTERSTATE_IGST';
      const igst = isInter ? subtotal * 0.18 : 0;
      const cgst = !isInter ? subtotal * 0.09 : 0;
      const sgst = !isInter ? subtotal * 0.09 : 0;
      const totalTax = igst + cgst + sgst;
      const finalAmt = subtotal + totalTax - (currentDoc.advancePaid || 0) + (currentDoc.roundOff || 0);

      // Subtotal & Tax Rows
      html += '<tr class="border-b-black font-bold"><td colspan="7" class="border-r-black text-right" style="padding:4px;">Sub Total / Taxable Value</td><td class="text-right font-mono" style="padding:4px;">' + subtotal.toLocaleString('en-IN', {minimumFractionDigits:2}) + '</td></tr>';
      if (isInter) {
        html += '<tr class="border-b-black"><td colspan="7" class="border-r-black text-right" style="padding:4px;">IGST 18%</td><td class="text-right font-mono" style="padding:4px;">' + igst.toLocaleString('en-IN', {minimumFractionDigits:2}) + '</td></tr>';
      } else {
        html += '<tr class="border-b-black"><td colspan="7" class="border-r-black text-right" style="padding:4px;">CGST 9%</td><td class="text-right font-mono" style="padding:4px;">' + cgst.toLocaleString('en-IN', {minimumFractionDigits:2}) + '</td></tr>';
        html += '<tr class="border-b-black"><td colspan="7" class="border-r-black text-right" style="padding:4px;">SGST 9%</td><td class="text-right font-mono" style="padding:4px;">' + sgst.toLocaleString('en-IN', {minimumFractionDigits:2}) + '</td></tr>';
      }
      html += '<tr class="border-b-black font-bold"><td colspan="7" class="border-r-black text-right" style="padding:4px;">Total</td><td class="text-right font-mono" style="padding:4px;">' + (subtotal + totalTax).toLocaleString('en-IN', {minimumFractionDigits:2}) + '</td></tr>';
      html += '<tr class="border-b-black"><td colspan="7" class="border-r-black text-right" style="padding:4px;">LESS ADVANCE</td><td class="text-right font-mono" style="padding:4px;">' + (currentDoc.advancePaid ? '-' + currentDoc.advancePaid.toFixed(2) : '-') + '</td></tr>';
      html += '<tr class="border-b-black"><td colspan="7" class="border-r-black text-right" style="padding:4px;">ROUND OFF</td><td class="text-right font-mono" style="padding:4px;">' + (currentDoc.roundOff ? currentDoc.roundOff.toFixed(2) : '-') + '</td></tr>';
      html += '<tr class="border-b-black font-bold" style="background:#f1f5f9; font-size:11px;"><td colspan="7" class="border-r-black text-right" style="padding:6px;">Final amount</td><td class="text-right font-mono" style="padding:6px; font-size:12px;">₹ ' + finalAmt.toLocaleString('en-IN', {minimumFractionDigits:2}) + '</td></tr>';

      document.getElementById('items-tbody').innerHTML = html;
    }

    function setDocType(t) {
      currentDoc.docType = t;
      ['btn-type-quote', 'btn-type-inv', 'btn-type-pi', 'btn-type-po'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.className = 'btn btn-outline';
      });

      if (t === 'QUOTATION') {
        document.getElementById('btn-type-quote').className = 'btn btn-primary';
        currentDoc.docNumber = currentDoc.docNumber.replace(/\/(INV|PI|PO)\//, '/QT/');
        if (!currentDoc.docNumber.includes('/QT/')) currentDoc.docNumber = 'SE/26-27/QT/02';
      } else if (t === 'TAX_INVOICE') {
        document.getElementById('btn-type-inv').className = 'btn btn-primary';
        currentDoc.docNumber = currentDoc.docNumber.replace(/\/(QT|PI|PO)\//, '/INV/');
        if (!currentDoc.docNumber.includes('/INV/')) currentDoc.docNumber = 'SE/26-27/INV/01';
      } else if (t === 'PROFORMA_INVOICE') {
        document.getElementById('btn-type-pi').className = 'btn btn-primary';
        currentDoc.docNumber = currentDoc.docNumber.replace(/\/(QT|INV|PO)\//, '/PI/');
        if (!currentDoc.docNumber.includes('/PI/')) currentDoc.docNumber = 'S3E/26-27/022';
      } else if (t === 'PURCHASE_ORDER') {
        document.getElementById('btn-type-po').className = 'btn btn-primary';
        currentDoc.docNumber = currentDoc.docNumber.replace(/\/(QT|INV|PI)\//, '/PO/');
        if (!currentDoc.docNumber.includes('/PO/')) currentDoc.docNumber = 'SE/26-27/PO/026';
      }
      renderDocument();
    }

    function exportStockCSV() {
      let csv = 'Product Name,Category,HSN,Cost Rate,Selling Rate,Stock Ltrs\\n';
      products.forEach(p => {
        csv += '"' + p.name + '","' + p.category + '","' + p.hsn + '",' + p.costPrice + ',' + p.sellingPrice + ',' + p.stockLtrs + '\\n';
      });
      const blob = new Blob([csv], { type: 'text/csv' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'SPARK3_Stock_Inventory.csv';
      a.click();
    }

    function updateDocNumFromSheet(val) {
      currentDoc.docNumber = val;
    }

    renderDocument();
  </script>
</body>
</html>`;
}
