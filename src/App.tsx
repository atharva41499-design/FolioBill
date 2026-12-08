import {
  AlertTriangle,
  BookmarkPlus,
  ExternalLink,
  MailCheck,
  Printer,
  RefreshCw,
  Send,
  X,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GuidedInvoiceWizard } from './components/GuidedInvoiceWizard';
import { IntegrationsModal } from './components/IntegrationsModal';
import { InvoicePreview } from './components/InvoicePreview';
import {
  SavedInvoicesPanel,
  type BatchDispatchChannel,
  type BatchDispatchProgress,
  type ReminderAttachmentChannel,
} from './components/SavedInvoicesPanel';
import { SettledWelcomeScreen } from './components/SettledWelcomeScreen';
import { SignInModal } from './components/SignInModal';
import { TopBar } from './components/TopBar';
import { WorkspaceConfirmDialog } from './components/WorkspaceConfirmDialog';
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
  cancelScheduledAutomationJob,
  clearScheduledJobsForInvoice,
  emitAutomationWebhookEvent,
  fetchAutomationCapabilities,
  fetchScheduledAutomationJobs,
  sendAutomatedEmailPdf,
  sendAutomatedWhatsAppPdf,
  sendTestEmailViaApi,
  sendTestWebhook,
  syncScheduledAutomationJobs,
  verifyWhatsAppConnection,
} from './lib/automationClient';
import { configuredDatabaseId, firebaseProjectId } from './lib/firebase';
import {
  deleteInvoiceFromFirestore,
  loadAutomationConfigFromFirestore,
  loadDispatchLogsFromFirestore,
  loadUserSettings,
  recordDispatchLogInFirestore,
  saveAutomationConfigToFirestore,
  saveInvoiceToFirestore,
  saveUserSettings,
  subscribeUserInvoices,
  tagInvoiceStatusInFirestore,
} from './lib/firestoreVault';
import {
  WorkspaceAuthExpiredError,
  createGmailDraftWithAttachment,
  sendGmailWithAttachment,
} from './lib/googleWorkspace';
import type {
  AutomationCapabilities,
  AutomationConfig,
  BankDetails,
  DispatchChannel,
  DispatchLogEntry,
  InvoiceData,
  InvoiceStatus,
  ScheduledServerJobSummary,
  SenderProfile,
  TemplateId,
  ThemeMode,
  WizardStep,
  WorkspaceView,
} from './types/invoice';
import {
  DEFAULT_AUTOMATION_CONFIG,
  blobToBase64,
  buildServerReminderSchedulePlans,
  computeDueReminderCandidates,
} from './utils/automation';
import {
  buildEmailDispatchPayload,
  buildOpenInvoiceReminderPayloads,
  extractContactsFromInvoice,
} from './utils/contactExtractor';
import {
  saveBlobToDeviceStorage,
  shareAttachedFileViaOsSheet,
  triggerBlobDownload,
} from './utils/deviceFiles';
import {
  calculateInvoiceTotalsFor,
  hasAnyBankDetails,
  incrementInvoiceNumber,
} from './utils/invoiceMath';
import {
  buildInvoicePdfBlob,
  buildInvoicePngFile,
  copyInvoiceImageToClipboard,
} from './utils/pdfExport';
import {
  clearScopedDraft,
  hasSeenWelcome,
  isSampleInvoiceId,
  loadDeviceSavedInvoicesForUser,
  loadGuestBankDetails,
  loadGuestCountryCode,
  loadGuestSavedInvoices,
  loadGuestSenderProfile,
  loadGuestThemeMode,
  loadScopedAutomationConfig,
  loadScopedDispatchLogs,
  loadScopedDraft,
  loadUnsyncedInvoiceIds,
  markWelcomeSeen,
  mergeDeviceAndRemoteInvoices,
  mergeGuestInvoicesWithRemote,
  parseInvoicesBackup,
  purgeAllUserDraftStorage,
  purgeLegacyGlobalStorage,
  saveDeviceSavedInvoicesForUser,
  saveGuestBankDetails,
  saveGuestCountryCode,
  saveGuestInvoicesList,
  saveGuestSenderProfile,
  saveGuestThemeMode,
  saveScopedAutomationConfig,
  saveScopedDispatchLogs,
  saveScopedDraft,
  saveUnsyncedInvoiceIds,
  serializeInvoicesBackup,
  type StorageScope,
} from './utils/storage';

interface WorkspaceConfirmState {
  title: string;
  description: string;
  detailItems?: string[];
  confirmLabel: string;
  secondaryLabel?: string;
  onConfirm: () => Promise<void>;
  onSecondary?: () => Promise<void>;
}

interface WorkspaceActionBanner {
  message: string;
  linkUrl?: string;
  linkLabel?: string;
}

function formatSyncWarning(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  let detail = raw;
  let opContext = '';
  try {
    const parsed = JSON.parse(raw) as {
      error?: string;
      operationType?: string;
      path?: string | null;
      authInfo?: { emailVerified?: boolean | null; userId?: string | null };
    };
    if (parsed?.error) detail = parsed.error;
    const parts: string[] = [];
    if (parsed?.operationType) parts.push(parsed.operationType);
    if (parsed?.path) parts.push(parsed.path);
    if (parsed?.authInfo && parsed.authInfo.emailVerified === false) {
      parts.push('emailVerified=false');
    }
    if (parts.length > 0) {
      opContext = ` [${parts.join(' ')}]`;
    }
  } catch {
    // plain text error
  }
  const lower = detail.toLowerCase();
  if (lower.includes('quota exceeded')) {
    return 'Daily cloud sync quota was reached. Your invoices stay saved on this device and can export to PDF anytime.';
  }
  if (lower.includes('permission') || lower.includes('permission_denied')) {
    return `Cloud sync could not access your database (permissions check failed${opContext}). Your invoices are saved safely on this device.`;
  }
  if (lower.includes('offline') || lower.includes('unavailable') || lower.includes('network')) {
    return 'Unable to reach cloud sync right now. Your invoices remain saved on this device.';
  }
  return `Cloud sync hit a temporary issue${opContext}. Your invoices remain saved on this device.`;
}

function getExportSurfaceBg(inv: InvoiceData): string {
  const isDark = inv.surfaceTone === 'dark' || inv.templateId === 'nocturne';
  return isDark ? '#0B1120' : '#ffffff';
}

