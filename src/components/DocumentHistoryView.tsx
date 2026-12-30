import React, { useState } from 'react';
import { DocumentData } from '../types/erp';
import { formatINR } from '../utils/numberToWords';
import { exportDocumentsToCSV } from '../utils/csvExport';
import {
  FileText,
  Receipt,
  Download,
  Search,
  ExternalLink,
  Copy,
  Trash2,
  Calendar,
  Building2,
  Clock,
  Printer,
} from 'lucide-react';

interface DocumentHistoryViewProps {
  documents: DocumentData[];
  onLoadDocument: (doc: DocumentData) => void;
  onDuplicateDocument: (doc: DocumentData) => void;
  onDeleteDocument: (docId: string) => void;
}

export const DocumentHistoryView: React.FC<DocumentHistoryViewProps> = ({
  documents,
  onLoadDocument,
  onDuplicateDocument,
  onDeleteDocument,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<'ALL' | 'QUOTATION' | 'TAX_INVOICE' | 'PROFORMA_INVOICE' | 'PURCHASE_ORDER'>('ALL');

  const filteredDocs = documents.filter((doc) => {
    const matchesSearch =
      doc.docNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      doc.partyName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      doc.contactPerson.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesType = filterType === 'ALL' || doc.docType === filterType;
    return matchesSearch && matchesType;
  });

  const handleExportCSV = () => {
    exportDocumentsToCSV(documents);
  };

  const getDocBadge = (type: string) => {
    switch (type) {
      case 'PURCHASE_ORDER':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'PROFORMA_INVOICE':
        return 'bg-blue-100 text-blue-800 border-blue-300';
      case 'TAX_INVOICE':
        return 'bg-slate-800 text-white border-slate-700';
      default:
        return 'bg-amber-100 text-amber-800 border-amber-300';
    }
  };

  const getDocLabel = (type: string) => {
    switch (type) {
      case 'PURCHASE_ORDER':
        return 'Purchase Order';
      case 'PROFORMA_INVOICE':
        return 'Proforma Invoice';
      case 'TAX_INVOICE':
        return 'Tax Invoice';
      default:
        return 'Quotation';
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <Clock className="w-6 h-6 text-amber-600" />
              <span>Document History & Accounting Logs</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Review, reload, duplicate, or export all generated quotations and tax invoices
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={handleExportCSV}
              className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>Export Accounting Log CSV</span>
            </button>
          </div>
        </div>

        {/* Search & Filter */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4 pt-4 border-t border-slate-100">
          <div className="sm:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by Document #, Party Name, Contact Person..."
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-lg text-xs font-semibold">
            <button
              onClick={() => setFilterType('ALL')}
              className={`px-3 py-1 rounded-md transition-colors ${
                filterType === 'ALL' ? 'bg-white shadow-xs text-slate-900' : 'text-slate-600'
              }`}
            >
              All ({documents.length})
            </button>
            <button
              onClick={() => setFilterType('QUOTATION')}
              className={`px-3 py-1 rounded-md transition-colors ${
                filterType === 'QUOTATION' ? 'bg-white shadow-xs text-amber-700' : 'text-slate-600'
              }`}
            >
              Quotes
            </button>
            <button
              onClick={() => setFilterType('TAX_INVOICE')}
              className={`px-3 py-1 rounded-md transition-colors ${
                filterType === 'TAX_INVOICE' ? 'bg-white shadow-xs text-blue-700' : 'text-slate-600'
              }`}
            >
              Invoices
            </button>
            <button
              onClick={() => setFilterType('PROFORMA_INVOICE')}
              className={`px-3 py-1 rounded-md transition-colors ${
                filterType === 'PROFORMA_INVOICE' ? 'bg-white shadow-xs text-blue-800' : 'text-slate-600'
              }`}
            >
              Proforma
            </button>
            <button
              onClick={() => setFilterType('PURCHASE_ORDER')}
              className={`px-3 py-1 rounded-md transition-colors ${
                filterType === 'PURCHASE_ORDER' ? 'bg-white shadow-xs text-emerald-800' : 'text-slate-600'
              }`}
            >
              PO
            </button>
          </div>
        </div>
      </div>

      {/* Documents Grid / Table */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
        {filteredDocs.length === 0 ? (
          <div className="py-16 text-center text-slate-400">
            <FileText className="w-10 h-10 mx-auto text-slate-300 mb-2" />
            <p className="text-sm font-medium">No documents found matching your search</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredDocs.map((doc) => {
              const subtotal = doc.items.reduce((sum, item) => sum + (item.quantity * item.rate), 0);
              const isInterstate = doc.taxType === 'INTERSTATE_IGST';
              const totalTax = isInterstate ? subtotal * 0.18 : subtotal * 0.18;
              const total = Math.max(0, subtotal + totalTax - (doc.advancePaid || 0) + (doc.roundOff || 0));

              return (
                <div
                  key={doc.id}
                  className="p-4 sm:p-5 hover:bg-slate-50 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 text-[10px] font-bold rounded-md uppercase tracking-wider border ${getDocBadge(
                          doc.docType
                        )}`}
                      >
                        {getDocLabel(doc.docType)}
                      </span>

                      <span className="font-mono-num font-bold text-sm text-slate-900">
                        {doc.docNumber}
                      </span>

                      <span className="text-xs text-slate-400 flex items-center gap-1 font-mono-num">
                        <Calendar className="w-3 h-3" />
                        {doc.date}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs text-slate-800 font-bold">
                      <Building2 className="w-3.5 h-3.5 text-slate-400" />
                      <span>{doc.partyName}</span>
                      {doc.contactPerson && (
                        <span className="text-slate-500 font-normal">
                          ({doc.contactPerson})
                        </span>
                      )}
                    </div>

                    <div className="text-[11px] text-slate-500 flex flex-wrap gap-2">
                      <span>{doc.items.length} Line Items</span>
                      <span>•</span>
                      <span>GSTIN: {doc.partyGstin || 'Unregistered'}</span>
                      <span>•</span>
                      <span>State: {doc.stateName || 'Madhya Pradesh'}</span>
                    </div>
                  </div>

                  {/* Amount & Actions */}
                  <div className="flex items-center justify-between md:justify-end gap-5 pt-2 md:pt-0 border-t md:border-t-0 border-slate-100">
                    <div className="text-right">
                      <div className="text-[10px] uppercase font-semibold text-slate-400">
                        Final Amount
                      </div>
                      <div className="font-mono-num font-extrabold text-base text-slate-900">
                        ₹ {formatINR(total)}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => onLoadDocument(doc)}
                        className="px-3 py-1.5 text-xs font-bold rounded-lg bg-amber-600 hover:bg-amber-700 text-white flex items-center gap-1 transition-colors"
                        title="Open in Document Editor"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Edit / View</span>
                      </button>

                      <button
                        onClick={() => onDuplicateDocument(doc)}
                        className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200 rounded-lg transition-colors"
                        title="Duplicate as new quotation"
                      >
                        <Copy className="w-4 h-4" />
                      </button>

                      <button
                        onClick={() => {
                          if (confirm(`Delete document #${doc.docNumber}?`)) {
                            onDeleteDocument(doc.id);
                          }
                        }}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        title="Delete from history"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
