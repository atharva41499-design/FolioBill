import { useEffect, useRef, useState, type ReactNode } from 'react';

export interface DropdownOption {
  id: string;
  label: string;
  description?: string;
  icon?: ReactNode;
  danger?: boolean;
  dividerBefore?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

interface DropdownMenuProps {
  trigger: ReactNode;
  options: DropdownOption[];
  align?: 'left' | 'right';
  widthClass?: string;
  ariaLabel: string;
  triggerClassName?: string;
}

export function DropdownMenu({
  trigger,
  options,
  align = 'right',
  widthClass = 'w-56',
  ariaLabel,
  triggerClassName = '',
}: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative inline-block text-left">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={triggerClassName}
      >
        {trigger}
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute ${
            align === 'right' ? 'right-0 origin-top-right' : 'left-0 origin-top-left'
          } mt-1.5 ${widthClass} z-50 rounded-lg bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] shadow-[0_16px_40px_-14px_rgba(15,61,52,0.24)] py-1.5 menu-pop`}
        >
          {options.map((opt) => (
            <div key={opt.id}>
              {opt.dividerBefore && (
                <div className="my-1 border-t border-[#EBE7DC] dark:border-[#20302A]" />
              )}
              <button
                type="button"
                role="menuitem"
                disabled={opt.disabled}
                onClick={() => {
                  setOpen(false);
                  opt.onSelect();
                }}
                className={`group w-full min-h-[38px] px-3 py-2 text-left flex items-start gap-2.5 text-xs transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  opt.danger
                    ? 'text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                    : 'text-[#141917] dark:text-[#F2F4F1] hover:bg-[#EBE7DC]/75 dark:hover:bg-[#182621]'
                }`}
              >
                {opt.icon && (
                  <span className="mt-0.5 shrink-0 text-[#49544F] dark:text-[#9CA9A3]">
                    {opt.icon}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block font-medium leading-tight">{opt.label}</span>
                  {opt.description && (
                    <span className="block mt-0.5 text-[11px] text-[#6F7A74] dark:text-[#72807A] leading-snug">
                      {opt.description}
                    </span>
                  )}
                </span>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
