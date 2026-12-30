import React from 'react';
import { CompanyProfile } from '../types/erp';
import { formatINR, numberToIndianWords } from '../utils/numberToWords';

interface CategoryTotal {
  category: string;
  amount: number;
  count: number;
}

interface AccountingPrintSheetProps {
  company: CompanyProfile;
  periodLabel: string;
  totalIncomeTaxable: number;
  totalIncomeGst: number;
  totalExpenseTaxable: number;
  totalExpenseGst: number;
  netProfit: number;
  profitMarginPct: number;
  incomeByCategory: CategoryTotal[];
  expenseByCategory: CategoryTotal[];
  totalEntries: number;
}

export const AccountingPrintSheet: React.FC<AccountingPrintSheetProps> = ({
  company,
  periodLabel,
  totalIncomeTaxable,
  totalIncomeGst,
  totalExpenseTaxable,
  totalExpenseGst,
  netProfit,
  profitMarginPct,
  incomeByCategory,
  expenseByCategory,
  totalEntries,
}) => {
  const isProfit = netProfit >= 0;
  const netGst = totalIncomeGst - totalExpenseGst;
  const generatedOn = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const maxRows = Math.max(incomeByCategory.length, expenseByCategory.length, 4);

  return (
    <div
      id="printable-pnl-sheet"
      className="print-area bg-white text-black mx-auto shadow-xl print:shadow-none border border-black font-sans box-border"
      style={{
        width: '210mm',
        minHeight: '260mm',
        padding: '10mm 12mm',
        fontSize: '11px',
        lineHeight: 1.35,
        color: '#000000',
        backgroundColor: '#ffffff',
      }}
    >
      {/* Header Box */}
      <div className="border border-black text-center py-2.5 px-3 relative mb-[-1px]">
        {company.logoUrl ? (
          <div className="absolute left-3 top-2 bottom-2 flex items-center">
            <img
              src={company.logoUrl}
              alt={company.name}
              className="max-h-14 max-w-[88px] object-contain"
            />
          </div>
        ) : null}

        <div className="font-extrabold text-[17px] tracking-wide uppercase">
          {company.name}
        </div>
        <div className="text-[10.5px] leading-tight mt-0.5">
          {company.addressLine1} {company.addressLine2}
        </div>
        <div className="text-[10.5px] leading-tight">
          {company.area} {company.cityStatePin}
        </div>
        <div className="text-[11px] font-bold mt-0.5">
          GSTIN: {company.gstin}
        </div>
      </div>

      {/* Title Banner */}
      <div
        className="border border-black text-center font-bold text-[13.5px] py-1.5 tracking-wider uppercase mb-[-1px]"
        style={{ backgroundColor: '#cbe2f8' }}
      >
        Profit &amp; Loss Statement
      </div>

      {/* Meta Strip */}
      <div className="grid grid-cols-3 border border-black text-[10.5px] mb-[-1px]">
        <div className="p-2 border-r border-black">
          <span className="font-bold">Reporting Period: </span>
          <span>{periodLabel}</span>
        </div>
        <div className="p-2 border-r border-black text-center">
          <span className="font-bold">Total Ledger Entries: </span>
          <span className="font-mono-num">{totalEntries}</span>
        </div>
        <div className="p-2 text-right">
          <span className="font-bold">Generated On: </span>
          <span>{generatedOn}</span>
        </div>
      </div>

      {/* T-Format Profit & Loss Account Table */}
      <table className="w-full border-collapse border border-black text-[10.5px] mb-[-1px]">
        <thead>
          <tr className="border-b border-black font-bold bg-zinc-100 print:bg-zinc-100">
            <th className="border-r border-black py-1.5 px-2 text-left w-[35%]">
              Expenses (Dr.)
            </th>
            <th className="border-r border-black py-1.5 px-2 text-right w-[15%]">
              Amount (₹)
            </th>
            <th className="border-r border-black py-1.5 px-2 text-left w-[35%]">
              Income / Revenue (Cr.)
            </th>
            <th className="py-1.5 px-2 text-right w-[15%]">
              Amount (₹)
            </th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: maxRows }).map((_, idx) => {
            const exp = expenseByCategory[idx];
            const inc = incomeByCategory[idx];
            return (
              <tr key={idx} className="border-b border-black/20">
                <td className="border-r border-black py-1.5 px-2">
                  {exp ? (
                    <>
                      <span className="font-semibold">{exp.category}</span>
                      <span className="text-[9.5px] text-zinc-600 ml-1">
                        ({exp.count})
                      </span>
                    </>
                  ) : (
                    '\u00A0'
                  )}
                </td>
                <td className="border-r border-black py-1.5 px-2 text-right font-mono-num">
                  {exp ? formatINR(exp.amount) : '\u00A0'}
                </td>
                <td className="border-r border-black py-1.5 px-2">
                  {inc ? (
                    <>
                      <span className="font-semibold">{inc.category}</span>
                      <span className="text-[9.5px] text-zinc-600 ml-1">
                        ({inc.count})
                      </span>
                    </>
                  ) : (
                    '\u00A0'
                  )}
                </td>
                <td className="py-1.5 px-2 text-right font-mono-num">
                  {inc ? formatINR(inc.amount) : '\u00A0'}
                </td>
              </tr>
            );
          })}

          {/* Subtotal row before balancing */}
          <tr className="border-t border-black font-semibold bg-zinc-50">
            <td className="border-r border-black py-1.5 px-2">
              Total Operating Expenses (Excl. GST)
            </td>
            <td className="border-r border-black py-1.5 px-2 text-right font-mono-num">
              {formatINR(totalExpenseTaxable)}
            </td>
            <td className="border-r border-black py-1.5 px-2">
              Total Operating Income (Excl. GST)
            </td>
            <td className="py-1.5 px-2 text-right font-mono-num">
              {formatINR(totalIncomeTaxable)}
            </td>
          </tr>

          {/* Balancing Profit / Loss Row */}
          <tr className="border-t-2 border-black font-extrabold text-[11.5px]">
            <td className="border-r border-black py-2 px-2">
              {isProfit ? `Net Profit (${profitMarginPct.toFixed(1)}% margin)` : '\u00A0'}
            </td>
            <td className="border-r border-black py-2 px-2 text-right font-mono-num">
              {isProfit ? formatINR(netProfit) : '\u00A0'}
            </td>
            <td className="border-r border-black py-2 px-2">
              {!isProfit ? `Net Loss (${profitMarginPct.toFixed(1)}% margin)` : '\u00A0'}
            </td>
            <td className="py-2 px-2 text-right font-mono-num">
              {!isProfit ? formatINR(Math.abs(netProfit)) : '\u00A0'}
            </td>
          </tr>

          {/* Grand Balanced Total */}
          <tr className="border-t border-black font-extrabold bg-zinc-100">
            <td className="border-r border-black py-1.5 px-2 uppercase">Total</td>
            <td className="border-r border-black py-1.5 px-2 text-right font-mono-num">
              {formatINR(Math.max(totalIncomeTaxable, totalExpenseTaxable))}
            </td>
            <td className="border-r border-black py-1.5 px-2 uppercase">Total</td>
            <td className="py-1.5 px-2 text-right font-mono-num">
              {formatINR(Math.max(totalIncomeTaxable, totalExpenseTaxable))}
            </td>
          </tr>
        </tbody>
      </table>

      {/* Result in Words */}
      <div className="border border-black py-1.5 px-2.5 text-[10.5px] font-bold uppercase mb-[-1px]">
        <span>{isProfit ? 'Net Profit in Words: ' : 'Net Loss in Words: '}</span>
        <span className="underline">{numberToIndianWords(Math.abs(netProfit))}</span>
      </div>

      {/* GST Summary Box */}
      <div className="border border-black p-2.5 mb-[-1px]">
        <div className="font-bold underline text-[11px] mb-1.5 uppercase">
          GST Tax Position Summary
        </div>
        <div className="grid grid-cols-3 gap-3 text-[10.5px]">
          <div className="border border-black/40 p-2">
            <div className="text-[9.5px] text-zinc-700 font-semibold uppercase">
              Output GST (Collected on Sales)
            </div>
            <div className="font-mono-num font-bold text-[12px] mt-0.5">
              ₹ {formatINR(totalIncomeGst)}
            </div>
          </div>
          <div className="border border-black/40 p-2">
            <div className="text-[9.5px] text-zinc-700 font-semibold uppercase">
              Input GST (Paid on Purchases)
            </div>
            <div className="font-mono-num font-bold text-[12px] mt-0.5">
              ₹ {formatINR(totalExpenseGst)}
            </div>
          </div>
          <div className="border border-black/40 p-2 bg-zinc-50">
            <div className="text-[9.5px] text-zinc-700 font-semibold uppercase">
              {netGst >= 0 ? 'Net GST Payable' : 'Input Tax Credit (ITC)'}
            </div>
            <div className="font-mono-num font-extrabold text-[12px] mt-0.5">
              ₹ {formatINR(Math.abs(netGst))}
            </div>
          </div>
        </div>
      </div>

      {/* Footer Note & Signatory */}
      <div className="grid grid-cols-2 border border-black min-h-[82px]">
        <div className="border-r border-black p-2.5 flex flex-col justify-between text-[9.5px]">
          <div>
            <div className="font-bold mb-0.5">Notes:</div>
            <div className="text-zinc-700 leading-snug">
              All Profit &amp; Loss figures above are computed on taxable values (excluding GST) for accurate accounting. GST amounts are summarized separately above.
            </div>
          </div>
          <div className="text-zinc-500 mt-2">
            Computer-generated statement from Spark 3 ERP.
          </div>
        </div>
        <div className="p-2.5 flex flex-col justify-between text-right">
          <div className="font-bold text-[11px]">
            {company.authorizedSignatoryText || `For ${company.name}`}
          </div>
          <div className="h-9 flex items-center justify-end">
            {company.signatureUrl ? (
              <img
                src={company.signatureUrl}
                alt="Authorized Signatory"
                className="max-h-9 object-contain"
              />
            ) : null}
          </div>
          <div className="font-bold text-[10.5px] border-t border-dotted border-black/40 pt-1">
            Authorized Signatory
          </div>
        </div>
      </div>
    </div>
  );
};
