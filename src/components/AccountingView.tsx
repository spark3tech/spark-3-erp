import React, { useMemo, useState } from 'react';
import {
  AccountingEntry,
  AccountingEntryType,
  CompanyProfile,
  DocumentData,
  Product,
} from '../types/erp';
import { formatINR } from '../utils/numberToWords';
import { exportAccountingLedgerToCSV, exportProfitAndLossToCSV } from '../utils/csvExport';
import { AccountingEntryModal } from './AccountingEntryModal';
import { AccountingPrintSheet } from './AccountingPrintSheet';
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Plus,
  Download,
  Printer,
  Search,
  Edit2,
  Trash2,
  FileDown,
  CheckCircle2,
  Scale,
  ArrowUpRight,
  ArrowDownRight,
  Calendar,
  Eye,
  LayoutDashboard,
  RefreshCw,
  Check,
  X,
  PieChart,
} from 'lucide-react';

type PeriodPreset = 'THIS_MONTH' | 'LAST_MONTH' | 'THIS_FY' | 'ALL_TIME' | 'CUSTOM';

interface AccountingViewProps {
  entries: AccountingEntry[];
  onSaveEntry: (entry: AccountingEntry) => void;
  onImportEntries: (newEntries: AccountingEntry[]) => void;
  onDeleteEntry: (id: string) => void;
  documents: DocumentData[];
  products: Product[];
  company: CompanyProfile;
}

function getMonthKey(dateStr: string): string {
  return dateStr ? dateStr.slice(0, 7) : 'Unknown';
}

function formatMonthLabel(monthKey: string): string {
  if (!monthKey || monthKey.length < 7) return monthKey;
  const [year, month] = monthKey.split('-').map(Number);
  const d = new Date(year, month - 1, 1);
  return d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
}

