import type { User } from 'firebase/auth';
import {
  Check,
  Eye,
  EyeOff,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { BankDetails, SavedPayoutProfile, SenderProfile } from '../types/invoice';
import { maskAccountNumber, maskUpiOrHandle } from '../utils/masking';
import { hasAnyBankDetails } from '../utils/invoiceMath';

interface ProfileVaultModalProps {
  open: boolean;
  user: User | null;
  profiles: SavedPayoutProfile[];
  currentBank: BankDetails;
  currentSender: SenderProfile;
  onClose: () => void;
  onApplyProfile: (profile: SavedPayoutProfile) => void;
  onSaveProfile: (label: string, makeDefault: boolean) => Promise<void>;
  onSetDefaultProfile: (profileId: string) => Promise<void>;
  onDeleteProfile: (profileId: string) => Promise<void>;
  onOpenSignIn: () => void;
}

export function ProfileVaultModal({
  open,
  user,
  profiles,
  currentBank,
  currentSender,
  onClose,
  onApplyProfile,
  onSaveProfile,
  onSetDefaultProfile,
  onDeleteProfile,
  onOpenSignIn,
}: ProfileVaultModalProps) {
  const [newLabel, setNewLabel] = useState('');
  const [makeDefault, setMakeDefault] = useState(true);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) {
      setRevealedIds({});
      setConfirmDeleteId(null);
      setStatusNote(null);
    }
  }, [open]);

  if (!open) return null;

  const canSaveCurrent =
    hasAnyBankDetails(currentBank) || Boolean(currentSender.businessName.trim());

  const handleSaveCurrent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSaveCurrent) return;
    const fallbackLabel =
      currentBank.bankName.trim() ||
      currentSender.businessName.trim() ||
      'Primary Account';
    setSaving(true);
    setStatusNote(null);
    try {
      await onSaveProfile(newLabel.trim() || fallbackLabel, makeDefault);
      setNewLabel('');
      setStatusNote('Saved securely to your profile vault.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="vault-modal-title"
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/55 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl max-h-[90vh] flex flex-col bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#DDD9CC] dark:border-[#20302A] flex items-start justify-between gap-4">
          <div>
            <h2
              id="vault-modal-title"
              className="font-serif text-xl font-medium tracking-[-0.02em] text-[#0F3D34] dark:text-[#F2F4F1]"
            >
              Account &amp; Bank Vault
            </h2>
            <p className="mt-1 text-xs text-[#5C6761] dark:text-[#9CA9A3]">
              Save your bank accounts once and apply them to any invoice in a single click. Account numbers stay masked by default.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account and bank vault"
            className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-6">
          {/* Save Current Form */}
          <form
            onSubmit={handleSaveCurrent}
            className="pb-5 border-b border-[#DDD9CC] dark:border-[#20302A] space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.06em] text-[#5C6761] dark:text-[#9CA9A3]">
                Save Current Invoice Account
              </span>
              {canSaveCurrent && (
                <span className="font-mono text-[11px] text-[#5C6761] dark:text-[#9CA9A3] tabular-nums">
                  {currentBank.bankName || currentSender.businessName}
                  {currentBank.accountNumber
                    ? ` · ${maskAccountNumber(currentBank.accountNumber)}`
                    : ''}
                </span>
              )}
            </div>

            {canSaveCurrent ? (
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  maxLength={80}
                  placeholder="Profile label (e.g. HDFC Personal UPI, Mercury USD)"
                  className="flex-1 min-h-[38px] px-3 py-1.5 text-xs bg-[#F8F6F0] dark:bg-[#0D1613] border border-[#DDD9CC] dark:border-[#20302A] rounded-md text-[#0F3D34] dark:text-[#F2F4F1] placeholder:text-zinc-400 focus:outline-none focus:border-[#0F3D34] dark:focus:border-[#34D399]"
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-md bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F] hover:bg-[#165246] dark:hover:bg-[#6EE7B7] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  {saving ? 'Saving...' : 'Save to Vault'}
                </button>
              </div>
            ) : (
              <p className="text-xs text-[#5C6761] dark:text-[#9CA9A3]">
                Fill in your business name or bank details in Step 1, then save them here to reuse across every future invoice.
              </p>
            )}

            {canSaveCurrent && (
              <label className="inline-flex items-center gap-2 text-xs text-[#49544F] dark:text-[#9CA9A3] cursor-pointer">
                <input
                  type="checkbox"
                  checked={makeDefault}
                  onChange={(e) => setMakeDefault(e.target.checked)}
                  className="w-3.5 h-3.5 rounded border-[#C9C4B4] dark:border-[#2B4038]"
                />
                Use automatically as my default for every new blank invoice
              </label>
            )}

            {statusNote && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                {statusNote}
              </p>
            )}
          </form>

          {/* Saved Profiles List */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.06em] text-[#5C6761] dark:text-[#9CA9A3]">
                Saved Payout Profiles ({profiles.length})
              </span>
              {!user && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSignIn();
                  }}
                  className="text-xs font-medium text-[#0F3D34] dark:text-[#F2F4F1] underline underline-offset-2 cursor-pointer"
                >
                  Sign in for cloud vault
                </button>
              )}
            </div>

            {profiles.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#5C6761] dark:text-[#9CA9A3] border border-dashed border-[#DDD9CC] dark:border-[#20302A] rounded-md">
                No saved profiles yet. Add one above to stop retyping bank details.
              </p>
            ) : (
              <div className="divide-y divide-[#DDD9CC] dark:divide-[#20302A] border border-[#DDD9CC] dark:border-[#20302A] rounded-md">
                {profiles.map((profile) => {
                  const revealed = Boolean(revealedIds[profile.id]);
                  const accountDisplay = revealed
                    ? profile.bank.accountNumber || 'Not set'
                    : maskAccountNumber(profile.bank.accountNumber);
                  const upiDisplay = profile.bank.upiOrHandle
                    ? revealed
                      ? profile.bank.upiOrHandle
                      : maskUpiOrHandle(profile.bank.upiOrHandle)
                    : '';

                  return (
                    <div
                      key={profile.id}
                      className="p-4 flex flex-col gap-2.5 bg-white dark:bg-[#111B18]"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-baseline gap-2">
                            <span className="text-sm font-semibold text-[#0F3D34] dark:text-[#F2F4F1] truncate">
                              {profile.label}
                            </span>
                            {profile.isDefault && (
                              <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#5C6761] dark:text-[#9CA9A3]">
                                Default
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-[#5C6761] dark:text-[#9CA9A3]">
                            {[profile.sender.businessName, profile.bank.bankName]
                              .filter(Boolean)
                              .join(' · ') || 'No bank name'}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedIds((prev) => ({
                                ...prev,
                                [profile.id]: !prev[profile.id],
                              }))
                            }
                            aria-label={revealed ? 'Hide account details' : 'Reveal account details'}
                            className="min-h-[30px] inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#49544F] dark:text-[#9CA9A3] hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                          >
                            {revealed ? (
                              <>
                                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                                Hide
                              </>
                            ) : (
                              <>
                                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                Reveal
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onApplyProfile(profile);
                              onClose();
                            }}
                            className="min-h-[30px] px-3 py-1 text-xs font-medium rounded-md bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F] hover:bg-[#165246] dark:hover:bg-[#6EE7B7] cursor-pointer"
                          >
                            Apply
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-[#49544F] dark:text-[#9CA9A3] tabular-nums">
                          <span>Acct: {accountDisplay}</span>
                          {profile.bank.routingCode && (
                            <span>Code: {revealed ? profile.bank.routingCode : '••••••'}</span>
                          )}
                          {upiDisplay && <span>UPI: {upiDisplay}</span>}
                        </div>

                        <div className="flex items-center gap-3 text-[11px]">
                          {!profile.isDefault && (
                            <button
                              type="button"
                              onClick={() => void onSetDefaultProfile(profile.id)}
                              className="text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                            >
                              Set default
                            </button>
                          )}
                          {confirmDeleteId === profile.id ? (
                            <button
                              type="button"
                              onClick={() => {
                                void onDeleteProfile(profile.id);
                                setConfirmDeleteId(null);
                              }}
                              className="font-semibold text-rose-700 dark:text-rose-400 cursor-pointer"
                            >
                              Confirm delete
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(profile.id)}
                              aria-label={`Delete ${profile.label}`}
                              className="inline-flex items-center gap-1 text-zinc-400 hover:text-rose-700 dark:hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" aria-hidden="true" />
                              Remove
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Honest Security Architecture Summary */}
          <div className="pt-4 border-t border-[#DDD9CC] dark:border-[#20302A] space-y-2 text-xs text-[#49544F] dark:text-[#9CA9A3]">
            <div className="flex items-center gap-1.5 font-semibold text-[#0F3D34] dark:text-[#F2F4F1]">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              How your bank details are kept private
            </div>
            <ul className="space-y-1.5 text-[11px] leading-relaxed pl-5 list-disc">
              <li>
                <strong>Strict owner-only database rules:</strong> When signed in, profiles live under your verified UID path only. All other accounts and unauthenticated requests are hard-denied by default.
              </li>
              <li>
                <strong>Masked by default:</strong> Account numbers and UPI handles stay obscured in the interface until you explicitly reveal them.
              </li>
              <li>
                <strong>Clean device handling:</strong> When signed in, account drafts in browser session storage strip bank fields. Guest profiles stay strictly on this browser only.
              </li>
              <li>
                <span className="inline-flex items-center gap-1">
                  <Lock className="w-3 h-3 inline" aria-hidden="true" />
                  Client details &amp; payment records are never shared across accounts or exposed on public routes.
                </span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
