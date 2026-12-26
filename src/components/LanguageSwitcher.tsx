import { Check, ChevronDown, Globe, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';

interface LanguageSwitcherProps {
  variant?: 'header' | 'sidebar' | 'inline';
  collapsed?: boolean;
  align?: 'left' | 'right';
}

export function LanguageSwitcher({
  variant = 'header',
  collapsed = false,
  align = 'right',
}: LanguageSwitcherProps) {
  const { language, setLanguage, meta, options, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.nativeName.toLowerCase().includes(q) ||
        opt.englishName.toLowerCase().includes(q) ||
        opt.regionHint.toLowerCase().includes(q) ||
        opt.code.toLowerCase().includes(q)
    );
  }, [options, query]);

  const handleSelect = (code: typeof language) => {
    setLanguage(code);
    setOpen(false);
    setQuery('');
  };

  if (variant === 'inline') {
    return (
      <div className="space-y-1.5">
        <label className="flex items-center gap-1.5 text-xs font-semibold text-[#0F3D34] dark:text-[#F2F4F1]">
          <Globe className="w-3.5 h-3.5 text-[#B48232] dark:text-[#D8A857]" aria-hidden="true" />
          <span>{t.followups.messageLanguage}</span>
        </label>
        <div className="flex flex-wrap gap-1.5">
          {options.map((opt) => {
            const active = opt.code === language;
            return (
              <button
                key={opt.code}
                type="button"
                onClick={() => setLanguage(opt.code)}
                className={`min-h-[32px] px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#0F3D34] dark:bg-[#34D399] text-[#F7F5EF] dark:text-[#06130F] border-[#0F3D34] dark:border-[#34D399]'
                    : 'bg-white dark:bg-[#111B18] text-[#3F4A45] dark:text-[#C5D0CB] border-[#DDD9CC] dark:border-[#20302A] hover:border-[#0F3D34] dark:hover:border-[#34D399]'
                }`}
              >
                <span>{opt.nativeName}</span>
                {opt.code !== 'en' && (
                  <span className={`ml-1 text-[10px] ${active ? 'opacity-80' : 'opacity-60'}`}>
                    ({opt.englishName})
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-[#5C6761] dark:text-[#9CA9A3]">
          {t.followups.messageLanguageHint}
        </p>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative">
      {variant === 'sidebar' ? (
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-haspopup="listbox"
          title={collapsed ? `${t.lang.label}: ${meta.nativeName}` : undefined}
          className={`w-full min-h-[36px] flex items-center ${
            collapsed ? 'justify-center px-2' : 'justify-between px-2.5'
          } rounded-md text-xs font-medium text-[#3F4A45] dark:text-[#9CA9A3] hover:bg-white/60 dark:hover:bg-[#182621]/60 hover:text-[#0F3D34] dark:hover:text-[#F2F4F1] transition-colors cursor-pointer`}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Globe className="w-4 h-4 shrink-0" aria-hidden="true" />
            {!collapsed && <span className="truncate">{meta.nativeName}</span>}
          </span>
          {!collapsed && (
            <span className="text-[10px] font-mono text-[#65706A] dark:text-[#7C8A84] uppercase">
              {meta.code}
            </span>
          )}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-label={`${t.lang.label}: ${meta.nativeName}`}
          className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-[#C9C4B4] dark:border-[#2B4038] bg-white/90 dark:bg-[#111B18] text-[#0F3D34] dark:text-[#F2F4F1] hover:bg-[#EBE7DC]/70 dark:hover:bg-[#182621] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Globe className="w-3.5 h-3.5 shrink-0 text-[#B48232] dark:text-[#D8A857]" aria-hidden="true" />
          <span className="hidden sm:inline">{meta.nativeName}</span>
          <span className="sm:hidden">{meta.shortLabel}</span>
          <ChevronDown
            className={`w-3 h-3 opacity-65 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>
      )}

      {open && (
        <div
          role="listbox"
          aria-label={t.lang.label}
          className={`menu-pop absolute z-50 ${
            variant === 'sidebar'
              ? 'bottom-full mb-2 left-0 w-[256px]'
              : align === 'left'
              ? 'top-full mt-2 left-0 w-[264px]'
              : 'top-full mt-2 right-0 w-[264px]'
          } rounded-lg border border-[#DDD9CC] dark:border-[#2B4038] bg-[#FCFBF8] dark:bg-[#111B18] shadow-tint-lg overflow-hidden`}
        >
          <div className="px-3 pt-2.5 pb-2 border-b border-[#EBE7DC] dark:border-[#20302A] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#0F3D34] dark:text-[#F2F4F1]">
                {t.lang.label}
              </span>
              <span className="text-[10px] text-[#65706A] dark:text-[#7C8A84]">
                11 languages
              </span>
            </div>
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#65706A] dark:text-[#7C8A84]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.lang.searchPlaceholder}
                className="w-full h-8 pl-8 pr-2.5 rounded-md text-xs bg-[#F3F0E8] dark:bg-[#0A110F] border border-[#DDD9CC] dark:border-[#20302A] text-[#141917] dark:text-[#F2F4F1] placeholder:text-[#65706A] dark:placeholder:text-[#7C8A84]"
              />
            </div>
          </div>

          <div className="max-h-[280px] overflow-y-auto p-1.5 space-y-0.5">
            {filtered.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-[#65706A] dark:text-[#7C8A84]">
                {t.lang.emptySearch}
              </p>
            ) : (
              filtered.map((opt) => {
                const active = opt.code === language;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => handleSelect(opt.code)}
                    className={`w-full px-2.5 py-2 rounded-md flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#E5ECE8] dark:bg-[#182621] text-[#0F3D34] dark:text-[#34D399]'
                        : 'text-[#141917] dark:text-[#E5EBE7] hover:bg-[#F3F0E8] dark:hover:bg-[#182621]/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold leading-tight truncate">
                        {opt.nativeName}
                      </p>
                      <p className="text-[11px] text-[#65706A] dark:text-[#7C8A84] truncate">
                        {opt.englishName} · {opt.regionHint}
                      </p>
                    </div>
                    {active && (
                      <Check className="w-3.5 h-3.5 shrink-0 text-[#0F3D34] dark:text-[#34D399]" aria-hidden="true" />
                    )}
                  </button>
                );
              })
            )}
          </div>

          <div className="px-3 py-2 border-t border-[#EBE7DC] dark:border-[#20302A] bg-[#F3F0E8]/60 dark:bg-[#0A110F]/60">
            <p className="text-[10px] leading-snug text-[#5C6761] dark:text-[#9CA9A3]">
              {t.lang.outboundNote}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