function getCurrentFYRange(today: Date): { from: string; to: string; label: string } {
  const year = today.getMonth() >= 3 ? today.getFullYear() : today.getFullYear() - 1;
  const nextShort = String(year + 1).slice(-2);
  return {
    from: `${year}-04-01`,
    to: `${year + 1}-03-31`,
    label: `FY ${year}-${nextShort}`,
  };
}

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const AccountingView: React.FC<AccountingViewProps> = ({
  entries,
  onSaveEntry,
  onImportEntries,
  onDeleteEntry,
  documents,
  products,
  company,
}) => {
  const [viewMode, setViewMode] = useState<'DASHBOARD' | 'PRINT_PREVIEW'>('DASHBOARD');
  const [period, setPeriod] = useState<PeriodPreset>('ALL_TIME');
  const [customFrom, setCustomFrom] = useState<string>(() => {
    const d = new Date();
    return toISODate(new Date(d.getFullYear(), d.getMonth(), 1));
  });
  const [customTo, setCustomTo] = useState<string>(() => toISODate(new Date()));

  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | AccountingEntryType>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalInitialType, setModalInitialType] = useState<AccountingEntryType>('INCOME');
  const [editingEntry, setEditingEntry] = useState<AccountingEntry | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  const showToast = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 3500);
  };

  // Compute active date range
  const { fromDate, toDate, periodLabel } = useMemo(() => {
    const today = new Date();
    if (period === 'THIS_MONTH') {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      const end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
      return {
        fromDate: toISODate(start),
        toDate: toISODate(end),
        periodLabel: start.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
      };
    }
    if (period === 'LAST_MONTH') {
      const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const end = new Date(today.getFullYear(), today.getMonth(), 0);
      return {
        fromDate: toISODate(start),
        toDate: toISODate(end),
        periodLabel: start.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
      };
    }
    if (period === 'THIS_FY') {
      const fy = getCurrentFYRange(today);
      return { fromDate: fy.from, toDate: fy.to, periodLabel: fy.label };
    }
    if (period === 'CUSTOM') {
      return {
        fromDate: customFrom || '0000-01-01',
        toDate: customTo || '9999-12-31',
        periodLabel: `${customFrom || 'Start'} to ${customTo || 'Today'}`,
      };
    }
    return {
      fromDate: '0000-01-01',
      toDate: '9999-12-31',
      periodLabel: 'All Time',
    };
  }, [period, customFrom, customTo]);

  // Filter entries by date period
  const periodEntries = useMemo(() => {
    return entries
      .filter((e) => e.date >= fromDate && e.date <= toDate)
      .sort((a, b) => (b.date !== a.date ? b.date.localeCompare(a.date) : b.createdAt.localeCompare(a.createdAt)));
  }, [entries, fromDate, toDate]);

  // Unique categories for filter dropdown
  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    periodEntries.forEach((e) => set.add(e.category));
    return Array.from(set).sort();
  }, [periodEntries]);

  // Apply search/type/category filters for ledger table
  const filteredLedgerEntries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return periodEntries.filter((e) => {
      if (typeFilter !== 'ALL' && e.type !== typeFilter) return false;
      if (categoryFilter !== 'ALL' && e.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        e.description.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        (e.partyName || '').toLowerCase().includes(q) ||
        (e.referenceNo || '').toLowerCase().includes(q)
      );
    });
  }, [periodEntries, typeFilter, categoryFilter, searchTerm]);

  // Profit & Loss Aggregates (computed on periodEntries using taxable amounts excl. GST)
  const pnl = useMemo(() => {
    let totalIncomeTaxable = 0;
    let totalIncomeGst = 0;
    let totalIncomeGross = 0;
    let totalExpenseTaxable = 0;
    let totalExpenseGst = 0;
    let totalExpenseGross = 0;

    const incCatMap = new Map<string, { amount: number; count: number }>();
    const expCatMap = new Map<string, { amount: number; count: number }>();
    const monthMap = new Map<string, { income: number; expense: number }>();

    periodEntries.forEach((e) => {
      const mKey = getMonthKey(e.date);
      const mObj = monthMap.get(mKey) || { income: 0, expense: 0 };

      if (e.type === 'INCOME') {
        totalIncomeTaxable += e.taxableAmount;
        totalIncomeGst += e.gstAmount;
        totalIncomeGross += e.totalAmount;
        mObj.income += e.taxableAmount;
        const curr = incCatMap.get(e.category) || { amount: 0, count: 0 };
        incCatMap.set(e.category, { amount: curr.amount + e.taxableAmount, count: curr.count + 1 });
      } else {
        totalExpenseTaxable += e.taxableAmount;
        totalExpenseGst += e.gstAmount;
        totalExpenseGross += e.totalAmount;
        mObj.expense += e.taxableAmount;
        const curr = expCatMap.get(e.category) || { amount: 0, count: 0 };
        expCatMap.set(e.category, { amount: curr.amount + e.taxableAmount, count: curr.count + 1 });
      }

      monthMap.set(mKey, mObj);
    });

    const netProfit = totalIncomeTaxable - totalExpenseTaxable;
    const profitMarginPct =
      totalIncomeTaxable > 0 ? (netProfit / totalIncomeTaxable) * 100 : 0;
    const netGst = totalIncomeGst - totalExpenseGst;
    const cashBalance = totalIncomeGross - totalExpenseGross;

    const incomeByCategory = Array.from(incCatMap.entries())
      .map(([category, d]) => ({ category, amount: d.amount, count: d.count }))
      .sort((a, b) => b.amount - a.amount);

    const expenseByCategory = Array.from(expCatMap.entries())
      .map(([category, d]) => ({ category, amount: d.amount, count: d.count }))
      .sort((a, b) => b.amount - a.amount);

    const monthlyTrend = Array.from(monthMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([key, d]) => ({
        key,
        label: formatMonthLabel(key),
        income: d.income,
        expense: d.expense,
        profit: d.income - d.expense,
      }));

    return {
      totalIncomeTaxable,
      totalIncomeGst,
      totalIncomeGross,
      totalExpenseTaxable,
      totalExpenseGst,
      totalExpenseGross,
      netProfit,
      profitMarginPct,
      netGst,
      cashBalance,
      incomeByCategory,
      expenseByCategory,
      monthlyTrend,
    };
  }, [periodEntries]);

  // Inventory valuation insight (potential gross margin from stock)
  const stockInsight = useMemo(() => {
    let costValue = 0;
    let retailValue = 0;
    products.forEach((p) => {
      costValue += p.stockLtrs * p.costPrice;
      retailValue += p.stockLtrs * p.sellingPrice;
    });
    const potentialProfit = retailValue - costValue;
    const marginPct = retailValue > 0 ? (potentialProfit / retailValue) * 100 : 0;
    return { costValue, retailValue, potentialProfit, marginPct };
  }, [products]);

  // Documents eligible to import into Accounting (POs -> Expense, Invoices/Proforma -> Income)
  const importableDocs = useMemo(() => {
    const existingDocIds = new Set(entries.map((e) => e.sourceDocId).filter(Boolean));
    return documents.filter(
      (doc) =>
        (doc.docType === 'TAX_INVOICE' ||
          doc.docType === 'PROFORMA_INVOICE' ||
          doc.docType === 'PURCHASE_ORDER') &&
        !existingDocIds.has(doc.id)
    );
  }, [documents, entries]);

  const handleImportBills = () => {
    if (importableDocs.length === 0) return;

    const newEntries: AccountingEntry[] = importableDocs.map((doc) => {
      const subtotal = doc.items.reduce((sum, it) => sum + it.quantity * it.rate, 0);
      const gstAmount = Math.round(subtotal * 0.18 * 100) / 100;
      const totalAmount = Math.round((subtotal + gstAmount + (doc.roundOff || 0)) * 100) / 100;
      const isPO = doc.docType === 'PURCHASE_ORDER';
      const label =
        doc.docType === 'PURCHASE_ORDER'
          ? 'Purchase Order'
          : doc.docType === 'PROFORMA_INVOICE'
          ? 'Proforma Invoice'
          : 'Tax Invoice';

      return {
        id: `acc-doc-${doc.id}`,
        date: doc.date,
        type: isPO ? 'EXPENSE' : 'INCOME',
        category: isPO ? 'Raw Material / Paint Purchase' : 'Product Sales',
        description: `${label} ${doc.docNumber} (${doc.items.length} item${doc.items.length === 1 ? '' : 's'})`,
        partyName: doc.partyName,
        paymentMode: (doc.paymentMode?.toUpperCase().includes('RTGS')
          ? 'RTGS'
          : doc.paymentMode?.toUpperCase().includes('UPI')
          ? 'UPI'
          : doc.paymentMode?.toUpperCase().includes('CASH')
          ? 'Cash'
          : 'Bank Transfer / NEFT') as AccountingEntry['paymentMode'],
        referenceNo: doc.docNumber,
        taxableAmount: Math.round(subtotal * 100) / 100,
        gstRate: 18,
        gstAmount,
        totalAmount,
        sourceDocId: doc.id,
        createdAt: new Date().toISOString(),
      };
    });

    onImportEntries(newEntries);
    showToast(`Imported ${newEntries.length} bill${newEntries.length === 1 ? '' : 's'} into your ledger.`);
  };

  const handleOpenAdd = (type: AccountingEntryType) => {
    setEditingEntry(null);
    setModalInitialType(type);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (entry: AccountingEntry) => {
    setEditingEntry(entry);
    setModalInitialType(entry.type);
    setIsModalOpen(true);
  };

  const handleSyncPnLToSheets = async () => {
    if (!company.googleAppsScriptUrl) return;
    setIsSyncing(true);
    try {
      await fetch(company.googleAppsScriptUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SYNC_PNL',
          periodLabel,
          summary: {
            incomeTaxable: pnl.totalIncomeTaxable,
            incomeGst: pnl.totalIncomeGst,
            expenseTaxable: pnl.totalExpenseTaxable,
            expenseGst: pnl.totalExpenseGst,
            netProfit: pnl.netProfit,
            profitMarginPct: pnl.profitMarginPct,
            netGst: pnl.netGst,
          },
          entries: periodEntries,
        }),
      });
      showToast('Accounting & P&L data sent to your connected Google Sheet.');
    } catch {
      showToast('Could not reach Google Sheets URL. Please check Settings.');
    } finally {
      setIsSyncing(false);
    }
  };

  const maxBarValue = Math.max(pnl.totalIncomeTaxable, pnl.totalExpenseTaxable, 1);
  const maxTrendValue = Math.max(
    ...pnl.monthlyTrend.flatMap((m) => [m.income, m.expense]),
    1
  );

  return (
    <div className="space-y-6">
      {/* HIDDEN PRINT-ONLY SHEET (Always prints cleanly when user clicks Print in Dashboard view) */}
      <div className="hidden print:block">
        <AccountingPrintSheet
          company={company}
          periodLabel={periodLabel}
          totalIncomeTaxable={pnl.totalIncomeTaxable}
          totalIncomeGst={pnl.totalIncomeGst}
          totalExpenseTaxable={pnl.totalExpenseTaxable}
          totalExpenseGst={pnl.totalExpenseGst}
          netProfit={pnl.netProfit}
          profitMarginPct={pnl.profitMarginPct}
          incomeByCategory={pnl.incomeByCategory}
          expenseByCategory={pnl.expenseByCategory}
          totalEntries={periodEntries.length}
        />
      </div>

      {/* 1. HEADER & ACTION CONTROLS */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-4 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <Scale className="w-6 h-6 text-amber-600" />
              <span>Easy Accounting &amp; Profit / Loss</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Track daily income, purchases, expenses, net profit margins, and GST payable in one place
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* View Switch */}
            <div className="bg-slate-100 p-1 rounded-lg flex items-center text-xs font-semibold">
              <button
                type="button"
                onClick={() => setViewMode('DASHBOARD')}
                className={`px-2.5 py-1.5 rounded-md flex items-center gap-1 transition-colors ${
                  viewMode === 'DASHBOARD'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                <span>Dashboard</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('PRINT_PREVIEW')}
                className={`px-2.5 py-1.5 rounded-md flex items-center gap-1 transition-colors ${
                  viewMode === 'PRINT_PREVIEW'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>A4 P&amp;L Preview</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleOpenAdd('INCOME')}
              className="px-3.5 py-2 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add Income</span>
            </button>

            <button
              type="button"
              onClick={() => handleOpenAdd('EXPENSE')}
              className="px-3.5 py-2 text-xs font-bold rounded-lg bg-rose-600 hover:bg-rose-700 text-white shadow-xs flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add Expense</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 text-xs font-bold rounded-lg bg-slate-900 hover:bg-black text-white flex items-center gap-1.5 transition-colors"
            >
              <Printer className="w-3.5 h-3.5 text-amber-400" />
              <span>Print P&amp;L</span>
            </button>
          </div>
        </div>

        {/* Period Selector Row */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1 mr-1">
              <Calendar className="w-3.5 h-3.5" /> Period:
            </span>
            {(
              [
                ['THIS_MONTH', 'This Month'],
                ['LAST_MONTH', 'Last Month'],
                ['THIS_FY', 'Current FY (Apr–Mar)'],
                ['ALL_TIME', 'All Time'],
                ['CUSTOM', 'Custom Range'],
              ] as [PeriodPreset, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setPeriod(key)}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors ${
                  period === key
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}

            {period === 'CUSTOM' && (
              <div className="flex items-center gap-1.5 ml-1">
                <input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="px-2 py-1 text-xs border border-slate-300 rounded-md"
                />
                <span className="text-xs text-slate-400">to</span>
                <input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="px-2 py-1 text-xs border border-slate-300 rounded-md"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {company.googleAppsScriptUrl && (
              <button
                type="button"
                onClick={handleSyncPnLToSheets}
                disabled={isSyncing}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-emerald-600 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? 'Syncing...' : 'Sync P&L'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                exportProfitAndLossToCSV({
                  periodLabel,
                  totalIncomeTaxable: pnl.totalIncomeTaxable,
                  totalIncomeGst: pnl.totalIncomeGst,
                  totalExpenseTaxable: pnl.totalExpenseTaxable,
                  totalExpenseGst: pnl.totalExpenseGst,
                  netProfit: pnl.netProfit,
                  incomeByCategory: pnl.incomeByCategory,
                  expenseByCategory: pnl.expenseByCategory,
                })
              }
              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>Export P&amp;L CSV</span>
            </button>
            <button
              type="button"
              onClick={() => exportAccountingLedgerToCSV(filteredLedgerEntries, periodLabel)}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 flex items-center gap-1.5"
            >
              <FileDown className="w-3.5 h-3.5 text-slate-500" />
              <span>Export Ledger CSV</span>
            </button>
          </div>
        </div>

        {statusMsg && (
          <div className="p-2.5 text-xs rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-semibold">{statusMsg}</span>
          </div>
        )}
      </div>

      {/* 2. ONE-CLICK IMPORT FROM SAVED BILLS BANNER */}
      {importableDocs.length > 0 && viewMode === 'DASHBOARD' && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
          <div className="text-xs text-amber-950">
            <div className="font-bold">
              {importableDocs.length} saved bill{importableDocs.length === 1 ? '' : 's'} ready to import into your ledger
            </div>
            <div className="text-amber-800 mt-0.5">
              Tax &amp; Proforma Invoices are recorded as Income, and Purchase Orders as Expenses (excl. GST for P&amp;L).
            </div>
          </div>
          <button
            type="button"
            onClick={handleImportBills}
            className="px-4 py-2 text-xs font-bold rounded-lg bg-amber-600 hover:bg-amber-700 text-white shadow-xs shrink-0 flex items-center gap-1.5 transition-colors"
          >
            <FileDown className="w-4 h-4" />
            <span>Import {importableDocs.length} Bill{importableDocs.length === 1 ? '' : 's'} Now</span>
          </button>
        </div>
      )}

      {/* 3. PRINT PREVIEW VIEW */}
      {viewMode === 'PRINT_PREVIEW' ? (
        <div className="w-full overflow-x-auto bg-slate-300/40 p-4 sm:p-6 rounded-xl flex justify-center border border-slate-200 no-print">
          <AccountingPrintSheet
            company={company}
            periodLabel={periodLabel}
            totalIncomeTaxable={pnl.totalIncomeTaxable}
            totalIncomeGst={pnl.totalIncomeGst}
            totalExpenseTaxable={pnl.totalExpenseTaxable}
            totalExpenseGst={pnl.totalExpenseGst}
            netProfit={pnl.netProfit}
            profitMarginPct={pnl.profitMarginPct}
            incomeByCategory={pnl.incomeByCategory}
            expenseByCategory={pnl.expenseByCategory}
            totalEntries={periodEntries.length}
          />
        </div>
      ) : (
        <div className="space-y-6 no-print">
          {/* 4. KPI SUMMARY CARDS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {/* Total Income */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Total Income (Excl. GST)
                </span>
                <span className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <TrendingUp className="w-4 h-4" />
                </span>
              </div>
              <div className="text-2xl font-extrabold font-mono-num text-emerald-700 mt-2">
                ₹ {formatINR(pnl.totalIncomeTaxable)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 flex justify-between">
                <span>+ GST: ₹ {formatINR(pnl.totalIncomeGst)}</span>
                <span className="font-semibold text-slate-700">
                  {periodEntries.filter((e) => e.type === 'INCOME').length} entries
                </span>
              </div>
            </div>

            {/* Total Expenses */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Total Expenses (Excl. GST)
                </span>
                <span className="w-7 h-7 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
                  <TrendingDown className="w-4 h-4" />
                </span>
              </div>
              <div className="text-2xl font-extrabold font-mono-num text-rose-700 mt-2">
                ₹ {formatINR(pnl.totalExpenseTaxable)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 flex justify-between">
                <span>+ GST: ₹ {formatINR(pnl.totalExpenseGst)}</span>
                <span className="font-semibold text-slate-700">
                  {periodEntries.filter((e) => e.type === 'EXPENSE').length} entries
                </span>
              </div>
            </div>

            {/* Net Profit / Loss */}
            <div
              className={`rounded-xl border p-4 shadow-xs ${
                pnl.netProfit >= 0
                  ? 'bg-emerald-950 text-white border-emerald-900'
                  : 'bg-rose-950 text-white border-rose-900'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-white/75">
                  {pnl.netProfit >= 0 ? 'Net Profit' : 'Net Loss'} ({periodLabel})
                </span>
                <span
                  className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                    pnl.netProfit >= 0
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-rose-500/20 text-rose-300'
                  }`}
                >
                  {pnl.netProfit >= 0 ? (
                    <ArrowUpRight className="w-4 h-4" />
                  ) : (
                    <ArrowDownRight className="w-4 h-4" />
                  )}
                </span>
              </div>
              <div className="text-2xl font-extrabold font-mono-num mt-2">
                {pnl.netProfit >= 0 ? '₹ ' : '- ₹ '}
                {formatINR(Math.abs(pnl.netProfit))}
              </div>
              <div className="text-[11px] text-white/80 mt-1 flex justify-between">
                <span>
                  Margin:{' '}
                  <strong className="font-mono-num">
                    {pnl.profitMarginPct.toFixed(1)}%
                  </strong>
                </span>
                <span>Cash Net: ₹ {formatINR(pnl.cashBalance)}</span>
              </div>
            </div>

            {/* GST Position */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {pnl.netGst >= 0 ? 'Est. GST Payable' : 'Input Tax Credit (ITC)'}
                </span>
                <span className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                  <Wallet className="w-4 h-4" />
                </span>
              </div>
              <div className="text-2xl font-extrabold font-mono-num text-slate-900 mt-2">
                ₹ {formatINR(Math.abs(pnl.netGst))}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Output ₹{formatINR(pnl.totalIncomeGst)} − Input ₹{formatINR(pnl.totalExpenseGst)}
              </div>
            </div>
          </div>

          {/* 5. PROFIT & LOSS BREAKDOWN & VISUAL CHARTS */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Income vs Expense & Monthly Trend */}
            <div className="lg:col-span-5 space-y-5">
              {/* Income vs Expense Visual Bar */}
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <PieChart className="w-4 h-4 text-amber-600" />
                  <span>Income vs. Expenses Snapshot</span>
                </h3>

                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between text-xs font-semibold mb-1">
                      <span className="text-emerald-700">Income</span>
                      <span className="font-mono-num text-slate-900">
                        ₹ {formatINR(pnl.totalIncomeTaxable)}
                      </span>
                    </div>
                    <div className="h-3 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.min(
                            100,
                            (pnl.totalIncomeTaxable / maxBarValue) * 100
                          )}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs font-semibold mb-1">
                      <span className="text-rose-700">Expenses</span>
                      <span className="font-mono-num text-slate-900">
                        ₹ {formatINR(pnl.totalExpenseTaxable)}
                      </span>
                    </div>
                    <div className="h-3 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-rose-500 rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.min(
                            100,
                            (pnl.totalExpenseTaxable / maxBarValue) * 100
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Stock Gross Margin Helper */}
                <div className="pt-3 border-t border-slate-100 text-xs flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-700">
                      Current Stock Margin Potential
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Retail ₹{formatINR(stockInsight.retailValue)} vs Cost ₹{formatINR(stockInsight.costValue)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono-num font-bold text-emerald-700">
                      + ₹ {formatINR(stockInsight.potentialProfit)}
                    </div>
                    <div className="text-[10px] text-slate-500 font-semibold">
                      {stockInsight.marginPct.toFixed(1)}% avg margin
                    </div>
                  </div>
                </div>
              </div>

              {/* Monthly Trend */}
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
                <h3 className="text-sm font-bold text-slate-900">
                  Monthly Profit &amp; Loss Trend
                </h3>
                {pnl.monthlyTrend.length === 0 ? (
                  <p className="text-xs text-slate-400 py-6 text-center">
                    Add income or expense entries to view monthly trends.
                  </p>
                ) : (
                  <div className="flex items-end gap-3 h-40 pt-4">
                    {pnl.monthlyTrend.map((m) => (
                      <div
                        key={m.key}
                        className="flex-1 flex flex-col items-center gap-1 h-full justify-end"
                      >
                        <div className="w-full flex items-end justify-center gap-1 h-28">
                          <div
                            title={`Income: ₹${formatINR(m.income)}`}
                            className="w-3.5 sm:w-4 bg-emerald-500 rounded-t transition-all duration-300"
                            style={{
                              height: `${Math.max(4, (m.income / maxTrendValue) * 100)}%`,
                            }}
                          />
                          <div
                            title={`Expense: ₹${formatINR(m.expense)}`}
                            className="w-3.5 sm:w-4 bg-rose-400 rounded-t transition-all duration-300"
                            style={{
                              height: `${Math.max(4, (m.expense / maxTrendValue) * 100)}%`,
                            }}
                          />
                        </div>
                        <span className="text-[10px] font-semibold text-slate-600">
                          {m.label}
                        </span>
                        <span
                          className={`text-[9px] font-mono-num font-bold ${
                            m.profit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {m.profit >= 0 ? '+' : '-'}₹{Math.round(Math.abs(m.profit) / 1000)}k
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex items-center justify-center gap-4 text-[10px] text-slate-500 pt-1">
                  <span className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" /> Income
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-rose-400 inline-block" /> Expenses
                  </span>
                </div>
              </div>
            </div>

            {/* Right: Category-wise Profit & Loss Account */}
            <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-bold text-slate-900">
                  Profit &amp; Loss Breakdown ({periodLabel})
                </h3>
                <span className="text-[11px] font-semibold text-slate-500">
                  Taxable Values (Excl. GST)
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Income Side */}
                <div className="space-y-2.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-700 flex justify-between pb-1 border-b border-emerald-100">
                    <span>Income Categories</span>
                    <span className="font-mono-num">₹ {formatINR(pnl.totalIncomeTaxable)}</span>
                  </div>
                  {pnl.incomeByCategory.length === 0 ? (
                    <div className="text-xs text-slate-400 py-4 text-center">
                      No income recorded in this period.
                    </div>
                  ) : (
                    pnl.incomeByCategory.map((item) => {
                      const pct =
                        pnl.totalIncomeTaxable > 0
                          ? (item.amount / pnl.totalIncomeTaxable) * 100
                          : 0;
                      return (
                        <div key={item.category} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="text-slate-700 font-medium truncate pr-2">
                              {item.category}{' '}
                              <span className="text-slate-400 text-[10px]">({item.count})</span>
                            </span>
                            <span className="font-mono-num font-bold text-slate-900 shrink-0">
                              ₹ {formatINR(item.amount)}
                            </span>
                          </div>
                          <div className="h-1.5 bg-emerald-50 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 rounded-full"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Expense Side */}
                <div className="space-y-2.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-rose-700 flex justify-between pb-1 border-b border-rose-100">
                    <span>Expense Categories</span>
                    <span className="font-mono-num">₹ {formatINR(pnl.totalExpenseTaxable)}</span>
                  </div>
                  {pnl.expenseByCategory.length === 0 ? (
                    <div className="text-xs text-slate-400 py-4 text-center">
                      No expenses recorded in this period.
                    </div>
                  ) : (
                    pnl.expenseByCategory.map((item) => {
                      const pct =
                        pnl.totalExpenseTaxable > 0
                          ? (item.amount / pnl.totalExpenseTaxable) * 100
                          : 0;
                      return (
                        <div key={item.category} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="text-slate-700 font-medium truncate pr-2">
                              {item.category}{' '}
                              <span className="text-slate-400 text-[10px]">({item.count})</span>
                            </span>
                            <span className="font-mono-num font-bold text-slate-900 shrink-0">
                              ₹ {formatINR(item.amount)}
                            </span>
                          </div>
                          <div className="h-1.5 bg-rose-50 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-rose-500 rounded-full"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Net Result Bar */}
              <div
                className={`mt-4 p-3.5 rounded-lg border flex items-center justify-between ${
                  pnl.netProfit >= 0
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : 'bg-rose-50 border-rose-200 text-rose-950'
                }`}
              >
                <span className="text-xs font-extrabold uppercase tracking-wide">
                  {pnl.netProfit >= 0 ? 'Net Profit' : 'Net Loss'} (Income − Expenses)
                </span>
                <span className="text-base font-extrabold font-mono-num">
                  {pnl.netProfit >= 0 ? '₹ ' : '- ₹ '}
                  {formatINR(Math.abs(pnl.netProfit))}
                </span>
              </div>
            </div>
          </div>

          {/* 6. TRANSACTIONS LEDGER TABLE */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Cashbook &amp; Accounting Ledger ({filteredLedgerEntries.length})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Search, filter, edit, or delete income and expense records
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search description, party, ref..."
                    className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 w-52"
                  />
                </div>

                <div className="flex bg-slate-100 p-0.5 rounded-lg text-xs font-semibold">
                  {(['ALL', 'INCOME', 'EXPENSE'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTypeFilter(t)}
                      className={`px-2.5 py-1 rounded-md transition-colors ${
                        typeFilter === t
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {t === 'ALL' ? 'All' : t === 'INCOME' ? 'Income' : 'Expense'}
                    </button>
                  ))}
                </div>

                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  <option value="ALL">All Categories</option>
                  {availableCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-[11px] font-semibold uppercase tracking-wider">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-3">Type</th>
                    <th className="py-3 px-3">Description &amp; Party</th>
                    <th className="py-3 px-3">Category</th>
                    <th className="py-3 px-3">Mode</th>
                    <th className="py-3 px-3 text-right">Base (₹)</th>
                    <th className="py-3 px-3 text-right">GST (₹)</th>
                    <th className="py-3 px-4 text-right">Total (₹)</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredLedgerEntries.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-slate-400">
                        <Scale className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                        <div className="font-semibold text-slate-600">
                          No accounting entries yet
                        </div>
                        <div className="text-[11px] mt-1">
                          Click <strong>Add Income</strong>, <strong>Add Expense</strong>, or import your saved invoices &amp; purchase orders above.
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredLedgerEntries.map((entry) => {
                      const isInc = entry.type === 'INCOME';
                      const isConfirming = confirmDeleteId === entry.id;
                      return (
                        <tr
                          key={entry.id}
                          className="hover:bg-slate-50/80 transition-colors"
                        >
                          <td className="py-3 px-4 font-mono-num text-slate-600 whitespace-nowrap">
                            {entry.date}
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded uppercase ${
                                isInc
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {isInc ? 'Income' : 'Expense'}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-semibold text-slate-900">
                              {entry.description}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {entry.partyName || '—'}
                              {entry.referenceNo ? ` • Ref: ${entry.referenceNo}` : ''}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                            {entry.category}
                          </td>
                          <td className="py-3 px-3 text-slate-600 whitespace-nowrap">
                            {entry.paymentMode}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-num text-slate-700 whitespace-nowrap">
                            ₹ {formatINR(entry.taxableAmount)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-num text-slate-500 whitespace-nowrap">
                            {entry.gstAmount > 0 ? `₹ ${formatINR(entry.gstAmount)}` : '—'}
                          </td>
                          <td
                            className={`py-3 px-4 text-right font-mono-num font-bold whitespace-nowrap ${
                              isInc ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {isInc ? '+' : '-'} ₹ {formatINR(entry.totalAmount)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            {isConfirming ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteEntry(entry.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  title="Confirm delete"
                                  className="p-1 text-white bg-rose-600 hover:bg-rose-700 rounded transition-colors"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  title="Cancel"
                                  className="p-1 text-slate-600 bg-slate-200 hover:bg-slate-300 rounded transition-colors"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEdit(entry)}
                                  title="Edit entry"
                                  className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(entry.id)}
                                  title="Delete entry"
                                  className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Entry Modal */}
      <AccountingEntryModal
        isOpen={isModalOpen}
        initialType={modalInitialType}
        editingEntry={editingEntry}
        onClose={() => setIsModalOpen(false)}
        onSave={(entry) => {
          onSaveEntry(entry);
          showToast(
            editingEntry
              ? 'Entry updated successfully.'
              : `${entry.type === 'INCOME' ? 'Income' : 'Expense'} entry added.`
          );
        }}
      />
    </div>
  );
};
