import React, { useState, useRef } from 'react';
import { CompanyProfile, DocumentData, Product } from '../types/erp';
import { DEFAULT_COMPANY } from '../utils/defaultData';
import { generateStandaloneHtml } from '../utils/generateStandaloneHtml';
import { downloadFile } from '../utils/csvExport';
import {
  Building2,
  Landmark,
  Image as ImageIcon,
  Save,
  Check,
  AlertCircle,
  Download,
  Share2,
  Copy,
  Code2,
  CheckCircle2,
  Upload,
  Trash2,
  RotateCcw,
  Sparkles,
} from 'lucide-react';

interface SettingsViewProps {
  company: CompanyProfile;
  onSaveCompany: (updated: CompanyProfile) => void;
  products: Product[];
  currentDoc: DocumentData;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  company: initialCompany,
  onSaveCompany,
  products,
  currentDoc,
}) => {
  const [profile, setProfile] = useState<CompanyProfile>(initialCompany);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [testStatus, setTestStatus] = useState<string | null>(null);
  const [testingUrl, setTestingUrl] = useState(false);

  const logoInputRef = useRef<HTMLInputElement>(null);
  const signatureInputRef = useRef<HTMLInputElement>(null);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveCompany(profile);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      alert('Logo file size must be less than 2MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      setProfile((prev) => ({ ...prev, logoUrl: dataUrl }));
    };
    reader.readAsDataURL(file);
  };

  const handleSignatureUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      setProfile((prev) => ({ ...prev, signatureUrl: dataUrl }));
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadStandaloneHtml = () => {
    const html = generateStandaloneHtml(profile, products, currentDoc);
    downloadFile('Spark_ERP.html', html, 'text/html;charset=utf-8;');
  };

  const handleResetDefaults = () => {
    if (confirm('Reset company details and bank information to Spark 3 Enterprises defaults?')) {
      setProfile(DEFAULT_COMPANY);
      onSaveCompany(DEFAULT_COMPANY);
    }
  };

  const testGoogleScriptUrl = async () => {
    if (!profile.googleAppsScriptUrl) {
      setTestStatus('Please enter a Google Apps Script Web App URL first.');
      return;
    }

    setTestingUrl(true);
    setTestStatus('Sending test ping to Google Sheet Web App...');

    try {
      // Send a test ping payload
      await fetch(profile.googleAppsScriptUrl, {
        method: 'POST',
        mode: 'no-cors', // Apps Script standard redirect
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'PING',
          appName: 'Spark 3 ERP',
          timestamp: new Date().toISOString(),
        }),
      });

      setTestStatus('Test request dispatched successfully! Check your connected Google Sheet.');
    } catch (err: any) {
      setTestStatus(`Network test error: ${err.message}`);
    } finally {
      setTestingUrl(false);
    }
  };

  const appsScriptCode = `// Google Apps Script code for Spark 3 ERP Integration
// 1. Open Google Sheets -> Extensions -> Apps Script
// 2. Paste this code into Code.gs
// 3. Click 'Deploy' -> 'New deployment' -> Select 'Web app'
// 4. Set 'Execute as': Me, and 'Who has access': Anyone
// 5. Copy the generated Web App URL and paste it in Spark 3 ERP Settings!

function doPost(e) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var data = JSON.parse(e.postData.contents);
    
    if (data.action === "SAVE_PRODUCT") {
      var sheet = ss.getSheetByName("Inventory") || ss.insertSheet("Inventory");
      if (sheet.getLastRow() === 0) {
        sheet.appendRow(["ID", "Product Name", "Category", "HSN", "Cost Rate", "Selling Rate", "Stock Ltrs", "Updated At"]);
      }
      var p = data.product;
      sheet.appendRow([p.id, p.name, p.category, p.hsn, p.costPrice, p.sellingPrice, p.stockLtrs, new Date()]);
    } else if (data.action === "SYNC_ALL_PRODUCTS") {
      var sheet = ss.getSheetByName("Inventory") || ss.insertSheet("Inventory");
      sheet.clearContents();
      sheet.appendRow(["ID", "Product Name", "Category", "HSN", "Cost Rate", "Selling Rate", "Stock Ltrs", "Updated At"]);
      data.products.forEach(function(p) {
        sheet.appendRow([p.id, p.name, p.category, p.hsn, p.costPrice, p.sellingPrice, p.stockLtrs, new Date()]);
      });
    } else if (data.action === "SAVE_DOCUMENT") {
      var docSheet = ss.getSheetByName("Invoices_Quotations") || ss.insertSheet("Invoices_Quotations");
      if (docSheet.getLastRow() === 0) {
        docSheet.appendRow(["Type", "Doc Number", "Date", "Party Name", "GSTIN", "State", "Final Amount", "Created At"]);
      }
      var d = data.document;
      docSheet.appendRow([d.docType, d.docNumber, d.date, d.partyName, d.partyGstin, d.stateName, d.finalAmount, new Date()]);
    }
    
    return ContentService.createTextOutput(JSON.stringify({ status: "success" }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch(error) {
    return ContentService.createTextOutput(JSON.stringify({ status: "error", message: error.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}`;

  const copyAppsScript = () => {
    navigator.clipboard.writeText(appsScriptCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2500);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Building2 className="w-6 h-6 text-amber-600" />
            <span>Settings & Personalization</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure Spark 3 Enterprises profile, custom logos, bank credentials, and Google Sheets synchronization
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="px-3 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadStandaloneHtml}
            className="px-3.5 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow-xs transition-colors flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Spark_ERP.html</span>
          </button>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* 1. Company Profile & Custom Logo */}
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-amber-600" />
              <span>Company Information (Printed on Header of All Bills)</span>
            </h3>
            <span className="text-[11px] font-mono font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded">
              GST: {profile.gstin}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Logo Upload Box */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                Company Logo (Rendered on A4 Print)
              </label>

              <div className="border-2 border-dashed border-slate-300 rounded-xl p-4 flex flex-col items-center justify-center text-center bg-slate-50 min-h-[140px] relative">
                {profile.logoUrl ? (
                  <div className="space-y-2 flex flex-col items-center">
                    <img
                      src={profile.logoUrl}
                      alt="Uploaded Logo"
                      className="max-h-20 object-contain rounded"
                    />
                    <button
                      type="button"
                      onClick={() => setProfile((p) => ({ ...p, logoUrl: '' }))}
                      className="text-xs text-red-600 hover:text-red-700 flex items-center gap-1 font-semibold"
                    >
                      <Trash2 className="w-3 h-3" /> Remove Logo
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <ImageIcon className="w-8 h-8 text-slate-400 mx-auto" />
                    <div className="text-xs text-slate-500">
                      Upload company logo image (PNG/JPEG, max 2MB)
                    </div>
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 rounded-lg hover:bg-slate-100 text-slate-800 shadow-xs"
                    >
                      Choose Logo File
                    </button>
                  </div>
                )}
                <input
                  type="file"
                  ref={logoInputRef}
                  onChange={handleLogoUpload}
                  accept="image/*"
                  className="hidden"
                />
              </div>
            </div>

            {/* Company Info Fields */}
            <div className="md:col-span-2 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Company Legal Name
                </label>
                <input
                  type="text"
                  value={profile.name}
                  onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                  className="w-full px-3 py-2 text-xs font-bold border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 uppercase"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    GSTIN Number
                  </label>
                  <input
                    type="text"
                    value={profile.gstin}
                    onChange={(e) => setProfile({ ...profile, gstin: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 text-xs font-mono font-bold border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 uppercase"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Official Email
                  </label>
                  <input
                    type="email"
                    value={profile.email}
                    onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Address Line 1
                  </label>
                  <input
                    type="text"
                    value={profile.addressLine1}
                    onChange={(e) => setProfile({ ...profile, addressLine1: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Address Line 2 (Landmark)
                  </label>
                  <input
                    type="text"
                    value={profile.addressLine2}
                    onChange={(e) => setProfile({ ...profile, addressLine2: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Area / Colony
                  </label>
                  <input
                    type="text"
                    value={profile.area}
                    onChange={(e) => setProfile({ ...profile, area: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    City, State & PIN Code
                  </label>
                  <input
                    type="text"
                    value={profile.cityStatePin}
                    onChange={(e) => setProfile({ ...profile, cityStatePin: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 2. Bank Details Box (Rendered on Tax Invoices) */}
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Landmark className="w-4 h-4 text-amber-600" />
              <span>Official Bank Account Details (Printed on Tax Invoices)</span>
            </h3>
            <span className="text-xs text-slate-500">Auto-rendered on Tax Invoices</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Bank Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={profile.bankDetails.bankName}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    bankDetails: { ...profile.bankDetails, bankName: e.target.value.toUpperCase() },
                  })
                }
                placeholder="e.g. HDFC BANK LTD"
                className="w-full px-3 py-2 text-xs font-bold border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Account Number <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={profile.bankDetails.accountNo}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    bankDetails: { ...profile.bankDetails, accountNo: e.target.value },
                  })
                }
                placeholder="50200084729103"
                className="w-full px-3 py-2 text-xs font-mono font-bold border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                IFSC Code <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={profile.bankDetails.ifscCode}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    bankDetails: { ...profile.bankDetails, ifscCode: e.target.value.toUpperCase() },
                  })
                }
                placeholder="HDFC0001742"
                className="w-full px-3 py-2 text-xs font-mono font-bold border border-slate-300 rounded-lg uppercase"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Branch Name
              </label>
              <input
                type="text"
                value={profile.bankDetails.branchName}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    bankDetails: { ...profile.bankDetails, branchName: e.target.value },
                  })
                }
                placeholder="Dhar Road, Indore, MP"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                UPI ID (Optional, for instant QR / UPI settlement)
              </label>
              <input
                type="text"
                value={profile.bankDetails.upiId || ''}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    bankDetails: { ...profile.bankDetails, upiId: e.target.value },
                  })
                }
                placeholder="spark3enterprises@okaxis"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Authorized Signatory Text
              </label>
              <input
                type="text"
                value={profile.authorizedSignatoryText}
                onChange={(e) => setProfile({ ...profile, authorizedSignatoryText: e.target.value })}
                placeholder="For Spark 3 Enterprises"
                className="w-full px-3 py-2 text-xs font-bold border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        </div>

        {/* 3. Google Apps Script Integration (Module C) */}
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Share2 className="w-4 h-4 text-emerald-600" />
                <span>Google Sheets Integration via Google Apps Script</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Automatically sync products and generated invoices directly into your Google Sheet
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Google Apps Script Web App URL
            </label>
            <div className="flex gap-2">
              <input
                type="url"
                value={profile.googleAppsScriptUrl || ''}
                onChange={(e) => setProfile({ ...profile, googleAppsScriptUrl: e.target.value })}
                placeholder="https://script.google.com/macros/s/AKfycbx.../exec"
                className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="button"
                onClick={testGoogleScriptUrl}
                disabled={testingUrl}
                className="px-4 py-2 text-xs font-bold rounded-lg border border-emerald-600 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 transition-colors disabled:opacity-50"
              >
                {testingUrl ? 'Testing...' : 'Test Sync'}
              </button>
            </div>
          </div>

          {testStatus && (
            <div className="p-3 text-xs rounded-lg bg-slate-50 border border-slate-200 text-slate-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>{testStatus}</span>
            </div>
          )}

          {/* Copyable Google Apps Script Code block */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Code2 className="w-4 h-4 text-slate-600" />
                <span>Copy-Paste Apps Script Code for your Google Sheet:</span>
              </span>
              <button
                type="button"
                onClick={copyAppsScript}
                className="px-2.5 py-1 text-xs font-semibold rounded-md border border-slate-300 bg-white hover:bg-slate-100 flex items-center gap-1 text-slate-700"
              >
                {copiedCode ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-slate-500" />
                    <span>Copy Code</span>
                  </>
                )}
              </button>
            </div>

            <pre className="text-[11px] font-mono bg-slate-900 text-slate-200 p-3 rounded-lg overflow-x-auto max-h-40 leading-relaxed">
              {appsScriptCode}
            </pre>
          </div>
        </div>

        {/* 4. Standalone File & Save Controls */}
        <div className="flex items-center justify-between bg-slate-50 p-4 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-600">
            All settings are persisted securely in your browser's HTML5 localStorage.
          </div>

          <div className="flex items-center gap-3">
            {savedSuccess && (
              <span className="text-xs font-bold text-emerald-600 flex items-center gap-1">
                <Check className="w-4 h-4" /> Settings Saved!
              </span>
            )}
            <button
              type="submit"
              className="px-6 py-2.5 text-xs font-bold text-white bg-slate-900 hover:bg-black rounded-lg shadow-sm flex items-center gap-1.5 transition-colors"
            >
              <Save className="w-4 h-4" />
              <span>Save All Settings</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
