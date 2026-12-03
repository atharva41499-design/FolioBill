import { AlertTriangle, BookmarkPlus, Printer, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { GuidedInvoiceWizard } from './components/GuidedInvoiceWizard';
import { InvoicePreview } from './components/InvoicePreview';
import { SavedInvoicesPanel } from './components/SavedInvoicesPanel';
import { SettledWelcomeScreen } from './components/SettledWelcomeScreen';
import { TopBar } from './components/TopBar';
import { useAuth } from './context/AuthContext';
import {
  EMPTY_BANK_DETAILS,
  EMPTY_SENDER_PROFILE,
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
import {
  hasAnyBankDetails,
  incrementInvoiceNumber,
} from './utils/invoiceMath';
import {
  buildInvoicePdfBlob,
  canShareFiles,
  copyInvoiceImageToClipboard,
  exportInvoiceElementToPdf,
} from './utils/pdfExport';
import {
  clearScopedDraft,
  hasSeenWelcome,
  isSampleInvoiceId,
  loadGuestBankDetails,
  loadGuestCountryCode,
  loadGuestSavedInvoices,
  loadGuestSenderProfile,
  loadGuestThemeMode,
  loadScopedDraft,
  markWelcomeSeen,
  mergeGuestInvoicesWithRemote,
  purgeAllUserDraftStorage,
  purgeLegacyGlobalStorage,
  saveGuestBankDetails,
  saveGuestCountryCode,
  saveGuestInvoicesList,
  saveGuestSenderProfile,
  saveGuestThemeMode,
  saveScopedDraft,
  type StorageScope,
} from './utils/storage';

function formatSyncWarning(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  let detail = raw;
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (parsed?.error) detail = parsed.error;
  } catch {
    // plain text error
  }
  const lower = detail.toLowerCase();
  if (lower.includes('quota exceeded')) {
    return 'Daily cloud sync quota was reached. You can still build and export invoices locally.';
  }
  if (lower.includes('permission') || lower.includes('permission_denied')) {
    return 'Cloud sync could not access your database (permissions check failed). Local editing and PDF export still work.';
  }
  if (lower.includes('offline') || lower.includes('unavailable') || lower.includes('network')) {
    return 'Unable to reach cloud sync right now. You can continue creating and exporting invoices locally.';
  }
  return 'Cloud sync hit a temporary issue. You can continue working and download your invoice locally.';
}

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

  // Purge legacy unscoped keys once so stale default/sample data cannot persist across logins or guest sessions
  useState(() => {
    purgeLegacyGlobalStorage();
    return true;
  });

  const [theme, setTheme] = useState<ThemeMode>('light');
  const [savedBank, setSavedBank] = useState<BankDetails>(EMPTY_BANK_DETAILS);
  const [savedSender, setSavedSender] = useState<SenderProfile>(
    EMPTY_SENDER_PROFILE
  );
  const [savedInvoices, setSavedInvoices] = useState<InvoiceData[]>([]);
  const [defaultCountryCode, setDefaultCountryCode] = useState<string>('1');

  const [invoice, setInvoice] = useState<InvoiceData>(() =>
    createBlankInvoice()
  );

  const [view, setView] = useState<WorkspaceView>('builder');
  const [step, setStep] = useState<WizardStep>(1);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [syncWarning, setSyncWarning] = useState<string | null>(null);
  const [isReturningVisitor, setIsReturningVisitor] = useState<boolean>(() =>
    hasSeenWelcome()
  );
  const [hasEnteredWorkspace, setHasEnteredWorkspace] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      new URLSearchParams(window.location.search).get('autostart') === '1'
    );
  });
  const [welcomeAuthError, setWelcomeAuthError] = useState<string | null>(null);
  const [scopeHydrated, setScopeHydrated] = useState(false);

  const exportSheetRef = useRef<HTMLDivElement | null>(null);
  const migratedUidsRef = useRef<Set<string>>(new Set());
  const pendingSavesRef = useRef<Map<string, InvoiceData>>(new Map());
  const writeErrorActiveRef = useRef<boolean>(false);

  const activeScope: StorageScope =
    user && user.emailVerified
      ? { kind: 'user', uid: user.uid }
      : { kind: 'guest' };

  const mergeWithPendingSaves = useCallback(
    (remoteList: InvoiceData[]): InvoiceData[] => {
      if (pendingSavesRef.current.size === 0) return remoteList;
      const byId = new Map<string, InvoiceData>();
      for (const inv of remoteList) {
        byId.set(inv.id, inv);
      }
      for (const [id, pendingInv] of pendingSavesRef.current.entries()) {
        byId.set(id, pendingInv);
      }
      return Array.from(byId.values()).sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt)
      );
    },
    []
  );

  const reportSyncError = useCallback((err: unknown) => {
    console.error('Workspace sync issue:', err);
    writeErrorActiveRef.current = true;
    setSyncWarning(formatSyncWarning(err));
  }, []);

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
    if (scopeHydrated && (!user || !user.emailVerified)) {
      saveGuestThemeMode(theme);
    }
  }, [theme, scopeHydrated, user]);

  useEffect(() => {
    if (authError) {
      if (!hasEnteredWorkspace) {
        setWelcomeAuthError(authError);
      } else {
        showToast(authError);
      }
      clearAuthError();
    }
  }, [authError, clearAuthError, hasEnteredWorkspace]);

  useEffect(() => {
    if (!authReady || !scopeHydrated) return;
    const scope: StorageScope =
      user && user.emailVerified
        ? { kind: 'user', uid: user.uid }
        : { kind: 'guest' };
    saveScopedDraft(scope, invoice);
  }, [invoice, authReady, scopeHydrated, user]);

  // Synchronize workspace state strictly to either the signed-in Gmail UID
  // (Firestore) or an isolated Guest scope—never mixing data between them.
  useEffect(() => {
    if (!authReady) return;

    if (!user || !user.emailVerified) {
      const guestBank = loadGuestBankDetails();
      const guestSender = loadGuestSenderProfile();
      const guestSaved = loadGuestSavedInvoices();
      const guestCountry = loadGuestCountryCode();
      const guestTheme = loadGuestThemeMode();
      const guestDraft = loadScopedDraft({ kind: 'guest' });

      setSavedBank(guestBank);
      setSavedSender(guestSender);
      setSavedInvoices(guestSaved);
      setDefaultCountryCode(guestCountry);
      setTheme(guestTheme);
      setInvoice(
        guestDraft || createBlankInvoice(guestBank, guestSender)
      );
      setScopeHydrated(true);
      return;
    }

    // Clear previous scope immediately before loading this Gmail user's Firestore data
    setScopeHydrated(false);
    pendingSavesRef.current.clear();
    writeErrorActiveRef.current = false;
    setSavedBank(EMPTY_BANK_DETAILS);
    setSavedSender(EMPTY_SENDER_PROFILE);
    setSavedInvoices([]);
    setInvoice(createBlankInvoice());

    markWelcomeSeen();
    setIsReturningVisitor(true);
    setHasEnteredWorkspace(true);
    setWelcomeAuthError(null);

    let cancelled = false;

    void (async () => {
      try {
        const remoteSettings = await loadUserSettings(user.uid);
        if (cancelled) return;

        const nextBank = remoteSettings?.bank || EMPTY_BANK_DETAILS;
        const nextSender = remoteSettings?.sender || EMPTY_SENDER_PROFILE;
        const nextCountry = remoteSettings?.defaultCountryCode || '1';
        const nextTheme = remoteSettings?.themePreference || 'light';

        setSavedBank(nextBank);
        setSavedSender(nextSender);
        setDefaultCountryCode(nextCountry);
        setTheme(nextTheme);

        const userDraft = loadScopedDraft({ kind: 'user', uid: user.uid });
        if (userDraft) {
          const hasDraftBank =
            userDraft.bank.bankName.trim() ||
            userDraft.bank.accountNumber.trim() ||
            userDraft.bank.accountHolder.trim();
          const hasDraftSender =
            userDraft.sender.businessName.trim() || userDraft.sender.logoDataUrl;
          setInvoice({
            ...userDraft,
            bank: hasDraftBank ? userDraft.bank : nextBank,
            sender: hasDraftSender ? userDraft.sender : nextSender,
          });
        } else {
          setInvoice(createBlankInvoice(nextBank, nextSender));
        }
        setScopeHydrated(true);
      } catch (err) {
        if (!cancelled) {
          reportSyncError(err);
          setScopeHydrated(true);
        }
      }
    })();

    const unsubscribe = subscribeUserInvoices(
      user.uid,
      (remoteInvoices) => {
        if (cancelled) return;
        if (!writeErrorActiveRef.current) {
          setSyncWarning(null);
        }
        const guestSavedInvoices = loadGuestSavedInvoices();
        if (
          guestSavedInvoices.length > 0 &&
          !migratedUidsRef.current.has(user.uid)
        ) {
          migratedUidsRef.current.add(user.uid);
          const { toUpload, merged } = mergeGuestInvoicesWithRemote(
            guestSavedInvoices,
            remoteInvoices
          );
          setSavedInvoices(mergeWithPendingSaves(merged));
          if (toUpload.length > 0) {
            void Promise.all(
              toUpload.map((inv) => saveInvoiceToFirestore(user.uid, inv))
            )
              .then(() => {
                saveGuestInvoicesList([]);
                showToast(
                  `Synced ${toUpload.length} guest ${
                    toUpload.length === 1 ? 'invoice' : 'invoices'
                  } to your account.`
                );
              })
              .catch((err) => {
                reportSyncError(err);
              });
          } else {
            saveGuestInvoicesList([]);
          }
        } else {
          setSavedInvoices(mergeWithPendingSaves(remoteInvoices));
        }
      },
      (err) => {
        if (!cancelled) {
          reportSyncError(err);
        }
      }
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [authReady, user, reportSyncError, mergeWithPendingSaves]);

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
        reportSyncError(err);
      });
    }
  };

  const handleSaveBankAndSenderDefaults = (options?: {
    fromNextButton?: boolean;
  }) => {
    const isSample = isSampleInvoiceId(invoice.id);
    const hasCustomDefaults = Boolean(
      hasAnyBankDetails(invoice.bank) ||
        invoice.sender.businessName.trim() ||
        invoice.sender.logoDataUrl
    );

    if (options?.fromNextButton) {
      // Never auto-save sample previews or guest defaults behind the user's back on Next
      if (isSample || !hasCustomDefaults || !user || !user.emailVerified) {
        return;
      }
    }

    setSavedBank(invoice.bank);
    setSavedSender(invoice.sender);

    if (user && user.emailVerified) {
      void saveUserSettings(user.uid, {
        defaultCountryCode,
        themePreference: theme,
        bank: invoice.bank,
        sender: invoice.sender,
      })
        .then(() => {
          setSyncWarning(null);
          showToast('Bank & profile defaults saved to your account.');
        })
        .catch((err) => {
          reportSyncError(err);
        });
    } else {
      saveGuestBankDetails(invoice.bank);
      saveGuestSenderProfile(invoice.sender);
      showToast('Your bank & business details are saved for this browser.');
    }
  };

  const persistInvoiceRecord = async (record: InvoiceData): Promise<boolean> => {
    const previousRecord = savedInvoices.find((item) => item.id === record.id);
    setSavedInvoices((prev) => {
      const exists = prev.some((item) => item.id === record.id);
      const next = exists
        ? prev.map((item) => (item.id === record.id ? record : item))
        : [record, ...prev];
      if (!user || !user.emailVerified) {
        saveGuestInvoicesList(next);
      }
      return next;
    });

    if (user && user.emailVerified) {
      pendingSavesRef.current.set(record.id, record);
      try {
        const res = await saveInvoiceToFirestore(user.uid, record);
        pendingSavesRef.current.delete(record.id);
        if (res.skippedPaidLock) {
          if (previousRecord) {
            setSavedInvoices((prev) =>
              prev.map((item) => (item.id === record.id ? previousRecord! : item))
            );
          }
          showToast('Paid invoices are locked — duplicate to create a new revision.');
          return false;
        }
        writeErrorActiveRef.current = false;
        setSyncWarning(null);
        return true;
      } catch (err) {
        pendingSavesRef.current.delete(record.id);
        setSavedInvoices((prev) =>
          previousRecord
            ? prev.map((item) => (item.id === record.id ? previousRecord! : item))
            : prev.filter((item) => item.id !== record.id)
        );
        reportSyncError(err);
        return false;
      }
    }

    return true;
  };

  const handleCreateBlank = () => {
    clearScopedDraft(activeScope);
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
      id: isSampleInvoiceId(invoice.id)
        ? `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
        : invoice.id,
      updatedAt: new Date().toISOString(),
    };
    setInvoice(stamped);
    void persistInvoiceRecord(stamped).then((ok) => {
      if (ok) {
        showToast(`Saved ${stamped.invoiceNumber || 'invoice'}.`);
      } else {
        showToast('Could not save invoice to cloud — check sync notice above.');
      }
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
      if (!user || !user.emailVerified) {
        saveGuestInvoicesList(next);
      }
      return next;
    });

    if (user && user.emailVerified) {
      void deleteInvoiceFromFirestore(user.uid, id).catch((err) => {
        reportSyncError(err);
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
      if (!user || !user.emailVerified) {
        saveGuestInvoicesList(next);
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
        reportSyncError(err);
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
      id: isSampleInvoiceId(invoice.id)
        ? `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
        : invoice.id,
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
    if (user && user.emailVerified) {
      void saveUserSettings(user.uid, {
        defaultCountryCode: code,
        themePreference: theme,
        bank: savedBank,
        sender: savedSender,
      }).catch((err) => {
        reportSyncError(err);
      });
    } else {
      saveGuestCountryCode(code);
    }
  };

  const handleWelcomeLogIn = async () => {
    setWelcomeAuthError(null);
    const loggedInUser = await signInWithGoogle();
    if (loggedInUser) {
      markWelcomeSeen();
      setIsReturningVisitor(true);
      setHasEnteredWorkspace(true);
    }
  };

  const handleContinueAsGuest = () => {
    markWelcomeSeen();
    setIsReturningVisitor(true);
    setWelcomeAuthError(null);
    setHasEnteredWorkspace(true);
  };

  const handleSignOutToWelcome = async () => {
    await signOutUser();
    purgeAllUserDraftStorage();
    clearScopedDraft({ kind: 'guest' });
    setSavedBank(EMPTY_BANK_DETAILS);
    setSavedSender(EMPTY_SENDER_PROFILE);
    setSavedInvoices([]);
    setInvoice(createBlankInvoice());
    setView('builder');
    setStep(1);
    setIsReturningVisitor(true);
    pendingSavesRef.current.clear();
    writeErrorActiveRef.current = false;
    setSyncWarning(null);
    setHasEnteredWorkspace(false);
  };

  // Show Settled cinematic welcome screen as the initial entry layer unless
  // an authenticated session is already active or ?autostart=1 was passed.
  const isAuthenticatedUser = Boolean(user && user.emailVerified);
  if (!hasEnteredWorkspace && !isAuthenticatedUser) {
    return (
      <SettledWelcomeScreen
        authReady={authReady}
        isSigningIn={isSigningIn}
        authError={welcomeAuthError}
        isReturningVisitor={isReturningVisitor}
        onLogIn={handleWelcomeLogIn}
        onContinueAsGuest={handleContinueAsGuest}
      />
    );
  }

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
        onSignOut={() => void handleSignOutToWelcome()}
        onSelectView={setView}
        onNewBlank={handleCreateBlank}
        onLoadCreatorSample={handleLoadCreatorSample}
        onLoadBusinessSample={handleLoadBusinessSample}
        onDownloadPdf={() => void handleDownloadPdf()}
      />

      {/* Main Split Studio */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-7">
        {syncWarning && (
          <div
            role="alert"
            className="no-print mb-5 px-4 py-3 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 flex items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>{syncWarning}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                writeErrorActiveRef.current = false;
                setSyncWarning(null);
              }}
              aria-label="Dismiss sync notice"
              className="p-1 rounded-md text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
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
