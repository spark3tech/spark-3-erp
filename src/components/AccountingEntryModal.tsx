import React, { useState, useEffect } from 'react';
import {
  AccountingEntry,
  AccountingEntryType,
  AccountingPaymentMode,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PAYMENT_MODES,
} from '../types/erp';
import { formatINR } from '../utils/numberToWords';
import { X, Save, TrendingUp, TrendingDown, AlertCircle } from 'lucide-react';

interface AccountingEntryModalProps {
  isOpen: boolean;
  initialType?: AccountingEntryType;
  editingEntry?: AccountingEntry | null;
  onClose: () => void;
  onSave: (entry: AccountingEntry) => void;
}

const GST_OPTIONS = [0, 5, 12, 18, 28];

export const AccountingEntryModal: React.FC<AccountingEntryModalProps> = ({
  isOpen,
  initialType = 'EXPENSE',
  editingEntry,
  onClose,
  onSave,
}) => {
  const [type, setType] = useState<AccountingEntryType>(initialType);
  const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [partyName, setPartyName] = useState('');
  const [referenceNo, setReferenceNo] = useState('');
  const [paymentMode, setPaymentMode] = useState<AccountingPaymentMode>('Bank Transfer / NEFT');
  const [amountInput, setAmountInput] = useState<string>('');
  const [gstRate, setGstRate] = useState<number>(18);
  const [amountIncludesGst, setAmountIncludesGst] = useState<boolean>(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (editingEntry) {
      setType(editingEntry.type);
      setDate(editingEntry.date);
      setCategory(editingEntry.category);
      setDescription(editingEntry.description);
      setPartyName(editingEntry.partyName || '');
      setReferenceNo(editingEntry.referenceNo || '');
      setPaymentMode(editingEntry.paymentMode);
      setGstRate(editingEntry.gstRate);
      setAmountIncludesGst(false);
      setAmountInput(String(editingEntry.taxableAmount));
    } else {
      setType(initialType);
      setDate(new Date().toISOString().split('T')[0]);
      setCategory(initialType === 'INCOME' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]);
      setDescription('');
      setPartyName('');
      setReferenceNo('');
      setPaymentMode('Bank Transfer / NEFT');
      setGstRate(initialType === 'INCOME' ? 18 : 0);
      setAmountIncludesGst(false);
      setAmountInput('');
    }
    setError('');
  }, [isOpen, editingEntry, initialType]);

  if (!isOpen) return null;

  const categories = type === 'INCOME' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const handleSwitchType = (nextType: AccountingEntryType) => {
    setType(nextType);
    const nextCats = nextType === 'INCOME' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    if (!(nextCats as readonly string[]).includes(category)) {
      setCategory(nextCats[0]);
    }
  };

  // Compute live taxable / GST / total amounts
  const rawNum = Math.max(0, parseFloat(amountInput) || 0);
  let taxableAmount = rawNum;
  let gstAmount = 0;
  let totalAmount = rawNum;

  if (gstRate > 0) {
    if (amountIncludesGst) {
      taxableAmount = rawNum / (1 + gstRate / 100);
      gstAmount = rawNum - taxableAmount;
      totalAmount = rawNum;
    } else {
      taxableAmount = rawNum;
      gstAmount = rawNum * (gstRate / 100);
      totalAmount = rawNum + gstAmount;
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) {
      setError('Please enter a short description for this entry.');
      return;
    }
    if (rawNum <= 0) {
      setError('Amount must be greater than zero.');
      return;
    }

    const entry: AccountingEntry = {
      id: editingEntry ? editingEntry.id : `acc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date,
      type,
      category,
      description: description.trim(),
      partyName: partyName.trim() || undefined,
      referenceNo: referenceNo.trim() || undefined,
      paymentMode,
      taxableAmount: Math.round(taxableAmount * 100) / 100,
      gstRate,
      gstAmount: Math.round(gstAmount * 100) / 100,
      totalAmount: Math.round(totalAmount * 100) / 100,
      sourceDocId: editingEntry?.sourceDocId,
      createdAt: editingEntry?.createdAt || new Date().toISOString(),
    };

    onSave(entry);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs no-print">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200">
        {/* Header */}
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold">
              {editingEntry ? 'Edit Accounting Entry' : 'Record Income or Expense'}
            </h3>
            <p className="text-xs text-slate-300">
              Updates your Profit &amp; Loss and GST position automatically
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Income / Expense Toggle */}
          <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => handleSwitchType('INCOME')}
              className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                type === 'INCOME'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <TrendingUp className="w-4 h-4" />
              <span>Income (+ Money In)</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchType('EXPENSE')}
              className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                type === 'EXPENSE'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <TrendingDown className="w-4 h-4" />
              <span>Expense (- Money Out)</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Date <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Description <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                type === 'INCOME'
                  ? 'e.g. Payment received for 2K Epoxy supply'
                  : 'e.g. Freight charges to Pithampur plant / Drum purchase'
              }
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          {/* Amount & GST Box */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Amount (₹) <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-2.5 top-2 text-xs font-bold text-slate-400">
                    ₹
                  </span>
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    placeholder="0.00"
                    className="w-full pl-6 pr-3 py-2 text-sm font-mono-num font-bold bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  GST Rate (%)
                </label>
                <select
                  value={gstRate}
                  onChange={(e) => setGstRate(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  {GST_OPTIONS.map((rate) => (
                    <option key={rate} value={rate}>
                      {rate === 0 ? 'No GST (0%)' : `GST ${rate}%`}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {gstRate > 0 && (
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={amountIncludesGst}
                  onChange={(e) => setAmountIncludesGst(e.target.checked)}
                  className="rounded text-amber-600 focus:ring-amber-500"
                />
                <span>Amount entered already includes {gstRate}% GST</span>
              </label>
            )}

            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 text-xs">
              <div>
                <div className="text-[10px] text-slate-500 uppercase font-semibold">
                  Base (P&amp;L)
                </div>
                <div className="font-mono-num font-bold text-slate-900">
                  ₹ {formatINR(taxableAmount)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 uppercase font-semibold">
                  GST ({gstRate}%)
                </div>
                <div className="font-mono-num font-bold text-slate-700">
                  ₹ {formatINR(gstAmount)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-slate-500 uppercase font-semibold">
                  Total Paid/Recd
                </div>
                <div
                  className={`font-mono-num font-extrabold ${
                    type === 'INCOME' ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  ₹ {formatINR(totalAmount)}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Party / Vendor Name
              </label>
              <input
                type="text"
                value={partyName}
                onChange={(e) => setPartyName(e.target.value)}
                placeholder="e.g. Optimistic Building Solution"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Payment Mode
              </label>
              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as AccountingPaymentMode)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                {PAYMENT_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Bill / Reference # (Optional)
            </label>
            <input
              type="text"
              value={referenceNo}
              onChange={(e) => setReferenceNo(e.target.value)}
              placeholder="e.g. SE/26-27/INV/04 or UTR number"
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className={`px-5 py-2 text-xs font-bold text-white rounded-lg shadow-xs flex items-center gap-1.5 transition-colors ${
                type === 'INCOME'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              <Save className="w-4 h-4" />
              <span>
                {editingEntry
                  ? 'Update Entry'
                  : type === 'INCOME'
                  ? 'Save Income'
                  : 'Save Expense'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
