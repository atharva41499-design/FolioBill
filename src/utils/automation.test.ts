import assert from 'node:assert/strict';
import test from 'node:test';
import { createBlankInvoice } from '../data/presets';
import type { AutomationConfig, DispatchLogEntry } from '../types/invoice';
import {
  DEFAULT_AUTOMATION_CONFIG,
  buildServerReminderSchedulePlans,
  computeDueReminderCandidates,
} from './automation';

function makeInvoice(overrides: {
  id: string;
  invoiceNumber: string;
  dueDate: string;
  status?: 'draft' | 'sent' | 'paid';
  email?: string;
  phone?: string;
}) {
  const base = createBlankInvoice();
  base.id = overrides.id;
  base.invoiceNumber = overrides.invoiceNumber;
  base.dueDate = overrides.dueDate;
  base.status = overrides.status || 'sent';
  base.sender.businessName = 'Plated Studio';
  base.client.name = 'Elena Vance';
  base.client.email = overrides.email ?? 'elena@brand.com';
  base.client.phone = overrides.phone ?? '+1 310 555 0198';
  base.items = [
    { id: 'item_1', description: 'Campaign', details: '', quantity: 1, rate: 1200 },
  ];
  return base;
}

test('computeDueReminderCandidates evaluates on-due, 3d-overdue, and 7d-overdue rules accurately', () => {
  const today = '2026-12-10';
  const invoices = [
    makeInvoice({ id: 'inv_future', invoiceNumber: 'INV-101', dueDate: '2026-12-12' }),
    makeInvoice({ id: 'inv_due', invoiceNumber: 'INV-102', dueDate: '2026-12-10' }),
    makeInvoice({ id: 'inv_3d', invoiceNumber: 'INV-103', dueDate: '2026-12-06' }),
    makeInvoice({ id: 'inv_7d', invoiceNumber: 'INV-104', dueDate: '2026-12-01' }),
    makeInvoice({
      id: 'inv_paid',
      invoiceNumber: 'INV-105',
      dueDate: '2026-11-20',
      status: 'paid',
    }),
  ];

  const logs: DispatchLogEntry[] = [
    {
      id: 'disp_1',
      invoiceId: 'inv_due',
      invoiceNumber: 'INV-102',
      channel: 'gmail',
      recipient: 'elena@brand.com',
      triggerKey: 'on-due',
      status: 'sent',
      messageId: 'msg_1',
      errorSummary: '',
      dispatchedAtIso: '2026-12-10T09:00:00Z',
    },
  ];

  const due = computeDueReminderCandidates(
    invoices,
    DEFAULT_AUTOMATION_CONFIG,
    logs,
    '1',
    today
  );

  // inv_future skipped (not due), inv_paid skipped (paid), inv_due skipped (already sent on-due)
  assert.equal(due.length, 2);
  assert.equal(due[0].invoice.id, 'inv_7d');
  assert.equal(due[0].triggerKey, '7d-overdue');
  assert.equal(due[1].invoice.id, 'inv_3d');
  assert.equal(due[1].triggerKey, '3d-overdue');
});

test('computeDueReminderCandidates respects disabled master schedule toggle', () => {
  const config: AutomationConfig = {
    ...DEFAULT_AUTOMATION_CONFIG,
    enableScheduledReminders: false,
  };
  const due = computeDueReminderCandidates(
    [makeInvoice({ id: 'inv_1', invoiceNumber: 'INV-1', dueDate: '2026-12-01' })],
    config,
    [],
    '1',
    '2026-12-10'
  );
  assert.equal(due.length, 0);
});

test('buildServerReminderSchedulePlans schedules future trigger dates and skips completed stages', () => {
  const now = new Date('2026-12-05T10:00:00.000Z');
  const inv = makeInvoice({
    id: 'inv_sched',
    invoiceNumber: 'INV-200',
    dueDate: '2026-12-10',
  });
  const logs: DispatchLogEntry[] = [
    {
      id: 'disp_done',
      invoiceId: 'inv_sched',
      invoiceNumber: 'INV-200',
      channel: 'email-api',
      recipient: 'elena@brand.com',
      triggerKey: 'on-due',
      status: 'sent',
      messageId: 'res_1',
      errorSummary: '',
      dispatchedAtIso: '2026-12-05T08:00:00Z',
    },
  ];

  const plans = buildServerReminderSchedulePlans(
    [inv],
    DEFAULT_AUTOMATION_CONFIG,
    logs,
    '1',
    now
  );

  assert.equal(plans.length, 2);
  assert.deepEqual(
    plans.map((p) => p.triggerKey),
    ['3d-overdue', '7d-overdue']
  );
  assert.equal(plans[0].sendAtIso, '2026-12-13T09:00:00.000Z');
  assert.equal(plans[1].sendAtIso, '2026-12-17T09:00:00.000Z');
});

test('computeDueReminderCandidates handles before-due and 14d-overdue escalation rules when enabled', () => {
  const today = '2026-12-10';
  const config: AutomationConfig = {
    ...DEFAULT_AUTOMATION_CONFIG,
    remindBeforeDueDays: 3,
    remind14DaysOverdue: true,
    emailSubjectTemplate: 'Reminder {{invoiceNumber}} — {{amount}}',
    emailBodyTemplate: 'Hi {{client}}, due {{dueDate}} for {{businessName}}.',
  };
  const soon = makeInvoice({ id: 'inv_soon', invoiceNumber: 'INV-301', dueDate: '2026-12-12' });
  const late = makeInvoice({ id: 'inv_late', invoiceNumber: 'INV-302', dueDate: '2026-11-20' });

  const due = computeDueReminderCandidates([soon, late], config, [], '1', today);
  assert.equal(due.length, 2);
  assert.equal(due[0].invoice.id, 'inv_late');
  assert.equal(due[0].triggerKey, '14d-overdue');
  assert.equal(due[1].invoice.id, 'inv_soon');
  assert.equal(due[1].triggerKey, 'before-due');
  assert.match(due[1].subject, /INV-301/);
  assert.match(due[1].emailBody, /Elena Vance/);
  assert.match(due[1].emailBody, /Plated Studio/);
});

