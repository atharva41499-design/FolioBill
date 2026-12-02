import { BookmarkPlus, Printer } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { GuidedInvoiceWizard } from './components/GuidedInvoiceWizard';
import { InvoicePreview } from './components/InvoicePreview';
import { SavedInvoicesPanel } from './components/SavedInvoicesPanel';
import { TopBar } from './components/TopBar';
import { useAuth } from './context/AuthContext';
import {
  TEMPLATE_OPTIONS,
  createBlankInvoice,
  createInfluencerSampleInvoice,
  createSmallBusinessSampleInvoice,
} from './data/presets';
import {
  deleteInvoiceFromFirestore,
  loadUserSettings,
  saveInvoiceToFirestore,
  saveUserSettings,
  subscribeUserInvoices,
  tagInvoiceStatusInFirestore,
} from './lib/firestoreVault';
import type {
  BankDetails,
  InvoiceData,
  InvoiceStatus,
  SenderProfile,
  TemplateId,
  ThemeMode,
  WizardStep,
  WorkspaceView,
} from './types/invoice';
import { incrementInvoiceNumber } from './utils/invoiceMath';
import {
  buildInvoicePdfBlob,
  canShareFiles,
  copyInvoiceImageToClipboard,
  exportInvoiceElementToPdf,
} from './utils/pdfExport';
import {
  loadDefaultCountryCode,
  loadDraftInvoice,
  loadSavedBankDetails,
  loadSavedInvoices,
  loadSavedSenderProfile,
  loadThemeMode,
  saveBankDetails,
  saveDefaultCountryCode,
  saveDraftInvoice,
  saveInvoicesList,
  saveSenderProfile,
  saveThemeMode,
} from './utils/storage';

