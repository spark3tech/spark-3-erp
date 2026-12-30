import React from 'react';
import { CompanyProfile, DocumentData } from '../types/erp';
import { formatINR, numberToIndianWords } from '../utils/numberToWords';

interface DocumentPrintSheetProps {
  document: DocumentData;
  company: CompanyProfile;
  showBankDetailsAlways?: boolean;
  onUpdateDocNumber?: (docNumber: string) => void;
}

export const DocumentPrintSheet: React.FC<DocumentPrintSheetProps> = ({
  document: doc,
  company,
  showBankDetailsAlways = false,
  onUpdateDocNumber,
}) => {
  // Calculations
  const subtotal = doc.items.reduce((sum, item) => sum + (item.quantity * item.rate), 0);
  const totalQuantity = doc.items.reduce((sum, item) => sum + item.quantity, 0);
  const isInterstate = doc.taxType === 'INTERSTATE_IGST';
  const igstAmount = isInterstate ? subtotal * 0.18 : 0;
  const cgstAmount = !isInterstate ? subtotal * 0.09 : 0;
  const sgstAmount = !isInterstate ? subtotal * 0.09 : 0;
  const totalTax = igstAmount + cgstAmount + sgstAmount;
  const totalWithTax = subtotal + totalTax;
  const advance = doc.advancePaid || 0;
  const roundOff = doc.roundOff || 0;
  const finalAmount = Math.max(0, totalWithTax - advance + roundOff);

  const amountInWords = numberToIndianWords(finalAmount);
  const taxAmountInWords = numberToIndianWords(totalTax);

  // Group items by HSN for Proforma Invoice tax summary table
  const hsnGroups = React.useMemo(() => {
    const map = new Map<string, { taxable: number; gstRate: number }>();
    doc.items.forEach((it) => {
      const code = it.hsn || '3209190';
      const existing = map.get(code) || { taxable: 0, gstRate: it.gstRate || 18 };
      existing.taxable += it.quantity * it.rate;
      map.set(code, existing);
    });
    return Array.from(map.entries()).map(([hsn, data]) => {
      const cgst = !isInterstate ? data.taxable * (data.gstRate / 200) : 0;
      const sgst = !isInterstate ? data.taxable * (data.gstRate / 200) : 0;
      const igst = isInterstate ? data.taxable * (data.gstRate / 100) : 0;
      return {
        hsn,
        taxable: data.taxable,
        rateHalf: data.gstRate / 2,
        rateFull: data.gstRate,
        cgst,
        sgst,
        igst,
        totalTax: cgst + sgst + igst,
      };
    });
  }, [doc.items, isInterstate]);

  // Format date DD/MM/YYYY or D-Mon-YY
  const formatDateDisplay = (dateStr: string) => {
    if (!dateStr) return '';
    try {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        return `${parseInt(parts[2], 10)}/${parseInt(parts[1], 10)}/${parts[0]}`;
      }
      return dateStr;
    } catch {
      return dateStr;
    }
  };

  const isInvoice = doc.docType === 'TAX_INVOICE';
  const isPO = doc.docType === 'PURCHASE_ORDER';
  const isProforma = doc.docType === 'PROFORMA_INVOICE';
  const displayBankDetails = isInvoice || showBankDetailsAlways;

  // Minimum row count so the table matches the neat proportion of the sample PDFs
  const minRows = isProforma ? Math.max(doc.items.length, 5) : Math.max(doc.items.length, 8);
  const emptyRowsCount = Math.max(0, minRows - doc.items.length);

  // Default Ship-To Address for Spark 3 in PO
  const defaultSpark3ShipTo =
    doc.shipToAddress ||
    `PLOT NO 18\nSMART INDUSTRIAL PARK\nPITHAMPUR DISTRICT DHAR\nGSTIN/UIN: ${company.gstin}\nState Name : Madhya Pradesh - 23`;

  // =========================================================================
  // 1. PURCHASE ORDER LAYOUT (Matching PDF Sample 1)
  // =========================================================================
  if (isPO) {
    return (
      <div
        id="printable-quotation-sheet"
        className="print-area bg-white text-black mx-auto shadow-xl print:shadow-none border border-black print:border-black font-sans box-border"
        style={{
          width: '210mm',
          minHeight: '290mm',
          padding: '10mm 12mm 12mm 12mm',
          fontSize: '10.5px',
          lineHeight: 1.25,
          color: '#000000',
          backgroundColor: '#ffffff',
        }}
      >
        {/* Top Header Banner */}
        <div
          className="border border-black text-center font-bold text-[14px] py-1 tracking-wider uppercase mb-[-1px]"
          style={{ backgroundColor: '#e2e8f0' }}
        >
          PURCHASE ORDER
        </div>

        {/* 2-Column: Left Parties & Right Order Details */}
        <div className="grid grid-cols-2 border border-black mb-[-1px]">
          {/* Left Column: Invoice To, Ship To, Supplier */}
          <div className="border-r border-black flex flex-col text-[10px]">
            {/* Invoice To (Spark 3 Head Office) */}
            <div className="p-2 border-b border-black">
              <div className="font-bold underline mb-0.5">Invoice To</div>
              <div className="font-bold text-[11px]">{company.name}</div>
              <div className="text-[10px] leading-tight">
                {company.addressLine1}<br />
                {company.addressLine2}<br />
                {company.area} {company.cityStatePin}
              </div>
              <div className="font-semibold mt-0.5">GSTIN/UIN: {company.gstin}</div>
              <div className="font-semibold">State Name : Madhya Pradesh, Code : 23</div>
            </div>

            {/* Ship To (Spark 3 Plant / Warehouse) */}
            <div className="p-2 border-b border-black">
              <div className="font-bold underline mb-0.5">Ship To</div>
              <div className="font-bold text-[11px]">{doc.shipToName || company.name}</div>
              <div className="text-[10px] leading-tight whitespace-pre-line">
                {defaultSpark3ShipTo}
              </div>
            </div>

            {/* Supplier (Bill from) */}
            <div className="p-2 flex-1">
              <div className="font-bold underline mb-0.5">Supplier (Bill from)</div>
              <div className="font-bold text-[11.5px] uppercase">{doc.partyName || '—'}</div>
              <div className="text-[10px] leading-tight uppercase whitespace-pre-line">
                {doc.partyAddress}
                {doc.partyCityStateZip ? `\n${doc.partyCityStateZip}` : ''}
              </div>
              <div className="font-semibold mt-1">
                GSTIN/UIN: {doc.partyGstin || 'Unregistered'}
              </div>
              <div className="font-semibold">
                State Name : {doc.stateName || 'Madhya Pradesh - 23'}
              </div>
            </div>
          </div>

          {/* Right Column: PO No, Dates, Logistics Subgrid */}
          <div className="flex flex-col text-[10px]">
            {/* Row 1: PO No & Dated */}
            <div className="grid grid-cols-2 border-b border-black">
              <div className="p-1.5 border-r border-black">
                <div className="font-bold text-[9px] text-zinc-700">PO No.</div>
                {onUpdateDocNumber ? (
                  <input
                    type="text"
                    value={doc.docNumber}
                    onChange={(e) => onUpdateDocNumber(e.target.value)}
                    className="font-bold text-[11.5px] font-mono-num w-full bg-transparent border-b border-dashed border-zinc-400 focus:outline-none print:border-none"
                    title="Click to edit PO Number"
                  />
                ) : (
                  <div className="font-bold text-[11.5px] font-mono-num">{doc.docNumber}</div>
                )}
              </div>
              <div className="p-1.5">
                <div className="font-bold text-[9px] text-zinc-700">Dated</div>
                <div className="font-bold text-[11.5px]">{formatDateDisplay(doc.date)}</div>
              </div>
            </div>

            {/* Row 2: Delivery Note & Terms of Payment */}
            <div className="grid grid-cols-2 border-b border-black">
              <div className="p-1.5 border-r border-black">
                <div className="font-bold text-[9px] text-zinc-700">Delivery Note</div>
                <div className="font-semibold">{doc.deliveryNote || '—'}</div>
              </div>
              <div className="p-1.5">
                <div className="font-bold text-[9px] text-zinc-700">Mode/Terms of Payment</div>
                <div className="font-bold">{doc.paymentMode || 'RTGS'}</div>
              </div>
            </div>

            {/* Row 3: Supplier's Ref & Our Ref */}
            <div className="grid grid-cols-2 border-b border-black">
              <div className="p-1.5 border-r border-black">
                <div className="font-bold text-[9px] text-zinc-700">Supplier's Ref.</div>
                <div className="font-semibold">{doc.supplierRef || '—'}</div>
              </div>
              <div className="p-1.5">
                <div className="font-bold text-[9px] text-zinc-700">Our Ref :</div>
                <div className="font-semibold">{doc.ourRef || '—'}</div>
              </div>
            </div>

            {/* Row 4: Buyer's Order No & Dated */}
            <div className="grid grid-cols-2 border-b border-black">
              <div className="p-1.5 border-r border-black">
                <div className="font-bold text-[9px] text-zinc-700">Buyer's Order No.</div>
                <div className="font-semibold">{doc.buyersOrderNo || '—'}</div>
              </div>
              <div className="p-1.5">
                <div className="font-bold text-[9px] text-zinc-700">Dated</div>
                <div className="font-semibold">{doc.buyersOrderDate || '—'}</div>
              </div>
            </div>

            {/* Row 5: Despatch Doc No & Delivery Note Date */}
            <div className="grid grid-cols-2 border-b border-black">
              <div className="p-1.5 border-r border-black">
                <div className="font-bold text-[9px] text-zinc-700">Despatch Document No.</div>
                <div className="font-semibold">{doc.dispatchDocNo || '—'}</div>
              </div>
              <div className="p-1.5">
                <div className="font-bold text-[9px] text-zinc-700">Delivery Note Date</div>
                <div className="font-semibold">{doc.deliveryNoteDate || '—'}</div>
              </div>
            </div>

            {/* Row 6: Despatched through & Destination */}
            <div className="grid grid-cols-2 border-b border-black">
              <div className="p-1.5 border-r border-black">
                <div className="font-bold text-[9px] text-zinc-700">Despatched through</div>
                <div className="font-semibold">{doc.dispatchedThrough || '—'}</div>
              </div>
              <div className="p-1.5">
                <div className="font-bold text-[9px] text-zinc-700">Destination</div>
                <div className="font-bold">{doc.destination || 'Pithampur'}</div>
              </div>
            </div>

            {/* Row 7: Bill of Lading & Vehicle No */}
            <div className="grid grid-cols-2 border-b border-black">
              <div className="p-1.5 border-r border-black">
                <div className="font-bold text-[9px] text-zinc-700">Bill of Lading/LR-RR No.</div>
                <div className="font-semibold">{doc.billOfLading || '—'}</div>
              </div>
              <div className="p-1.5">
                <div className="font-bold text-[9px] text-zinc-700">Motor Vehicle No.</div>
                <div className="font-semibold">{doc.motorVehicleNo || '—'}</div>
              </div>
            </div>

            {/* Standard Payment Terms */}
            <div className="p-2 flex-1">
              <div className="font-bold text-[9.5px] mb-1">Standard Payment Terms</div>
              <div className="whitespace-pre-line text-[10px] leading-relaxed">
                {doc.termsOfDelivery || '30 days after reciept of material'}
              </div>
            </div>
          </div>
        </div>

        {/* Items Table for PO */}
        <table className="w-full border-collapse border border-black text-[10px] mb-[-1px]">
          <thead>
            <tr className="border-b border-black text-center font-bold bg-zinc-50 print:bg-transparent">
              <th className="border-r border-black py-1 px-1 w-[6%]">Sl<br />No.</th>
              <th className="border-r border-black py-1 px-2 text-left w-[44%]">
                Description of Goods
              </th>
              <th className="border-r border-black py-1 px-1 w-[14%]">
                Quantity in<br />(LTR.)
              </th>
              <th className="border-r border-black py-1 px-1 w-[10%]">
                Rate<br />per Ltr
              </th>
              <th className="border-r border-black py-1 px-1 w-[6%]">Per</th>
              <th className="border-r border-black py-1 px-1 w-[8%]">Gst Rate</th>
              <th className="py-1 px-2 text-right w-[12%]">Amount</th>
            </tr>
          </thead>
          <tbody>
            {doc.items.map((item, index) => (
              <tr key={item.id || index} className="border-b border-black/30">
                <td className="border-r border-black py-1 px-1 text-center font-medium">
                  {index + 1}
                </td>
                <td className="border-r border-black py-1 px-2 text-left font-bold uppercase">
                  {item.description}
                  {item.packagingDrumSize && item.packagingDrumSize !== 'Bulk' && (
                    <span className="ml-1 text-[9px] font-normal text-zinc-600 print:text-black">
                      ({item.packagingDrumSize})
                    </span>
                  )}
                </td>
                <td className="border-r border-black py-1 px-1 text-center font-bold font-mono-num">
                  {item.quantity}
                </td>
                <td className="border-r border-black py-1 px-1 text-right font-mono-num font-semibold">
                  {item.rate.toFixed(0)}
                </td>
                <td className="border-r border-black py-1 px-1 text-center uppercase">
                  {item.unit || 'LTR'}
                </td>
                <td className="border-r border-black py-1 px-1 text-center font-mono-num">
                  {item.gstRate} %
                </td>
                <td className="py-1 px-2 text-right font-mono-num font-bold">
                  {formatINR(item.quantity * item.rate)}
                </td>
              </tr>
            ))}

            {Array.from({ length: emptyRowsCount }).map((_, idx) => (
              <tr key={`empty-${idx}`} className="border-b border-black/10">
                <td className="border-r border-black py-1 text-transparent">&nbsp;</td>
                <td className="border-r border-black py-1 text-transparent">&nbsp;</td>
                <td className="border-r border-black py-1 text-transparent">&nbsp;</td>
                <td className="border-r border-black py-1 text-transparent">&nbsp;</td>
                <td className="border-r border-black py-1 text-transparent">&nbsp;</td>
                <td className="border-r border-black py-1 text-transparent">&nbsp;</td>
                <td className="py-1 text-transparent">&nbsp;</td>
              </tr>
            ))}

            {/* Gross Total */}
            <tr className="border-t border-black font-bold">
              <td colSpan={6} className="border-r border-black py-1 px-2 text-right uppercase">
                GROSS TOTAL
              </td>
              <td className="py-1 px-2 text-right font-mono-num font-bold">
                {formatINR(subtotal)}
              </td>
            </tr>

            {/* Taxes */}
            {isInterstate ? (
              <tr className="border-t border-black">
                <td colSpan={6} className="border-r border-black py-1 px-2 text-right font-medium">
                  IGST @ 18%
                </td>
                <td className="py-1 px-2 text-right font-mono-num">
                  {formatINR(igstAmount)}
                </td>
              </tr>
            ) : (
              <>
                <tr className="border-t border-black">
                  <td colSpan={6} className="border-r border-black py-1 px-2 text-right font-medium">
                    CGST @ 9%
                  </td>
                  <td className="py-1 px-2 text-right font-mono-num">
                    {formatINR(cgstAmount)}
                  </td>
                </tr>
                <tr className="border-t border-black">
                  <td colSpan={6} className="border-r border-black py-1 px-2 text-right font-medium">
                    SGST @ 9%
                  </td>
                  <td className="py-1 px-2 text-right font-mono-num">
                    {formatINR(sgstAmount)}
                  </td>
                </tr>
              </>
            )}

            {/* Total */}
            <tr className="border-t border-black font-bold">
              <td colSpan={6} className="border-r border-black py-1 px-2 text-right uppercase">
                TOTAL
              </td>
              <td className="py-1 px-2 text-right font-mono-num font-bold">
                {formatINR(totalWithTax)}
              </td>
            </tr>

            {/* Less Advance */}
            <tr className="border-t border-black">
              <td colSpan={6} className="border-r border-black py-1 px-2 text-right font-medium uppercase">
                LESS ADVANCE
              </td>
              <td className="py-1 px-2 text-right font-mono-num">
                {advance > 0 ? `-${formatINR(advance)}` : '-'}
              </td>
            </tr>

            {/* Round Off */}
            <tr className="border-t border-black">
              <td colSpan={6} className="border-r border-black py-1 px-2 text-right font-medium uppercase">
                ROUND OFF
              </td>
              <td className="py-1 px-2 text-right font-mono-num">
                {roundOff !== 0 ? formatINR(roundOff) : '-'}
              </td>
            </tr>

            {/* Final Amount */}
            <tr className="border-t-2 border-black font-extrabold text-[11px] bg-zinc-50 print:bg-transparent">
              <td colSpan={6} className="border-r border-black py-1.5 px-2 text-right uppercase">
                FINAL AMOUNT
              </td>
              <td className="py-1.5 px-2 text-right font-mono-num text-[11.5px]">
                {formatINR(finalAmount)}
              </td>
            </tr>
          </tbody>
        </table>

        {/* Amount Chargeable in words */}
        <div className="border border-black py-1 px-2 font-bold text-[10px] mb-[-1px] uppercase">
          Amount Chargeable (in words):{' '}
          <span className="font-extrabold">Rs. {amountInWords}</span>
        </div>

        {/* Bottom Declaration & Signatory */}
        <div className="grid grid-cols-2 border border-black min-h-[90px]">
          {/* Left Declaration */}
          <div className="border-r border-black p-2 flex flex-col justify-between text-[9.5px]">
            <div>
              <div className="font-bold underline mb-0.5">Declaration</div>
              <div className="leading-tight text-zinc-800">
                We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.
              </div>
            </div>
          </div>

          {/* Right Signatory */}
          <div className="p-2 flex flex-col justify-between text-right">
            <div className="font-bold text-[11px]">
              For {company.name}
            </div>

            {/* Signature / stamp space */}
            <div className="my-1 flex justify-end items-center h-10">
              {company.signatureUrl ? (
                <img
                  src={company.signatureUrl}
                  alt="Proprietor Signature"
                  className="max-h-10 object-contain"
                />
              ) : null}
            </div>

            <div className="font-bold text-[10.5px]">
              {doc.signatoryTitle || '(Proprietor)'}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 2. PROFORMA INVOICE LAYOUT (Matching PDF Sample 2)
  // =========================================================================
  if (isProforma) {
    return (
      <div
        id="printable-quotation-sheet"
        className="print-area bg-white text-black mx-auto shadow-xl print:shadow-none border border-black print:border-black font-sans box-border"
        style={{
          width: '210mm',
          minHeight: '290mm',
          padding: '8mm 10mm 10mm 10mm',
          fontSize: '10px',
          lineHeight: 1.25,
          color: '#000000',
          backgroundColor: '#ffffff',
        }}
      >
        {/* Title */}
        <div className="text-center font-bold text-[15px] pb-1 uppercase tracking-wide">
          Proforma Invoice
        </div>

        {/* Top Two-Column Grid */}
        <div className="grid grid-cols-2 border border-black mb-[-1px]">
          {/* Left Column: Seller & Consignee & Buyer */}
          <div className="border-r border-black flex flex-col text-[10px]">
            {/* Spark 3 Enterprises Header */}
            <div className="p-2 border-b border-black">
              <div className="font-bold text-[12px]">{company.name}</div>
              <div className="text-[10px] leading-tight">
                {company.addressLine1} {company.area}<br />
                {company.addressLine2}<br />
                {company.cityStatePin}
              </div>
              <div className="font-bold mt-1">GSTIN/UIN: {company.gstin}</div>
              <div className="font-semibold">State Name : Madhya Pradesh, Code : 23</div>
              {company.email && <div>E-Mail : {company.email}</div>}
            </div>

            {/* Consignee (Ship to) */}
            <div className="p-2 border-b border-black">
              <div className="font-bold text-[10px] text-zinc-700">Consignee (Ship to)</div>
              <div className="font-bold text-[11px] uppercase">
                {doc.shipToName || doc.partyName || '—'}
              </div>
              <div className="text-[10px] uppercase whitespace-pre-line leading-tight">
                {doc.shipToAddress || doc.partyAddress}
              </div>
              <div className="font-semibold mt-0.5">
                GSTIN/UIN : {doc.partyGstin || 'Unregistered'}
              </div>
              <div className="font-semibold">
                State Name : {doc.stateName || 'Madhya Pradesh, Code : 23'}
              </div>
            </div>

            {/* Buyer (Bill to) */}
            <div className="p-2 flex-1">
              <div className="font-bold text-[10px] text-zinc-700">Buyer (Bill to)</div>
              <div className="font-bold text-[11px] uppercase">{doc.partyName || '—'}</div>
              <div className="text-[10px] uppercase whitespace-pre-line leading-tight">
                {doc.partyAddress}
              </div>
              <div className="font-semibold mt-0.5">
                GSTIN/UIN : {doc.partyGstin || 'Unregistered'}
              </div>
              <div className="font-semibold">
                State Name : {doc.stateName || 'Madhya Pradesh, Code : 23'}
              </div>
              <div className="font-bold mt-1">
                Place of Supply : {doc.placeOfSupply || 'Madhya Pradesh'}
              </div>
            </div>
          </div>

          {/* Right Column: References & Dispatch Grid */}
          <div className="flex flex-col text-[10px]">
            {/* Invoice No & Dated */}
            <div className="grid grid-cols-2 border-b border-black">
              <div className="p-1.5 border-r border-black">
                <div className="font-bold text-[9px] text-zinc-700">Invoice No.</div>
                {onUpdateDocNumber ? (
                  <input
                    type="text"
                    value={doc.docNumber}
                    onChange={(e) => onUpdateDocNumber(e.target.value)}
                    className="font-bold text-[11px] font-mono-num w-full bg-transparent border-b border-dashed border-zinc-400 focus:outline-none print:border-none"
                    title="Click to edit Proforma Invoice Number"
                  />
                ) : (
                  <div className="font-bold text-[11px] font-mono-num">{doc.docNumber}</div>
                )}
              </div>
              <div className="p-1.5">
                <div className="font-bold text-[9px] text-zinc-700">Dated</div>
                <div className="font-bold text-[11px]">{formatDateDisplay(doc.date)}</div>
              </div>
            </div>

            {/* Delivery Note & Payment Mode */}
            <div className="grid grid-cols-2 border-b border-black">
              <div className="p-1.5 border-r border-black">
                <div className="font-bold text-[9px] text-zinc-700">Delivery Note</div>
                <div className="font-semibold">{doc.deliveryNote || '—'}</div>
              </div>
              <div className="p-1.5">
                <div className="font-bold text-[9px] text-zinc-700">Mode/Terms of Payment</div>
                <div className="font-semibold">{doc.paymentMode || '—'}</div>
              </div>
            </div>

            {/* Reference No & Date + Other References */}
            <div className="grid grid-cols-2 border-b border-black">
              <div className="p-1.5 border-r border-black">
                <div className="font-bold text-[9px] text-zinc-700">Reference No. & Date.</div>
                <div className="font-semibold text-[9.5px]">
                  {doc.refNoAndDate || `${doc.docNumber} dt. ${formatDateDisplay(doc.date)}`}
                </div>
              </div>
              <div className="p-1.5">
                <div className="font-bold text-[9px] text-zinc-700">Other References</div>
                <div className="font-semibold">{doc.otherReferences || '—'}</div>
              </div>
            </div>

            {/* Buyer's Order No & Dated */}
            <div className="grid grid-cols-2 border-b border-black">
              <div className="p-1.5 border-r border-black">
                <div className="font-bold text-[9px] text-zinc-700">Buyer’s Order No.</div>
                <div className="font-semibold">{doc.buyersOrderNo || '—'}</div>
              </div>
              <div className="p-1.5">
                <div className="font-bold text-[9px] text-zinc-700">Dated</div>
                <div className="font-semibold">{doc.buyersOrderDate || '—'}</div>
              </div>
            </div>

            {/* Dispatch Doc No & Delivery Note Date */}
            <div className="grid grid-cols-2 border-b border-black">
              <div className="p-1.5 border-r border-black">
                <div className="font-bold text-[9px] text-zinc-700">Dispatch Doc No.</div>
                <div className="font-semibold">{doc.dispatchDocNo || '—'}</div>
              </div>
              <div className="p-1.5">
                <div className="font-bold text-[9px] text-zinc-700">Delivery Note Date</div>
                <div className="font-semibold">{doc.deliveryNoteDate || '—'}</div>
              </div>
            </div>

            {/* Dispatched through & Destination */}
            <div className="grid grid-cols-2 border-b border-black">
              <div className="p-1.5 border-r border-black">
                <div className="font-bold text-[9px] text-zinc-700">Dispatched through</div>
                <div className="font-semibold">{doc.dispatchedThrough || '—'}</div>
              </div>
              <div className="p-1.5">
                <div className="font-bold text-[9px] text-zinc-700">Destination</div>
                <div className="font-semibold">{doc.destination || '—'}</div>
              </div>
            </div>

            {/* Terms of Delivery */}
            <div className="p-2 flex-1">
              <div className="font-bold text-[9.5px] text-zinc-700 mb-0.5">Terms of Delivery</div>
              <div className="whitespace-pre-line text-[9.5px] leading-relaxed">
                {doc.termsOfDelivery || 'Immediate delivery against payment confirmation.'}
              </div>
            </div>
          </div>
        </div>

        {/* Items Table */}
        <table className="w-full border-collapse border border-black text-[9.5px] mb-[-1px]">
          <thead>
            <tr className="border-b border-black text-center font-bold bg-zinc-50 print:bg-transparent">
              <th className="border-r border-black py-1 px-1 w-[5%]">Sl<br />No.</th>
              <th className="border-r border-black py-1 px-2 text-left w-[45%]">
                Description of Goods
              </th>
              <th className="border-r border-black py-1 px-1 w-[12%]">HSN/SAC</th>
              <th className="border-r border-black py-1 px-1 w-[12%]">Quantity</th>
              <th className="border-r border-black py-1 px-1 w-[10%]">Rate</th>
              <th className="border-r border-black py-1 px-1 w-[6%]">per</th>
              <th className="py-1 px-2 text-right w-[10%]">Amount</th>
            </tr>
          </thead>
          <tbody>
            {doc.items.map((item, index) => (
              <tr key={item.id || index} className="border-b border-black/20">
                <td className="border-r border-black py-1 px-1 text-center font-medium">
                  {index + 1}
                </td>
                <td className="border-r border-black py-1 px-2 text-left font-bold uppercase">
                  {item.description}
                  {item.packagingDrumSize && item.packagingDrumSize !== 'Bulk' && (
                    <span className="ml-1 text-[8.5px] font-normal text-zinc-600 print:text-black">
                      ({item.packagingDrumSize})
                    </span>
                  )}
                </td>
                <td className="border-r border-black py-1 px-1 text-center font-mono-num">
                  {item.hsn || '3209190'}
                </td>
                <td className="border-r border-black py-1 px-1 text-center font-bold font-mono-num">
                  {item.quantity.toFixed(1)} {item.unit || 'LTR'}
                </td>
                <td className="border-r border-black py-1 px-1 text-right font-mono-num font-semibold">
                  {item.rate.toFixed(2)}
                </td>
                <td className="border-r border-black py-1 px-1 text-center uppercase">
                  {item.unit || 'LTR'}
                </td>
                <td className="py-1 px-2 text-right font-mono-num font-bold">
                  {formatINR(item.quantity * item.rate)}
                </td>
              </tr>
            ))}

            {Array.from({ length: emptyRowsCount }).map((_, idx) => (
              <tr key={`empty-${idx}`} className="border-b border-black/10">
                <td className="border-r border-black py-0.5 text-transparent">&nbsp;</td>
                <td className="border-r border-black py-0.5 text-transparent">&nbsp;</td>
                <td className="border-r border-black py-0.5 text-transparent">&nbsp;</td>
                <td className="border-r border-black py-0.5 text-transparent">&nbsp;</td>
                <td className="border-r border-black py-0.5 text-transparent">&nbsp;</td>
                <td className="border-r border-black py-0.5 text-transparent">&nbsp;</td>
                <td className="py-0.5 text-transparent">&nbsp;</td>
              </tr>
            ))}

            {/* Subtotal */}
            <tr className="border-t border-black font-semibold">
              <td colSpan={6} className="border-r border-black py-1 px-2 text-right">
                Sub Total
              </td>
              <td className="py-1 px-2 text-right font-mono-num font-bold">
                {formatINR(subtotal)}
              </td>
            </tr>

            {/* Tax Rows */}
            {isInterstate ? (
              <tr className="border-t border-black font-semibold">
                <td colSpan={6} className="border-r border-black py-1 px-2 text-right">
                  IGST OUTPUT 18%
                </td>
                <td className="py-1 px-2 text-right font-mono-num">
                  {formatINR(igstAmount)}
                </td>
              </tr>
            ) : (
              <>
                <tr className="border-t border-black font-semibold">
                  <td colSpan={6} className="border-r border-black py-1 px-2 text-right">
                    CGST OUTPUT 9%
                  </td>
                  <td className="py-1 px-2 text-right font-mono-num">
                    {formatINR(cgstAmount)}
                  </td>
                </tr>
                <tr className="border-t border-black font-semibold">
                  <td colSpan={6} className="border-r border-black py-1 px-2 text-right">
                    SGST OUT PUT 9%
                  </td>
                  <td className="py-1 px-2 text-right font-mono-num">
                    {formatINR(sgstAmount)}
                  </td>
                </tr>
              </>
            )}

            {/* Total Row with Quantity */}
            <tr className="border-t-2 border-black font-extrabold text-[10.5px] bg-zinc-50 print:bg-transparent">
              <td colSpan={3} className="border-r border-black py-1 px-2 text-right uppercase">
                Total
              </td>
              <td className="border-r border-black py-1 px-1 text-center font-mono-num">
                {totalQuantity.toFixed(1)} LTR
              </td>
              <td colSpan={2} className="border-r border-black py-1 px-2 text-right uppercase">
                IN₹
              </td>
              <td className="py-1 px-2 text-right font-mono-num text-[11px]">
                {formatINR(finalAmount)}
              </td>
            </tr>
          </tbody>
        </table>

        {/* Amount Chargeable in words & E.& O.E */}
        <div className="border border-black py-1 px-2 flex justify-between font-bold text-[9.5px] mb-[-1px]">
          <div>
            Amount Chargeable (in words):{' '}
            <span className="font-extrabold uppercase">INR {amountInWords}</span>
          </div>
          <div className="text-zinc-600 font-mono">E. & O.E</div>
        </div>

        {/* HSN/SAC Tax Summary Table */}
        <table className="w-full border-collapse border border-black text-[9px] mb-[-1px]">
          <thead>
            <tr className="border-b border-black font-bold text-center bg-zinc-50 print:bg-transparent">
              <th rowSpan={2} className="border-r border-black py-1 px-1 w-[20%]">HSN/SAC</th>
              <th rowSpan={2} className="border-r border-black py-1 px-1 w-[20%]">Taxable<br />Value</th>
              {isInterstate ? (
                <th colSpan={2} className="border-r border-black py-0.5 px-1 w-[40%]">IGST</th>
              ) : (
                <>
                  <th colSpan={2} className="border-r border-black py-0.5 px-1 w-[25%]">CGST</th>
                  <th colSpan={2} className="border-r border-black py-0.5 px-1 w-[25%]">SGST/UTGST</th>
                </>
              )}
              <th rowSpan={2} className="py-1 px-1 w-[15%]">Total<br />Tax Amount</th>
            </tr>
            <tr className="border-b border-black font-bold text-center bg-zinc-50 print:bg-transparent">
              {isInterstate ? (
                <>
                  <th className="border-r border-black py-0.5 px-1">Rate</th>
                  <th className="border-r border-black py-0.5 px-1">Amount</th>
                </>
              ) : (
                <>
                  <th className="border-r border-black py-0.5 px-1">Rate</th>
                  <th className="border-r border-black py-0.5 px-1">Amount</th>
                  <th className="border-r border-black py-0.5 px-1">Rate</th>
                  <th className="border-r border-black py-0.5 px-1">Amount</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {hsnGroups.map((grp) => (
              <tr key={grp.hsn} className="border-b border-black/20 text-center">
                <td className="border-r border-black py-0.5 px-1 font-mono-num font-semibold">
                  {grp.hsn}
                </td>
                <td className="border-r border-black py-0.5 px-1 text-right font-mono-num">
                  {formatINR(grp.taxable)}
                </td>
                {isInterstate ? (
                  <>
                    <td className="border-r border-black py-0.5 px-1 font-mono-num">{grp.rateFull}%</td>
                    <td className="border-r border-black py-0.5 px-1 text-right font-mono-num">
                      {formatINR(grp.igst)}
                    </td>
                  </>
                ) : (
                  <>
                    <td className="border-r border-black py-0.5 px-1 font-mono-num">{grp.rateHalf}%</td>
                    <td className="border-r border-black py-0.5 px-1 text-right font-mono-num">
                      {formatINR(grp.cgst)}
                    </td>
                    <td className="border-r border-black py-0.5 px-1 font-mono-num">{grp.rateHalf}%</td>
                    <td className="border-r border-black py-0.5 px-1 text-right font-mono-num">
                      {formatINR(grp.sgst)}
                    </td>
                  </>
                )}
                <td className="py-0.5 px-1 text-right font-mono-num font-semibold">
                  {formatINR(grp.totalTax)}
                </td>
              </tr>
            ))}

            {/* Total HSN Row */}
            <tr className="border-t border-black font-bold">
              <td className="border-r border-black py-1 px-1 text-right uppercase">
                Total
              </td>
              <td className="border-r border-black py-1 px-1 text-right font-mono-num">
                {formatINR(subtotal)}
              </td>
              {isInterstate ? (
                <>
                  <td className="border-r border-black py-1 px-1"></td>
                  <td className="border-r border-black py-1 px-1 text-right font-mono-num">
                    {formatINR(igstAmount)}
                  </td>
                </>
              ) : (
                <>
                  <td className="border-r border-black py-1 px-1"></td>
                  <td className="border-r border-black py-1 px-1 text-right font-mono-num">
                    {formatINR(cgstAmount)}
                  </td>
                  <td className="border-r border-black py-1 px-1"></td>
                  <td className="border-r border-black py-1 px-1 text-right font-mono-num">
                    {formatINR(sgstAmount)}
                  </td>
                </>
              )}
              <td className="py-1 px-1 text-right font-mono-num font-bold">
                {formatINR(totalTax)}
              </td>
            </tr>
          </tbody>
        </table>

        {/* Tax Amount in words */}
        <div className="border border-black py-1 px-2 font-bold text-[9.5px] mb-[-1px]">
          Tax Amount (in words) :{' '}
          <span className="font-extrabold uppercase">INR {taxAmountInWords}</span>
        </div>

        {/* Bottom Declaration & Signatory */}
        <div className="grid grid-cols-2 border border-black min-h-[85px]">
          <div className="border-r border-black p-2 flex flex-col justify-between text-[9px]">
            <div>
              <div className="font-bold underline mb-0.5">Declaration</div>
              <div className="leading-tight text-zinc-800">
                We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.
              </div>
            </div>
          </div>

          <div className="p-2 flex flex-col justify-between text-right">
            <div className="font-bold text-[10.5px]">
              for {company.name}
            </div>

            <div className="my-1 flex justify-end items-center h-8">
              {company.signatureUrl ? (
                <img
                  src={company.signatureUrl}
                  alt="Authorised Signatory"
                  className="max-h-8 object-contain"
                />
              ) : null}
            </div>

            <div className="font-bold text-[10px]">
              {doc.signatoryTitle || 'Authorised Signatory'}
            </div>
          </div>
        </div>

        {/* Computer Generated Footer */}
        <div className="text-center text-[9px] text-zinc-600 pt-1">
          This is a Computer Generated Invoice
        </div>
      </div>
    );
  }

  // =========================================================================
  // 3. STANDARD QUOTATION & TAX INVOICE LAYOUT (Original PDF Sample)
  // =========================================================================
  return (
    <div
      id="printable-quotation-sheet"
      className="print-area bg-white text-black mx-auto shadow-xl print:shadow-none border border-black print:border-black font-sans box-border"
      style={{
        width: '210mm',
        minHeight: '290mm',
        padding: '10mm 12mm 12mm 12mm',
        fontSize: '11px',
        lineHeight: 1.3,
        color: '#000000',
        backgroundColor: '#ffffff',
      }}
    >
      {/* 1. Header Box */}
      <div className="border border-black text-center py-2 px-3 relative mb-[-1px]">
        {company.logoUrl ? (
          <div className="absolute left-3 top-2 bottom-2 flex items-center">
            <img
              src={company.logoUrl}
              alt={company.name}
              className="max-h-14 max-w-[90px] object-contain"
            />
          </div>
        ) : null}

        <div className="font-extrabold text-[17px] tracking-wide text-black uppercase">
          {company.name}
        </div>
        <div className="text-[11px] leading-tight text-black mt-0.5">
          {company.addressLine1}
        </div>
        <div className="text-[11px] leading-tight text-black">
          {company.addressLine2}
        </div>
        <div className="text-[11px] leading-tight text-black">
          {company.area}
        </div>
        <div className="text-[11px] leading-tight font-medium text-black">
          {company.cityStatePin}
        </div>
        <div className="text-[11.5px] font-bold text-black mt-0.5">
          GST No.: {company.gstin}
        </div>
        {company.email && (
          <div className="text-[10px] text-zinc-700 print:text-black">
            Email: {company.email}
          </div>
        )}
      </div>

      {/* 2. Document Title Banner */}
      <div
        className="border border-black text-center font-bold text-[14px] py-1 tracking-wider uppercase mb-[-1px]"
        style={{ backgroundColor: '#cbe2f8' }}
      >
        {isInvoice ? 'Tax Invoice' : 'Quotation'}
      </div>

      {/* 3. Party Details & Reference Box */}
      <div className="grid grid-cols-2 border border-black mb-[-1px]">
        {/* Left Side: Party Details */}
        <div className="border-r border-black p-2 flex flex-col justify-between text-[11px]">
          <div>
            <div className="font-bold underline text-[11px] mb-0.5">Party Name</div>
            <div className="font-bold text-[12px] uppercase">{doc.partyName || '—'}</div>
            {doc.partyAddress && (
              <div className="whitespace-pre-line text-[10.5px] uppercase">
                {doc.partyAddress}
              </div>
            )}
            {doc.partyCityStateZip && (
              <div className="text-[10.5px] uppercase font-medium">
                {doc.partyCityStateZip}
              </div>
            )}
          </div>

          <div className="mt-2 space-y-0.5">
            {doc.contactPerson && (
              <div className="font-bold text-[11px]">
                {doc.contactPerson.startsWith('Kind Attention')
                  ? doc.contactPerson
                  : `Kind Attention : ${doc.contactPerson}`}
              </div>
            )}
            <div className="flex">
              <span className="font-bold w-24">GSTIN/UIN:</span>
              <span className="font-semibold">{doc.partyGstin || 'Unregistered / Not Provided'}</span>
            </div>
            <div className="flex">
              <span className="font-bold w-24">State Name :</span>
              <span className="font-semibold">{doc.stateName || 'Madhya Pradesh'}</span>
            </div>
          </div>
        </div>

        {/* Right Side: Document Reference & Terms */}
        <div className="flex flex-col text-[11px]">
          <div className="grid grid-cols-2 border-b border-black">
            <div className="p-1.5 border-r border-black">
              <div className="font-bold text-[10px] text-zinc-800 flex items-center justify-between">
                <span>{isInvoice ? 'Invoice No.' : 'QT No.'}</span>
                {onUpdateDocNumber && (
                  <span className="no-print text-[8px] text-amber-700 bg-amber-100 px-1 rounded font-normal uppercase">
                    editable
                  </span>
                )}
              </div>
              {onUpdateDocNumber ? (
                <input
                  type="text"
                  value={doc.docNumber}
                  onChange={(e) => onUpdateDocNumber(e.target.value)}
                  className="font-bold text-[12px] font-mono-num w-full bg-transparent hover:bg-amber-50/50 focus:bg-amber-50/70 focus:outline-none border-b border-dashed border-zinc-300 hover:border-black focus:border-amber-600 print:border-none print:bg-transparent print:p-0"
                  title="Click or type to edit Quotation / Invoice code"
                />
              ) : (
                <div className="font-bold text-[12px] font-mono-num">{doc.docNumber || '—'}</div>
              )}
            </div>
            <div className="p-1.5">
              <div className="font-bold text-[10px] text-zinc-800">Dated</div>
              <div className="font-bold text-[12px]">{formatDateDisplay(doc.date)}</div>
            </div>
          </div>

          <div className="p-2 flex-1">
            <div className="font-bold text-[11px] mb-1">Terms of Delivery</div>
            <div className="whitespace-pre-line text-[10.5px] leading-relaxed">
              {doc.termsOfDelivery || '1. Advance Against Invoice\n2. this rate is valid till one month'}
            </div>
          </div>
        </div>
      </div>

      {/* 4. Item Grid Table */}
      <table className="w-full border-collapse border border-black text-[10.5px] mb-[-1px]">
        <thead>
          <tr className="border-b border-black text-center font-bold bg-zinc-50 print:bg-transparent">
            <th className="border-r border-black py-1 px-1 w-[6%]">Sl No.</th>
            <th className="border-r border-black py-1 px-2 text-left w-[41%]">
              Description of Goods
            </th>
            <th className="border-r border-black py-1 px-1 w-[11%]">HSN/SAC</th>
            <th className="border-r border-black py-1 px-1 w-[10%]">
              Quantity<br />Ltr.
            </th>
            <th className="border-r border-black py-1 px-1 w-[9%]">Rate</th>
            <th className="border-r border-black py-1 px-1 w-[7%]">Per Ltr</th>
            <th className="border-r border-black py-1 px-1 w-[6%]">Gst Rate</th>
            <th className="py-1 px-2 text-right w-[10%]">Amount</th>
          </tr>
        </thead>
        <tbody>
          {doc.items.map((item, index) => (
            <tr key={item.id || index} className="border-b border-black/30">
              <td className="border-r border-black py-1 px-1 text-center font-medium">
                {index + 1}
              </td>
              <td className="border-r border-black py-1 px-2 text-left font-semibold">
                {item.description}
                {item.packagingDrumSize && item.packagingDrumSize !== 'Bulk' && (
                  <span className="ml-1 text-[9.5px] font-normal text-zinc-600 print:text-black">
                    ({item.packagingDrumSize})
                  </span>
                )}
              </td>
              <td className="border-r border-black py-1 px-1 text-center font-mono-num">
                {item.hsn || '3209190'}
              </td>
              <td className="border-r border-black py-1 px-1 text-center font-semibold font-mono-num">
                {item.quantity}
              </td>
              <td className="border-r border-black py-1 px-1 text-right font-mono-num">
                {item.rate.toFixed(2)}
              </td>
              <td className="border-r border-black py-1 px-1 text-center italic">
                {item.unit || 'LTR'}
              </td>
              <td className="border-r border-black py-1 px-1 text-center font-mono-num">
                {item.gstRate}%
              </td>
              <td className="py-1 px-2 text-right font-mono-num font-semibold">
                {formatINR(item.quantity * item.rate)}
              </td>
            </tr>
          ))}

          {Array.from({ length: emptyRowsCount }).map((_, idx) => (
            <tr key={`empty-${idx}`} className="border-b border-black/10">
              <td className="border-r border-black py-1 text-transparent">&nbsp;</td>
              <td className="border-r border-black py-1 text-transparent">&nbsp;</td>
              <td className="border-r border-black py-1 text-transparent">&nbsp;</td>
              <td className="border-r border-black py-1 text-transparent">&nbsp;</td>
              <td className="border-r border-black py-1 text-transparent">&nbsp;</td>
              <td className="border-r border-black py-1 text-transparent">&nbsp;</td>
              <td className="border-r border-black py-1 text-transparent">&nbsp;</td>
              <td className="py-1 text-transparent">&nbsp;</td>
            </tr>
          ))}

          {/* Subtotal Row */}
          <tr className="border-t border-black font-semibold">
            <td colSpan={7} className="border-r border-black py-1 px-2 text-right">
              Sub Total / Taxable Value
            </td>
            <td className="py-1 px-2 text-right font-mono-num font-bold">
              {formatINR(subtotal)}
            </td>
          </tr>

          {isInterstate ? (
            <tr className="border-t border-black">
              <td colSpan={7} className="border-r border-black py-1 px-2 text-right font-medium">
                IGST 18%
              </td>
              <td className="py-1 px-2 text-right font-mono-num">
                {formatINR(igstAmount)}
              </td>
            </tr>
          ) : (
            <>
              <tr className="border-t border-black">
                <td colSpan={7} className="border-r border-black py-1 px-2 text-right font-medium">
                  CGST 9%
                </td>
                <td className="py-1 px-2 text-right font-mono-num">
                  {formatINR(cgstAmount)}
                </td>
              </tr>
              <tr className="border-t border-black">
                <td colSpan={7} className="border-r border-black py-1 px-2 text-right font-medium">
                  SGST 9%
                </td>
                <td className="py-1 px-2 text-right font-mono-num">
                  {formatINR(sgstAmount)}
                </td>
              </tr>
            </>
          )}

          {/* Total Row */}
          <tr className="border-t border-black font-semibold">
            <td colSpan={7} className="border-r border-black py-1 px-2 text-right">
              Total
            </td>
            <td className="py-1 px-2 text-right font-mono-num font-bold">
              {formatINR(totalWithTax)}
            </td>
          </tr>

          {/* LESS ADVANCE */}
          <tr className="border-t border-black">
            <td colSpan={7} className="border-r border-black py-1 px-2 text-right font-medium">
              LESS ADVANCE
            </td>
            <td className="py-1 px-2 text-right font-mono-num">
              {advance > 0 ? `-${formatINR(advance)}` : '-'}
            </td>
          </tr>

          {/* ROUND OFF */}
          <tr className="border-t border-black">
            <td colSpan={7} className="border-r border-black py-1 px-2 text-right font-medium">
              ROUND OFF
            </td>
            <td className="py-1 px-2 text-right font-mono-num">
              {roundOff !== 0 ? formatINR(roundOff) : '-'}
            </td>
          </tr>

          {/* Final Amount */}
          <tr className="border-t-2 border-black font-extrabold text-[12px] bg-zinc-50 print:bg-transparent">
            <td colSpan={7} className="border-r border-black py-1.5 px-2 text-right uppercase">
              Final amount
            </td>
            <td className="py-1.5 px-2 text-right font-mono-num text-[12.5px]">
              ₹ {formatINR(finalAmount)}
            </td>
          </tr>
        </tbody>
      </table>

      {/* Amount in Words */}
      <div className="border border-black py-1.5 px-2 font-bold text-[11px] mb-[-1px] uppercase bg-zinc-50/50 print:bg-transparent">
        <span>Amount in Words: </span>
        <span className="font-extrabold tracking-wide text-black underline">
          {amountInWords}
        </span>
      </div>

      {/* Footer: Bank Details & Signatory */}
      <div className="grid grid-cols-2 border border-black min-h-[110px]">
        <div className="border-r border-black p-2.5 flex flex-col justify-between">
          {displayBankDetails ? (
            <div>
              <div className="font-bold underline text-[11px] mb-1">
                Bank Details:
              </div>
              <div className="text-[10px] space-y-0.5">
                <div>
                  <span className="font-semibold w-24 inline-block">Bank Name:</span>
                  <span>{company.bankDetails.bankName}</span>
                </div>
                <div>
                  <span className="font-semibold w-24 inline-block">Account No:</span>
                  <span className="font-bold font-mono-num">{company.bankDetails.accountNo}</span>
                </div>
                <div>
                  <span className="font-semibold w-24 inline-block">IFSC Code:</span>
                  <span className="font-bold font-mono-num">{company.bankDetails.ifscCode}</span>
                </div>
                <div>
                  <span className="font-semibold w-24 inline-block">Branch:</span>
                  <span>{company.bankDetails.branchName}</span>
                </div>
                {company.bankDetails.upiId && (
                  <div>
                    <span className="font-semibold w-24 inline-block">UPI ID:</span>
                    <span className="font-mono-num">{company.bankDetails.upiId}</span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div>
              <div className="font-bold text-[10px] text-zinc-600 mb-0.5">Remarks / Instructions:</div>
              <div className="text-[9.5px] text-zinc-700 leading-tight">
                Subject to Indore Jurisdiction. Materials once sold will not be taken back.
                Standard warranty applies as per technical data sheet.
              </div>
            </div>
          )}

          <div className="text-[9px] text-zinc-500 print:text-zinc-600 mt-2">
            This is a computer-generated GST {isInvoice ? 'Tax Invoice' : 'Quotation'}.
          </div>
        </div>

        <div className="p-2.5 flex flex-col justify-between text-right">
          <div className="font-bold text-[11px]">
            {company.authorizedSignatoryText || `For ${company.name}`}
          </div>

          <div className="my-2 flex justify-end items-center h-12">
            {company.signatureUrl ? (
              <img
                src={company.signatureUrl}
                alt="Authorized Signatory"
                className="max-h-12 object-contain"
              />
            ) : (
              <div className="text-zinc-400 italic text-[10px] pr-2">
                (Authorized Signature & Stamp)
              </div>
            )}
          </div>

          <div className="font-bold text-[11px] border-t border-dotted border-black/40 pt-1">
            Authorized Signatory
          </div>
        </div>
      </div>
    </div>
  );
};