export default function App() {
  const {
    user,
    authReady,
    isSigningIn,
    authError,
    clearAuthError,
    signInWithGoogle,
    signInWithApple,
    signInWithEmail,
    registerWithEmail,
    resendVerificationEmail,
    refreshAuthUser,
    requestWorkspaceAccessToken,
    clearWorkspaceAccessToken,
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
  const [unsyncedIds, setUnsyncedIds] = useState<string[]>([]);
  const [defaultCountryCode, setDefaultCountryCode] = useState<string>('1');

  const [invoice, setInvoice] = useState<InvoiceData>(() =>
    createBlankInvoice()
  );
  const [secondaryRenderInvoice, setSecondaryRenderInvoice] =
    useState<InvoiceData | null>(null);

  const [view, setView] = useState<WorkspaceView>('builder');
  const [step, setStep] = useState<WizardStep>(1);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isWorkspaceBusy, setIsWorkspaceBusy] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [syncWarning, setSyncWarning] = useState<string | null>(null);
  const [workspaceBanner, setWorkspaceBanner] =
    useState<WorkspaceActionBanner | null>(null);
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
  const [signInModalOpen, setSignInModalOpen] = useState(false);
  const [integrationsModalOpen, setIntegrationsModalOpen] = useState(false);
  const [isRefreshingCapabilities, setIsRefreshingCapabilities] = useState(false);
  const [confirmState, setConfirmState] =
    useState<WorkspaceConfirmState | null>(null);
  const [scopeHydrated, setScopeHydrated] = useState(false);
  const [automationCapabilities, setAutomationCapabilities] =
    useState<AutomationCapabilities>({
      whatsappCloudConfigured: false,
      emailApiConfigured: false,
      webhookConfigured: false,
      schedulerActive: false,
    });
  const [automationConfig, setAutomationConfig] = useState<AutomationConfig>(
    DEFAULT_AUTOMATION_CONFIG
  );
  const [dispatchLogs, setDispatchLogs] = useState<DispatchLogEntry[]>([]);
  const [scheduledServerJobs, setScheduledServerJobs] = useState<
    ScheduledServerJobSummary[]
  >([]);
  const [batchProgress, setBatchProgress] =
    useState<BatchDispatchProgress | null>(null);

  const exportSheetRef = useRef<HTMLDivElement | null>(null);
  const secondaryExportSheetRef = useRef<HTMLDivElement | null>(null);
  const migratedUidsRef = useRef<Set<string>>(new Set());
  const pendingSavesRef = useRef<Map<string, InvoiceData>>(new Map());
  const unsyncedIdsRef = useRef<string[]>([]);
  const writeErrorActiveRef = useRef<boolean>(false);

  const isVerifiedUser = Boolean(user && user.emailVerified);
  const activeScope: StorageScope = isVerifiedUser && user
    ? { kind: 'user', uid: user.uid }
    : { kind: 'guest' };

  const setUnsyncedForUser = useCallback(
    (uid: string | undefined, updater: (prev: string[]) => string[]) => {
      setUnsyncedIds((prev) => {
        const next = Array.from(new Set(updater(prev)));
        unsyncedIdsRef.current = next;
        if (uid) {
          saveUnsyncedInvoiceIds(uid, next);
        }
        return next;
      });
    },
    []
  );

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
    const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
    if (msg.includes('offline') || msg.includes('unavailable') || msg.includes('network')) {
      console.warn('Workspace sync paused while offline:', err);
    } else {
      console.error('Workspace sync issue:', err);
    }
    writeErrorActiveRef.current = true;
    setSyncWarning(formatSyncWarning(err));
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3600);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    if (scopeHydrated && !isVerifiedUser) {
      saveGuestThemeMode(theme);
    }
  }, [theme, scopeHydrated, isVerifiedUser]);

  useEffect(() => {
    if (authError) {
      if (signInModalOpen) {
        // Displayed inside SignInModal directly
        return;
      }
      if (!hasEnteredWorkspace) {
        setWelcomeAuthError(authError);
      } else {
        showToast(authError);
      }
      clearAuthError();
    }
  }, [authError, clearAuthError, hasEnteredWorkspace, signInModalOpen, showToast]);

  useEffect(() => {
    if (!authReady || !scopeHydrated) return;
    saveScopedDraft(activeScope, invoice);
  }, [invoice, authReady, scopeHydrated, activeScope]);

  // Synchronize workspace state strictly to the signed-in UID (device cache + Firestore when verified)
  // or an isolated Guest device scope—never discarding device saves if cloud sync fails.
  useEffect(() => {
    void fetchAutomationCapabilities().then(setAutomationCapabilities);
  }, []);

  useEffect(() => {
    if (!authReady) return;

    if (!user) {
      const guestBank = loadGuestBankDetails();
      const guestSender = loadGuestSenderProfile();
      const guestSaved = loadGuestSavedInvoices();
      const guestCountry = loadGuestCountryCode();
      const guestTheme = loadGuestThemeMode();
      const guestDraft = loadScopedDraft({ kind: 'guest' });

      unsyncedIdsRef.current = [];
      setUnsyncedIds([]);
      setSavedBank(guestBank);
      setSavedSender(guestSender);
      setSavedInvoices(guestSaved);
      setDefaultCountryCode(guestCountry);
      setTheme(guestTheme);
      setAutomationConfig(loadScopedAutomationConfig({ kind: 'guest' }));
      setDispatchLogs(loadScopedDispatchLogs({ kind: 'guest' }));
      setScheduledServerJobs([]);
      setInvoice(guestDraft || createBlankInvoice(guestBank, guestSender));
      setScopeHydrated(true);
      return;
    }

    // Signed-in user whose email is not yet verified (e.g. fresh @icloud.com signup)
    // stays safe in UID-isolated device storage until emailVerified becomes true.
    if (!user.emailVerified) {
      const localUserInvoices = loadDeviceSavedInvoicesForUser(user.uid);
      const guestInvoices = loadGuestSavedInvoices();
      const mergedLocal = mergeDeviceAndRemoteInvoices(
        localUserInvoices,
        guestInvoices,
        localUserInvoices.map((i) => i.id)
      );
      const pendingIds = mergedLocal.map((i) => i.id);
      unsyncedIdsRef.current = pendingIds;
      setUnsyncedIds(pendingIds);
      saveDeviceSavedInvoicesForUser(user.uid, mergedLocal);
      saveUnsyncedInvoiceIds(user.uid, pendingIds);

      const fallbackBank = loadGuestBankDetails();
      const fallbackSender = loadGuestSenderProfile();
      const userDraft = loadScopedDraft({ kind: 'user', uid: user.uid });
      setSavedBank(fallbackBank);
      setSavedSender(fallbackSender);
      setSavedInvoices(mergedLocal);
      setDefaultCountryCode(loadGuestCountryCode());
      setTheme(loadGuestThemeMode());
      setInvoice(userDraft || createBlankInvoice(fallbackBank, fallbackSender));
      markWelcomeSeen();
      setIsReturningVisitor(true);
      setHasEnteredWorkspace(true);
      setScopeHydrated(true);
      return;
    }

    // Verified signed-in user: hydrate device-cached invoices immediately so UI is instant & never drops local saves
    setScopeHydrated(false);
    pendingSavesRef.current.clear();
    writeErrorActiveRef.current = false;

    const initialDeviceCached = loadDeviceSavedInvoicesForUser(user.uid);
    const initialUnsynced = loadUnsyncedInvoiceIds(user.uid);
    unsyncedIdsRef.current = initialUnsynced;
    setUnsyncedIds(initialUnsynced);
    setSavedBank(EMPTY_BANK_DETAILS);
    setSavedSender(EMPTY_SENDER_PROFILE);
    setSavedInvoices(initialDeviceCached);
    setAutomationConfig(loadScopedAutomationConfig({ kind: 'user', uid: user.uid }));
    setDispatchLogs(loadScopedDispatchLogs({ kind: 'user', uid: user.uid }));
    setInvoice(createBlankInvoice());

    markWelcomeSeen();
    setIsReturningVisitor(true);
    setHasEnteredWorkspace(true);
    setWelcomeAuthError(null);

    let cancelled = false;

    void (async () => {
      try {
        const idToken = await user.getIdToken();
        const jobs = await fetchScheduledAutomationJobs(idToken);
        if (!cancelled) {
          setScheduledServerJobs(jobs);
        }
      } catch {
        // Ignore if server not reachable or no jobs
      }
    })();

    void (async () => {
      try {
        const [remoteSettings, remoteAutomation, remoteDispatches] =
          await Promise.all([
            loadUserSettings(user.uid),
            loadAutomationConfigFromFirestore(user.uid).catch(() => null),
            loadDispatchLogsFromFirestore(user.uid).catch(() => null),
          ]);
        if (cancelled) return;

        if (remoteAutomation) {
          setAutomationConfig(remoteAutomation);
          saveScopedAutomationConfig({ kind: 'user', uid: user.uid }, remoteAutomation);
        }
        if (remoteDispatches && remoteDispatches.length > 0) {
          setDispatchLogs((prev) => {
            const byId = new Map<string, DispatchLogEntry>();
            for (const item of [...remoteDispatches, ...prev]) {
              byId.set(item.id, item);
            }
            const merged = Array.from(byId.values())
              .sort((a, b) => b.dispatchedAtIso.localeCompare(a.dispatchedAtIso))
              .slice(0, 200);
            saveScopedDispatchLogs({ kind: 'user', uid: user.uid }, merged);
            return merged;
          });
        }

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
        const deviceCached = loadDeviceSavedInvoicesForUser(user.uid);
        const guestSavedInvoices = loadGuestSavedInvoices();
        const combinedDevice = mergeDeviceAndRemoteInvoices(
          guestSavedInvoices,
          deviceCached,
          unsyncedIdsRef.current
        );

        const mergedRemoteAndDevice = mergeDeviceAndRemoteInvoices(
          combinedDevice,
          remoteInvoices,
          unsyncedIdsRef.current
        );
        const mergedFinal = mergeWithPendingSaves(mergedRemoteAndDevice);
        setSavedInvoices(mergedFinal);
        saveDeviceSavedInvoicesForUser(user.uid, mergedFinal);

        if (!migratedUidsRef.current.has(user.uid)) {
          migratedUidsRef.current.add(user.uid);
          const { toUpload: guestToUpload } = mergeGuestInvoicesWithRemote(
            guestSavedInvoices,
            remoteInvoices
          );
          const remoteIds = new Set(remoteInvoices.map((r) => r.id));
          const unsyncedToUpload = combinedDevice.filter(
            (inv) =>
              !isSampleInvoiceId(inv.id) &&
              (unsyncedIdsRef.current.includes(inv.id) || !remoteIds.has(inv.id))
          );
          const uniqueMap = new Map<string, InvoiceData>();
          for (const inv of [...guestToUpload, ...unsyncedToUpload]) {
            uniqueMap.set(inv.id, inv);
          }
          const toUpload = Array.from(uniqueMap.values());

          if (toUpload.length > 0) {
            void Promise.allSettled(
              toUpload.map(async (inv) => {
                await saveInvoiceToFirestore(user.uid, inv);
                return inv.id;
              })
            ).then((results) => {
              if (cancelled) return;
              const succeededIds: string[] = [];
              let firstErr: unknown = null;
              for (const r of results) {
                if (r.status === 'fulfilled') {
                  succeededIds.push(r.value);
                } else if (!firstErr) {
                  firstErr = r.reason;
                }
              }
              if (succeededIds.length > 0) {
                setUnsyncedForUser(user.uid, (prev) =>
                  prev.filter((id) => !succeededIds.includes(id))
                );
                saveGuestInvoicesList([]);
                showToast(
                  `Synced ${succeededIds.length} device ${
                    succeededIds.length === 1 ? 'invoice' : 'invoices'
                  } to your account.`
                );
              }
              if (firstErr) {
                reportSyncError(firstErr);
              }
            });
          } else if (guestSavedInvoices.length > 0) {
            saveGuestInvoicesList([]);
          }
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
  }, [
    authReady,
    user,
    reportSyncError,
    mergeWithPendingSaves,
    setUnsyncedForUser,
    showToast,
  ]);

  const handleToggleTheme = () => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (isVerifiedUser && user) {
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
      if (isSample || !hasCustomDefaults || !isVerifiedUser) {
        return;
      }
    }

    setSavedBank(invoice.bank);
    setSavedSender(invoice.sender);

    if (isVerifiedUser && user) {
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
          saveGuestBankDetails(invoice.bank);
          saveGuestSenderProfile(invoice.sender);
          reportSyncError(err);
        });
    } else {
      saveGuestBankDetails(invoice.bank);
      saveGuestSenderProfile(invoice.sender);
      showToast('Your bank & business details are saved on this device.');
    }
  };

  const persistInvoiceRecord = useCallback(
    async (
      record: InvoiceData
    ): Promise<'synced' | 'device-only' | 'paid-locked'> => {
      const previousRecord = savedInvoices.find((item) => item.id === record.id);

      setSavedInvoices((prev) => {
        const exists = prev.some((item) => item.id === record.id);
        const next = exists
          ? prev.map((item) => (item.id === record.id ? record : item))
          : [record, ...prev];
        if (user) {
          saveDeviceSavedInvoicesForUser(user.uid, next);
        } else {
          saveGuestInvoicesList(next);
        }
        return next;
      });

      if (!user || !user.emailVerified) {
        if (user) {
          setUnsyncedForUser(user.uid, (prev) => [...prev, record.id]);
        }
        return 'device-only';
      }

      setUnsyncedForUser(user.uid, (prev) => [...prev, record.id]);
      pendingSavesRef.current.set(record.id, record);
      try {
        const res = await saveInvoiceToFirestore(user.uid, record);
        pendingSavesRef.current.delete(record.id);
        if (res.skippedPaidLock) {
          setUnsyncedForUser(user.uid, (prev) =>
            prev.filter((id) => id !== record.id)
          );
          if (previousRecord) {
            setSavedInvoices((prev) => {
              const reverted = prev.map((item) =>
                item.id === record.id ? previousRecord : item
              );
              saveDeviceSavedInvoicesForUser(user.uid, reverted);
              return reverted;
            });
          }
          showToast('Paid invoices are locked — duplicate to create a new revision.');
          return 'paid-locked';
        }
        setUnsyncedForUser(user.uid, (prev) =>
          prev.filter((id) => id !== record.id)
        );
        writeErrorActiveRef.current = false;
        setSyncWarning(null);
        return 'synced';
      } catch (err) {
        pendingSavesRef.current.delete(record.id);
        // CRITICAL: Never delete or roll back the user's invoice from Saved Invoices;
        // keep it safe on this device and queued in unsyncedIds.
        reportSyncError(err);
        return 'device-only';
      }
    },
    [reportSyncError, savedInvoices, setUnsyncedForUser, showToast, user]
  );

  const handleRetryCloudSync = async () => {
    if (!user || !user.emailVerified) {
      if (user && !user.emailVerified) {
        showToast('Verify your email first so cloud sync can run.');
      } else {
        setSignInModalOpen(true);
      }
      return;
    }

    const targets = savedInvoices.filter(
      (inv) => !isSampleInvoiceId(inv.id) && unsyncedIds.includes(inv.id)
    );
    if (targets.length === 0) {
      setSyncWarning(null);
      showToast('All saved invoices are already synced.');
      return;
    }

    let syncedCount = 0;
    let firstErr: unknown = null;
    for (const inv of targets) {
      try {
        await saveInvoiceToFirestore(user.uid, inv);
        syncedCount += 1;
        setUnsyncedForUser(user.uid, (prev) =>
          prev.filter((id) => id !== inv.id)
        );
      } catch (err) {
        if (!firstErr) firstErr = err;
      }
    }

    if (firstErr) {
      reportSyncError(firstErr);
      showToast(
        syncedCount > 0
          ? `Synced ${syncedCount} of ${targets.length}; remaining saved on device.`
          : 'Cloud sync still blocked — invoices remain saved on this device.'
      );
    } else {
      writeErrorActiveRef.current = false;
      setSyncWarning(null);
      showToast(
        `Synced ${syncedCount} ${syncedCount === 1 ? 'invoice' : 'invoices'} to cloud.`
      );
    }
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
    void persistInvoiceRecord(stamped).then((outcome) => {
      if (outcome === 'synced') {
        showToast(`Saved ${stamped.invoiceNumber || 'invoice'} to device & cloud.`);
      } else if (outcome === 'device-only') {
        showToast(
          user && user.emailVerified
            ? `Saved ${stamped.invoiceNumber || 'invoice'} on this device (cloud sync queued).`
            : `Saved ${stamped.invoiceNumber || 'invoice'} on this device.`
        );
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
      if (user) {
        saveDeviceSavedInvoicesForUser(user.uid, next);
      } else {
        saveGuestInvoicesList(next);
      }
      return next;
    });
    if (user) {
      setUnsyncedForUser(user.uid, (prev) => prev.filter((item) => item !== id));
    }

    if (isVerifiedUser && user) {
      void deleteInvoiceFromFirestore(user.uid, id).catch((err) => {
        reportSyncError(err);
      });
      void user.getIdToken().then((idToken) =>
        clearScheduledJobsForInvoice(idToken, id)
      );
    }
    showToast('Invoice deleted.');
  };

  const handleUpdateSavedStatus = (id: string, status: InvoiceStatus) => {
    const nowIso = new Date().toISOString();
    let updatedTarget: InvoiceData | undefined;
    setSavedInvoices((prev) => {
      const next = prev.map((item) => {
        if (item.id !== id) return item;
        updatedTarget = {
          ...item,
          status,
          paidAt: status === 'paid' ? nowIso : '',
          updatedAt: nowIso,
        };
        return updatedTarget;
      });
      if (user) {
        saveDeviceSavedInvoicesForUser(user.uid, next);
      } else {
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

    if (isVerifiedUser && user) {
      const savePromise = unsyncedIds.includes(id) && updatedTarget
        ? saveInvoiceToFirestore(user.uid, updatedTarget)
        : tagInvoiceStatusInFirestore(user.uid, id, status);
      void savePromise.catch((err) => {
        setUnsyncedForUser(user.uid, (prev) => [...prev, id]);
        reportSyncError(err);
      });
      if (status === 'paid') {
        void user.getIdToken().then(async (idToken) => {
          await clearScheduledJobsForInvoice(idToken, id);
          const refreshed = await fetchScheduledAutomationJobs(idToken).catch(() => null);
          if (refreshed) setScheduledServerJobs(refreshed);
          if (automationCapabilities.webhookConfigured && updatedTarget) {
            const totals = calculateInvoiceTotalsFor(updatedTarget);
            const payable =
              updatedTarget.tdsEnabled && totals.tdsAmount > 0
                ? totals.netPayable
                : totals.total;
            void emitAutomationWebhookEvent(idToken, {
              event: 'invoice.paid',
              invoiceId: updatedTarget.id,
              invoiceNumber: updatedTarget.invoiceNumber,
              clientLabel:
                updatedTarget.client.company ||
                updatedTarget.client.name ||
                'Client',
              totalDisplay: String(payable),
              currency: updatedTarget.currency,
              status: 'paid',
            });
          }
        });
      }
    }
    showToast(
      status === 'paid' ? 'Tagged invoice as Paid.' : `Marked as ${status}.`
    );
  };

  const autoSaveExportedInvoice = useCallback(
    async (markSent = false) => {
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
    },
    [invoice, persistInvoiceRecord]
  );

  const prepareExportElement = useCallback(
    async (
      targetInvoice: InvoiceData
    ): Promise<{ element: HTMLElement; bgHex: string; cleanup: () => void }> => {
      const bgHex = getExportSurfaceBg(targetInvoice);
      if (targetInvoice.id === invoice.id && exportSheetRef.current) {
        return {
          element: exportSheetRef.current,
          bgHex,
          cleanup: () => undefined,
        };
      }
      setSecondaryRenderInvoice(targetInvoice);
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      );
      await new Promise<void>((resolve) => setTimeout(resolve, 60));
      if (!secondaryExportSheetRef.current) {
        setSecondaryRenderInvoice(null);
        throw new Error('Could not prepare off-screen invoice renderer.');
      }
      return {
        element: secondaryExportSheetRef.current,
        bgHex,
        cleanup: () => setSecondaryRenderInvoice(null),
      };
    },
    [invoice.id]
  );

  const runWithGoogleWorkspaceToken = useCallback(
    async <T,>(fn: (accessToken: string) => Promise<T>): Promise<T | null> => {
      const token = await requestWorkspaceAccessToken();
      if (!token) {
        showToast('Connect a Google account to draft or send emails with Gmail.');
        return null;
      }
      try {
        return await fn(token);
      } catch (err) {
        if (err instanceof WorkspaceAuthExpiredError) {
          const refreshed = await requestWorkspaceAccessToken({ forceRefresh: true });
          if (!refreshed) {
            showToast('Google Workspace session expired. Please reconnect.');
            return null;
          }
          return await fn(refreshed);
        }
        throw err;
      }
    },
    [requestWorkspaceAccessToken, showToast]
  );

  const handleSavePdfToDevice = async (targetInvoice: InvoiceData = invoice) => {
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    let cleanup: () => void = () => {};
    try {
      const prepared = await prepareExportElement(targetInvoice);
      cleanup = prepared.cleanup;
      const { blob, filename } = await buildInvoicePdfBlob(
        prepared.element,
        targetInvoice.invoiceNumber || 'Invoice',
        { backgroundColor: prepared.bgHex }
      );
      const saveResult = await saveBlobToDeviceStorage(blob, filename, {
        description: 'Settled Invoice PDF',
        mimeType: 'application/pdf',
        extension: '.pdf',
      });
      if (saveResult.method === 'cancelled') return;

      if (targetInvoice.id === invoice.id) {
        await autoSaveExportedInvoice(false);
      }
      showToast(
        saveResult.method === 'picker'
          ? `Saved ${filename} to your chosen device / iCloud folder.`
          : `Downloaded ${filename} to your device.`
      );
      cleanup();
      cleanup = () => {};
      setIsExportingPdf(false);

      if (
        automationConfig.autoSendOnFinalize &&
        targetInvoice.id === invoice.id
      ) {
        const contacts = extractContactsFromInvoice(
          targetInvoice,
          defaultCountryCode
        );
        if (contacts.primaryEmail) {
          const emailPayload = buildEmailDispatchPayload(
            targetInvoice,
            calculateInvoiceTotalsFor(targetInvoice),
            contacts.primaryEmail
          );
          if (
            automationConfig.preferredEmailEngine === 'email-api' &&
            automationCapabilities.emailApiConfigured
          ) {
            await handleAutoSendEmailApi(emailPayload, targetInvoice);
          } else {
            await handleSendGmailWithAttachment(emailPayload, targetInvoice);
          }
        }
      }
    } catch {
      showToast('PDF export could not run — opening Print dialog instead.');
      window.print();
    } finally {
      cleanup();
      setIsExportingPdf(false);
    }
  };

  const handleUpdateAutomationConfig = useCallback(
    (nextConfig: AutomationConfig) => {
      setAutomationConfig(nextConfig);
      saveScopedAutomationConfig(activeScope, nextConfig);
      if (isVerifiedUser && user) {
        void saveAutomationConfigToFirestore(user.uid, nextConfig).catch((err) => {
          reportSyncError(err);
        });
      }
    },
    [activeScope, isVerifiedUser, reportSyncError, user]
  );

  const recordDispatchOutcome = useCallback(
    async (params: {
      targetInvoice: InvoiceData;
      channel: DispatchChannel;
      recipient: string;
      triggerKey: string;
      status: 'sent' | 'failed';
      messageId?: string;
      errorSummary?: string;
    }) => {
      const nowIso = new Date().toISOString();
      const safeInvId = isSampleInvoiceId(params.targetInvoice.id)
        ? `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
        : params.targetInvoice.id;
      const entry: DispatchLogEntry = {
        id: `disp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        invoiceId: safeInvId,
        invoiceNumber: params.targetInvoice.invoiceNumber || 'INV',
        channel: params.channel,
        recipient: params.recipient.slice(0, 200),
        triggerKey: params.triggerKey.slice(0, 64),
        status: params.status,
        messageId: (params.messageId || '').slice(0, 200),
        errorSummary: (params.errorSummary || '').slice(0, 300),
        dispatchedAtIso: nowIso,
      };

      setDispatchLogs((prev) => {
        const next = [entry, ...prev].slice(0, 200);
        saveScopedDispatchLogs(activeScope, next);
        return next;
      });

      if (params.status === 'sent' && params.targetInvoice.status !== 'paid') {
        const marked: InvoiceData = {
          ...params.targetInvoice,
          id: safeInvId,
          status: 'sent',
          exportedAt: params.targetInvoice.exportedAt || nowIso,
          updatedAt: nowIso,
        };
        if (params.targetInvoice.id === invoice.id) {
          setInvoice(marked);
        }
        if (!isSampleInvoiceId(params.targetInvoice.id)) {
          await persistInvoiceRecord(marked);
        }
      }

      if (isVerifiedUser && user && !isSampleInvoiceId(safeInvId)) {
        void recordDispatchLogInFirestore(user.uid, entry).catch((err) => {
          reportSyncError(err);
        });
        if (
          params.status === 'sent' &&
          params.channel === 'gmail' &&
          automationCapabilities.webhookConfigured
        ) {
          void user.getIdToken().then((idToken) =>
            emitAutomationWebhookEvent(idToken, {
              event: 'invoice.sent',
              invoiceId: safeInvId,
              invoiceNumber: params.targetInvoice.invoiceNumber || 'INV',
              clientLabel:
                params.targetInvoice.client.company ||
                params.targetInvoice.client.name ||
                'Client',
              channel: 'gmail',
              recipient: params.recipient,
              currency: params.targetInvoice.currency,
              status: 'sent',
              messageId: params.messageId,
            })
          );
        }
      }
    },
    [
      activeScope,
      automationCapabilities.webhookConfigured,
      invoice.id,
      isVerifiedUser,
      persistInvoiceRecord,
      reportSyncError,
      user,
    ]
  );

  const dueCandidates = useMemo(
    () =>
      computeDueReminderCandidates(
        savedInvoices,
        automationConfig,
        dispatchLogs,
        defaultCountryCode
      ),
    [automationConfig, defaultCountryCode, dispatchLogs, savedInvoices]
  );

  const handleSendGmailWithAttachment = async (
    payload: { to: string; subject: string; body: string },
    targetInvoice: InvoiceData = invoice
  ) => {
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    let cleanup: () => void = () => {};
    try {
      const prepared = await prepareExportElement(targetInvoice);
      cleanup = prepared.cleanup;
      const { blob, filename } = await buildInvoicePdfBlob(
        prepared.element,
        targetInvoice.invoiceNumber || 'Invoice',
        { backgroundColor: prepared.bgHex }
      );
      cleanup();
      cleanup = () => {};

      setConfirmState({
        title: 'Auto-Send Email with PDF Attached',
        description:
          'Sends the invoice email with the real PDF attached straight from your Gmail account—no manual attaching or draft step needed.',
        detailItems: [
          `To: ${payload.to || '(no recipient)'}`,
          `Subject: ${payload.subject}`,
          `Attachment: ${filename}`,
        ],
        confirmLabel: 'Send Email Now',
        secondaryLabel: 'Save Draft Only',
        onConfirm: async () => {
          setIsWorkspaceBusy(true);
          try {
            const sendRes = await runWithGoogleWorkspaceToken((token) =>
              sendGmailWithAttachment(token, {
                to: payload.to,
                subject: payload.subject,
                body: payload.body,
                pdfFilename: filename,
                pdfBlob: blob,
              })
            );
            if (!sendRes) return;
            await recordDispatchOutcome({
              targetInvoice,
              channel: 'gmail',
              recipient: payload.to,
              triggerKey: 'manual-single',
              status: 'sent',
              messageId: sendRes.messageId,
            });
            setWorkspaceBanner({
              message: `Sent ${filename} automatically via Gmail to ${payload.to}.`,
            });
            showToast(`Email sent automatically with ${filename} attached!`);
            setConfirmState(null);
          } catch (err) {
            const msg =
              err instanceof Error ? err.message : 'Failed to send Gmail email.';
            await recordDispatchOutcome({
              targetInvoice,
              channel: 'gmail',
              recipient: payload.to,
              triggerKey: 'manual-single',
              status: 'failed',
              errorSummary: msg,
            });
            showToast(msg);
          } finally {
            setIsWorkspaceBusy(false);
          }
        },
        onSecondary: async () => {
          setIsWorkspaceBusy(true);
          try {
            const draftRes = await runWithGoogleWorkspaceToken((token) =>
              createGmailDraftWithAttachment(token, {
                to: payload.to,
                subject: payload.subject,
                body: payload.body,
                pdfFilename: filename,
                pdfBlob: blob,
              })
            );
            if (!draftRes) return;
            if (targetInvoice.id === invoice.id) {
              await autoSaveExportedInvoice(true);
            }
            setWorkspaceBanner({
              message: `Created Gmail draft with ${filename} attached.`,
              linkUrl: draftRes.gmailDraftUrl,
              linkLabel: 'Open Gmail Draft',
            });
            showToast(`Gmail draft created with ${filename} attached!`);
            setConfirmState(null);
          } catch (err) {
            showToast(
              err instanceof Error ? err.message : 'Failed to create Gmail draft.'
            );
          } finally {
            setIsWorkspaceBusy(false);
          }
        },
      });
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not generate PDF attachment.'
      );
    } finally {
      cleanup();
      setIsExportingPdf(false);
    }
  };

  const handleAutoSendEmailApi = async (
    payload: { to: string; subject: string; body: string },
    targetInvoice: InvoiceData = invoice
  ) => {
    if (!user || !user.emailVerified) {
      setSignInModalOpen(true);
      showToast('Sign in with a verified email to use Server Email API dispatch.');
      return;
    }
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    let cleanup: () => void = () => {};
    try {
      const prepared = await prepareExportElement(targetInvoice);
      cleanup = prepared.cleanup;
      const { blob, filename } = await buildInvoicePdfBlob(
        prepared.element,
        targetInvoice.invoiceNumber || 'Invoice',
        { backgroundColor: prepared.bgHex }
      );
      const pdfBase64 = await blobToBase64(blob);
      cleanup();
      cleanup = () => {};

      setConfirmState({
        title: 'Auto-Send via Server Email API',
        description:
          'Dispatches the email with the PDF attached directly from the configured server email API.',
        detailItems: [
          `To: ${payload.to}`,
          `Subject: ${payload.subject}`,
          `Attachment: ${filename}`,
        ],
        confirmLabel: 'Send Email Now',
        onConfirm: async () => {
          setIsWorkspaceBusy(true);
          try {
            const idToken = await user.getIdToken();
            const res = await sendAutomatedEmailPdf(idToken, {
              to: payload.to,
              subject: payload.subject,
              body: payload.body,
              pdfFilename: filename,
              pdfBase64,
              replyTo: targetInvoice.sender.email || user.email || undefined,
            });
            await recordDispatchOutcome({
              targetInvoice,
              channel: 'email-api',
              recipient: payload.to,
              triggerKey: 'manual-single',
              status: 'sent',
              messageId: res.messageId,
            });
            setWorkspaceBanner({
              message: `Sent ${filename} automatically via Email API to ${payload.to}.`,
            });
            showToast(`Email sent automatically to ${payload.to}!`);
            setConfirmState(null);
          } catch (err) {
            const msg =
              err instanceof Error ? err.message : 'Automated email send failed.';
            await recordDispatchOutcome({
              targetInvoice,
              channel: 'email-api',
              recipient: payload.to,
              triggerKey: 'manual-single',
              status: 'failed',
              errorSummary: msg,
            });
            showToast(msg);
          } finally {
            setIsWorkspaceBusy(false);
          }
        },
      });
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not prepare email PDF.'
      );
    } finally {
      cleanup();
      setIsExportingPdf(false);
    }
  };

  const handleAutoSendWhatsAppApi = async (
    payload: { toDigits: string; caption: string },
    targetInvoice: InvoiceData = invoice
  ) => {
    if (!user || !user.emailVerified) {
      setSignInModalOpen(true);
      showToast('Sign in with a verified email to send via WhatsApp Cloud API.');
      return;
    }
    if (!automationCapabilities.whatsappCloudConfigured) {
      showToast(
        'Add WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID in Secrets to send WhatsApp PDFs automatically.'
      );
      return;
    }
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    let cleanup: () => void = () => {};
    try {
      const prepared = await prepareExportElement(targetInvoice);
      cleanup = prepared.cleanup;
      const { blob, filename } = await buildInvoicePdfBlob(
        prepared.element,
        targetInvoice.invoiceNumber || 'Invoice',
        { backgroundColor: prepared.bgHex }
      );
      const pdfBase64 = await blobToBase64(blob);
      cleanup();
      cleanup = () => {};

      setConfirmState({
        title: 'Auto-Send WhatsApp PDF via Business Cloud API',
        description:
          'Uploads the generated PDF directly to WhatsApp Business Cloud API and delivers it to the client—no opening WhatsApp chat or manual attaching.',
        detailItems: [
          `WhatsApp To: +${payload.toDigits}`,
          `Attachment: ${filename}`,
        ],
        confirmLabel: 'Send WhatsApp PDF Now',
        onConfirm: async () => {
          setIsWorkspaceBusy(true);
          try {
            const idToken = await user.getIdToken();
            const res = await sendAutomatedWhatsAppPdf(idToken, {
              toDigits: payload.toDigits,
              caption: payload.caption,
              pdfFilename: filename,
              pdfBase64,
            });
            await recordDispatchOutcome({
              targetInvoice,
              channel: 'whatsapp-api',
              recipient: `+${payload.toDigits}`,
              triggerKey: 'manual-single',
              status: 'sent',
              messageId: res.messageId,
            });
            setWorkspaceBanner({
              message: `Sent ${filename} automatically to WhatsApp +${payload.toDigits}.`,
            });
            showToast(`WhatsApp PDF sent automatically to +${payload.toDigits}!`);
            setConfirmState(null);
          } catch (err) {
            const msg =
              err instanceof Error ? err.message : 'Automated WhatsApp send failed.';
            await recordDispatchOutcome({
              targetInvoice,
              channel: 'whatsapp-api',
              recipient: `+${payload.toDigits}`,
              triggerKey: 'manual-single',
              status: 'failed',
              errorSummary: msg,
            });
            showToast(msg);
          } finally {
            setIsWorkspaceBusy(false);
          }
        },
      });
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not prepare WhatsApp PDF.'
      );
    } finally {
      cleanup();
      setIsExportingPdf(false);
    }
  };

  const handleRunBatchAutomatedDispatch = async (
    targets: InvoiceData[],
    channelMode: BatchDispatchChannel,
    customNote: string,
    triggerKeyOrMap: string | Record<string, string> = 'manual-batch'
  ) => {
    if (batchProgress?.active || isExportingPdf) return;
    if (targets.length === 0) {
      showToast('Select or save at least one open invoice first.');
      return;
    }

    const wantsEmail = channelMode === 'email-auto' || channelMode === 'both';
    const wantsWa = channelMode === 'whatsapp-api' || channelMode === 'both';

    if (wantsWa && !automationCapabilities.whatsappCloudConfigured) {
      showToast(
        'WhatsApp Cloud API requires WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID in Secrets. Switching to Email (Auto PDF) works right now.'
      );
      return;
    }

    const useEmailApi =
      wantsEmail &&
      automationConfig.preferredEmailEngine === 'email-api' &&
      automationCapabilities.emailApiConfigured;

    if ((wantsWa || useEmailApi) && (!user || !user.emailVerified)) {
      setSignInModalOpen(true);
      showToast('Sign in with a verified email to run server-side automated dispatch.');
      return;
    }

    const preparedTargets = targets
      .map((inv) => {
        const payloads = buildOpenInvoiceReminderPayloads(
          inv,
          defaultCountryCode,
          customNote
        );
        const canEmail = Boolean(wantsEmail && payloads.recipientEmail);
        const canWa = Boolean(
          wantsWa &&
            automationCapabilities.whatsappCloudConfigured &&
            payloads.recipientPhone?.e164Digits
        );
        return { inv, payloads, canEmail, canWa };
      })
      .filter((item) => item.canEmail || item.canWa);

    if (preparedTargets.length === 0) {
      showToast(
        'None of the target invoices have a valid recipient email or WhatsApp number.'
      );
      return;
    }

    const detailLines = preparedTargets.slice(0, 5).map(({ inv, payloads, canEmail, canWa }) => {
      const channels = [
        canEmail ? payloads.recipientEmail : null,
        canWa ? payloads.recipientPhone?.formatted : null,
      ]
        .filter(Boolean)
        .join(' & ');
      return `${inv.invoiceNumber || 'Invoice'} → ${channels}`;
    });
    if (preparedTargets.length > 5) {
      detailLines.push(`…and ${preparedTargets.length - 5} more invoices`);
    }

    setConfirmState({
      title: `Auto-Send ${preparedTargets.length} ${
        preparedTargets.length === 1 ? 'Invoice' : 'Invoices'
      } Automatically`,
      description:
        'Generates each invoice PDF automatically and dispatches every message directly in one batch—no drafts or manual attaching.',
      detailItems: detailLines,
      confirmLabel: `Send All (${preparedTargets.length})`,
      onConfirm: async () => {
        setIsWorkspaceBusy(true);
        setConfirmState(null);

        let gmailToken: string | null = null;
        if (wantsEmail && !useEmailApi) {
          gmailToken = await requestWorkspaceAccessToken();
          if (!gmailToken) {
            setIsWorkspaceBusy(false);
            showToast('Connect Google to auto-send batch emails via Gmail.');
            return;
          }
        }

        const firebaseIdToken =
          (wantsWa || useEmailApi) && user
            ? await user.getIdToken().catch(() => null)
            : null;

        let sentCount = 0;
        let failedCount = 0;
        setBatchProgress({
          active: true,
          total: preparedTargets.length,
          completed: 0,
          sentCount: 0,
          failedCount: 0,
          currentLabel: preparedTargets[0].inv.invoiceNumber || 'Starting...',
        });

        for (let i = 0; i < preparedTargets.length; i += 1) {
          const { inv, payloads, canEmail, canWa } = preparedTargets[i];
          const triggerKey =
            typeof triggerKeyOrMap === 'string'
              ? triggerKeyOrMap
              : triggerKeyOrMap[inv.id] || 'scheduled-due';
          const label = `${inv.invoiceNumber || 'Invoice'} (${
            inv.client.company || inv.client.name || 'Client'
          })`;
          setBatchProgress({
            active: true,
            total: preparedTargets.length,
            completed: i,
            sentCount,
            failedCount,
            currentLabel: label,
          });

          let cleanup: () => void = () => {};
          try {
            const prepared = await prepareExportElement(inv);
            cleanup = prepared.cleanup;
            const { blob, filename } = await buildInvoicePdfBlob(
              prepared.element,
              inv.invoiceNumber || 'Invoice',
              { backgroundColor: prepared.bgHex }
            );
            cleanup();
            cleanup = () => {};

            let pdfBase64Cache: string | null = null;
            const getPdfBase64 = async () => {
              if (!pdfBase64Cache) {
                pdfBase64Cache = await blobToBase64(blob);
              }
              return pdfBase64Cache;
            };

            if (canEmail && payloads.recipientEmail) {
              if (useEmailApi && firebaseIdToken) {
                const emailRes = await sendAutomatedEmailPdf(firebaseIdToken, {
                  to: payloads.recipientEmail,
                  subject: payloads.subject,
                  body: payloads.reminderText,
                  pdfFilename: filename,
                  pdfBase64: await getPdfBase64(),
                  replyTo: inv.sender.email || user?.email || undefined,
                });
                await recordDispatchOutcome({
                  targetInvoice: inv,
                  channel: 'email-api',
                  recipient: payloads.recipientEmail,
                  triggerKey,
                  status: 'sent',
                  messageId: emailRes.messageId,
                });
                sentCount += 1;
              } else if (gmailToken) {
                try {
                  const gmailRes = await sendGmailWithAttachment(gmailToken, {
                    to: payloads.recipientEmail,
                    subject: payloads.subject,
                    body: payloads.reminderText,
                    pdfFilename: filename,
                    pdfBlob: blob,
                  });
                  await recordDispatchOutcome({
                    targetInvoice: inv,
                    channel: 'gmail',
                    recipient: payloads.recipientEmail,
                    triggerKey,
                    status: 'sent',
                    messageId: gmailRes.messageId,
                  });
                  sentCount += 1;
                } catch (gmailErr) {
                  if (gmailErr instanceof WorkspaceAuthExpiredError) {
                    const refreshed = await requestWorkspaceAccessToken({
                      forceRefresh: true,
                    });
                    if (!refreshed) throw gmailErr;
                    gmailToken = refreshed;
                    const retryRes = await sendGmailWithAttachment(refreshed, {
                      to: payloads.recipientEmail,
                      subject: payloads.subject,
                      body: payloads.reminderText,
                      pdfFilename: filename,
                      pdfBlob: blob,
                    });
                    await recordDispatchOutcome({
                      targetInvoice: inv,
                      channel: 'gmail',
                      recipient: payloads.recipientEmail,
                      triggerKey,
                      status: 'sent',
                      messageId: retryRes.messageId,
                    });
                    sentCount += 1;
                  } else {
                    throw gmailErr;
                  }
                }
              }
            }

            if (canWa && payloads.recipientPhone?.e164Digits && firebaseIdToken) {
              const waRes = await sendAutomatedWhatsAppPdf(firebaseIdToken, {
                toDigits: payloads.recipientPhone.e164Digits,
                caption: payloads.reminderText,
                pdfFilename: filename,
                pdfBase64: await getPdfBase64(),
              });
              await recordDispatchOutcome({
                targetInvoice: inv,
                channel: 'whatsapp-api',
                recipient: payloads.recipientPhone.formatted,
                triggerKey,
                status: 'sent',
                messageId: waRes.messageId,
              });
              sentCount += 1;
            }
          } catch (err) {
            failedCount += 1;
            const msg = err instanceof Error ? err.message : 'Batch send error';
            await recordDispatchOutcome({
              targetInvoice: inv,
              channel: canWa ? 'whatsapp-api' : useEmailApi ? 'email-api' : 'gmail',
              recipient:
                payloads.recipientEmail ||
                payloads.recipientPhone?.formatted ||
                '',
              triggerKey,
              status: 'failed',
              errorSummary: msg,
            });
          } finally {
            cleanup();
          }
        }

        setBatchProgress(null);
        setIsWorkspaceBusy(false);
        const summary =
          failedCount > 0
            ? `Automated batch finished: ${sentCount} sent, ${failedCount} failed.`
            : `Automatically sent all ${sentCount} ${
                sentCount === 1 ? 'message' : 'messages'
              } with PDFs attached.`;
        setWorkspaceBanner({ message: summary });
        showToast(summary);
      },
    });
  };

  const handleSyncBackgroundSchedule = async (targetInvoices: InvoiceData[]) => {
    if (!user || !user.emailVerified) {
      setSignInModalOpen(true);
      showToast('Sign in with a verified email to enable background auto-sending.');
      return;
    }
    if (
      !automationCapabilities.emailApiConfigured &&
      !automationCapabilities.whatsappCloudConfigured
    ) {
      showToast(
        'Configure RESEND_API_KEY or WHATSAPP_ACCESS_TOKEN in Secrets for 24/7 background sending.'
      );
      return;
    }

    const plans = buildServerReminderSchedulePlans(
      targetInvoices,
      automationConfig,
      dispatchLogs,
      defaultCountryCode
    );
    if (plans.length === 0) {
      showToast('No open invoices with valid due dates and contacts to schedule.');
      return;
    }

    const pdfCache = new Map<string, { base64: string; filename: string }>();
    const serverJobs: Array<{
      invoiceId: string;
      invoiceNumber: string;
      clientLabel: string;
      channel: 'email-api' | 'whatsapp-api';
      recipient: string;
      subject: string;
      body: string;
      pdfFilename: string;
      pdfBase64: string;
      triggerKey: string;
      sendAtIso: string;
    }> = [];

    for (const plan of plans) {
      let cached = pdfCache.get(plan.invoice.id);
      if (!cached) {
        let cleanup: () => void = () => {};
        try {
          const prepared = await prepareExportElement(plan.invoice);
          cleanup = prepared.cleanup;
          const { blob, filename } = await buildInvoicePdfBlob(
            prepared.element,
            plan.invoice.invoiceNumber || 'Invoice',
            { backgroundColor: prepared.bgHex }
          );
          cached = { base64: await blobToBase64(blob), filename };
          pdfCache.set(plan.invoice.id, cached);
        } finally {
          cleanup();
        }
      }
      const clientLabel =
        plan.invoice.client.company.trim() ||
        plan.invoice.client.name.trim() ||
        'Client';

      if (automationCapabilities.emailApiConfigured && plan.recipientEmail) {
        serverJobs.push({
          invoiceId: plan.invoice.id,
          invoiceNumber: plan.invoice.invoiceNumber,
          clientLabel,
          channel: 'email-api',
          recipient: plan.recipientEmail,
          subject: plan.subject,
          body: plan.emailBody,
          pdfFilename: cached.filename,
          pdfBase64: cached.base64,
          triggerKey: plan.triggerKey,
          sendAtIso: plan.sendAtIso,
        });
      }
      if (
        automationCapabilities.whatsappCloudConfigured &&
        plan.recipientPhoneDigits
      ) {
        serverJobs.push({
          invoiceId: plan.invoice.id,
          invoiceNumber: plan.invoice.invoiceNumber,
          clientLabel,
          channel: 'whatsapp-api',
          recipient: plan.recipientPhoneDigits,
          subject: plan.subject,
          body: plan.whatsappBody,
          pdfFilename: cached.filename,
          pdfBase64: cached.base64,
          triggerKey: plan.triggerKey,
          sendAtIso: plan.sendAtIso,
        });
      }
    }

    if (serverJobs.length === 0) {
      showToast('No matching email or WhatsApp Cloud API recipients found.');
      return;
    }

    try {
      const idToken = await user.getIdToken();
      const res = await syncScheduledAutomationJobs(idToken, serverJobs);
      setScheduledServerJobs(res.jobs);
      showToast(
        res.runResult.sent > 0
          ? `Synced ${res.synced.length} automated jobs (${res.runResult.sent} due reminders sent immediately).`
          : `Scheduled ${res.synced.length} automated reminders for hands-free delivery.`
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to sync background schedule.'
      );
    }
  };

  const handleCancelScheduledJob = async (jobId: string) => {
    if (!user || !user.emailVerified) return;
    try {
      const idToken = await user.getIdToken();
      await cancelScheduledAutomationJob(idToken, jobId);
      const refreshed = await fetchScheduledAutomationJobs(idToken);
      setScheduledServerJobs(refreshed);
      showToast('Cancelled scheduled automated reminder.');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not cancel scheduled job.'
      );
    }
  };

  const handleShareAttachmentToChannel = async (
    params: {
      title: string;
      text: string;
      fallbackHref: string;
      channelLabel: string;
      format: 'pdf' | 'png';
    },
    targetInvoice: InvoiceData = invoice
  ) => {
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    let cleanup: () => void = () => {};
    try {
      const prepared = await prepareExportElement(targetInvoice);
      cleanup = prepared.cleanup;
      const captured =
        params.format === 'png'
          ? await buildInvoicePngFile(
              prepared.element,
              targetInvoice.invoiceNumber || 'Invoice',
              { backgroundColor: prepared.bgHex }
            )
          : await buildInvoicePdfBlob(
              prepared.element,
              targetInvoice.invoiceNumber || 'Invoice',
              { backgroundColor: prepared.bgHex }
            );

      const shareResult = await shareAttachedFileViaOsSheet(captured.file, {
        title: params.title,
        text: params.text,
      });

      if (shareResult === 'cancelled') return;

      if (shareResult === 'shared') {
        if (targetInvoice.id === invoice.id) {
          await autoSaveExportedInvoice(true);
        }
        showToast(`Attached & shared ${captured.filename} via ${params.channelLabel}!`);
        return;
      }

      if (params.format === 'png') {
        try {
          await copyInvoiceImageToClipboard(prepared.element, {
            backgroundColor: prepared.bgHex,
          });
        } catch {
          // clipboard image write optional
        }
      }
      triggerBlobDownload(captured.blob, captured.filename);
      if (targetInvoice.id === invoice.id) {
        await autoSaveExportedInvoice(true);
      }
      showToast(
        params.format === 'png'
          ? `Copied & downloaded ${captured.filename} — paste or attach it in ${params.channelLabel}.`
          : `Downloaded ${captured.filename} — attach it in ${params.channelLabel} before sending.`
      );
      if (params.fallbackHref.startsWith('mailto:')) {
        window.location.href = params.fallbackHref;
      } else {
        window.open(params.fallbackHref, '_blank', 'noopener,noreferrer');
      }
    } catch {
      showToast(`Unable to prepare attachment for ${params.channelLabel}.`);
    } finally {
      cleanup();
      setIsExportingPdf(false);
    }
  };

  const handleDispatchReminderWithAttachment = async (
    targetInv: InvoiceData,
    channel: ReminderAttachmentChannel,
    customNote: string
  ) => {
    const payloads = buildOpenInvoiceReminderPayloads(
      targetInv,
      defaultCountryCode,
      customNote
    );
    if (channel === 'gmail-pdf') {
      await handleSendGmailWithAttachment(
        {
          to: payloads.recipientEmail || '',
          subject: payloads.subject,
          body: payloads.reminderText,
        },
        targetInv
      );
      return;
    }
    if (channel === 'email-api-pdf') {
      await handleAutoSendEmailApi(
        {
          to: payloads.recipientEmail || '',
          subject: payloads.subject,
          body: payloads.reminderText,
        },
        targetInv
      );
      return;
    }
    if (channel === 'whatsapp-api-pdf') {
      await handleAutoSendWhatsAppApi(
        {
          toDigits: payloads.recipientPhone?.e164Digits || '',
          caption: payloads.reminderText,
        },
        targetInv
      );
      return;
    }
    if (channel === 'share-pdf') {
      await handleShareAttachmentToChannel(
        {
          title: payloads.subject,
          text: payloads.reminderText,
          fallbackHref: payloads.emailHref,
          channelLabel: 'Email App',
          format: 'pdf',
        },
        targetInv
      );
      return;
    }
    await handleShareAttachmentToChannel(
      {
        title: payloads.subject,
        text: payloads.reminderText,
        fallbackHref: payloads.whatsappHref,
        channelLabel: 'WhatsApp',
        format: 'pdf',
      },
      targetInv
    );
  };

  const handleSharePdfFile = async () => {
    if (!exportSheetRef.current || isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      const { blob, file, filename } = await buildInvoicePdfBlob(
        exportSheetRef.current,
        invoice.invoiceNumber || 'Invoice',
        { backgroundColor: getExportSurfaceBg(invoice) }
      );
      const outcome = await shareAttachedFileViaOsSheet(file, {
        title: `Invoice ${invoice.invoiceNumber || ''}`,
        text: `Sharing Invoice ${invoice.invoiceNumber || ''}.`,
      });
      if (outcome === 'cancelled') return;

      await autoSaveExportedInvoice(true);
      if (outcome === 'shared') {
        showToast('Shared invoice PDF & saved to your history.');
      } else {
        const saved = await saveBlobToDeviceStorage(blob, filename, {
          description: 'Settled Invoice PDF',
          mimeType: 'application/pdf',
          extension: '.pdf',
        });
        if (saved.method !== 'cancelled') {
          showToast(`Saved ${filename} to your device storage.`);
        }
      }
    } catch {
      showToast('Could not share PDF — try Save PDF to Device instead.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleExportDeviceBackup = async () => {
    const json = serializeInvoicesBackup({
      invoices: savedInvoices,
      bank: savedBank,
      sender: savedSender,
    });
    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = `settled-invoices-backup-${dateStamp}.json`;
    const blob = new Blob([json], { type: 'application/json' });
    const res = await saveBlobToDeviceStorage(blob, filename, {
      description: 'Settled Invoice Backup (JSON)',
      mimeType: 'application/json',
      extension: '.json',
    });
    if (res.method === 'picker') {
      showToast(`Backup saved (${filename}) — store it in Device or iCloud Drive.`);
    } else if (res.method === 'download') {
      showToast(`Downloaded backup file (${filename}).`);
    }
  };

  const handleImportDeviceBackup = async (file: File) => {
    try {
      const text = await file.text();
      const imported = parseInvoicesBackup(text);
      if (imported.invoices.length === 0) {
        showToast('No saved invoices found inside that backup file.');
        return;
      }

      if (imported.bank && !hasAnyBankDetails(savedBank)) {
        setSavedBank(imported.bank);
        if (!isVerifiedUser) saveGuestBankDetails(imported.bank);
      }
      if (imported.sender && !savedSender.businessName.trim()) {
        setSavedSender(imported.sender);
        if (!isVerifiedUser) saveGuestSenderProfile(imported.sender);
      }

      const merged = mergeDeviceAndRemoteInvoices(
        imported.invoices,
        savedInvoices,
        imported.invoices.map((i) => i.id)
      );
      setSavedInvoices(merged);
      if (user) {
        saveDeviceSavedInvoicesForUser(user.uid, merged);
      } else {
        saveGuestInvoicesList(merged);
      }

      if (isVerifiedUser && user) {
        for (const inv of imported.invoices) {
          void persistInvoiceRecord(inv);
        }
      }
      showToast(
        `Imported ${imported.invoices.length} ${
          imported.invoices.length === 1 ? 'invoice' : 'invoices'
        } into your workspace.`
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not import that backup file.'
      );
    }
  };

  const handlePrintPdf = () => {
    void autoSaveExportedInvoice(false);
    window.print();
  };

  const handleCountryCodeChange = (code: string) => {
    setDefaultCountryCode(code);
    if (isVerifiedUser && user) {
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

  const handleOpenSignInModal = () => {
    clearAuthError();
    setWelcomeAuthError(null);
    setSignInModalOpen(true);
  };

  const handleRefreshAutomationCapabilities = async () => {
    setIsRefreshingCapabilities(true);
    try {
      const caps = await fetchAutomationCapabilities();
      setAutomationCapabilities(caps);
      showToast('Refreshed channel connection status.');
    } finally {
      setIsRefreshingCapabilities(false);
    }
  };

  const handleConnectGmailFromIntegrations = async () => {
    const token = await requestWorkspaceAccessToken({ forceRefresh: true });
    if (!token) {
      throw new Error('Google sign-in or Gmail permission was cancelled.');
    }
    showToast('Gmail direct sending is authorized and ready.');
  };

  const handleTestWhatsAppConnection = async () => {
    if (!user || !user.emailVerified) {
      throw new Error('Sign in with a verified account first.');
    }
    const idToken = await user.getIdToken();
    const res = await verifyWhatsAppConnection(idToken);
    showToast(`WhatsApp Cloud API verified (${res.verifiedName}).`);
    return res;
  };

  const handleTestEmailApi = async () => {
    if (!user || !user.emailVerified) {
      throw new Error('Sign in with a verified account first.');
    }
    const idToken = await user.getIdToken();
    const res = await sendTestEmailViaApi(idToken);
    showToast(`Sent test PDF email to ${res.recipient}.`);
    return res;
  };

  const handleTestWebhook = async () => {
    if (!user || !user.emailVerified) {
      throw new Error('Sign in with a verified account first.');
    }
    const idToken = await user.getIdToken();
    const res = await sendTestWebhook(idToken);
    showToast(`Webhook verified (HTTP ${res.statusCode}).`);
    return res;
  };

  const handleContinueAsGuest = () => {
    markWelcomeSeen();
    setIsReturningVisitor(true);
    setWelcomeAuthError(null);
    setSignInModalOpen(false);
    setHasEnteredWorkspace(true);
  };

  const handleModalGoogleSignIn = async () => {
    const loggedInUser = await signInWithGoogle();
    if (loggedInUser) {
      markWelcomeSeen();
      setIsReturningVisitor(true);
      setHasEnteredWorkspace(true);
      setSignInModalOpen(false);
      showToast('Signed in with Google.');
    }
  };

  const handleModalAppleSignIn = async () => {
    const loggedInUser = await signInWithApple();
    if (loggedInUser) {
      markWelcomeSeen();
      setIsReturningVisitor(true);
      setHasEnteredWorkspace(true);
      setSignInModalOpen(false);
      showToast('Signed in with Apple.');
    }
  };

  const handleModalEmailSignIn = async (email: string, password: string) => {
    const loggedInUser = await signInWithEmail(email, password);
    if (loggedInUser) {
      markWelcomeSeen();
      setIsReturningVisitor(true);
      setHasEnteredWorkspace(true);
      setSignInModalOpen(false);
      showToast(
        loggedInUser.emailVerified
          ? `Signed in as ${loggedInUser.email}.`
          : 'Signed in — verify your email to enable cloud sync.'
      );
    }
  };

  const handleModalEmailRegister = async (
    email: string,
    password: string,
    displayName?: string
  ) => {
    const res = await registerWithEmail(email, password, displayName);
    if (res.user) {
      markWelcomeSeen();
      setIsReturningVisitor(true);
      setHasEnteredWorkspace(true);
      setSignInModalOpen(false);
      showToast(
        res.verificationSent
          ? 'Account created! Check your inbox to verify your email for cloud sync.'
          : 'Account created — invoices save on this device until verified.'
      );
    }
  };

  const handleSignOutToWelcome = async () => {
    clearWorkspaceAccessToken();
    await signOutUser();
    purgeAllUserDraftStorage();
    clearScopedDraft({ kind: 'guest' });
    setSavedBank(EMPTY_BANK_DETAILS);
    setSavedSender(EMPTY_SENDER_PROFILE);
    setSavedInvoices([]);
    unsyncedIdsRef.current = [];
    setUnsyncedIds([]);
    setInvoice(createBlankInvoice());
    setView('builder');
    setStep(1);
    setIsReturningVisitor(true);
    pendingSavesRef.current.clear();
    writeErrorActiveRef.current = false;
    setSyncWarning(null);
    setWorkspaceBanner(null);
    setHasEnteredWorkspace(false);
  };

  // Show Settled cinematic welcome screen as the initial entry layer unless
  // an authenticated session is already active or ?autostart=1 was passed.
  if (!hasEnteredWorkspace && !user) {
    return (
      <>
        <SettledWelcomeScreen
          authReady={authReady}
          isSigningIn={isSigningIn}
          authError={welcomeAuthError}
          isReturningVisitor={isReturningVisitor}
          onLogIn={async () => {
            handleOpenSignInModal();
          }}
          onContinueAsGuest={handleContinueAsGuest}
        />
        <SignInModal
          open={signInModalOpen}
          isSigningIn={isSigningIn}
          authError={authError}
          onClose={() => setSignInModalOpen(false)}
          onGoogleSignIn={handleModalGoogleSignIn}
          onAppleSignIn={handleModalAppleSignIn}
          onEmailSignIn={handleModalEmailSignIn}
          onEmailRegister={handleModalEmailRegister}
          onContinueOnDevice={handleContinueAsGuest}
        />
      </>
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
        hasAnyProApiConnected={Boolean(
          automationCapabilities.whatsappCloudConfigured ||
            automationCapabilities.emailApiConfigured ||
            automationCapabilities.webhookConfigured
        )}
        onToggleTheme={handleToggleTheme}
        onSignIn={handleOpenSignInModal}
        onSignOut={() => void handleSignOutToWelcome()}
        onSelectView={setView}
        onOpenIntegrations={() => setIntegrationsModalOpen(true)}
        onNewBlank={handleCreateBlank}
        onLoadCreatorSample={handleLoadCreatorSample}
        onLoadBusinessSample={handleLoadBusinessSample}
        onDownloadPdf={() => void handleSavePdfToDevice(invoice)}
      />

      {/* Main Split Studio */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-7">
        {user && !user.emailVerified && (
          <div
            role="status"
            className="no-print mb-5 px-4 py-3 rounded-xl border border-blue-200 dark:border-blue-800/70 bg-blue-50 dark:bg-blue-950/30 text-blue-950 dark:text-blue-100 flex flex-wrap items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-center gap-2.5">
              <MailCheck className="w-4 h-4 shrink-0 text-blue-700 dark:text-blue-400" aria-hidden="true" />
              <span>
                Verify your email ({user.email}) to sync across devices. Your invoices are safely saving to this device in the meantime.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  void resendVerificationEmail().then((sent) => {
                    if (sent) showToast('Verification email sent!');
                  })
                }
                className="min-h-[30px] px-2.5 py-1 font-medium rounded-md border border-blue-300 dark:border-blue-700 bg-white dark:bg-slate-900 hover:bg-blue-100 dark:hover:bg-blue-900/40 cursor-pointer"
              >
                Resend Email
              </button>
              <button
                type="button"
                onClick={() =>
                  void refreshAuthUser().then((refreshed) => {
                    if (refreshed?.emailVerified) {
                      showToast('Email verified — syncing invoices to cloud.');
                    } else {
                      showToast('Still awaiting email verification link click.');
                    }
                  })
                }
                className="min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                I Verified — Refresh
              </button>
            </div>
          </div>
        )}

        {syncWarning && (
          <div
            role="alert"
            className="no-print mb-5 px-4 py-3 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>{syncWarning}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {syncWarning.toLowerCase().includes('permissions') && firebaseProjectId && (
                <a
                  href={`https://console.firebase.google.com/project/${firebaseProjectId}/firestore/databases/${encodeURIComponent(configuredDatabaseId)}/rules`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[28px] inline-flex items-center gap-1 px-2.5 py-1 font-medium rounded-md border border-amber-300 dark:border-amber-700 bg-white/80 dark:bg-slate-900/80 hover:bg-white text-amber-950 dark:text-amber-100"
                >
                  Open DB Rules
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              )}
              {user && user.emailVerified && unsyncedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleRetryCloudSync()}
                  className="min-h-[28px] px-2.5 py-1 font-medium rounded-md bg-amber-200/70 dark:bg-amber-900/60 hover:bg-amber-200 text-amber-950 dark:text-amber-100 cursor-pointer"
                >
                  Retry Sync
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  writeErrorActiveRef.current = false;
                  setSyncWarning(null);
                }}
                aria-label="Dismiss sync notice"
                className="p-1 rounded-md text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {workspaceBanner && (
          <div
            role="status"
            className="no-print mb-5 px-4 py-3 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-950 dark:text-emerald-100 flex flex-wrap items-center justify-between gap-3 text-xs"
          >
            <span>{workspaceBanner.message}</span>
            <div className="flex items-center gap-2">
              {workspaceBanner.linkUrl && (
                <a
                  href={workspaceBanner.linkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[28px] inline-flex items-center gap-1.5 px-2.5 py-1 font-medium rounded-md bg-emerald-700 text-white hover:bg-emerald-800"
                >
                  {workspaceBanner.linkLabel || 'Open'}
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              )}
              <button
                type="button"
                onClick={() => setWorkspaceBanner(null)}
                aria-label="Dismiss workspace message"
                className="p-1 rounded-md text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {dueCandidates.length > 0 && (
          <div
            role="region"
            aria-label="Automated reminders due"
            className="no-print mb-5 px-4 py-3 rounded-xl border border-blue-200 dark:border-blue-800/70 bg-blue-50 dark:bg-blue-950/30 text-blue-950 dark:text-blue-100 flex flex-wrap items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-center gap-2.5">
              <Zap className="w-4 h-4 shrink-0 text-blue-700 dark:text-blue-400" aria-hidden="true" />
              <span>
                <strong>
                  {dueCandidates.length}{' '}
                  {dueCandidates.length === 1
                    ? 'payment reminder is'
                    : 'payment reminders are'}{' '}
                  due
                </strong>{' '}
                under your automation schedule (PDFs will be attached automatically).
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={Boolean(batchProgress?.active || isExportingPdf)}
                onClick={() => {
                  const triggerMap: Record<string, string> = {};
                  for (const item of dueCandidates) {
                    triggerMap[item.invoice.id] = item.triggerKey;
                  }
                  const mode: BatchDispatchChannel =
                    automationCapabilities.whatsappCloudConfigured &&
                    automationConfig.preferredWhatsAppEngine === 'whatsapp-api'
                      ? 'both'
                      : 'email-auto';
                  void handleRunBatchAutomatedDispatch(
                    dueCandidates.map((d) => d.invoice),
                    mode,
                    automationConfig.customFollowUpNote,
                    triggerMap
                  );
                }}
                className="min-h-[30px] inline-flex items-center gap-1.5 px-3 py-1 font-semibold rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                Auto-Send Due ({dueCandidates.length})
              </button>
              <button
                type="button"
                onClick={() => setView('saved')}
                className="min-h-[30px] px-2.5 py-1 font-medium rounded-md border border-blue-300 dark:border-blue-700 bg-white dark:bg-slate-900 hover:bg-blue-100 dark:hover:bg-blue-900/40 cursor-pointer"
              >
                Review Queue
              </button>
            </div>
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
                onDownloadPdf={() => handleSavePdfToDevice(invoice)}
                onSendGmailWithAttachment={(payload) =>
                  handleSendGmailWithAttachment(payload, invoice)
                }
                onShareAttachmentToChannel={(params) =>
                  handleShareAttachmentToChannel(params, invoice)
                }
                onSharePdfFile={handleSharePdfFile}
                onPrintPdf={handlePrintPdf}
                isExportingPdf={isExportingPdf}
                defaultCountryCode={defaultCountryCode}
                onChangeDefaultCountryCode={handleCountryCodeChange}
                automationCapabilities={automationCapabilities}
                automationConfig={automationConfig}
                onUpdateAutomationConfig={handleUpdateAutomationConfig}
                onAutoSendEmailApi={(payload) =>
                  handleAutoSendEmailApi(payload, invoice)
                }
                onAutoSendWhatsAppApi={(payload) =>
                  handleAutoSendWhatsAppApi(payload, invoice)
                }
                onOpenIntegrations={() => setIntegrationsModalOpen(true)}
              />
            ) : (
              <SavedInvoicesPanel
                user={user}
                onSignIn={handleOpenSignInModal}
                invoices={savedInvoices}
                unsyncedIds={unsyncedIds}
                activeInvoiceId={invoice.id}
                defaultCountryCode={defaultCountryCode}
                isExportingPdf={isExportingPdf}
                automationConfig={automationConfig}
                automationCapabilities={automationCapabilities}
                dispatchLogs={dispatchLogs}
                dueCandidates={dueCandidates}
                scheduledServerJobs={scheduledServerJobs}
                batchProgress={batchProgress}
                onUpdateAutomationConfig={handleUpdateAutomationConfig}
                onSyncBackgroundSchedule={handleSyncBackgroundSchedule}
                onCancelScheduledJob={handleCancelScheduledJob}
                onRunBatchAutomatedDispatch={handleRunBatchAutomatedDispatch}
                onRetryCloudSync={handleRetryCloudSync}
                onExportDeviceBackup={handleExportDeviceBackup}
                onImportDeviceBackup={handleImportDeviceBackup}
                onDispatchReminderWithAttachment={
                  handleDispatchReminderWithAttachment
                }
                onSaveInvoicePdfToDevice={handleSavePdfToDevice}
                onLoadInvoice={handleLoadSavedInvoice}
                onDuplicateInvoice={handleDuplicateSaved}
                onDeleteInvoice={handleDeleteSaved}
                onUpdateStatus={handleUpdateSavedStatus}
                onCreateBlank={handleCreateBlank}
                onOpenIntegrations={() => setIntegrationsModalOpen(true)}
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
          className={`w-[794px] ${
            getExportSurfaceBg(invoice) === '#0B1120' ? 'bg-[#0B1120]' : 'bg-white'
          }`}
        >
          <InvoicePreview invoice={invoice} forExport={true} />
        </div>
        {secondaryRenderInvoice && (
          <div
            ref={secondaryExportSheetRef}
            className={`w-[794px] ${
              getExportSurfaceBg(secondaryRenderInvoice) === '#0B1120'
                ? 'bg-[#0B1120]'
                : 'bg-white'
            }`}
          >
            <InvoicePreview invoice={secondaryRenderInvoice} forExport={true} />
          </div>
        )}
      </div>

      <SignInModal
        open={signInModalOpen}
        isSigningIn={isSigningIn}
        authError={authError}
        onClose={() => setSignInModalOpen(false)}
        onGoogleSignIn={handleModalGoogleSignIn}
        onAppleSignIn={handleModalAppleSignIn}
        onEmailSignIn={handleModalEmailSignIn}
        onEmailRegister={handleModalEmailRegister}
        onContinueOnDevice={handleContinueAsGuest}
      />

      <IntegrationsModal
        open={integrationsModalOpen}
        user={user}
        capabilities={automationCapabilities}
        isRefreshing={isRefreshingCapabilities}
        onClose={() => setIntegrationsModalOpen(false)}
        onRefreshCapabilities={handleRefreshAutomationCapabilities}
        onConnectGmail={handleConnectGmailFromIntegrations}
        onTestWhatsApp={handleTestWhatsAppConnection}
        onTestEmailApi={handleTestEmailApi}
        onTestWebhook={handleTestWebhook}
        onOpenSignIn={handleOpenSignInModal}
      />

      <WorkspaceConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        detailItems={confirmState?.detailItems}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        secondaryLabel={confirmState?.secondaryLabel}
        isBusy={isWorkspaceBusy}
        onConfirm={() => {
          if (confirmState) void confirmState.onConfirm();
        }}
        onSecondary={
          confirmState?.onSecondary
            ? () => {
                if (confirmState.onSecondary) void confirmState.onSecondary();
              }
            : undefined
        }
        onCancel={() => {
          if (!isWorkspaceBusy) setConfirmState(null);
        }}
      />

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
