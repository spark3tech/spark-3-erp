import React, { useState, useEffect } from 'react';
import { PackagingSize, Product } from '../types/erp';
import { X, Plus, Save, AlertCircle, Check } from 'lucide-react';

interface AddProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (product: Product, syncToGoogleSheet: boolean) => Promise<void> | void;
  editingProduct?: Product | null;
  googleAppsScriptUrl?: string;
}

const PACKAGING_OPTIONS: PackagingSize[] = ['5L', '10L', '16L', '20L', '200L', 'Bulk'];

export const AddProductModal: React.FC<AddProductModalProps> = ({
  isOpen,
  onClose,
  onSave,
  editingProduct,
  googleAppsScriptUrl,
}) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<Product['category']>('Silicates & Primers');
  const [hsn, setHsn] = useState('3209190');
  const [costPrice, setCostPrice] = useState<number | ''>(200);
  const [sellingPrice, setSellingPrice] = useState<number | ''>(260);
  const [stockLtrs, setStockLtrs] = useState<number | ''>(500);
  const [minStockAlert, setMinStockAlert] = useState<number | ''>(100);
  const [packagingSizes, setPackagingSizes] = useState<string[]>(['10L', '20L']);
  const [syncToSheet, setSyncToSheet] = useState(Boolean(googleAppsScriptUrl));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (editingProduct) {
      setName(editingProduct.name);
      setCategory(editingProduct.category);
      setHsn(editingProduct.hsn || '3209190');
      setCostPrice(editingProduct.costPrice);
      setSellingPrice(editingProduct.sellingPrice);
      setStockLtrs(editingProduct.stockLtrs);
      setMinStockAlert(editingProduct.minStockAlert || 50);
      setPackagingSizes(editingProduct.packagingSizes || ['10L', '20L']);
    } else {
      setName('');
      setCategory('Silicates & Primers');
      setHsn('3209190');
      setCostPrice(200);
      setSellingPrice(260);
      setStockLtrs(500);
      setMinStockAlert(100);
      setPackagingSizes(['10L', '20L']);
    }
    setError('');
  }, [editingProduct, isOpen]);

  if (!isOpen) return null;

  const handleTogglePackaging = (size: string) => {
    if (packagingSizes.includes(size)) {
      setPackagingSizes(packagingSizes.filter((s) => s !== size));
    } else {
      setPackagingSizes([...packagingSizes, size]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Product Name is required.');
      return;
    }

    const numCost = Number(costPrice) || 0;
    const numSelling = Number(sellingPrice) || 0;
    const numStock = Number(stockLtrs) || 0;
    const numMin = Number(minStockAlert) || 50;

    const productPayload: Product = {
      id: editingProduct ? editingProduct.id : `prod-${Date.now()}`,
      name: name.trim(),
      category,
      hsn: hsn.trim() || '3209190',
      costPrice: numCost,
      sellingPrice: numSelling,
      packagingSizes: packagingSizes.length > 0 ? packagingSizes : ['20L'],
      stockLtrs: numStock,
      minStockAlert: numMin,
      lastUpdated: new Date().toISOString(),
    };

    setSaving(true);
    try {
      await onSave(productPayload, syncToSheet && Boolean(googleAppsScriptUrl));
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save product');
    } finally {
      setSaving(false);
    }
  };

  const margin =
    Number(costPrice) > 0 && Number(sellingPrice) > 0
      ? (((Number(sellingPrice) - Number(costPrice)) / Number(costPrice)) * 100).toFixed(1)
      : '0';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs no-print">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-xl overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold">
              {editingProduct ? 'Edit Stock Product' : 'Add New Industrial Product'}
            </h3>
            <p className="text-xs text-slate-300">
              Update inventory specifications for paints, silicates, and thinners
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Product Name */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Product Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Zinc silicate (80% zinc), 2K Epoxy ZP MIO, PU Thinner"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Category */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as any)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                <option value="Silicates & Primers">Silicates & Primers</option>
                <option value="Finishes & Paints">Finishes & Paints</option>
                <option value="Thinners">Thinners</option>
                <option value="Specialty Coatings">Specialty Coatings</option>
              </select>
            </div>

            {/* HSN Code */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                HSN / SAC Code
              </label>
              <input
                type="text"
                value={hsn}
                onChange={(e) => setHsn(e.target.value)}
                placeholder="3209190"
                className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          </div>

          {/* Rates & Margin */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  My Rate / Cost (₹/Ltr)
                </label>
                <div className="relative">
                  <span className="absolute left-2.5 top-2 text-xs text-slate-400 font-bold">₹</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={costPrice}
                    onChange={(e) => setCostPrice(e.target.value === '' ? '' : parseFloat(e.target.value))}
                    className="w-full pl-6 pr-2 py-1.5 text-sm font-mono-num font-semibold border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Selling Rate (₹/Ltr)
                </label>
                <div className="relative">
                  <span className="absolute left-2.5 top-2 text-xs text-slate-400 font-bold">₹</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={sellingPrice}
                    onChange={(e) => setSellingPrice(e.target.value === '' ? '' : parseFloat(e.target.value))}
                    className="w-full pl-6 pr-2 py-1.5 text-sm font-mono-num font-bold text-slate-900 border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Gross Profit Margin
                </label>
                <div className="h-[34px] flex items-center px-3 bg-amber-50 border border-amber-200 rounded-lg">
                  <span className="text-xs font-bold text-amber-900 font-mono-num">
                    +{margin}%
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Stock Quantities */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Total Quantity in Stock (Ltrs)
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={stockLtrs}
                onChange={(e) => setStockLtrs(e.target.value === '' ? '' : parseFloat(e.target.value))}
                placeholder="e.g. 500"
                className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Low Stock Alert Threshold (Ltrs)
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={minStockAlert}
                onChange={(e) => setMinStockAlert(e.target.value === '' ? '' : parseFloat(e.target.value))}
                placeholder="e.g. 100"
                className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          </div>

          {/* Packaging Drum Sizes */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Available Packaging Sizes (Select drum / container sizes)
            </label>
            <div className="flex flex-wrap gap-2">
              {PACKAGING_OPTIONS.map((size) => {
                const isSelected = packagingSizes.includes(size);
                return (
                  <button
                    key={size}
                    type="button"
                    onClick={() => handleTogglePackaging(size)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-all flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                        : 'bg-white text-slate-600 border-slate-300 hover:border-slate-400'
                    }`}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5" />}
                    <span>{size} Drum</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Google Sheets Sync Checkbox */}
          {googleAppsScriptUrl && (
            <div className="pt-2 border-t border-slate-100">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncToSheet}
                  onChange={(e) => setSyncToSheet(e.target.checked)}
                  className="rounded text-amber-600 focus:ring-amber-500"
                />
                <span className="text-xs text-slate-700 font-medium">
                  Sync immediately to connected Google Sheet via Google Apps Script
                </span>
              </label>
            </div>
          )}

          {/* Footer buttons */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-black rounded-lg shadow-sm flex items-center gap-1.5 disabled:opacity-50 transition-colors"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : editingProduct ? 'Update Product' : 'Add to Stock'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
