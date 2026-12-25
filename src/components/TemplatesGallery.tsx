import { Check, Moon, Search, Sun } from 'lucide-react';
import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { TEMPLATE_OPTIONS, createInfluencerSampleInvoice } from '../data/presets';
import type {
  AccentColorId,
  CornerStyle,
  InvoiceData,
  InvoiceFontStyle,
  SheetDensity,
  SurfaceTone,
  TemplateCategory,
  TemplateId,
} from '../types/invoice';
import { CURATED_SWATCHES, getContrastingTextHex } from '../utils/colorPalette';
import { hasAnyBankDetails } from '../utils/invoiceMath';
import { InvoicePreview } from './InvoicePreview';

interface TemplatesGalleryProps {
  invoice: InvoiceData;
  onApplyTemplate: (params: {
    templateId: TemplateId;
    accentColor?: AccentColorId;
    customAccentHex?: string;
    surfaceTone?: SurfaceTone;
    goToBuilder?: boolean;
  }) => void;
  onSelectAccent: (accentColor: AccentColorId, customAccentHex: string) => void;
  onToggleSurfaceTone: (tone: SurfaceTone) => void;
  onUpdateStyleOptions?: (patch: {
    fontStyle?: InvoiceFontStyle;
    sheetDensity?: SheetDensity;
    cornerStyle?: CornerStyle;
    showAccentBar?: boolean;
  }) => void;
}

const CATEGORIES: Array<'All' | TemplateCategory> = [
  'All',
  'Neon & Pop',
  'Editorial',
  'Agency',
  'Modern',
  'Formal',
  'Dark',
  'Compact',
];

