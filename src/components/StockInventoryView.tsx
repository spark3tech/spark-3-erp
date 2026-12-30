import React, { useState, useMemo, useRef } from 'react';
import { Product } from '../types/erp';
import { formatINR } from '../utils/numberToWords';
import { exportStockInventoryToCSV, parseStockCSV } from '../utils/csvExport';
import {
  Plus,
  Search,
  Download,
  Upload,
  Edit2,
  Trash2,
  AlertTriangle,
  Package,
  Layers,
  TrendingUp,
  FileSpreadsheet,
  CheckCircle2,
  RefreshCw,
  PlusCircle,
  MinusCircle,
  FilePlus2,
} from 'lucide-react';

interface StockInventoryViewProps {
  products: Product[];
  onAddProduct: () => void;
  onEditProduct: (product: Product) => void;
  onDeleteProduct: (productId: string) => void;
  onQuickAdjustStock: (productId: string, deltaLtrs: number) => void;
  onAddToQuotation: (product: Product) => void;
  onImportProducts: (newProducts: Partial<Product>[]) => void;
  googleAppsScriptUrl?: string;
  onSyncAllToGoogleSheets?: () => Promise<void>;
}

export const StockInventoryView: React.FC<StockInventoryViewProps> = ({
  products,
  onAddProduct,
  onEditProduct,
  onDeleteProduct,
  onQuickAdjustStock,
  onAddToQuotation,
  onImportProducts,
  googleAppsScriptUrl,
  onSyncAllToGoogleSheets,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Categories list
  const categories = useMemo(() => {
    const set = new Set(products.map((p) => p.category));
    return ['ALL', ...Array.from(set)];
  }, [products]);

  // Filtered products
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchesSearch =
        p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.hsn.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.category.toLowerCase().includes(searchTerm.toLowerCase());

      const matchesCategory =
        selectedCategory === 'ALL' || p.category === selectedCategory;

      const matchesLowStock = !onlyLowStock || p.stockLtrs <= p.minStockAlert;

      return matchesSearch && matchesCategory && matchesLowStock;
    });
  }, [products, searchTerm, selectedCategory, onlyLowStock]);

  // Summary Metrics
  const metrics = useMemo(() => {
    let totalLtrs = 0;
    let totalCostVal = 0;
    let totalRetailVal = 0;
    let lowStockCount = 0;

    products.forEach((p) => {
      totalLtrs += p.stockLtrs;
      totalCostVal += p.stockLtrs * p.costPrice;
      totalRetailVal += p.stockLtrs * p.sellingPrice;
      if (p.stockLtrs <= p.minStockAlert) {
        lowStockCount++;
      }
    });

    return {
      totalSKUs: products.length,
      totalLtrs,
      totalCostVal,
      totalRetailVal,
      expectedProfit: totalRetailVal - totalCostVal,
      lowStockCount,
    };
  }, [products]);

  const handleExportCSV = () => {
    exportStockInventoryToCSV(products);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      const text = evt.target?.result as string;
      if (text) {
        const parsed = parseStockCSV(text);
        if (parsed.length > 0) {
          onImportProducts(parsed);
          alert(`Successfully imported ${parsed.length} products from CSV!`);
        } else {
          alert('Could not detect product rows in the selected CSV file.');
        }
      }
    };
    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSyncToSheets = async () => {
    if (!onSyncAllToGoogleSheets) return;
    setIsSyncing(true);
    setSyncStatus('Syncing to Google Sheets...');
    try {
      await onSyncAllToGoogleSheets();
      setSyncStatus('Synced successfully!');
      setTimeout(() => setSyncStatus(null), 3000);
    } catch (err: any) {
      setSyncStatus(`Sync error: ${err.message}`);
      setTimeout(() => setSyncStatus(null), 4000);
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Header & Actions Bar */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <Package className="w-6 h-6 text-amber-600" />
              <span>Stock Inventory Management</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Manage industrial paints, primers, silicates, and thinners stock for Spark 3 Enterprises
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Sync to Google Sheets button */}
            {googleAppsScriptUrl && (
              <button
                onClick={handleSyncToSheets}
                disabled={isSyncing}
                title="Sync entire inventory to Google Sheet via Apps Script"
                className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-emerald-600 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? 'Syncing...' : 'Sync to Google Sheet'}</span>
              </button>
            )}

            {/* Hidden File Input for CSV Import */}
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              accept=".csv"
              className="hidden"
            />

            <button
              onClick={() => fileInputRef.current?.click()}
              title="Import inventory from CSV"
              className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 flex items-center gap-1.5 transition-colors"
            >
              <Upload className="w-3.5 h-3.5 text-slate-500" />
              <span>Import CSV</span>
            </button>

            <button
              onClick={handleExportCSV}
              title="Download inventory CSV to open in Google Sheets / Excel"
              className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>Export CSV (Excel / Sheets)</span>
            </button>

            <button
              onClick={onAddProduct}
              className="px-4 py-2 text-xs font-bold rounded-lg bg-amber-600 hover:bg-amber-700 text-white shadow-xs flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>+ Add New Product</span>
            </button>
          </div>
        </div>

        {syncStatus && (
          <div className="mt-3 p-2 text-xs rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{syncStatus}</span>
          </div>
        )}

        {/* 2. Top Metric Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-5 border-t border-slate-100">
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">Total Inventory</div>
            <div className="text-xl font-bold font-mono-num text-slate-900 mt-1">
              {metrics.totalLtrs.toLocaleString()} <span className="text-xs font-normal text-slate-500">Ltrs</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">{metrics.totalSKUs} Active Products</div>
          </div>

          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">Stock Valuation (Cost)</div>
            <div className="text-xl font-bold font-mono-num text-slate-900 mt-1">
              ₹ {formatINR(metrics.totalCostVal)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">My Capital Invested</div>
          </div>

          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">Stock Valuation (Retail)</div>
            <div className="text-xl font-bold font-mono-num text-slate-900 mt-1 text-emerald-700">
              ₹ {formatINR(metrics.totalRetailVal)}
            </div>
            <div className="text-[11px] text-emerald-600 mt-0.5 font-medium">
              Profit potential: ₹ {formatINR(metrics.expectedProfit)}
            </div>
          </div>

          <div
            onClick={() => setOnlyLowStock(!onlyLowStock)}
            className={`p-3 rounded-lg border cursor-pointer transition-all ${
              metrics.lowStockCount > 0
                ? onlyLowStock
                  ? 'bg-amber-100 border-amber-400 ring-2 ring-amber-500'
                  : 'bg-amber-50 border-amber-200 hover:bg-amber-100'
                : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="text-[11px] font-semibold text-amber-800 uppercase flex items-center justify-between">
              <span>Low Stock Alerts</span>
              {metrics.lowStockCount > 0 && <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />}
            </div>
            <div className="text-xl font-bold font-mono-num text-amber-900 mt-1">
              {metrics.lowStockCount} <span className="text-xs font-normal text-amber-700">Items</span>
            </div>
            <div className="text-[10px] text-amber-700 mt-0.5">
              {onlyLowStock ? 'Showing low stock items (click to reset)' : 'Click to filter low stock items'}
            </div>
          </div>
        </div>
      </div>

      {/* 3. Search & Filter Bar */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Search box */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search product name, HSN code, or category..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          {/* Category Filter Pills */}
          <div className="flex flex-wrap gap-1.5 items-center">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                  selectedCategory === cat
                    ? 'bg-slate-900 text-white font-semibold'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4. Interactive Stock Table */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-[11px] font-semibold uppercase tracking-wider">
                <th className="py-3 px-4">Product Name</th>
                <th className="py-3 px-3">Category</th>
                <th className="py-3 px-3">HSN Code</th>
                <th className="py-3 px-3 text-right">Cost Rate (₹)</th>
                <th className="py-3 px-3 text-right">Selling Rate (₹)</th>
                <th className="py-3 px-3 text-center">Packaging Sizes</th>
                <th className="py-3 px-4 text-center">Available Stock</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <Package className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                    No products found matching your search.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((p) => {
                  const isLow = p.stockLtrs <= p.minStockAlert;
                  const margin =
                    p.costPrice > 0
                      ? (((p.sellingPrice - p.costPrice) / p.costPrice) * 100).toFixed(0)
                      : '0';

                  return (
                    <tr
                      key={p.id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        isLow ? 'bg-amber-50/40' : ''
                      }`}
                    >
                      {/* Product Name */}
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{p.name}</div>
                        {isLow && (
                          <span className="inline-flex items-center gap-1 text-[10px] text-amber-700 font-semibold bg-amber-100 px-1.5 py-0.5 rounded mt-0.5">
                            <AlertTriangle className="w-3 h-3" /> Low Stock (Min: {p.minStockAlert}L)
                          </span>
                        )}
                      </td>

                      {/* Category */}
                      <td className="py-3 px-3">
                        <span className="inline-block px-2 py-0.5 text-[10px] font-medium bg-slate-100 text-slate-700 rounded-md">
                          {p.category}
                        </span>
                      </td>

                      {/* HSN */}
                      <td className="py-3 px-3 font-mono-num text-slate-600">
                        {p.hsn || '3209190'}
                      </td>

                      {/* Cost Rate */}
                      <td className="py-3 px-3 text-right font-mono-num text-slate-600">
                        ₹ {p.costPrice.toFixed(2)}
                      </td>

                      {/* Selling Rate */}
                      <td className="py-3 px-3 text-right">
                        <span className="font-mono-num font-bold text-slate-900">
                          ₹ {p.sellingPrice.toFixed(2)}
                        </span>
                        <div className="text-[10px] text-emerald-600 font-semibold">
                          +{margin}%
                        </div>
                      </td>

                      {/* Packaging Sizes */}
                      <td className="py-3 px-3 text-center">
                        <div className="flex flex-wrap justify-center gap-1 max-w-[140px] mx-auto">
                          {p.packagingSizes?.map((size) => (
                            <span
                              key={size}
                              className="px-1.5 py-0.5 text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 rounded"
                            >
                              {size}
                            </span>
                          ))}
                        </div>
                      </td>

                      {/* Stock Ltrs + Quick Adjust Buttons */}
                      <td className="py-3 px-4 text-center">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => onQuickAdjustStock(p.id, -10)}
                            title="Decrease 10 Ltrs"
                            className="p-0.5 text-slate-400 hover:text-red-600 transition-colors"
                          >
                            <MinusCircle className="w-4 h-4" />
                          </button>

                          <span
                            className={`font-mono-num font-bold text-sm min-w-[50px] inline-block ${
                              isLow ? 'text-amber-700' : 'text-slate-900'
                            }`}
                          >
                            {p.stockLtrs} <span className="text-[10px] font-normal text-slate-500">L</span>
                          </span>

                          <button
                            onClick={() => onQuickAdjustStock(p.id, 10)}
                            title="Increase 10 Ltrs"
                            className="p-0.5 text-slate-400 hover:text-emerald-600 transition-colors"
                          >
                            <PlusCircle className="w-4 h-4" />
                          </button>
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Quick add to quote */}
                          <button
                            onClick={() => onAddToQuotation(p)}
                            title="Add to Current Quotation / Invoice"
                            className="p-1.5 text-amber-700 hover:text-white bg-amber-50 hover:bg-amber-600 rounded-md border border-amber-200 transition-colors"
                          >
                            <FilePlus2 className="w-3.5 h-3.5" />
                          </button>

                          {/* Edit */}
                          <button
                            onClick={() => onEditProduct(p)}
                            title="Edit Product"
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>

                          {/* Delete */}
                          <button
                            onClick={() => {
                              if (confirm(`Are you sure you want to delete ${p.name} from stock?`)) {
                                onDeleteProduct(p.id);
                              }
                            }}
                            title="Delete Product"
                            className="p-1.5 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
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
  );
};
