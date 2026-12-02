import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getContrastingTextHex,
  normalizeHexColor,
  resolveInvoicePalette,
} from './colorPalette';

test('normalizeHexColor normalizes 3-digit, 6-digit, and invalid inputs safely', () => {
  assert.equal(normalizeHexColor('#abc'), '#AABBCC');
  assert.equal(normalizeHexColor('1d4ed8'), '#1D4ED8');
  assert.equal(normalizeHexColor('not-a-hex', '#0F172A'), '#0F172A');
});

test('getContrastingTextHex picks dark ink on light fills and white ink on dark fills', () => {
  assert.equal(getContrastingTextHex('#FDE047'), '#0F172A');
  assert.equal(getContrastingTextHex('#1D4ED8'), '#FFFFFF');
});

test('resolveInvoicePalette applies custom hex colors across header, tints, and dark sheets', () => {
  const lightCustom = resolveInvoicePalette('custom', '#E11D48', 'light', 'swiss');
  assert.equal(lightCustom.primaryHex, '#E11D48');
  assert.equal(lightCustom.tableHeaderBgHex, '#E11D48');
  assert.equal(lightCustom.isDarkSheet, false);
  assert.notEqual(lightCustom.softBgHex, '#FFFFFF');

  const darkNocturne = resolveInvoicePalette('slate', '#0F172A', 'light', 'nocturne');
  assert.equal(darkNocturne.isDarkSheet, true);
  assert.equal(darkNocturne.primaryHex, '#38BDF8');
});
