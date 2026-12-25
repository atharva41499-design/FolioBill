import { useEffect, useRef, useState } from 'react';
import type { InvoiceData } from '../types/invoice';
import { InvoicePreview } from './InvoicePreview';

interface ScaledInvoiceSheetProps {
  invoice: InvoiceData;
  insetPx?: number;
  className?: string;
}

const A4_WIDTH_PX = 794;

/**
 * Measures the actual rendered card width via ResizeObserver so the 794px A4 sheet
 * always scales cleanly inside mobile, tablet, and desktop cards without clipping
 * left or right edges.
 */
export function ScaledInvoiceSheet({
  invoice,
  insetPx = 0,
  className = '',
}: ScaledInvoiceSheetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(360);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateWidth = () => {
      const next = el.clientWidth;
      if (next > 0) {
        setContainerWidth(next);
      }
    };

    updateWidth();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = entry.contentRect.width;
          if (w > 0) setContainerWidth(w);
        }
      });
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  const availableWidth = Math.max(180, containerWidth - insetPx * 2);
  const scale = Math.min(1, availableWidth / A4_WIDTH_PX);

  return (
    <div
      ref={containerRef}
      className={`relative w-full overflow-hidden pointer-events-none select-none ${className}`}
    >
      <div
        style={{
          position: 'absolute',
          top: `${insetPx}px`,
          left: `${insetPx}px`,
          width: `${A4_WIDTH_PX}px`,
          transformOrigin: 'top left',
          transform: `scale(${scale})`,
        }}
      >
        <InvoicePreview invoice={invoice} forExport={true} />
      </div>
    </div>
  );
}
