import React, { useState } from 'react';
import { CompanyProfile, DocumentData, DocumentType, InvoiceItem, Product } from '../types/erp';
import { DocumentPrintSheet } from './DocumentPrintSheet';
import { formatINR, numberToIndianWords } from '../utils/numberToWords';
import { INITIAL_SAMPLE_PO, INITIAL_SAMPLE_PROFORMA, INITIAL_SAMPLE_QUOTATION } from '../utils/defaultData';
import {
  Printer,
  Save,
  Plus,
  Trash2,
  FileSpreadsheet,
  RefreshCw,
  Eye,
  CheckCircle,
  FileText,
  Building2,
  Receipt,
  Sparkles,
  Edit3,
  Hash,
  ShoppingCart,
  FileCheck,
  Truck,
  RotateCcw,
  Package,
} from 'lucide-react';

interface DocumentEditorViewProps {
  currentDoc: DocumentData;
  onChangeDoc: (updated: DocumentData) => void;
  company: CompanyProfile;
  products: Product[];
  onSaveToHistory: (doc: DocumentData) => void;
  onSyncDocToSheets?: (doc: DocumentData) => Promise<void>;
}

export const DocumentEditorView: React.FC<DocumentEditorViewProps> = ({
  currentDoc,
  onChangeDoc,
  company,
  products,
  onSaveToHistory,
  onSyncDocToSheets,
}) => {
  const [activeTab, setActiveTab] = useState<'SPLIT' | 'PREVIEW_ONLY' | 'FORM_ONLY'>('SPLIT');
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [selectedStockId, setSelectedStockId] = useState<string>('');
  const [showLogistics, setShowLogistics] = useState<boolean>(
    currentDoc.docType === 'PURCHASE_ORDER' || currentDoc.docType === 'PROFORMA_INVOICE'
  );

  // Calculations
  const subtotal = currentDoc.items.reduce((sum, item) => sum + (item.quantity * item.rate), 0);
  const isInterstate = currentDoc.taxType === 'INTERSTATE_IGST';
  const igstAmount = isInterstate ? subtotal * 0.18 : 0;
  const cgstAmount = !isInterstate ? subtotal * 0.09 : 0;
  const sgstAmount = !isInterstate ? subtotal * 0.09 : 0;
  const totalTax = igstAmount + cgstAmount + sgstAmount;
  const totalWithTax = subtotal + totalTax;
  const advance = currentDoc.advancePaid || 0;
  const roundOff = currentDoc.roundOff || 0;
  const finalAmount = Math.max(0, totalWithTax - advance + roundOff);

  // Format date helper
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

  // Switch between Quotation, Tax Invoice, Proforma Invoice, and Purchase Order
  const handleDocTypeToggle = (type: DocumentType) => {
    let newNumber = currentDoc.docNumber;

    if (type === 'QUOTATION') {
      newNumber = newNumber.replace(/\/(INV|PI|PO)\//, '/QT/');
      if (!newNumber.includes('/QT/')) newNumber = 'SE/26-27/QT/02';
    } else if (type === 'TAX_INVOICE') {
      newNumber = newNumber.replace(/\/(QT|PI|PO)\//, '/INV/');
      if (!newNumber.includes('/INV/')) newNumber = 'SE/26-27/INV/01';
    } else if (type === 'PROFORMA_INVOICE') {
      if (newNumber.includes('/QT/') || newNumber.includes('/INV/') || newNumber.includes('/PO/')) {
        newNumber = newNumber.replace(/\/(QT|INV|PO)\//, '/PI/');
      } else if (!newNumber.startsWith('S3E/')) {
        newNumber = 'S3E/26-27/022';
      }
    } else if (type === 'PURCHASE_ORDER') {
      newNumber = newNumber.replace(/\/(QT|INV|PI)\//, '/PO/');
      if (!newNumber.includes('/PO/')) newNumber = 'SE/26-27/PO/026';
    }

    const updatedDoc: DocumentData = {
      ...currentDoc,
      docType: type,
      docNumber: newNumber,
    };

    if (type === 'PURCHASE_ORDER') {
      setShowLogistics(true);
      if (!currentDoc.destination) updatedDoc.destination = 'Pithampur';
      if (!currentDoc.paymentMode) updatedDoc.paymentMode = 'RTGS';
      if (!currentDoc.termsOfDelivery) updatedDoc.termsOfDelivery = '30 days after reciept of material';
      if (!currentDoc.signatoryTitle) updatedDoc.signatoryTitle = '(Proprietor)';
    } else if (type === 'PROFORMA_INVOICE') {
      setShowLogistics(true);
      if (!currentDoc.placeOfSupply) updatedDoc.placeOfSupply = 'Madhya Pradesh';
      if (!currentDoc.refNoAndDate) {
        updatedDoc.refNoAndDate = `${newNumber} dt. ${formatDateDisplay(currentDoc.date)}`;
      }
      if (!currentDoc.signatoryTitle) updatedDoc.signatoryTitle = 'Authorised Signatory';
    }

    onChangeDoc(updatedDoc);
  };

  // Load Presets
  const handleLoadSampleTemplate = (type: DocumentType) => {
    if (type === 'PURCHASE_ORDER') {
      onChangeDoc({
        ...INITIAL_SAMPLE_PO,
        id: `po-${Date.now()}`,
        date: new Date().toISOString().split('T')[0],
      });
      setShowLogistics(true);
      setSaveSuccessMsg('Loaded Berger Paints Purchase Order template!');
    } else if (type === 'PROFORMA_INVOICE') {
      onChangeDoc({
        ...INITIAL_SAMPLE_PROFORMA,
        id: `pi-${Date.now()}`,
        date: new Date().toISOString().split('T')[0],
      });
      setShowLogistics(true);
      setSaveSuccessMsg('Loaded Proforma Invoice template with HSN breakdown!');
    } else if (type === 'QUOTATION') {
      onChangeDoc({
        ...INITIAL_SAMPLE_QUOTATION,
        id: `qt-${Date.now()}`,
        date: new Date().toISOString().split('T')[0],
      });
      setSaveSuccessMsg('Loaded standard Quotation template!');
    }
    setTimeout(() => setSaveSuccessMsg(null), 3000);
  };

  // State Name change & Tax Type Auto-determination
  const handleStateChange = (stateName: string) => {
    const isMP =
      stateName.toLowerCase().includes('madhya pradesh') ||
      stateName.trim().toUpperCase() === 'MP' ||
      stateName.includes('23');

    onChangeDoc({
      ...currentDoc,
      stateName,
      taxType: isMP ? 'INTRASTATE_CGST_SGST' : 'INTERSTATE_IGST',
    });
  };

  // Party GSTIN change & Tax Auto-determination
  const handleGstinChange = (gstin: string) => {
    const cleanGst = gstin.trim().toUpperCase();
    const isMP = cleanGst.startsWith('23');

    onChangeDoc({
      ...currentDoc,
      partyGstin: cleanGst,
      taxType: isMP ? 'INTRASTATE_CGST_SGST' : currentDoc.taxType,
      stateName: isMP && !currentDoc.stateName ? 'Madhya Pradesh - 23' : currentDoc.stateName,
    });
  };

  // Add Item from Inventory Dropdown
  const handleAddStockItem = (productId: string) => {
    if (!productId) return;
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;

    const rateToUse = currentDoc.docType === 'PURCHASE_ORDER' ? prod.costPrice : prod.sellingPrice;

    const newItem: InvoiceItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      productId: prod.id,
      description: prod.name,
      hsn: prod.hsn || '3209190',
      quantity: 100,
      unit: 'LTR',
      packagingDrumSize: prod.packagingSizes?.[0] || '20L',
      rate: rateToUse,
      gstRate: 18,
      amount: 100 * rateToUse,
    };

    onChangeDoc({
      ...currentDoc,
      items: [...currentDoc.items, newItem],
    });
    setSelectedStockId('');
  };

  // Add Custom blank line item
  const handleAddBlankItem = () => {
    const newItem: InvoiceItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      description: '',
      hsn: '3209190',
      quantity: 100,
      unit: 'LTR',
      packagingDrumSize: '20L',
      rate: 250,
      gstRate: 18,
      amount: 25000,
    };

    onChangeDoc({
      ...currentDoc,
      items: [...currentDoc.items, newItem],
    });
  };

  // Update item field
  const handleUpdateItem = (index: number, field: keyof InvoiceItem, value: any) => {
    const updatedItems = [...currentDoc.items];
    const item = { ...updatedItems[index], [field]: value };

    const qty = Number(item.quantity) || 0;
    const rate = Number(item.rate) || 0;
    item.amount = qty * rate;

    updatedItems[index] = item;
    onChangeDoc({
      ...currentDoc,
      items: updatedItems,
    });
  };

  // Remove item
  const handleRemoveItem = (index: number) => {
    const updatedItems = currentDoc.items.filter((_, i) => i !== index);
    onChangeDoc({
      ...currentDoc,
      items: updatedItems,
    });
  };

  // Save to history
  const handleSave = () => {
    onSaveToHistory(currentDoc);
    const label =
      currentDoc.docType === 'PURCHASE_ORDER'
        ? 'Purchase Order'
        : currentDoc.docType === 'PROFORMA_INVOICE'
        ? 'Proforma Invoice'
        : currentDoc.docType === 'TAX_INVOICE'
        ? 'Tax Invoice'
        : 'Quotation';
    setSaveSuccessMsg(`${label} #${currentDoc.docNumber} saved to History!`);
    setTimeout(() => setSaveSuccessMsg(null), 3500);
  };

  // Print
  const handlePrint = () => {
    window.print();
  };

  // Sync to Sheets
  const handleSyncToSheets = async () => {
    if (!onSyncDocToSheets) return;
    setIsSyncing(true);
    try {
      await onSyncDocToSheets(currentDoc);
      setSaveSuccessMsg('Document successfully synced to Google Sheet!');
      setTimeout(() => setSaveSuccessMsg(null), 3500);
    } catch (err: any) {
      alert(`Sync failed: ${err.message}`);
    } finally {
      setIsSyncing(false);
    }
  };

  // Helper title for current doc type
  const getDocTypeBadge = () => {
    switch (currentDoc.docType) {
      case 'PURCHASE_ORDER':
        return 'PO #';
      case 'PROFORMA_INVOICE':
        return 'PI #';
      case 'TAX_INVOICE':
        return 'INV #';
      default:
        return 'QT #';
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Controller Bar */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-4 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Document Type Switcher (4 MODES) */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="bg-slate-100 p-1 rounded-xl flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => handleDocTypeToggle('QUOTATION')}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                  currentDoc.docType === 'QUOTATION'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Quotation</span>
              </button>

              <button
                type="button"
                onClick={() => handleDocTypeToggle('TAX_INVOICE')}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                  currentDoc.docType === 'TAX_INVOICE'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Receipt className="w-3.5 h-3.5" />
                <span>Tax Invoice</span>
              </button>

              <button
                type="button"
                onClick={() => handleDocTypeToggle('PROFORMA_INVOICE')}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                  currentDoc.docType === 'PROFORMA_INVOICE'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileCheck className="w-3.5 h-3.5" />
                <span>Proforma Invoice</span>
              </button>

              <button
                type="button"
                onClick={() => handleDocTypeToggle('PURCHASE_ORDER')}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                  currentDoc.docType === 'PURCHASE_ORDER'
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                <span>Purchase Order (PO)</span>
              </button>
            </div>

            {/* Editable Document Code in Top Bar */}
            <div
              className="flex items-center gap-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-300 focus-within:border-amber-500 focus-within:ring-2 focus-within:ring-amber-500/30 rounded-lg px-2.5 py-1 transition-all"
              title="Click or type to edit Document Code"
            >
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider select-none">
                {getDocTypeBadge()}:
              </span>
              <input
                type="text"
                value={currentDoc.docNumber}
                onChange={(e) => onChangeDoc({ ...currentDoc, docNumber: e.target.value })}
                placeholder="SE/26-27/QT/02"
                className="text-xs font-mono font-bold text-slate-900 bg-transparent outline-none w-32 sm:w-40"
              />
              <Edit3 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </div>

            {/* Quick Sample Template Buttons */}
            {currentDoc.docType === 'PURCHASE_ORDER' && (
              <button
                type="button"
                onClick={() => handleLoadSampleTemplate('PURCHASE_ORDER')}
                className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 px-2.5 py-1 rounded-lg flex items-center gap-1 transition-colors"
                title="Load sample Berger Paints PO data"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Load Sample PO</span>
              </button>
            )}

            {currentDoc.docType === 'PROFORMA_INVOICE' && (
              <button
                type="button"
                onClick={() => handleLoadSampleTemplate('PROFORMA_INVOICE')}
                className="text-[11px] font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-300 px-2.5 py-1 rounded-lg flex items-center gap-1 transition-colors"
                title="Load sample Optimistic Proforma Invoice data"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Load Sample Proforma</span>
              </button>
            )}
          </div>

          {/* View Toggles & Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="hidden md:flex bg-slate-100 p-1 rounded-lg text-xs">
              <button
                onClick={() => setActiveTab('FORM_ONLY')}
                className={`px-2.5 py-1 rounded font-medium ${
                  activeTab === 'FORM_ONLY' ? 'bg-white shadow-xs text-slate-900' : 'text-slate-600'
                }`}
              >
                Editor
              </button>
              <button
                onClick={() => setActiveTab('SPLIT')}
                className={`px-2.5 py-1 rounded font-medium ${
                  activeTab === 'SPLIT' ? 'bg-white shadow-xs text-slate-900' : 'text-slate-600'
                }`}
              >
                Split View
              </button>
              <button
                onClick={() => setActiveTab('PREVIEW_ONLY')}
                className={`px-2.5 py-1 rounded font-medium ${
                  activeTab === 'PREVIEW_ONLY' ? 'bg-white shadow-xs text-slate-900' : 'text-slate-600'
                }`}
              >
                A4 Preview
              </button>
            </div>

            {company.googleAppsScriptUrl && (
              <button
                onClick={handleSyncToSheets}
                disabled={isSyncing}
                title="Send record to connected Google Sheet"
                className="px-3 py-2 text-xs font-semibold rounded-lg border border-emerald-600 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? 'Syncing...' : 'Sync to Sheets'}</span>
              </button>
            )}

            <button
              onClick={handleSave}
              className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 flex items-center gap-1.5 transition-colors"
            >
              <Save className="w-3.5 h-3.5 text-slate-600" />
              <span>Save Document</span>
            </button>

            <button
              onClick={handlePrint}
              className="px-4 py-2 text-xs font-bold rounded-lg bg-slate-900 hover:bg-black text-white shadow-xs flex items-center gap-1.5 transition-colors"
            >
              <Printer className="w-4 h-4 text-amber-400" />
              <span>Print A4 / PDF</span>
            </button>
          </div>
        </div>

        {saveSuccessMsg && (
          <div className="mt-3 p-2.5 text-xs rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-semibold">{saveSuccessMsg}</span>
          </div>
        )}
      </div>

      {/* Main Content: Split Grid or Full */}
      <div
        className={`grid gap-6 ${
          activeTab === 'SPLIT'
            ? 'grid-cols-1 xl:grid-cols-12'
            : activeTab === 'FORM_ONLY'
            ? 'grid-cols-1'
            : 'grid-cols-1'
        }`}
      >
        {/* LEFT COLUMN: Input Form */}
        {(activeTab === 'SPLIT' || activeTab === 'FORM_ONLY') && (
          <div
            className={`space-y-5 no-print ${
              activeTab === 'SPLIT' ? 'xl:col-span-6' : 'max-w-4xl mx-auto w-full'
            }`}
          >
            {/* 1. Document Identity & Date */}
            <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 pb-2 border-b border-slate-100">
                <Receipt className="w-4 h-4 text-amber-600" />
                <span>
                  {currentDoc.docType === 'PURCHASE_ORDER'
                    ? 'Purchase Order (PO) Details'
                    : currentDoc.docType === 'PROFORMA_INVOICE'
                    ? 'Proforma Invoice Details'
                    : 'Document Details'}
                </span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-800 flex items-center gap-1">
                      <Hash className="w-3.5 h-3.5 text-amber-600" />
                      <span>
                        {currentDoc.docType === 'PURCHASE_ORDER'
                          ? 'PO Number / Code'
                          : currentDoc.docType === 'PROFORMA_INVOICE'
                          ? 'Proforma Invoice Number'
                          : currentDoc.docType === 'TAX_INVOICE'
                          ? 'Invoice Number / Code'
                          : 'Quotation (QT) Code'}
                      </span>
                    </label>
                    <span className="text-[10px] text-amber-800 bg-amber-50 font-semibold px-1.5 py-0.5 rounded border border-amber-200">
                      Editable
                    </span>
                  </div>
                  <input
                    type="text"
                    value={currentDoc.docNumber}
                    onChange={(e) => onChangeDoc({ ...currentDoc, docNumber: e.target.value })}
                    placeholder="e.g. SE/26-27/PO/026"
                    className="w-full px-3 py-2 text-xs font-mono font-bold text-slate-900 border-2 border-slate-300 focus:border-amber-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 bg-amber-50/10"
                  />
                  <div className="flex items-center gap-2 mt-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const match = currentDoc.docNumber.match(/^(.*\/)(\d+)$/);
                        if (match) {
                          const nextNum = String(parseInt(match[2], 10) + 1).padStart(match[2].length, '0');
                          onChangeDoc({ ...currentDoc, docNumber: `${match[1]}${nextNum}` });
                        }
                      }}
                      className="text-[10px] font-mono font-semibold px-2 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded transition-colors"
                      title="Increment serial number by 1"
                    >
                      + Next Serial (+1)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const prefix =
                          currentDoc.docType === 'PURCHASE_ORDER'
                            ? 'SE/26-27/PO/'
                            : currentDoc.docType === 'PROFORMA_INVOICE'
                            ? 'S3E/26-27/'
                            : currentDoc.docType === 'TAX_INVOICE'
                            ? 'SE/26-27/INV/'
                            : 'SE/26-27/QT/';
                        onChangeDoc({ ...currentDoc, docNumber: `${prefix}01` });
                      }}
                      className="text-[10px] font-mono px-2 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded transition-colors"
                    >
                      Reset to 01
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Document Date
                  </label>
                  <input
                    type="date"
                    value={currentDoc.date}
                    onChange={(e) => onChangeDoc({ ...currentDoc, date: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>
            </div>

            {/* 2. Party / Customer / Supplier Details */}
            <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 pb-2 border-b border-slate-100">
                <Building2 className="w-4 h-4 text-amber-600" />
                <span>
                  {currentDoc.docType === 'PURCHASE_ORDER'
                    ? 'Supplier (Bill from) Information'
                    : 'Customer / B2B Party Information'}
                </span>
              </h3>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {currentDoc.docType === 'PURCHASE_ORDER'
                      ? 'Supplier / Manufacturer Name'
                      : 'Party Name / Company Name'}{' '}
                    <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={currentDoc.partyName}
                    onChange={(e) => onChangeDoc({ ...currentDoc, partyName: e.target.value })}
                    placeholder={
                      currentDoc.docType === 'PURCHASE_ORDER'
                        ? 'e.g. BERGER PAINTS INDIA LIMITED(BRITISH PAINTS DIV.)'
                        : 'e.g. OPTIMISTIC BUILDING SOLUTION'
                    }
                    className="w-full px-3 py-2 text-xs font-bold border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 uppercase"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Billing Address (Street / Area / Survey No)
                    </label>
                    <textarea
                      rows={2}
                      value={currentDoc.partyAddress}
                      onChange={(e) => onChangeDoc({ ...currentDoc, partyAddress: e.target.value })}
                      placeholder="e.g. SURVEY NO 398,399,400/2, HALKA NO 25 NEMAWAR ROAD"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 uppercase"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      City, State & PIN / Area
                    </label>
                    <textarea
                      rows={2}
                      value={currentDoc.partyCityStateZip}
                      onChange={(e) => onChangeDoc({ ...currentDoc, partyCityStateZip: e.target.value })}
                      placeholder="e.g. BADIA KEEMA, INDORE"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 uppercase"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {currentDoc.docType === 'PURCHASE_ORDER' ? 'Contact Person' : 'Kind Attention'}
                    </label>
                    <input
                      type="text"
                      value={currentDoc.contactPerson}
                      onChange={(e) => onChangeDoc({ ...currentDoc, contactPerson: e.target.value })}
                      placeholder="e.g. MURTUZA ALI SIR"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 uppercase"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      GSTIN / UIN
                    </label>
                    <input
                      type="text"
                      value={currentDoc.partyGstin}
                      onChange={(e) => handleGstinChange(e.target.value)}
                      placeholder="23AABCB0976E1Z3"
                      className="w-full px-3 py-2 text-xs font-mono font-semibold border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 uppercase"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      State Name
                    </label>
                    <input
                      type="text"
                      value={currentDoc.stateName}
                      onChange={(e) => handleStateChange(e.target.value)}
                      placeholder="e.g. Madhya Pradesh - 23"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                </div>

                {/* Tax Scheme Selector */}
                <div className="p-3 bg-amber-50/60 border border-amber-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-slate-800">GST Tax Scheme: </span>
                    <span className="text-xs text-slate-600">
                      {isInterstate
                        ? 'Interstate Sale (IGST 18% applied)'
                        : 'Local Madhya Pradesh Sale (CGST 9% + SGST 9% applied)'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onChangeDoc({ ...currentDoc, taxType: 'INTERSTATE_IGST' })}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border ${
                        isInterstate
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      IGST (18%)
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeDoc({ ...currentDoc, taxType: 'INTRASTATE_CGST_SGST' })}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border ${
                        !isInterstate
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      CGST + SGST (9%+9%)
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* 3. Logistics, Dispatch & Shipping Details */}
            <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Truck className="w-4 h-4 text-amber-600" />
                  <span>Logistics, Transport & Dispatch Specifications</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setShowLogistics(!showLogistics)}
                  className="text-xs font-semibold text-amber-700 hover:text-amber-800"
                >
                  {showLogistics ? 'Collapse' : 'Expand Details'}
                </button>
              </div>

              {showLogistics && (
                <div className="space-y-3 pt-1">
                  {/* Mode of Payment & Destination */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Mode / Terms of Payment
                      </label>
                      <input
                        type="text"
                        value={currentDoc.paymentMode || ''}
                        onChange={(e) => onChangeDoc({ ...currentDoc, paymentMode: e.target.value })}
                        placeholder="e.g. RTGS / Immediate"
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Destination
                      </label>
                      <input
                        type="text"
                        value={currentDoc.destination || ''}
                        onChange={(e) => onChangeDoc({ ...currentDoc, destination: e.target.value })}
                        placeholder="e.g. Pithampur"
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-semibold"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Place of Supply
                      </label>
                      <input
                        type="text"
                        value={currentDoc.placeOfSupply || ''}
                        onChange={(e) => onChangeDoc({ ...currentDoc, placeOfSupply: e.target.value })}
                        placeholder="e.g. Madhya Pradesh"
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  {/* References & Dispatch numbers */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Reference No. & Date
                      </label>
                      <input
                        type="text"
                        value={currentDoc.refNoAndDate || ''}
                        onChange={(e) => onChangeDoc({ ...currentDoc, refNoAndDate: e.target.value })}
                        placeholder="e.g. S3E/26-27/022 dt. 7-Oct-26"
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Despatch Document No. / Delivery Note
                      </label>
                      <input
                        type="text"
                        value={currentDoc.dispatchDocNo || ''}
                        onChange={(e) => onChangeDoc({ ...currentDoc, dispatchDocNo: e.target.value })}
                        placeholder="e.g. DISP-9842"
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Despatched through
                      </label>
                      <input
                        type="text"
                        value={currentDoc.dispatchedThrough || ''}
                        onChange={(e) => onChangeDoc({ ...currentDoc, dispatchedThrough: e.target.value })}
                        placeholder="e.g. By Road / Transport"
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Bill of Lading / LR-RR No.
                      </label>
                      <input
                        type="text"
                        value={currentDoc.billOfLading || ''}
                        onChange={(e) => onChangeDoc({ ...currentDoc, billOfLading: e.target.value })}
                        placeholder="e.g. LR-4421"
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Motor Vehicle No.
                      </label>
                      <input
                        type="text"
                        value={currentDoc.motorVehicleNo || ''}
                        onChange={(e) => onChangeDoc({ ...currentDoc, motorVehicleNo: e.target.value })}
                        placeholder="e.g. MP-09-AB-1234"
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono uppercase"
                      />
                    </div>
                  </div>

                  {/* Ship To / Consignee Address */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
                      <span>Ship To / Consignee Address</span>
                      {currentDoc.docType === 'PURCHASE_ORDER' && (
                        <span className="text-[10px] text-emerald-700 font-bold">
                          Defaults to Spark 3 Pithampur Plant
                        </span>
                      )}
                    </label>
                    <textarea
                      rows={2}
                      value={currentDoc.shipToAddress || ''}
                      onChange={(e) => onChangeDoc({ ...currentDoc, shipToAddress: e.target.value })}
                      placeholder="PLOT NO 18, SMART INDUSTRIAL PARK, PITHAMPUR DISTRICT DHAR..."
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg uppercase"
                    />
                  </div>

                  {/* Signatory Designation */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Signatory Title / Designation
                    </label>
                    <input
                      type="text"
                      value={currentDoc.signatoryTitle || ''}
                      onChange={(e) => onChangeDoc({ ...currentDoc, signatoryTitle: e.target.value })}
                      placeholder={currentDoc.docType === 'PURCHASE_ORDER' ? '(Proprietor)' : 'Authorised Signatory'}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-semibold"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* 4. Items Selection & Table */}
            <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-600" />
                  <span>Items & Industrial Products Table ({currentDoc.items.length})</span>
                </h3>

                <div className="flex items-center gap-2">
                  <select
                    value={selectedStockId}
                    onChange={(e) => handleAddStockItem(e.target.value)}
                    className="px-2.5 py-1.5 text-xs font-medium border border-amber-300 bg-amber-50 text-amber-900 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="">+ Add from Stock Inventory...</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (₹{currentDoc.docType === 'PURCHASE_ORDER' ? p.costPrice : p.sellingPrice}/Ltr)
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={handleAddBlankItem}
                    className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-lg transition-colors flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Custom Row</span>
                  </button>
                </div>
              </div>

              {/* Items List */}
              <div className="space-y-3">
                {currentDoc.items.map((item, index) => (
                  <div
                    key={item.id || index}
                    className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2 hover:border-slate-300 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-500 w-6">#{index + 1}</span>
                      <input
                        type="text"
                        value={item.description}
                        onChange={(e) => handleUpdateItem(index, 'description', e.target.value)}
                        placeholder="Product Description (e.g. ALKYD FINISH COAT QD DTM RAL 7024)"
                        className="flex-1 px-2.5 py-1.5 text-xs font-bold bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(index)}
                        title="Remove item"
                        className="p-1.5 text-slate-400 hover:text-red-600 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500">HSN/SAC</label>
                        <input
                          type="text"
                          value={item.hsn}
                          onChange={(e) => handleUpdateItem(index, 'hsn', e.target.value)}
                          placeholder="3209190"
                          className="w-full px-2 py-1 text-xs font-mono-num bg-white border border-slate-300 rounded-md"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500">Qty (Ltrs)</label>
                        <input
                          type="number"
                          min="1"
                          step="1"
                          value={item.quantity}
                          onChange={(e) =>
                            handleUpdateItem(index, 'quantity', parseFloat(e.target.value) || 0)
                          }
                          className="w-full px-2 py-1 text-xs font-mono-num font-bold bg-white border border-slate-300 rounded-md text-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500">Rate (₹/Ltr)</label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.rate}
                          onChange={(e) =>
                            handleUpdateItem(index, 'rate', parseFloat(e.target.value) || 0)
                          }
                          className="w-full px-2 py-1 text-xs font-mono-num font-bold bg-white border border-slate-300 rounded-md text-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500">Packaging</label>
                        <select
                          value={item.packagingDrumSize || '20L'}
                          onChange={(e) => handleUpdateItem(index, 'packagingDrumSize', e.target.value)}
                          className="w-full px-2 py-1 text-xs bg-white border border-slate-300 rounded-md"
                        >
                          <option value="5L">5L Drum</option>
                          <option value="10L">10L Drum</option>
                          <option value="16L">16L Drum</option>
                          <option value="20L">20L Drum</option>
                          <option value="200L">200L Drum</option>
                          <option value="Bulk">Bulk / Loose</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500">Line Amount</label>
                        <div className="px-2 py-1 text-xs font-mono-num font-extrabold text-slate-900 bg-slate-200/60 rounded-md text-right">
                          ₹ {formatINR(item.quantity * item.rate)}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 5. Terms, Advance & Final Calculations */}
            <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 pb-2 border-b border-slate-100">
                <FileSpreadsheet className="w-4 h-4 text-amber-600" />
                <span>Terms of Delivery & Payment Settlement</span>
              </h3>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Terms of Delivery & Payment
                </label>
                <textarea
                  rows={2}
                  value={currentDoc.termsOfDelivery}
                  onChange={(e) => onChangeDoc({ ...currentDoc, termsOfDelivery: e.target.value })}
                  placeholder="30 days after reciept of material"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Advance Paid Amount (₹) (Subtracted from bill)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-xs font-bold text-slate-400">₹</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={currentDoc.advancePaid || ''}
                      onChange={(e) =>
                        onChangeDoc({
                          ...currentDoc,
                          advancePaid: parseFloat(e.target.value) || 0,
                        })
                      }
                      placeholder="0.00"
                      className="w-full pl-7 pr-3 py-2 text-xs font-mono-num font-bold border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Round Off Adjustment (₹) (+ / -)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-xs font-bold text-slate-400">₹</span>
                    <input
                      type="number"
                      step="0.01"
                      value={currentDoc.roundOff || ''}
                      onChange={(e) =>
                        onChangeDoc({
                          ...currentDoc,
                          roundOff: parseFloat(e.target.value) || 0,
                        })
                      }
                      placeholder="0.00"
                      className="w-full pl-7 pr-3 py-2 text-xs font-mono-num font-bold border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              {/* Financial Calculation Summary Card */}
              <div className="p-4 bg-slate-900 text-white rounded-xl space-y-2 mt-2">
                <div className="flex justify-between text-xs text-slate-300">
                  <span>Gross Total / Taxable Value:</span>
                  <span className="font-mono-num font-semibold">₹ {formatINR(subtotal)}</span>
                </div>

                {isInterstate ? (
                  <div className="flex justify-between text-xs text-slate-300">
                    <span>IGST (18%):</span>
                    <span className="font-mono-num font-semibold">₹ {formatINR(igstAmount)}</span>
                  </div>
                ) : (
                  <>
                    <div className="flex justify-between text-xs text-slate-300">
                      <span>CGST (9%):</span>
                      <span className="font-mono-num font-semibold">₹ {formatINR(cgstAmount)}</span>
                    </div>
                    <div className="flex justify-between text-xs text-slate-300">
                      <span>SGST (9%):</span>
                      <span className="font-mono-num font-semibold">₹ {formatINR(sgstAmount)}</span>
                    </div>
                  </>
                )}

                <div className="flex justify-between text-xs text-slate-300 border-t border-slate-800 pt-1">
                  <span>Total Amount (with GST):</span>
                  <span className="font-mono-num font-bold">₹ {formatINR(totalWithTax)}</span>
                </div>

                {advance > 0 && (
                  <div className="flex justify-between text-xs text-amber-400">
                    <span>Less Advance:</span>
                    <span className="font-mono-num font-bold">- ₹ {formatINR(advance)}</span>
                  </div>
                )}

                <div className="flex justify-between text-sm font-extrabold text-white border-t border-slate-700 pt-2">
                  <span className="uppercase">Final Amount:</span>
                  <span className="font-mono-num text-base text-amber-400">
                    ₹ {formatINR(finalAmount)}
                  </span>
                </div>

                <div className="text-[11px] text-slate-400 pt-1 border-t border-slate-800 italic">
                  {numberToIndianWords(finalAmount)}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* RIGHT COLUMN: Live A4 Printable Preview */}
        {(activeTab === 'SPLIT' || activeTab === 'PREVIEW_ONLY') && (
          <div
            className={`flex flex-col items-center ${
              activeTab === 'SPLIT' ? 'xl:col-span-6' : 'col-span-1'
            }`}
          >
            <div className="w-full flex items-center justify-between pb-2 px-1 text-xs text-slate-500 no-print">
              <span className="font-semibold flex items-center gap-1.5">
                <Eye className="w-4 h-4 text-amber-600" />
                <span>
                  {currentDoc.docType === 'PURCHASE_ORDER'
                    ? 'Purchase Order (PO) Format'
                    : currentDoc.docType === 'PROFORMA_INVOICE'
                    ? 'Proforma Invoice Format'
                    : 'Quotation / Invoice Format'}
                </span>
              </span>
              <button
                onClick={handlePrint}
                className="text-amber-700 hover:text-amber-800 font-bold flex items-center gap-1"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Document</span>
              </button>
            </div>

            {/* Scaled Preview Wrapper */}
            <div className="w-full overflow-x-auto bg-slate-300/40 p-4 sm:p-6 rounded-xl flex justify-center border border-slate-200">
              <div className="origin-top transition-transform duration-200 shadow-2xl">
                <DocumentPrintSheet
                  document={currentDoc}
                  company={company}
                  showBankDetailsAlways={false}
                  onUpdateDocNumber={(newNum) => onChangeDoc({ ...currentDoc, docNumber: newNum })}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
