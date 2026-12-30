import React, { useEffect, useState, useCallback } from 'react';
import {
  X,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  RefreshCw,
  Trash2,
  ExternalLink,
  Loader2,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { AccountingEntry, CompanyProfile, DocumentData, Product } from '../types/erp';
import {
  deleteDriveFile,
  DriveAuthError,
  DriveFileSummary,
  listErpDriveFiles,
  MIME_TYPES,
  saveAccountingSheetToDrive,
  saveDocumentAsGoogleDoc,
  saveDocumentsLogSheetToDrive,
  saveProfitLossAsGoogleDoc,
  saveProfitLossSheetToDrive,
  saveStockSheetToDrive,
} from '../services/googleDriveExport';

interface GoogleDriveModalProps {
  isOpen: boolean;
  onClose: () => void;
  accessToken: string | null;
  userEmail: string | null;
  onConnectGoogle: () => Promise<string | null>;
  onTokenExpired: () => void;
  company: CompanyProfile;
  products: Product[];
  currentDoc: DocumentData;
  docHistory: DocumentData[];
  accountingEntries: AccountingEntry[];
}

export const GoogleDriveModal: React.FC<GoogleDriveModalProps> = ({
  isOpen,
  onClose,
  accessToken,
  userEmail,
  onConnectGoogle,
  onTokenExpired,
  company,
  products,
  currentDoc,
  docHistory,
  accountingEntries,
}) => {
  const [files, setFiles] = useState<DriveFileSummary[]>([]);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [status, setStatus] = useState<{
    type: 'ok' | 'err';
    text: string;
    link?: string;
    linkLabel?: string;
  } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<DriveFileSummary | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadFiles = useCallback(
    async (token: string) => {
      setIsLoadingFiles(true);
      try {
        const list = await listErpDriveFiles(token);
        setFiles(list);
      } catch (err) {
        if (err instanceof DriveAuthError) {
          onTokenExpired();
          setStatus({ type: 'err', text: err.message });
        } else {
          setStatus({
            type: 'err',
            text: err instanceof Error ? err.message : 'Could not load Drive files.',
          });
        }
      } finally {
        setIsLoadingFiles(false);
      }
    },
    [onTokenExpired]
  );

  useEffect(() => {
    if (isOpen && accessToken) {
      void loadFiles(accessToken);
    }
    if (!isOpen) {
      setPendingDelete(null);
    }
  }, [isOpen, accessToken, loadFiles]);

  if (!isOpen) return null;

  const ensureToken = async (): Promise<string | null> => {
    if (accessToken) return accessToken;
    return onConnectGoogle();
  };

  const runExport = async (
    actionKey: string,
    label: string,
    fn: (token: string) => Promise<DriveFileSummary>
  ) => {
    setBusyAction(actionKey);
    setStatus(null);
    try {
      const token = await ensureToken();
      if (!token) {
        setBusyAction(null);
        return;
      }
      const created = await fn(token);
      setStatus({
        type: 'ok',
        text: `Saved "${created.name}" to your Google Drive.`,
        link: created.webViewLink,
        linkLabel:
          created.mimeType === MIME_TYPES.SHEET
            ? 'Open in Google Sheets'
            : 'Open in Google Docs',
      });
      await loadFiles(token);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        onTokenExpired();
        setStatus({ type: 'err', text: err.message });
      } else {
        setStatus({
          type: 'err',
          text: `Failed to save ${label}: ${err instanceof Error ? err.message : 'Unknown error'}`,
        });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setIsDeleting(true);
    setStatus(null);
    try {
      const token = await ensureToken();
      if (!token) return;
      await deleteDriveFile(token, pendingDelete.id);
      setStatus({ type: 'ok', text: `Deleted "${pendingDelete.name}" from Google Drive.` });
      setPendingDelete(null);
      await loadFiles(token);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        onTokenExpired();
        setStatus({ type: 'err', text: err.message });
      } else {
        setStatus({
          type: 'err',
          text: err instanceof Error ? err.message : 'Failed to delete file.',
        });
      }
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 no-print">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
              <FolderOpen className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <h2 className="text-base font-bold">Save to Google Drive</h2>
              <p className="text-xs text-slate-300">
                Folder: <span className="font-mono text-amber-300">SPARK 3 ENTERPRISES ERP</span>
                {userEmail ? ` · ${userEmail}` : ''}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors"
            aria-label="Close Google Drive dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Connect Screen when no Drive access token in memory */}
          {!accessToken && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-white border border-slate-200 shadow-xs flex items-center justify-center mx-auto">
                <FolderOpen className="w-6 h-6 text-slate-700" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900">
                  Connect Google Drive to Save Sheets &amp; Docs
                </h3>
                <p className="text-xs text-slate-600 max-w-md mx-auto">
                  This unlocks saving your stock inventory, documents, and accounting reports as
                  Google Sheets and formatted Google Docs inside a dedicated folder in your Drive.
                </p>
              </div>
              <button
                onClick={() => void onConnectGoogle()}
                className="inline-flex items-center gap-3 px-5 py-2.5 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium shadow-xs transition-colors"
              >
                <svg className="w-4 h-4" viewBox="0 0 48 48" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                </svg>
                <span>Sign in with Google</span>
              </button>
            </div>
          )}

          {/* Status Banner */}
          {status && (
            <div
              className={`rounded-xl px-4 py-3 border text-xs flex flex-wrap items-center justify-between gap-2 ${
                status.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}
            >
              <div className="flex items-center gap-2 font-medium">
                {status.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                )}
                <span>{status.text}</span>
              </div>
              {status.link && (
                <a
                  href={status.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-bold underline hover:opacity-80"
                >
                  <span>{status.linkLabel || 'Open File'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}

          {/* Export Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Google Docs */}
            <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-blue-50/40">
              <div className="flex items-center gap-2 text-blue-900">
                <FileText className="w-4 h-4 text-blue-600" />
                <h3 className="text-xs font-bold uppercase tracking-wide">Save as Google Doc</h3>
              </div>

              <button
                disabled={busyAction !== null}
                onClick={() =>
                  void runExport('doc-current', 'Current Document', (t) =>
                    saveDocumentAsGoogleDoc(t, currentDoc, company)
                  )
                }
                className="w-full text-left px-3.5 py-2.5 rounded-lg bg-white hover:bg-blue-50 border border-blue-200 transition-colors flex items-center justify-between gap-2 disabled:opacity-50"
              >
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    Current Bill ({currentDoc.docNumber})
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Formatted GST document with items &amp; totals
                  </p>
                </div>
                {busyAction === 'doc-current' ? (
                  <Loader2 className="w-4 h-4 animate-spin text-blue-600 shrink-0" />
                ) : (
                  <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                )}
              </button>

              <button
                disabled={busyAction !== null}
                onClick={() =>
                  void runExport('doc-pnl', 'Profit & Loss Report', (t) =>
                    saveProfitLossAsGoogleDoc(t, accountingEntries, company)
                  )
                }
                className="w-full text-left px-3.5 py-2.5 rounded-lg bg-white hover:bg-blue-50 border border-blue-200 transition-colors flex items-center justify-between gap-2 disabled:opacity-50"
              >
                <div>
                  <p className="text-xs font-bold text-slate-900">Profit &amp; Loss Statement</p>
                  <p className="text-[11px] text-slate-500">
                    Formatted Income, Expenses &amp; Net GST summary
                  </p>
                </div>
                {busyAction === 'doc-pnl' ? (
                  <Loader2 className="w-4 h-4 animate-spin text-blue-600 shrink-0" />
                ) : (
                  <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                )}
              </button>
            </div>

            {/* Google Sheets */}
            <div className="border border-slate-200 rounded-xl p-4 space-y-2.5 bg-emerald-50/40">
              <div className="flex items-center gap-2 text-emerald-900">
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <h3 className="text-xs font-bold uppercase tracking-wide">Save as Google Sheet</h3>
              </div>

              <button
                disabled={busyAction !== null}
                onClick={() =>
                  void runExport('sheet-stock', 'Stock Inventory', (t) =>
                    saveStockSheetToDrive(t, products)
                  )
                }
                className="w-full text-left px-3.5 py-2 rounded-lg bg-white hover:bg-emerald-50 border border-emerald-200 transition-colors flex items-center justify-between gap-2 disabled:opacity-50"
              >
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    Stock Inventory ({products.length} items)
                  </p>
                  <p className="text-[11px] text-slate-500">Rates, packaging &amp; stock valuation</p>
                </div>
                {busyAction === 'sheet-stock' ? (
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-600 shrink-0" />
                ) : (
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                )}
              </button>

              <button
                disabled={busyAction !== null}
                onClick={() =>
                  void runExport('sheet-docs', 'Documents Log', (t) =>
                    saveDocumentsLogSheetToDrive(t, docHistory)
                  )
                }
                className="w-full text-left px-3.5 py-2 rounded-lg bg-white hover:bg-emerald-50 border border-emerald-200 transition-colors flex items-center justify-between gap-2 disabled:opacity-50"
              >
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    Documents Log ({docHistory.length} bills)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Quotations, Invoices, Proformas &amp; POs
                  </p>
                </div>
                {busyAction === 'sheet-docs' ? (
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-600 shrink-0" />
                ) : (
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                )}
              </button>

              <button
                disabled={busyAction !== null}
                onClick={() =>
                  void runExport('sheet-accounting', 'Accounting Ledger', (t) =>
                    saveAccountingSheetToDrive(t, accountingEntries)
                  )
                }
                className="w-full text-left px-3.5 py-2 rounded-lg bg-white hover:bg-emerald-50 border border-emerald-200 transition-colors flex items-center justify-between gap-2 disabled:opacity-50"
              >
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    Accounting Ledger ({accountingEntries.length} entries)
                  </p>
                  <p className="text-[11px] text-slate-500">Income &amp; Expense transaction log</p>
                </div>
                {busyAction === 'sheet-accounting' ? (
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-600 shrink-0" />
                ) : (
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                )}
              </button>

              <button
                disabled={busyAction !== null}
                onClick={() =>
                  void runExport('sheet-pnl', 'Profit & Loss Sheet', (t) =>
                    saveProfitLossSheetToDrive(t, accountingEntries, company)
                  )
                }
                className="w-full text-left px-3.5 py-2 rounded-lg bg-white hover:bg-emerald-50 border border-emerald-200 transition-colors flex items-center justify-between gap-2 disabled:opacity-50"
              >
                <div>
                  <p className="text-xs font-bold text-slate-900">Profit &amp; Loss Summary</p>
                  <p className="text-[11px] text-slate-500">Category totals &amp; Net GST</p>
                </div>
                {busyAction === 'sheet-pnl' ? (
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-600 shrink-0" />
                ) : (
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                )}
              </button>
            </div>
          </div>

          {/* Saved Files List */}
          {accessToken && (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                  Saved Files in Google Drive ({files.length})
                </h3>
                <button
                  onClick={() => void loadFiles(accessToken)}
                  disabled={isLoadingFiles}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingFiles ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>

              {isLoadingFiles ? (
                <div className="p-6 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Loading files from Google Drive...
                </div>
              ) : files.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No files saved in Google Drive yet. Choose any Google Doc or Sheet option above.
                </div>
              ) : (
                <ul className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                  {files.map((file) => {
                    const isSheet = file.mimeType === MIME_TYPES.SHEET;
                    return (
                      <li
                        key={file.id}
                        className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {isSheet ? (
                            <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                          ) : (
                            <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 truncate">
                              {file.name}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {isSheet ? 'Google Sheet' : 'Google Doc'}
                              {file.modifiedTime
                                ? ` · ${new Date(file.modifiedTime).toLocaleString()}`
                                : ''}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {file.webViewLink && (
                            <a
                              href={file.webViewLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1"
                            >
                              Open
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          <button
                            onClick={() => setPendingDelete(file)}
                            title={`Delete ${file.name} from Google Drive`}
                            className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Explicit Confirmation Dialog for Drive Deletion */}
        {pendingDelete && (
          <div className="fixed inset-0 z-60 bg-slate-950/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-sm w-full p-5 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Delete file from Google Drive?
                  </h4>
                  <p className="text-xs text-slate-600 mt-1">
                    Permanently delete <strong className="text-slate-900">{pendingDelete.name}</strong>{' '}
                    from your Google Drive? This cannot be undone.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  onClick={() => setPendingDelete(null)}
                  disabled={isDeleting}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  onClick={() => void handleConfirmDelete()}
                  disabled={isDeleting}
                  className="px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Delete
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