export function TemplatesGallery({
  invoice,
  onApplyTemplate,
  onSelectAccent,
  onToggleSurfaceTone,
  onUpdateStyleOptions,
}: TemplatesGalleryProps) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | TemplateCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // If the user's current builder invoice is blank, preview templates using rich sample data so every card looks alive
  const previewBaseInvoice = useMemo(() => {
    const hasContent =
      Boolean(invoice.sender.businessName.trim()) ||
      Boolean(invoice.client.company.trim() || invoice.client.name.trim()) ||
      hasAnyBankDetails(invoice.bank) ||
      invoice.items.some((item) => item.description.trim() || item.rate > 0);
    if (hasContent) return invoice;
    const sample = createInfluencerSampleInvoice();
    return {
      ...sample,
      accentColor: invoice.accentColor,
      customAccentHex: invoice.customAccentHex,
      surfaceTone: invoice.surfaceTone,
    };
  }, [invoice]);

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return TEMPLATE_OPTIONS.filter((tpl) => {
      if (selectedCategory !== 'All' && tpl.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.audience.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q) ||
        tpl.category.toLowerCase().includes(q) ||
        tpl.tag.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, selectedCategory]);

  const activeHex =
    invoice.accentColor === 'custom'
      ? invoice.customAccentHex.toUpperCase()
      : CURATED_SWATCHES.find((s) => s.accentId === invoice.accentColor)?.hex || '#1D4ED8';

  return (
    <section className="space-y-6">
      {/* Gallery Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-5 border-b border-[#DDD9CC] dark:border-[#20302A]">
        <div className="space-y-1">
          <h1 className="font-serif text-3xl font-medium tracking-tight text-[#0F3D34] dark:text-[#F2F4F1]">
            Invoice Templates
          </h1>
          <p className="text-sm text-[#5C6761] dark:text-[#9CA9A3]">
            {TEMPLATE_OPTIONS.length} architectural A4 layouts rendered live with your current accent palette and details.
          </p>
        </div>

        {/* Live 24-Color Palette, Paper Tone & UI Controls */}
        <div className="flex flex-col items-start lg:items-end gap-3">
          <div className="flex flex-wrap items-center gap-1.5 max-w-xl lg:justify-end" role="group" aria-label="Accent color swatches">
            {CURATED_SWATCHES.map((swatch) => {
              const isSelected = activeHex === swatch.hex.toUpperCase();
              return (
                <button
                  key={swatch.hex}
                  type="button"
                  title={swatch.label}
                  aria-label={`Apply ${swatch.label} accent color`}
                  onClick={() => onSelectAccent(swatch.accentId, swatch.hex)}
                  className={`w-5.5 h-5.5 rounded-full flex items-center justify-center transition-transform cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 focus-visible:ring-offset-1 ${
                    isSelected ? 'scale-110 ring-2 ring-[#0F3D34] dark:ring-[#34D399] ring-offset-2 ring-offset-[#F3F0E8] dark:ring-offset-[#0A110F]' : 'hover:scale-110'
                  }`}
                  style={{ backgroundColor: swatch.hex }}
                >
                  {isSelected && (
                    <Check
                      className="w-3 h-3"
                      style={{ color: getContrastingTextHex(swatch.hex) }}
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-[#DDD9CC] dark:border-[#20302A] bg-white dark:bg-[#111B18] p-0.5">
              <button
                type="button"
                onClick={() => onToggleSurfaceTone('light')}
                className={`min-h-[30px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                  invoice.surfaceTone === 'light'
                    ? 'bg-[#0F3D34] text-[#F7F5EF] dark:bg-[#34D399] dark:text-[#06130F]'
                    : 'text-[#49544F] dark:text-[#9CA9A3] hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                Light Paper
              </button>
              <button
                type="button"
                onClick={() => onToggleSurfaceTone('dark')}
                className={`min-h-[30px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                  invoice.surfaceTone === 'dark'
                    ? 'bg-[#0F3D34] text-[#F7F5EF] dark:bg-[#34D399] dark:text-[#06130F]'
                    : 'text-[#49544F] dark:text-[#9CA9A3] hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                Dark Paper
              </button>
            </div>

            {onUpdateStyleOptions && (
              <>
                <select
                  aria-label="Template font style"
                  value={invoice.fontStyle || 'sans'}
                  onChange={(e) =>
                    onUpdateStyleOptions({ fontStyle: e.target.value as InvoiceFontStyle })
                  }
                  className="min-h-[32px] px-2.5 py-1 text-xs font-medium bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg text-[#0F3D34] dark:text-[#F2F4F1]"
                >
                  <option value="sans">Font: Sans</option>
                  <option value="serif">Font: Serif</option>
                  <option value="mono">Font: Mono</option>
                </select>
                <select
                  aria-label="Template density"
                  value={invoice.sheetDensity || 'balanced'}
                  onChange={(e) =>
                    onUpdateStyleOptions({ sheetDensity: e.target.value as SheetDensity })
                  }
                  className="min-h-[32px] px-2.5 py-1 text-xs font-medium bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg text-[#0F3D34] dark:text-[#F2F4F1]"
                >
                  <option value="airy">Spacing: Airy</option>
                  <option value="balanced">Spacing: Balanced</option>
                  <option value="compact">Spacing: Compact</option>
                </select>
                <select
                  aria-label="Template corner style"
                  value={invoice.cornerStyle || 'rounded'}
                  onChange={(e) =>
                    onUpdateStyleOptions({ cornerStyle: e.target.value as CornerStyle })
                  }
                  className="min-h-[32px] px-2.5 py-1 text-xs font-medium bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg text-[#0F3D34] dark:text-[#F2F4F1]"
                >
                  <option value="rounded">Corners: Soft</option>
                  <option value="sharp">Corners: Sharp</option>
                </select>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Filter templates by category"
          className="flex items-center gap-1 overflow-x-auto pb-1 md:pb-0"
        >
          {CATEGORIES.map((category) => {
            const count =
              category === 'All'
                ? TEMPLATE_OPTIONS.length
                : TEMPLATE_OPTIONS.filter((t) => t.category === category).length;
            const active = selectedCategory === category;
            return (
              <button
                key={category}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setSelectedCategory(category)}
                className={`relative min-h-[34px] px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'text-[#F7F5EF] dark:text-[#06130F]'
                    : 'text-[#49544F] dark:text-[#9CA9A3] hover:text-[#0F3D34] dark:hover:text-[#F2F4F1]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="templates-category-pill"
                    transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-md bg-[#0F3D34] dark:bg-[#34D399]"
                  />
                )}
                <span className="relative z-10">
                  {category}{' '}
                  <span className="opacity-70 tabular-nums">{count}</span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-72">
          <Search
            className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search layouts, styles, industries..."
            className="w-full min-h-[38px] pl-9 pr-3 py-1.5 text-xs bg-white dark:bg-[#111B18] border border-[#DDD9CC] dark:border-[#20302A] rounded-lg text-[#0F3D34] dark:text-[#F2F4F1] placeholder:text-zinc-400 focus:outline-none focus:border-[#0F3D34] dark:focus:border-[#34D399]"
          />
        </div>
      </div>

      {/* Live Preview Grid */}
      {filteredTemplates.length === 0 ? (
        <div className="py-16 text-center rounded-md border border-dashed border-[#C9C4B4] dark:border-[#20302A] bg-white dark:bg-[#111B18]">
          <p className="text-sm font-medium text-[#0F3D34] dark:text-[#F2F4F1]">
            No templates matched “{searchQuery}”.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('All');
            }}
            className="mt-3 text-xs font-medium text-[#0F3D34] dark:text-[#F2F4F1] hover:underline cursor-pointer"
          >
            Reset template filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filteredTemplates.map((tpl) => {
            const isActive = invoice.templateId === tpl.id;
            const forceDark =
              tpl.id === 'nocturne' ||
              tpl.id === 'cyber-neon' ||
              tpl.id === 'retro-arcade';
            const thumbInvoice: InvoiceData = {
              ...previewBaseInvoice,
              templateId: tpl.id,
              customAccentHex: tpl.defaultHex || previewBaseInvoice.customAccentHex,
              accentColor:
                tpl.category === 'Neon & Pop' || forceDark
                  ? tpl.defaultAccent || previewBaseInvoice.accentColor
                  : previewBaseInvoice.accentColor,
              surfaceTone: forceDark
                ? 'dark'
                : tpl.defaultTone === 'dark'
                ? 'dark'
                : previewBaseInvoice.surfaceTone,
            };

            return (
              <article
                key={tpl.id}
                className={`tpl-card-contain flex flex-col rounded-lg bg-white dark:bg-[#111B18] border transition-[border-color,transform] duration-150 hover:-translate-y-0.5 overflow-hidden ${
                  isActive
                    ? 'border-[#0F3D34] dark:border-[#34D399] ring-1 ring-[#0F3D34] dark:ring-[#34D399]'
                    : 'border-[#DDD9CC] dark:border-[#20302A] hover:border-[#0F3D34]/50 dark:hover:border-[#34D399]/50'
                }`}
              >
                {/* Scaled Live Thumbnail */}
                <div
                  onClick={() =>
                    onApplyTemplate({
                      templateId: tpl.id,
                      surfaceTone: forceDark
                        ? 'dark'
                        : tpl.defaultTone === 'dark'
                        ? 'dark'
                        : invoice.surfaceTone,
                      goToBuilder: true,
                    })
                  }
                  className="relative h-[300px] overflow-hidden bg-[#EBE7DC]/70 dark:bg-[#0A110F]/80 border-b border-[#DDD9CC] dark:border-[#20302A] cursor-pointer group"
                >
                  <div className="w-[794px] origin-top-left scale-[0.42] sm:scale-[0.46] md:scale-[0.43] xl:scale-[0.47] translate-x-3 translate-y-3 pointer-events-none select-none">
                    <InvoicePreview invoice={thumbInvoice} forExport={true} />
                  </div>
                  <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#EBE7DC]/95 via-[#EBE7DC]/40 to-transparent dark:from-[#0A110F]/95 dark:via-[#0A110F]/40 pointer-events-none" />
                </div>

                {/* Metadata Footer */}
                <div className="p-4 flex flex-col gap-3 flex-1 justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-sm font-semibold text-[#0F3D34] dark:text-[#F2F4F1]">
                        {tpl.name}
                      </h2>
                      <span className="text-[11px] font-medium text-[#5C6761] dark:text-[#9CA9A3]">
                        {tpl.category} · {tpl.tag}
                      </span>
                    </div>
                    <p className="text-xs text-[#5C6761] dark:text-[#9CA9A3] leading-relaxed">
                      {tpl.description}
                    </p>
                    <p className="text-[11px] text-[#6F7A74] dark:text-[#72807A]">
                      Best for {tpl.audience}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-200/70 dark:border-[#20302A]">
                    <button
                      type="button"
                      onClick={() =>
                        onApplyTemplate({
                          templateId: tpl.id,
                          accentColor: tpl.defaultAccent,
                          customAccentHex: tpl.defaultHex,
                          surfaceTone: tpl.defaultTone,
                          goToBuilder: true,
                        })
                      }
                      className="text-[11px] font-medium text-[#5C6761] dark:text-[#9CA9A3] hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                    >
                      Use suggested palette
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onApplyTemplate({
                          templateId: tpl.id,
                          surfaceTone:
                            forceDark || tpl.defaultTone === 'dark'
                              ? 'dark'
                              : invoice.surfaceTone,
                          goToBuilder: true,
                        })
                      }
                      className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                          : 'bg-[#0F3D34] text-[#F7F5EF] dark:bg-[#34D399] dark:text-[#06130F] hover:bg-[#165246] dark:hover:bg-[#6EE7B7]'
                      }`}
                    >
                      {isActive ? (
                        <>
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          Active · Edit
                        </>
                      ) : (
                        'Use Template'
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
