/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import { AccountingEntry, CompanyProfile, DocumentData, Product } from './types/erp';
import { DEFAULT_COMPANY, INITIAL_PRODUCTS, INITIAL_SAMPLE_PO, INITIAL_SAMPLE_PROFORMA, INITIAL_SAMPLE_QUOTATION } from './utils/defaultData';
import { DocumentEditorView } from './components/DocumentEditorView';
import { StockInventoryView } from './components/StockInventoryView';
import { DocumentHistoryView } from './components/DocumentHistoryView';
import { AccountingView } from './components/AccountingView';
import { SettingsView } from './components/SettingsView';
import { AddProductModal } from './components/AddProductModal';
import { GoogleDriveModal } from './components/GoogleDriveModal';
import { generateStandaloneHtml } from './utils/generateStandaloneHtml';
import { downloadFile } from './utils/csvExport';
import {
  auth,
  clearWorkspaceAccessToken,
  googleProvider,
  setWorkspaceAccessToken,
} from './firebase';
import {
  adjustProductStockCloud,
  deleteAccountingEntryCloud,
  deleteDocumentCloud,
  deleteProductCloud,
  loadUserCloudData,
  sanitizeFirestoreId,
  syncLocalSnapshotToCloud,
  upsertAccountingEntryCloud,
  upsertCompanyProfile,
  upsertDocumentCloud,
  upsertProduct,
} from './services/firestoreSync';
import {
  FileText,
  Package,
  Clock,
  Settings,
  Download,
  Printer,
  Scale,
  Cloud,
  CloudUpload,
  LogOut,
  Loader2,
  FolderOpen,
} from 'lucide-react';

const STORAGE_KEYS = {
  COMPANY: 'spark3_erp_company_v1',
  PRODUCTS: 'spark3_erp_products_v1',
  CURRENT_DOC: 'spark3_erp_current_doc_v1',
  HISTORY: 'spark3_erp_history_v1',
  ACCOUNTING: 'spark3_erp_accounting_v1',
};

