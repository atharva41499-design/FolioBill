/**
 * Masks sensitive financial strings (account numbers, IBANs, routing codes)
 * so only the last visible characters are displayed by default in the UI.
 */
export function maskAccountNumber(value: string, visibleTail = 4): string {
  const clean = (value || '').trim();
  if (!clean) return 'Not set';
  if (clean.length <= visibleTail) return '•'.repeat(clean.length);
  const maskedLen = Math.min(8, Math.max(4, clean.length - visibleTail));
  return `${'•'.repeat(maskedLen)} ${clean.slice(-visibleTail)}`;
}

export function maskUpiOrHandle(value: string): string {
  const clean = (value || '').trim();
  if (!clean) return '';
  const atIndex = clean.indexOf('@');
  if (atIndex <= 1) return clean;
  const local = clean.slice(0, atIndex);
  const domain = clean.slice(atIndex);
  const visiblePrefix = local.slice(0, Math.min(2, local.length));
  const visibleSuffix = local.length > 4 ? local.slice(-2) : '';
  return `${visiblePrefix}${'•'.repeat(Math.max(3, local.length - visiblePrefix.length - visibleSuffix.length))}${visibleSuffix}${domain}`;
}