export default function App() {
  const {
    user,
    authReady,
    isSigningIn,
    authError,
    clearAuthError,
    signInWithGoogle,
    signOutUser,
  } = useAuth();

  const [theme, setTheme] = useState<ThemeMode>(() => loadThemeMode());
  const [savedBank, setSavedBank] = useState<BankDetails>(() =>
    loadSavedBankDetails()
  );
  const [savedSender, setSavedSender] = useState<SenderProfile>(() =>
    loadSavedSenderProfile()
  );
  const [savedInvoices, setSavedInvoices] = useState<InvoiceData[]>(() =>
    loadSavedInvoices()
  );
  const [defaultCountryCode, setDefaultCountryCode] = useState<string>(() =>
    loadDefaultCountryCode()
  );

  const [invoice, setInvoice] = useState<InvoiceData>(() => {
    const draft = loadDraftInvoice();
    if (draft) return draft;
    return createBlankInvoice(loadSavedBankDetails(), loadSavedSenderProfile());
  });

  const [view, setView] = useState<WorkspaceView>('builder');
  const [step, setStep] = useState<WizardStep>(1);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [firestoreError, setFirestoreError] = useState<Error | null>(null);

  const exportSheetRef = useRef<HTMLDivElement | null>(null);

  if (firestoreError) {
    throw firestoreError;
  }

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveThemeMode(theme);
  }, [theme]);

  useEffect(() => {
    if (authError) {
      showToast(authError);
      clearAuthError();
    }
  }, [authError, clearAuthError]);

  useEffect(() => {
    saveDraftInvoice(invoice);
  }, [invoice]);

  // Sync user's Firestore settings & saved/exported invoices when signed in
  useEffect(() => {
    if (!authReady) return;

    if (!user || !user.emailVerified) {
      setSavedInvoices(loadSavedInvoices());
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        const remoteSettings = await loadUserSettings(user.uid);
        if (cancelled) return;
        if (remoteSettings) {
          setSavedBank(remoteSettings.bank);
          setSavedSender(remoteSettings.sender);
          setDefaultCountryCode(remoteSettings.defaultCountryCode);
          setTheme(remoteSettings.themePreference);
          saveBankDetails(remoteSettings.bank);
          saveSenderProfile(remoteSettings.sender);
          saveDefaultCountryCode(remoteSettings.defaultCountryCode);

          // Hydrate blank current draft if user hasn't entered bank/sender yet
          setInvoice((prev) => {
            const hasLocalBank =
              prev.bank.bankName.trim() || prev.bank.accountNumber.trim();
            const hasLocalSender = prev.sender.businessName.trim();
            return {
              ...prev,
              bank: hasLocalBank ? prev.bank : remoteSettings.bank,
              sender: hasLocalSender ? prev.sender : remoteSettings.sender,
            };
          });
        }
      } catch (err) {
        if (!cancelled) {
          setFirestoreError(
            err instanceof Error ? err : new Error(String(err))
          );
        }
      }
    })();

    const unsubscribe = subscribeUserInvoices(
      user.uid,
      (remoteInvoices) => {
        if (!cancelled) {
          setSavedInvoices(remoteInvoices);
        }
      },
      (err) => {
        if (!cancelled) {
          setFirestoreError(err);
        }
      }
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [authReady, user]);

  const handleToggleTheme = () => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (user && user.emailVerified) {
      void saveUserSettings(user.uid, {
        defaultCountryCode,
        themePreference: next,
        bank: savedBank,
        sender: savedSender,
      }).catch((err) => {
        setFirestoreError(err instanceof Error ? err : new Error(String(err)));
      });
    }
  };

  const handleSaveBankAndSenderDefaults = () => {
    saveBankDetails(invoice.bank);
    saveSenderProfile(invoice.sender);
    setSavedBank(invoice.bank);
    setSavedSender(invoice.sender);

    if (user && user.emailVerified) {
      void saveUserSettings(user.uid, {
        defaultCountryCode,
        themePreference: theme,
        bank: invoice.bank,
        sender: invoice.sender,
      })
        .then(() => showToast('Bank & profile defaults saved to your account.'))
        .catch((err) => {
          setFirestoreError(err instanceof Error ? err : new Error(String(err)));
        });
    } else {
      showToast('Your bank & business details are saved.');
    }
  };

  const persistInvoiceRecord = async (record: InvoiceData): Promise<void> => {
    setSavedInvoices((prev) => {
      const exists = prev.some((item) => item.id === record.id);
      const next = exists
        ? prev.map((item) => (item.id === record.id ? record : item))
        : [record, ...prev];
      if (!user) {
        saveInvoicesList(next);
      }
      return next;
    });

    if (user && user.emailVerified) {
      try {
        await saveInvoiceToFirestore(user.uid, record);
      } catch (err) {
        setFirestoreError(err instanceof Error ? err : new Error(String(err)));
      }
    }
  };

  const handleCreateBlank = () => {
    const nextNumber = incrementInvoiceNumber(invoice.invoiceNumber);
    const effectiveSender = savedSender.logoDataUrl
      ? savedSender
      : { ...savedSender, logoDataUrl: invoice.sender.logoDataUrl };
    const blank = createBlankInvoice(
      savedBank,
      effectiveSender,
      nextNumber,
      invoice.templateId,
      invoice.accentColor,
      invoice.customAccentHex,
      invoice.surfaceTone
    );
    setInvoice(blank);
    setView('builder');
    setStep(1);
    showToast('Started a fresh blank invoice.');
  };

  const handleLoadCreatorSample = () => {
    const effectiveSender = savedSender.logoDataUrl
      ? savedSender
      : { ...savedSender, logoDataUrl: invoice.sender.logoDataUrl };
    const sample = createInfluencerSampleInvoice(savedBank, effectiveSender);
    setInvoice(sample);
    setView('builder');
    setStep(4);
    showToast('Loaded Creator sample — customize any step or export.');
  };

  const handleLoadBusinessSample = () => {
    const effectiveSender = savedSender.logoDataUrl
      ? savedSender
      : { ...savedSender, logoDataUrl: invoice.sender.logoDataUrl };
    const sample = createSmallBusinessSampleInvoice(savedBank, effectiveSender);
    setInvoice(sample);
    setView('builder');
    setStep(4);
    showToast('Loaded Small Business sample — customize any step or export.');
  };

  const handleSaveToHistory = () => {
    const stamped: InvoiceData = {
      ...invoice,
      updatedAt: new Date().toISOString(),
    };
    setInvoice(stamped);
    void persistInvoiceRecord(stamped).then(() => {
      showToast(`Saved ${stamped.invoiceNumber || 'invoice'}.`);
    });
  };

  const handleLoadSavedInvoice = (record: InvoiceData) => {
    setInvoice(record);
    setView('builder');
    setStep(4);
    showToast(`Opened ${record.invoiceNumber || 'invoice'}.`);
  };

  const handleDuplicateSaved = (record: InvoiceData) => {
    const copy: InvoiceData = {
      ...record,
      id: `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      invoiceNumber: incrementInvoiceNumber(record.invoiceNumber),
      status: 'draft',
      exportedAt: '',
      paidAt: '',
      updatedAt: new Date().toISOString(),
    };
    void persistInvoiceRecord(copy);
    setInvoice(copy);
    setView('builder');
    setStep(3);
    showToast(`Duplicated as ${copy.invoiceNumber}.`);
  };

  const handleDeleteSaved = (id: string) => {
    setSavedInvoices((prev) => {
      const next = prev.filter((item) => item.id !== id);
      if (!user) {
        saveInvoicesList(next);
      }
      return next;
    });

    if (user && user.emailVerified) {
      void deleteInvoiceFromFirestore(user.uid, id).catch((err) => {
        setFirestoreError(err instanceof Error ? err : new Error(String(err)));
      });
    }
    showToast('Invoice deleted.');
  };

  const handleUpdateSavedStatus = (id: string, status: InvoiceStatus) => {
    const nowIso = new Date().toISOString();
    setSavedInvoices((prev) => {
      const next = prev.map((item) =>
        item.id === id
          ? {
              ...item,
              status,
              paidAt: status === 'paid' ? nowIso : '',
              updatedAt: nowIso,
            }
          : item
      );
      if (!user) {
        saveInvoicesList(next);
      }
      return next;
    });

    if (invoice.id === id) {
      setInvoice((prev) => ({
        ...prev,
        status,
        paidAt: status === 'paid' ? nowIso : '',
      }));
    }

    if (user && user.emailVerified) {
      void tagInvoiceStatusInFirestore(user.uid, id, status).catch((err) => {
        setFirestoreError(err instanceof Error ? err : new Error(String(err)));
      });
    }
    showToast(
      status === 'paid' ? 'Tagged invoice as Paid.' : `Marked as ${status}.`
    );
  };

  const autoSaveExportedInvoice = async (markSent = false) => {
    const nowIso = new Date().toISOString();
    const nextStatus: InvoiceStatus =
      invoice.status === 'paid'
        ? 'paid'
        : markSent
        ? 'sent'
        : invoice.status;
    const stamped: InvoiceData = {
      ...invoice,
      status: nextStatus,
      exportedAt: nowIso,
      updatedAt: nowIso,
    };
    setInvoice(stamped);
    await persistInvoiceRecord(stamped);
  };

  const isDarkExportSheet =
    invoice.surfaceTone === 'dark' || invoice.templateId === 'nocturne';
  const exportBgHex = isDarkExportSheet ? '#0B1120' : '#ffffff';

  const handleDownloadPdf = async () => {
    if (!exportSheetRef.current || isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      await exportInvoiceElementToPdf(
        exportSheetRef.current,
        invoice.invoiceNumber || 'Invoice',
        { backgroundColor: exportBgHex }
      );
      await autoSaveExportedInvoice(false);
      showToast(`Downloaded & saved ${invoice.invoiceNumber || 'Invoice'}.pdf`);
    } catch {
      showToast('PDF export could not run — opening Print dialog instead.');
      window.print();
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleSharePdfFile = async () => {
    if (!exportSheetRef.current || isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      const { file } = await buildInvoicePdfBlob(
        exportSheetRef.current,
        invoice.invoiceNumber || 'Invoice',
        { backgroundColor: exportBgHex }
      );
      await autoSaveExportedInvoice(true);
      if (canShareFiles(file)) {
        await navigator.share({
          files: [file],
          title: `Invoice ${invoice.invoiceNumber || ''}`,
          text: `Sharing Invoice ${invoice.invoiceNumber || ''}.`,
        });
        showToast('Shared invoice PDF & saved to profile.');
      } else {
        await exportInvoiceElementToPdf(
          exportSheetRef.current,
          invoice.invoiceNumber || 'Invoice',
          { backgroundColor: exportBgHex }
        );
        showToast('Downloaded PDF (system file sharing unavailable in this browser).');
      }
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        showToast('Could not share PDF — try Download PDF instead.');
      }
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleCopyInvoiceImageAndOpenWhatsApp = async (whatsappHref: string) => {
    if (!exportSheetRef.current || isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      await copyInvoiceImageToClipboard(exportSheetRef.current, {
        backgroundColor: exportBgHex,
      });
      await autoSaveExportedInvoice(true);
      showToast('Invoice image copied! Paste in WhatsApp chat to send the card.');
      window.open(whatsappHref, '_blank', 'noopener,noreferrer');
    } catch {
      // Fallback: download PDF and open WhatsApp
      await exportInvoiceElementToPdf(
        exportSheetRef.current,
        invoice.invoiceNumber || 'Invoice',
        { backgroundColor: exportBgHex }
      );
      await autoSaveExportedInvoice(true);
      showToast('PDF downloaded — attach it in the WhatsApp window.');
      window.open(whatsappHref, '_blank', 'noopener,noreferrer');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleDownloadPdfAndOpenLink = async (
    href: string,
    channelLabel: string
  ) => {
    if (!exportSheetRef.current || isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      await exportInvoiceElementToPdf(
        exportSheetRef.current,
        invoice.invoiceNumber || 'Invoice',
        { backgroundColor: exportBgHex }
      );
      await autoSaveExportedInvoice(true);
      showToast(`PDF downloaded — attach it in ${channelLabel} and hit send.`);
      if (href.startsWith('mailto:')) {
        window.location.href = href;
      } else {
        window.open(href, '_blank', 'noopener,noreferrer');
      }
    } catch {
      showToast('Unable to prepare PDF export.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handlePrintPdf = () => {
    void autoSaveExportedInvoice(false);
    window.print();
  };

  const handleCountryCodeChange = (code: string) => {
    setDefaultCountryCode(code);
    saveDefaultCountryCode(code);
    if (user && user.emailVerified) {
      void saveUserSettings(user.uid, {
        defaultCountryCode: code,
        themePreference: theme,
        bank: savedBank,
        sender: savedSender,
      }).catch((err) => {
        setFirestoreError(err instanceof Error ? err : new Error(String(err)));
      });
    }
  };

  return (
    <div
      id="top"
      className="min-h-screen bg-[#F6F7F9] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col transition-colors"
    >
      <TopBar
        view={view}
        savedCount={savedInvoices.length}
        isExportingPdf={isExportingPdf}
        theme={theme}
        user={user}
        isSigningIn={isSigningIn}
        onToggleTheme={handleToggleTheme}
        onSignIn={() => void signInWithGoogle()}
        onSignOut={() => void signOutUser()}
        onSelectView={setView}
        onNewBlank={handleCreateBlank}
        onLoadCreatorSample={handleLoadCreatorSample}
        onLoadBusinessSample={handleLoadBusinessSample}
        onDownloadPdf={() => void handleDownloadPdf()}
      />

      {/* Main Split Studio */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-7">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* Left Pane: Guided 4-Step Wizard or Saved Invoices */}
          <div className="no-print lg:col-span-5">
            {view === 'builder' ? (
              <GuidedInvoiceWizard
                step={step}
                onSelectStep={setStep}
                invoice={invoice}
                onChangeInvoice={setInvoice}
                onSaveBankDefaults={handleSaveBankAndSenderDefaults}
                onSaveInvoiceToHistory={handleSaveToHistory}
                onDownloadPdf={handleDownloadPdf}
                onSharePdfFile={handleSharePdfFile}
                onCopyInvoiceImageAndOpenWhatsApp={
                  handleCopyInvoiceImageAndOpenWhatsApp
                }
                onDownloadPdfAndOpenLink={handleDownloadPdfAndOpenLink}
                onPrintPdf={handlePrintPdf}
                isExportingPdf={isExportingPdf}
                defaultCountryCode={defaultCountryCode}
                onChangeDefaultCountryCode={handleCountryCodeChange}
              />
            ) : (
              <SavedInvoicesPanel
                user={user}
                onSignIn={() => void signInWithGoogle()}
                invoices={savedInvoices}
                activeInvoiceId={invoice.id}
                defaultCountryCode={defaultCountryCode}
                onLoadInvoice={handleLoadSavedInvoice}
                onDuplicateInvoice={handleDuplicateSaved}
                onDeleteInvoice={handleDeleteSaved}
                onUpdateStatus={handleUpdateSavedStatus}
                onCreateBlank={handleCreateBlank}
              />
            )}
          </div>

          {/* Right Pane: Dynamic Live Invoice Preview */}
          <div className="print-only-container lg:col-span-7 space-y-3 lg:sticky lg:top-20">
            <div className="no-print flex flex-wrap items-center justify-between gap-3 px-1">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Live Preview
                </span>
                <span aria-hidden="true">·</span>
                <span>Click any section on the sheet to edit</span>
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="preview-template-quick" className="sr-only">
                  Switch invoice template
                </label>
                <select
                  id="preview-template-quick"
                  value={invoice.templateId}
                  onChange={(e) => {
                    const tpl = e.target.value as TemplateId;
                    setInvoice((prev) => ({
                      ...prev,
                      templateId: tpl,
                      surfaceTone:
                        tpl === 'nocturne'
                          ? 'dark'
                          : prev.templateId === 'nocturne'
                          ? 'light'
                          : prev.surfaceTone,
                    }));
                  }}
                  className="min-h-[34px] px-2.5 py-1 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-600"
                >
                  {TEMPLATE_OPTIONS.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.name}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={handleSaveToHistory}
                  className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  Save
                </button>

                <button
                  type="button"
                  onClick={handlePrintPdf}
                  className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                  Print
                </button>
              </div>
            </div>

            <InvoicePreview
              invoice={invoice}
              onJumpToStep={(targetStep) => {
                setView('builder');
                setStep(targetStep);
              }}
            />
          </div>
        </div>
      </main>

      {/* Dedicated Off-Screen Fixed-Width A4 Export Canvas */}
      <div
        aria-hidden="true"
        className="no-print fixed -left-[9999px] top-0 pointer-events-none"
      >
        <div
          ref={exportSheetRef}
          className={`w-[794px] ${isDarkExportSheet ? 'bg-[#0B1120]' : 'bg-white'}`}
        >
          <InvoicePreview invoice={invoice} forExport={true} />
        </div>
      </div>

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-5 right-5 z-40 px-4 py-2.5 bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium rounded-lg shadow-lg"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