export default function App() {
  // 1. Persistent State initialized from localStorage
  const [company, setCompany] = useState<CompanyProfile>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.COMPANY);
      return saved ? JSON.parse(saved) : DEFAULT_COMPANY;
    } catch {
      return DEFAULT_COMPANY;
    }
  });

  const [products, setProducts] = useState<Product[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.PRODUCTS);
      return saved ? JSON.parse(saved) : INITIAL_PRODUCTS;
    } catch {
      return INITIAL_PRODUCTS;
    }
  });

  const [currentDoc, setCurrentDoc] = useState<DocumentData>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.CURRENT_DOC);
      return saved ? JSON.parse(saved) : INITIAL_SAMPLE_QUOTATION;
    } catch {
      return INITIAL_SAMPLE_QUOTATION;
    }
  });

  const [docHistory, setDocHistory] = useState<DocumentData[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.HISTORY);
      if (saved) return JSON.parse(saved);
      // Pre-seed with Quotation, Purchase Order, and Proforma Invoice templates
      return [INITIAL_SAMPLE_QUOTATION, INITIAL_SAMPLE_PO, INITIAL_SAMPLE_PROFORMA];
    } catch {
      return [INITIAL_SAMPLE_QUOTATION, INITIAL_SAMPLE_PO, INITIAL_SAMPLE_PROFORMA];
    }
  });

  const [accountingEntries, setAccountingEntries] = useState<AccountingEntry[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.ACCOUNTING);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Navigation Tab: 'EDITOR' | 'INVENTORY' | 'HISTORY' | 'ACCOUNTING' | 'SETTINGS'
  const [activeTab, setActiveTab] = useState<'EDITOR' | 'INVENTORY' | 'HISTORY' | 'ACCOUNTING' | 'SETTINGS'>('EDITOR');

  // Modal State
  const [isAddProductModalOpen, setIsAddProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isDriveModalOpen, setIsDriveModalOpen] = useState(false);

  // Firebase Auth & Cloud Sync State
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [driveAccessToken, setDriveAccessToken] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [cloudNotice, setCloudNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const cloudIdsRef = useRef<{
    hasProfile: boolean;
    products: Set<string>;
    documents: Set<string>;
    accounting: Set<string>;
  }>({
    hasProfile: false,
    products: new Set(),
    documents: new Set(),
    accounting: new Set(),
  });

  const showNotice = (type: 'ok' | 'err', text: string) => {
    setCloudNotice({ type, text });
    window.setTimeout(() => {
      setCloudNotice((prev) => (prev?.text === text ? null : prev));
    }, type === 'err' ? 12000 : 4000);
  };

  // Subscribe to Firebase Auth changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        clearWorkspaceAccessToken();
        setDriveAccessToken(null);
        cloudIdsRef.current = {
          hasProfile: false,
          products: new Set(),
          documents: new Set(),
          accounting: new Set(),
        };
        return;
      }

      if (!nextUser.emailVerified) {
        showNotice('err', 'Please verify your Google email to enable cloud sync.');
        return;
      }

      setIsSyncing(true);
      try {
        const cloud = await loadUserCloudData(nextUser.uid);
        cloudIdsRef.current = {
          hasProfile: cloud.company !== null,
          products: new Set(cloud.products.map((p) => sanitizeFirestoreId(p.id, 'prod'))),
          documents: new Set(cloud.documents.map((d) => sanitizeFirestoreId(d.id, 'doc'))),
          accounting: new Set(cloud.accountingEntries.map((a) => sanitizeFirestoreId(a.id, 'acc'))),
        };

        if (cloud.hasCloudData) {
          if (cloud.company) {
            setCompany((prev) => ({
              ...prev,
              ...cloud.company,
              // Keep base64 logo & signature locally to stay inside free-tier limits
              logoUrl: prev.logoUrl,
              signatureUrl: prev.signatureUrl,
            }));
          }
          if (cloud.products.length > 0) setProducts(cloud.products);
          if (cloud.documents.length > 0) setDocHistory(cloud.documents);
          if (cloud.accountingEntries.length > 0) setAccountingEntries(cloud.accountingEntries);
          showNotice('ok', 'Cloud data loaded.');
        } else {
          showNotice('ok', 'Signed in. Click "Sync Local" to back up your data.');
        }
      } catch (err) {
        console.error('Cloud load failed', err);
        showNotice('err', 'Could not load cloud data. Working locally.');
      } finally {
        setIsSyncing(false);
      }
    });
    return unsubscribe;
  }, []);

  const handleGoogleSignIn = async (): Promise<string | null> => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      const accessToken = credential?.accessToken || null;
      if (accessToken) {
        setWorkspaceAccessToken(accessToken);
        setDriveAccessToken(accessToken);
      }
      return accessToken;
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
          ? err.code
          : '';
      console.error('Google Sign-In failed', code, err);
      if (code === 'auth/unauthorized-domain') {
        const host = window.location.hostname;
        showNotice(
          'err',
          `Domain "${host}" is not authorized. Add it in Firebase Console → Authentication → Settings → Authorized domains.`
        );
      } else if (code === 'auth/popup-blocked') {
        showNotice(
          'err',
          'Browser blocked the sign-in popup. Allow popups for this site in your address bar and try again.'
        );
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        showNotice('err', 'Sign-in popup was closed before completing.');
      } else if (code === 'auth/operation-not-allowed') {
        showNotice('err', 'Google Sign-In is disabled in Firebase Authentication settings.');
      } else if (code === 'auth/network-request-failed') {
        showNotice('err', 'Network error during sign-in. Check your internet connection and try again.');
      } else {
        showNotice('err', `Sign-in failed${code ? ` (${code})` : ''}. Check browser console for details.`);
      }
      return null;
    }
  };

  const handleDriveTokenExpired = () => {
    clearWorkspaceAccessToken();
    setDriveAccessToken(null);
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      clearWorkspaceAccessToken();
      setDriveAccessToken(null);
      showNotice('ok', 'Signed out. Data stays saved in this browser.');
    } catch (err) {
      console.error('Sign out failed', err);
    }
  };

  const handleSyncAllLocalToCloud = async () => {
    if (!user || !user.emailVerified) return;
    setIsSyncing(true);
    try {
      const updatedIds = await syncLocalSnapshotToCloud(
        user.uid,
        company,
        products,
        docHistory,
        accountingEntries,
        cloudIdsRef.current
      );
      cloudIdsRef.current = {
        hasProfile: true,
        ...updatedIds,
      };
      showNotice('ok', 'All data backed up to Firebase.');
    } catch (err) {
      console.error('Cloud backup failed', err);
      showNotice('err', 'Backup failed. Please try again.');
    } finally {
      setIsSyncing(false);
    }
  };

  // Helper to persist company profile changes to local + Firestore
  const handleSaveCompanyProfile = (nextCompany: CompanyProfile) => {
    setCompany(nextCompany);
    if (user && user.emailVerified) {
      upsertCompanyProfile(user.uid, nextCompany, cloudIdsRef.current.hasProfile)
        .then(() => {
          cloudIdsRef.current.hasProfile = true;
        })
        .catch((err) => {
          console.error('Company sync failed', err);
          showNotice('err', 'Company saved locally; cloud sync failed.');
        });
    }
  };

  // 2. Persist to localStorage on state changes
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.COMPANY, JSON.stringify(company));
  }, [company]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(products));
  }, [products]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.CURRENT_DOC, JSON.stringify(currentDoc));
  }, [currentDoc]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(docHistory));
  }, [docHistory]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.ACCOUNTING, JSON.stringify(accountingEntries));
  }, [accountingEntries]);

  // Accounting Handlers
  const handleSaveAccountingEntry = (entry: AccountingEntry) => {
    setAccountingEntries((prev) => {
      const idx = prev.findIndex((e) => e.id === entry.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = entry;
        return copy;
      }
      return [entry, ...prev];
    });

    if (user && user.emailVerified) {
      const cleanId = sanitizeFirestoreId(entry.id, 'acc');
      const exists = cloudIdsRef.current.accounting.has(cleanId);
      upsertAccountingEntryCloud(user.uid, entry, exists)
        .then((savedId) => {
          cloudIdsRef.current.accounting.add(savedId);
        })
        .catch((err) => {
          console.error('Accounting entry sync failed', err);
          showNotice('err', 'Entry saved locally; cloud sync failed.');
        });
    }
  };

  const handleImportAccountingEntries = (newEntries: AccountingEntry[]) => {
    const existingDocIds = new Set(accountingEntries.map((e) => e.sourceDocId).filter(Boolean));
    const deduped = newEntries.filter(
      (e) => !e.sourceDocId || !existingDocIds.has(e.sourceDocId)
    );
    if (deduped.length === 0) return;

    setAccountingEntries((prev) => [...deduped, ...prev]);

    if (user && user.emailVerified) {
      Promise.all(
        deduped.map((entry) => {
          const cleanId = sanitizeFirestoreId(entry.id, 'acc');
          const exists = cloudIdsRef.current.accounting.has(cleanId);
          return upsertAccountingEntryCloud(user.uid, entry, exists).then((savedId) => {
            cloudIdsRef.current.accounting.add(savedId);
          });
        })
      ).catch((err) => {
        console.error('Accounting import sync failed', err);
        showNotice('err', 'Entries imported locally; cloud sync failed.');
      });
    }
  };

  const handleDeleteAccountingEntry = (entryId: string) => {
    setAccountingEntries((prev) => prev.filter((e) => e.id !== entryId));
    if (user && user.emailVerified) {
      const cleanId = sanitizeFirestoreId(entryId, 'acc');
      deleteAccountingEntryCloud(user.uid, entryId)
        .then(() => {
          cloudIdsRef.current.accounting.delete(cleanId);
        })
        .catch((err) => {
          console.error('Accounting delete sync failed', err);
        });
    }
  };

  // Inventory Handlers
  const handleOpenAddProduct = () => {
    setEditingProduct(null);
    setIsAddProductModalOpen(true);
  };

  const handleOpenEditProduct = (prod: Product) => {
    setEditingProduct(prod);
    setIsAddProductModalOpen(true);
  };

  const handleSaveProduct = async (product: Product, syncToGoogleSheet: boolean) => {
    setProducts((prev) => {
      const idx = prev.findIndex((p) => p.id === product.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = product;
        return copy;
      }
      return [product, ...prev];
    });

    if (user && user.emailVerified) {
      const cleanId = sanitizeFirestoreId(product.id, 'prod');
      const exists = cloudIdsRef.current.products.has(cleanId);
      upsertProduct(user.uid, product, exists)
        .then((savedId) => {
          cloudIdsRef.current.products.add(savedId);
        })
        .catch((err) => {
          console.error('Product sync failed', err);
          showNotice('err', 'Product saved locally; cloud sync failed.');
        });
    }

    if (syncToGoogleSheet && company.googleAppsScriptUrl) {
      try {
        await fetch(company.googleAppsScriptUrl, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'SAVE_PRODUCT',
            product,
          }),
        });
      } catch (e) {
        console.error('Failed to sync product to Google Sheets', e);
      }
    }
  };

  const handleDeleteProduct = (productId: string) => {
    setProducts((prev) => prev.filter((p) => p.id !== productId));
    if (user && user.emailVerified) {
      const cleanId = sanitizeFirestoreId(productId, 'prod');
      deleteProductCloud(user.uid, productId)
        .then(() => {
          cloudIdsRef.current.products.delete(cleanId);
        })
        .catch((err) => {
          console.error('Product delete sync failed', err);
        });
    }
  };

  const handleQuickAdjustStock = (productId: string, deltaLtrs: number) => {
    const today = new Date().toISOString().split('T')[0];
    const target = products.find((p) => p.id === productId);
    if (!target) return;
    const nextStock = Math.max(0, target.stockLtrs + deltaLtrs);

    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId ? { ...p, stockLtrs: nextStock, lastUpdated: today } : p
      )
    );

    if (user && user.emailVerified) {
      const cleanId = sanitizeFirestoreId(productId, 'prod');
      if (cloudIdsRef.current.products.has(cleanId)) {
        adjustProductStockCloud(user.uid, productId, nextStock, today).catch((err) => {
          console.error('Quick stock sync failed', err);
        });
      }
    }
  };

  const handleAddProductToCurrentDoc = (product: Product) => {
    const newItem = {
      id: `it-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      productId: product.id,
      description: product.name,
      hsn: product.hsn || '3209190',
      quantity: 100,
      unit: 'LTR',
      packagingDrumSize: product.packagingSizes?.[0] || '20L',
      rate: product.sellingPrice,
      gstRate: 18,
      amount: 100 * product.sellingPrice,
    };

    setCurrentDoc((prev) => ({
      ...prev,
      items: [...prev.items, newItem],
    }));

    setActiveTab('EDITOR');
  };

  const handleImportProducts = (imported: Partial<Product>[]) => {
    const completeProducts: Product[] = imported.map((p, idx) => ({
      id: p.id || `imp-${Date.now()}-${idx}`,
      name: p.name || 'Industrial Paint Item',
      category: p.category || 'Silicates & Primers',
      hsn: p.hsn || '3209190',
      costPrice: p.costPrice || 200,
      sellingPrice: p.sellingPrice || 250,
      packagingSizes: p.packagingSizes || ['10L', '20L'],
      stockLtrs: p.stockLtrs || 100,
      minStockAlert: p.minStockAlert || 50,
    }));

    setProducts((prev) => [...completeProducts, ...prev]);

    if (user && user.emailVerified) {
      Promise.all(
        completeProducts.map((prod) => {
          const cleanId = sanitizeFirestoreId(prod.id, 'prod');
          const exists = cloudIdsRef.current.products.has(cleanId);
          return upsertProduct(user.uid, prod, exists).then((savedId) => {
            cloudIdsRef.current.products.add(savedId);
          });
        })
      ).catch((err) => {
        console.error('Imported products sync failed', err);
        showNotice('err', 'Products imported locally; cloud sync failed.');
      });
    }
  };

  const handleSyncAllProductsToSheets = async () => {
    if (!company.googleAppsScriptUrl) throw new Error('No Google Apps Script URL configured.');
    await fetch(company.googleAppsScriptUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'SYNC_ALL_PRODUCTS',
        products,
        timestamp: new Date().toISOString(),
      }),
    });
  };

  // Document Handlers
  const handleSaveToHistory = (docToSave: DocumentData) => {
    const savedDoc: DocumentData = { ...docToSave, createdAt: new Date().toISOString() };
    setDocHistory((prev) => {
      const idx = prev.findIndex((d) => d.id === docToSave.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = savedDoc;
        return copy;
      }
      return [savedDoc, ...prev];
    });

    if (user && user.emailVerified) {
      const cleanId = sanitizeFirestoreId(savedDoc.id, 'doc');
      const exists = cloudIdsRef.current.documents.has(cleanId);
      upsertDocumentCloud(user.uid, savedDoc, exists)
        .then((savedId) => {
          cloudIdsRef.current.documents.add(savedId);
        })
        .catch((err) => {
          console.error('Document sync failed', err);
          showNotice('err', 'Document saved locally; cloud sync failed.');
        });
    }
  };

  const handleSyncDocToSheets = async (doc: DocumentData) => {
    if (!company.googleAppsScriptUrl) throw new Error('No Google Apps Script URL configured in Settings.');
    const subtotal = doc.items.reduce((s, it) => s + it.quantity * it.rate, 0);
    const finalAmt = subtotal * 1.18 - (doc.advancePaid || 0) + (doc.roundOff || 0);

    await fetch(company.googleAppsScriptUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'SAVE_DOCUMENT',
        document: {
          docType: doc.docType,
          docNumber: doc.docNumber,
          date: doc.date,
          partyName: doc.partyName,
          partyGstin: doc.partyGstin,
          stateName: doc.stateName,
          finalAmount: finalAmt,
          itemsCount: doc.items.length,
        },
      }),
    });
  };

  const handleLoadFromHistory = (doc: DocumentData) => {
    setCurrentDoc(doc);
    setActiveTab('EDITOR');
  };

  const handleDuplicateDoc = (doc: DocumentData) => {
    let prefix = 'SE/26-27/QT/';
    if (doc.docType === 'TAX_INVOICE') prefix = 'SE/26-27/INV/';
    else if (doc.docType === 'PURCHASE_ORDER') prefix = 'SE/26-27/PO/';
    else if (doc.docType === 'PROFORMA_INVOICE') prefix = 'S3E/26-27/';

    const newNumber = `${prefix}${String(docHistory.length + 1).padStart(2, '0')}`;

    const duplicated: DocumentData = {
      ...doc,
      id: `doc-${Date.now()}`,
      docNumber: newNumber,
      date: new Date().toISOString().split('T')[0],
      advancePaid: 0,
      roundOff: 0,
    };

    setCurrentDoc(duplicated);
    setActiveTab('EDITOR');
  };

  const handleDeleteHistoryDoc = (docId: string) => {
    setDocHistory((prev) => prev.filter((d) => d.id !== docId));
    if (user && user.emailVerified) {
      const cleanId = sanitizeFirestoreId(docId, 'doc');
      deleteDocumentCloud(user.uid, docId)
        .then(() => {
          cloudIdsRef.current.documents.delete(cleanId);
        })
        .catch((err) => {
          console.error('Document delete sync failed', err);
        });
    }
  };

  const handleDownloadStandaloneHtml = () => {
    const html = generateStandaloneHtml(company, products, currentDoc);
    downloadFile('Spark_ERP.html', html, 'text/html;charset=utf-8;');
  };

  // Low Stock Count
  const lowStockCount = products.filter((p) => p.stockLtrs <= p.minStockAlert).length;

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col selection:bg-amber-500 selection:text-white">
      {/* 1. TOP HEADER / APP BAR */}
      <header className="bg-slate-900 text-white shadow-md border-b border-slate-800 no-print sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Brand Info */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-600 to-amber-400 flex items-center justify-center shadow-lg font-black text-white text-base">
              S3
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-extrabold text-base tracking-wider uppercase text-white">
                  {company.name}
                </h1>
                <span className="text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 px-1.5 py-0.5 rounded">
                  GSTIN: {company.gstin}
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Industrial Paints, Primers, Silicates & Thinners GST Billing ERP
              </p>
            </div>
          </div>

          {/* Top Quick Actions */}
          <div className="flex flex-wrap items-center gap-2">
            {authReady && !user && (
              <button
                onClick={handleGoogleSignIn}
                title="Sign in with Google to sync data with Firebase"
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 flex items-center gap-1.5 transition-colors shadow-xs"
              >
                <Cloud className="w-3.5 h-3.5 text-sky-400" />
                <span>Sign in</span>
              </button>
            )}

            {user && (
              <div className="flex items-center gap-1.5 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1">
                <button
                  onClick={handleSyncAllLocalToCloud}
                  disabled={isSyncing}
                  title={`Back up local data to Firebase (${user.email || 'Account'})`}
                  className="text-xs font-semibold text-sky-300 hover:text-sky-200 flex items-center gap-1.5 px-1 disabled:opacity-50"
                >
                  {isSyncing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CloudUpload className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden sm:inline">Sync Local</span>
                </button>
                <span className="w-px h-3.5 bg-slate-700" />
                <button
                  onClick={handleSignOut}
                  title={`Sign out (${user.email || ''})`}
                  className="text-slate-300 hover:text-white p-0.5 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <button
              onClick={() => setIsDriveModalOpen(true)}
              title="Save data to Google Drive as Google Sheets or Google Docs"
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white border border-emerald-600 flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Save to Drive</span>
            </button>

            <button
              onClick={handleDownloadStandaloneHtml}
              title="Download standalone offline single-file Spark_ERP.html"
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <Download className="w-3.5 h-3.5 text-amber-400" />
              <span>Spark_ERP.html</span>
            </button>

            <button
              onClick={() => window.print()}
              title="Print Current Document"
              className="px-3 py-1.5 text-xs font-bold rounded-lg bg-amber-600 hover:bg-amber-700 text-white flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print A4</span>
            </button>
          </div>
        </div>

        {cloudNotice && (
          <div
            className={`px-4 py-1.5 text-xs font-medium text-center border-t ${
              cloudNotice.type === 'ok'
                ? 'bg-emerald-950/90 text-emerald-200 border-emerald-800/60'
                : 'bg-red-950/90 text-red-200 border-red-800/60'
            }`}
          >
            {cloudNotice.text}
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="bg-slate-950/80 border-t border-slate-800/80 px-4 sm:px-6">
          <div className="max-w-7xl mx-auto flex items-center gap-1 overflow-x-auto py-1">
            <button
              onClick={() => setActiveTab('EDITOR')}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-2 whitespace-nowrap ${
                activeTab === 'EDITOR'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <FileText className="w-4 h-4" />
              <span>Quotation & Tax Invoice Studio</span>
              <span className="text-[10px] bg-black/30 px-1.5 py-0.5 rounded font-mono">
                {currentDoc.docNumber}
              </span>
            </button>

            <button
              onClick={() => setActiveTab('INVENTORY')}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-2 whitespace-nowrap ${
                activeTab === 'INVENTORY'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Package className="w-4 h-4" />
              <span>Stock Inventory</span>
              <span className="text-[10px] bg-slate-800 px-1.5 py-0.5 rounded-full font-mono">
                {products.length}
              </span>
              {lowStockCount > 0 && (
                <span className="text-[10px] bg-red-500 text-white font-bold px-1.5 py-0.5 rounded-full">
                  {lowStockCount} low
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveTab('HISTORY')}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-2 whitespace-nowrap ${
                activeTab === 'HISTORY'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>Document History</span>
              <span className="text-[10px] bg-slate-800 px-1.5 py-0.5 rounded-full font-mono">
                {docHistory.length}
              </span>
            </button>

            <button
              onClick={() => setActiveTab('ACCOUNTING')}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-2 whitespace-nowrap ${
                activeTab === 'ACCOUNTING'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Scale className="w-4 h-4" />
              <span>Accounting &amp; P&amp;L</span>
              <span className="text-[10px] bg-slate-800 px-1.5 py-0.5 rounded-full font-mono">
                {accountingEntries.length}
              </span>
            </button>

            <button
              onClick={() => setActiveTab('SETTINGS')}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-2 whitespace-nowrap ${
                activeTab === 'SETTINGS'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Settings className="w-4 h-4" />
              <span>Settings & Bank Details</span>
            </button>
          </div>
        </div>
      </header>

      {/* 2. MAIN WORKSPACE */}
      <main className="flex-1 max-w-7xl mx-auto w-full p-4 sm:p-6">
        {activeTab === 'EDITOR' && (
          <DocumentEditorView
            currentDoc={currentDoc}
            onChangeDoc={setCurrentDoc}
            company={company}
            products={products}
            onSaveToHistory={handleSaveToHistory}
            onSyncDocToSheets={handleSyncDocToSheets}
          />
        )}

        {activeTab === 'INVENTORY' && (
          <StockInventoryView
            products={products}
            onAddProduct={handleOpenAddProduct}
            onEditProduct={handleOpenEditProduct}
            onDeleteProduct={handleDeleteProduct}
            onQuickAdjustStock={handleQuickAdjustStock}
            onAddToQuotation={handleAddProductToCurrentDoc}
            onImportProducts={handleImportProducts}
            googleAppsScriptUrl={company.googleAppsScriptUrl}
            onSyncAllToGoogleSheets={handleSyncAllProductsToSheets}
          />
        )}

        {activeTab === 'HISTORY' && (
          <DocumentHistoryView
            documents={docHistory}
            onLoadDocument={handleLoadFromHistory}
            onDuplicateDocument={handleDuplicateDoc}
            onDeleteDocument={handleDeleteHistoryDoc}
          />
        )}

        {activeTab === 'ACCOUNTING' && (
          <AccountingView
            entries={accountingEntries}
            onSaveEntry={handleSaveAccountingEntry}
            onImportEntries={handleImportAccountingEntries}
            onDeleteEntry={handleDeleteAccountingEntry}
            documents={docHistory}
            products={products}
            company={company}
          />
        )}

        {activeTab === 'SETTINGS' && (
          <SettingsView
            company={company}
            onSaveCompany={handleSaveCompanyProfile}
            products={products}
            currentDoc={currentDoc}
          />
        )}
      </main>

      {/* 3. MODALS */}
      <AddProductModal
        isOpen={isAddProductModalOpen}
        onClose={() => setIsAddProductModalOpen(false)}
        onSave={handleSaveProduct}
        editingProduct={editingProduct}
        googleAppsScriptUrl={company.googleAppsScriptUrl}
      />

      <GoogleDriveModal
        isOpen={isDriveModalOpen}
        onClose={() => setIsDriveModalOpen(false)}
        accessToken={driveAccessToken}
        userEmail={user?.email || null}
        onConnectGoogle={handleGoogleSignIn}
        onTokenExpired={handleDriveTokenExpired}
        company={company}
        products={products}
        currentDoc={currentDoc}
        docHistory={docHistory}
        accountingEntries={accountingEntries}
      />
    </div>
  );
}
