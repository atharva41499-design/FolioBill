import { X } from 'lucide-react';

export interface WorkspaceConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  detailItems?: string[];
  confirmLabel: string;
  secondaryLabel?: string;
  cancelLabel?: string;
  isBusy?: boolean;
  onConfirm: () => void;
  onSecondary?: () => void;
  onCancel: () => void;
}

export function WorkspaceConfirmDialog({
  open,
  title,
  description,
  detailItems,
  confirmLabel,
  secondaryLabel,
  cancelLabel = 'Cancel',
  isBusy = false,
  onConfirm,
  onSecondary,
  onCancel,
}: WorkspaceConfirmDialogProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="workspace-confirm-title"
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
      onClick={() => {
        if (!isBusy) onCancel();
      }}
    >
      <div
        className="w-full max-w-md rounded-lg bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] shadow-2xl p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <h2
            id="workspace-confirm-title"
            className="text-base font-semibold text-[#0F3D34] dark:text-[#F2F4F1]"
          >
            {title}
          </h2>
          <button
            type="button"
            disabled={isBusy}
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer disabled:opacity-40"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
          {description}
        </p>

        {detailItems && detailItems.length > 0 && (
          <ul className="px-3.5 py-2.5 rounded-md bg-zinc-50 dark:bg-[#182621]/70 border border-[#DDD9CC] dark:border-[#20302A] text-xs text-[#2E3834] dark:text-[#E5EBE7] space-y-1">
            {detailItems.map((item) => (
              <li key={item} className="truncate">
                • {item}
              </li>
            ))}
          </ul>
        )}

        <div className="pt-2 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={isBusy}
            onClick={onCancel}
            className="min-h-[38px] px-3.5 py-1.5 text-xs font-medium rounded-lg border border-[#DDD9CC] dark:border-[#20302A] text-[#2E3834] dark:text-[#E5EBE7] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621] cursor-pointer disabled:opacity-40"
          >
            {cancelLabel}
          </button>

          {secondaryLabel && onSecondary && (
            <button
              type="button"
              disabled={isBusy}
              onClick={onSecondary}
              className="min-h-[38px] px-3.5 py-1.5 text-xs font-medium rounded-lg border border-[#C9C4B4] dark:border-[#2B4038] bg-white dark:bg-[#182621] text-[#0F3D34] dark:text-[#F2F4F1] hover:bg-[#EBE7DC] dark:hover:bg-[#182621] cursor-pointer disabled:opacity-40"
            >
              {secondaryLabel}
            </button>
          )}

          <button
            type="button"
            disabled={isBusy}
            onClick={onConfirm}
            className="min-h-[38px] px-4 py-1.5 text-xs font-medium rounded-lg bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F] hover:bg-[#165246] dark:hover:bg-[#6EE7B7] cursor-pointer disabled:opacity-50"
          >
            {isBusy ? 'Working...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
