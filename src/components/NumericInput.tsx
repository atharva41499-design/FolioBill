import { useEffect, useState, type FocusEvent } from 'react';

interface NumericInputProps {
  id?: string;
  ariaLabel?: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  placeholder?: string;
  className?: string;
  emptyOnZero?: boolean;
}

function formatNumericValue(value: number, emptyOnZero: boolean): string {
  if (!Number.isFinite(value)) return emptyOnZero ? '' : '0';
  if (value === 0 && emptyOnZero) return '';
  return String(value);
}

function sanitizeDecimalDraft(raw: string): string {
  // Keep digits and a single decimal point; strip leading zeros before integer digits
  let cleaned = raw.replace(/[^0-9.]/g, '');
  const firstDot = cleaned.indexOf('.');
  if (firstDot !== -1) {
    cleaned =
      cleaned.slice(0, firstDot + 1) +
      cleaned.slice(firstDot + 1).replace(/\./g, '');
  }
  cleaned = cleaned.replace(/^0+(?=\d)/, '');
  if (cleaned.startsWith('.')) {
    cleaned = `0${cleaned}`;
  }
  return cleaned;
}

export function NumericInput({
  id,
  ariaLabel,
  value,
  onChange,
  min = 0,
  max,
  placeholder = '0',
  className = '',
  emptyOnZero = true,
}: NumericInputProps) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(() => formatNumericValue(value, emptyOnZero));

  useEffect(() => {
    if (!focused) {
      setDraft(formatNumericValue(value, emptyOnZero));
      return;
    }
    // Keep external updates (e.g. clicking preset pill buttons) in sync while avoiding clobbering user typing
    const parsedDraft = draft === '' || draft === '.' ? 0 : Number(draft);
    if (Number.isFinite(value) && value !== parsedDraft) {
      setDraft(formatNumericValue(value, emptyOnZero));
    }
  }, [value, emptyOnZero, focused]);

  const clampValue = (num: number): number => {
    let next = num;
    if (min !== undefined) next = Math.max(min, next);
    if (max !== undefined) next = Math.min(max, next);
    return next;
  };

  const handleFocus = (e: FocusEvent<HTMLInputElement>) => {
    setFocused(true);
    if (value === 0 && emptyOnZero) {
      setDraft('');
    } else {
      const text = String(value);
      setDraft(text);
      requestAnimationFrame(() => {
        e.target.select();
      });
    }
  };

  const handleChange = (raw: string) => {
    const cleaned = sanitizeDecimalDraft(raw);
    if (cleaned === '') {
      setDraft('');
      onChange(clampValue(0));
      return;
    }

    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed)) return;

    const clamped = clampValue(parsed);
    // If max clamp modified the integer value (e.g., typing 150 for tax%), reflect clamped string
    if (max !== undefined && parsed > max) {
      setDraft(String(clamped));
    } else {
      setDraft(cleaned);
    }
    onChange(clamped);
  };

  const handleBlur = () => {
    setFocused(false);
    if (draft === '' || draft === '.') {
      const clampedZero = clampValue(0);
      onChange(clampedZero);
      setDraft(formatNumericValue(clampedZero, emptyOnZero));
      return;
    }
    const parsed = Number(draft);
    const clamped = Number.isFinite(parsed) ? clampValue(parsed) : clampValue(0);
    onChange(clamped);
    setDraft(formatNumericValue(clamped, emptyOnZero));
  };

  return (
    <input
      id={id}
      type="text"
      inputMode="decimal"
      aria-label={ariaLabel}
      value={draft}
      placeholder={placeholder}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onChange={(e) => handleChange(e.target.value)}
      className={className}
    />
  );
}
