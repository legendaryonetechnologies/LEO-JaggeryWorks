import React, { useMemo, useState } from 'react';
import { Plus, Wallet, Printer, CreditCard, Search, Download } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { can } from '../domain/permissions';
import { AccountEntry, PaymentReceipt } from '../domain/types';
import { calcBatchUnitCost } from '../domain/calculations';
import { formatCurrency, formatDate, formatKg, isOverdue, todayIsoDate } from '../utils/format';
import { exportRowsToCsv } from '../utils/export';
import { EmptyState, Modal, PageHeader, StatusBadge } from '../components/ui';
import { PrintInvoiceModal } from '../components/PrintPreview';

export default function CostsAccountsPage() {
  const { db, activeRole, activeBranchId, addAccountEntry, recordPayment, pushToast } = useAppStore();

  const canCreate = can(activeRole, 'accounts', 'create');
  const canEdit = can(activeRole, 'accounts', 'edit');
  const canExport = can(activeRole, 'accounts', 'export');

  const sym = db.settings.currencySymbol;
  const [tab, setTab] = useState<'ledger' | 'receipts'>('ledger');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  const [newOpen, setNewOpen] = useState(false);
  const [payTarget, setPayTarget] = useState<AccountEntry | null>(null);
  const [printTarget, setPrintTarget] = useState<AccountEntry | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.accounts
      .filter((a) => !a.archived && (activeBranchId === 'all' ? true : a.branchId === activeBranchId))
      .filter((a) => (typeFilter === 'ALL' ? true : a.entryType === typeFilter))
      .filter(
        (a) =>
          !q ||
          a.refCode.toLowerCase().includes(q) ||
          a.counterpartyAlias.toLowerCase().includes(q) ||
          (a.batchCode || '').toLowerCase().includes(q)
      )
      .sort((a, b) => b.entryDate.localeCompare(a.entryDate));
  }, [db.accounts, activeBranchId, typeFilter, search]);

  const paymentsFiltered = useMemo(
    () =>
      db.payments.filter((p) => (activeBranchId === 'all' ? true : p.branchId === activeBranchId)),
    [db.payments, activeBranchId]
  );

  const summary = useMemo(() => {
    const buyerDue = filtered
      .filter((a) => a.entryType === 'Sales Invoice' && a.status !== 'Voided')
      .reduce((s, a) => s + a.outstandingAmount, 0);
    const supplierDue = filtered
      .filter((a) => a.entryType === 'Supplier Due' && a.status !== 'Voided')
      .reduce((s, a) => s + a.outstandingAmount, 0);
    const overdueCount = filtered.filter((a) => a.status !== 'Voided' && isOverdue(a.dueDate, a.outstandingAmount)).length;
    const collected = paymentsFiltered
      .filter((p) => p.direction === 'Inward (Buyer)')
      .reduce((s, p) => s + p.amount, 0);
    return { buyerDue, supplierDue, overdueCount, collected };
  }, [filtered, paymentsFiltered]);

  const [form, setForm] = useState({
    branchId: activeBranchId === 'all' ? db.branches[0]?.id ?? '' : activeBranchId,
    entryType: 'Batch Costing' as AccountEntry['entryType'],
    counterpartyAlias: '',
    batchId: '',
    rawMaterialPurchaseAmount: 0,
    enteredExpenses: 0,
    recordedOutputKg: 0,
    taxPercent: 0,
    extraCharges: 0,
    dueDate: todayIsoDate(),
    entryDate: todayIsoDate(),
    notes: '',
  });
  const [payForm, setPayForm] = useState({
    amount: 0,
    mode: 'UPI (Demo)' as PaymentReceipt['mode'],
    receiptDate: todayIsoDate(),
    referenceNote: '',
  });
  const [payError, setPayError] = useState('');

  const previewUnitCost = calcBatchUnitCost(
    form.rawMaterialPurchaseAmount,
    form.enteredExpenses,
    form.recordedOutputKg
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addAccountEntry(form);
    if (res.ok) {
      pushToast({ type: 'success', title: 'Entry posted', description: res.record?.refCode });
      setNewOpen(false);
    }
  };

  const handlePay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    setPayError('');
    const res = recordPayment({ accountEntryId: payTarget.id, ...payForm });
    if (!res.ok) {
      setPayError(res.error || 'Payment failed.');
      return;
    }
    pushToast({
      type: 'success',
      title: 'Settlement recorded',
      description: `${formatCurrency(payForm.amount, sym)} applied to ${payTarget.refCode}.`,
    });
    setPayTarget(null);
  };

  return (
    <div>
      <PageHeader
        title="06. Costs & Accounts"
        description="Recorded batch unit costs, buyer invoices, supplier dues, and local demo receipts (INR ₹)."
        actions={
          <>
            {canExport && (
              <button
                type="button"
                onClick={() =>
                  exportRowsToCsv(
                    filtered.map((a) => ({
                      Ref: a.refCode,
                      Type: a.entryType,
                      Party: a.counterpartyAlias,
                      Date: a.entryDate,
                      DueDate: a.dueDate,
                      TotalINR: a.totalAmount,
                      PaidINR: a.paidAmount,
                      OutstandingINR: a.outstandingAmount,
                      UnitCostPerKg: a.unitCostPerKg,
                      Status: a.status,
                    })),
                    'leo-jaggeryworks-accounts.csv'
                  )
                }
                className="btn-secondary"
              >
                <Download className="h-4 w-4" /> Export CSV
              </button>
            )}
            {canCreate && (
              <button
                type="button"
                onClick={() => {
                  const firstBatch = db.batches[0];
                  setForm({
                    branchId: activeBranchId === 'all' ? db.branches[0]?.id ?? '' : activeBranchId,
                    entryType: 'Batch Costing',
                    counterpartyAlias: 'Unit Direct Costing',
                    batchId: firstBatch?.id ?? '',
                    rawMaterialPurchaseAmount: 25000,
                    enteredExpenses: 8500,
                    recordedOutputKg: firstBatch?.outputQtyKg ?? 0,
                    taxPercent: 0,
                    extraCharges: 0,
                    dueDate: todayIsoDate(),
                    entryDate: todayIsoDate(),
                    notes: '',
                  });
                  setNewOpen(true);
                }}
                className="btn-primary"
              >
                <Plus className="h-4 w-4" /> Post Cost / Entry
              </button>
            )}
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card p-3.5">
          <div className="text-[11px] font-medium uppercase text-[#6b4e3d] dark:text-[#cbb59d]">Buyer Receivables</div>
          <div className="mt-1 text-xl font-bold text-amber-800 dark:text-amber-400">{formatCurrency(summary.buyerDue, sym)}</div>
        </div>
        <div className="card p-3.5">
          <div className="text-[11px] font-medium uppercase text-[#6b4e3d] dark:text-[#cbb59d]">Supplier Dues</div>
          <div className="mt-1 text-xl font-bold">{formatCurrency(summary.supplierDue, sym)}</div>
        </div>
        <div className="card p-3.5">
          <div className="text-[11px] font-medium uppercase text-[#6b4e3d] dark:text-[#cbb59d]">Overdue Records</div>
          <div className="mt-1 text-xl font-bold text-red-700 dark:text-red-400">{summary.overdueCount}</div>
        </div>
        <div className="card p-3.5">
          <div className="text-[11px] font-medium uppercase text-[#6b4e3d] dark:text-[#cbb59d]">Inward Collected</div>
          <div className="mt-1 text-xl font-bold text-emerald-700 dark:text-emerald-400">{formatCurrency(summary.collected, sym)}</div>
        </div>
      </div>

      <div className="card mb-4 flex flex-wrap items-center justify-between gap-3 p-3.5">
        <div className="flex gap-1.5">
          <button type="button" onClick={() => setTab('ledger')} className={tab === 'ledger' ? 'btn-primary py-1.5 text-xs' : 'btn-secondary py-1.5 text-xs'}>
            Accounts Ledger ({filtered.length})
          </button>
          <button type="button" onClick={() => setTab('receipts')} className={tab === 'receipts' ? 'btn-primary py-1.5 text-xs' : 'btn-secondary py-1.5 text-xs'}>
            Receipts & Payouts ({paymentsFiltered.length})
          </button>
        </div>
        {tab === 'ledger' && (
          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-[180px]">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9c816d]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ref, party..."
                className="input-field pl-8"
              />
            </div>
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="input-field w-auto">
              <option value="ALL">All Types</option>
              <option value="Sales Invoice">Sales Invoice</option>
              <option value="Supplier Due">Supplier Due</option>
              <option value="Batch Costing">Batch Costing</option>
              <option value="Expense">Expense</option>
            </select>
          </div>
        )}
      </div>

      {tab === 'ledger' ? (
        <div className="card overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-6">
              <EmptyState icon={<Wallet className="h-6 w-6" />} title="No account entries" description="Adjust filters or post a new cost/invoice entry." />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#e5d8be] bg-[#f5efe2] text-[11px] uppercase tracking-wider text-[#5c3d2e] dark:border-[#3d2a20] dark:bg-[#2b1d17] dark:text-[#cbb59d]">
                  <tr>
                    <th className="px-4 py-3">Ref / Type</th>
                    <th className="px-4 py-3">Party / Batch</th>
                    <th className="px-4 py-3">Due Date</th>
                    <th className="px-4 py-3 text-right">Unit Cost/kg</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3 text-right">Paid</th>
                    <th className="px-4 py-3 text-right">Balance</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f1e7d3] dark:divide-[#35241b]">
                  {filtered.map((a) => {
                    const overdue = a.status !== 'Voided' && isOverdue(a.dueDate, a.outstandingAmount);
                    return (
                      <tr key={a.id} className="hover:bg-[#fbf8f1]/80 dark:hover:bg-[#2b1d17]/60">
                        <td className="px-4 py-3">
                          <div className="font-mono font-semibold">{a.refCode}</div>
                          <div className="text-[10px] text-[#6b4e3d] dark:text-[#cbb59d]">{a.entryType}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium">{a.counterpartyAlias}</div>
                          {a.batchCode && <div className="text-[10px] font-mono text-amber-800 dark:text-amber-400">{a.batchCode}</div>}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className={overdue ? 'font-semibold text-red-700 dark:text-red-400' : ''}>
                            {formatDate(a.dueDate, db.settings.dateFormat)}
                          </span>
                          {overdue && <div className="text-[10px] font-bold text-red-600">OVERDUE</div>}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {a.unitCostPerKg > 0 ? formatCurrency(a.unitCostPerKg, sym) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold whitespace-nowrap">{formatCurrency(a.totalAmount, sym)}</td>
                        <td className="px-4 py-3 text-right text-emerald-700 dark:text-emerald-400 whitespace-nowrap">{formatCurrency(a.paidAmount, sym)}</td>
                        <td className="px-4 py-3 text-right font-semibold text-amber-800 dark:text-amber-400 whitespace-nowrap">{formatCurrency(a.outstandingAmount, sym)}</td>
                        <td className="px-4 py-3"><StatusBadge status={overdue ? 'Overdue' : a.status} /></td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-1">
                            <button type="button" onClick={() => setPrintTarget(a)} className="rounded p-1.5 hover:bg-[#f1e7d3] dark:hover:bg-[#3d2a20]" title="Print demo invoice">
                              <Printer className="h-3.5 w-3.5" />
                            </button>
                            {canEdit && a.outstandingAmount > 0.01 && a.status !== 'Voided' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPayError('');
                                  setPayForm({ amount: a.outstandingAmount, mode: 'UPI (Demo)', receiptDate: todayIsoDate(), referenceNote: '' });
                                  setPayTarget(a);
                                }}
                                className="btn-primary py-1 text-[11px]"
                              >
                                <CreditCard className="h-3 w-3" /> Settle
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#e5d8be] bg-[#f5efe2] text-[11px] uppercase tracking-wider text-[#5c3d2e] dark:border-[#3d2a20] dark:bg-[#2b1d17] dark:text-[#cbb59d]">
                <tr>
                  <th className="px-4 py-3">Receipt Ref</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Invoice / Due</th>
                  <th className="px-4 py-3">Party</th>
                  <th className="px-4 py-3">Direction</th>
                  <th className="px-4 py-3">Mode</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1e7d3] dark:divide-[#35241b]">
                {paymentsFiltered.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-mono font-semibold">{p.refCode}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{formatDate(p.receiptDate, db.settings.dateFormat)}</td>
                    <td className="px-4 py-3 font-mono">{p.invoiceRef}</td>
                    <td className="px-4 py-3">{p.counterpartyAlias}</td>
                    <td className="px-4 py-3"><StatusBadge status={p.direction} /></td>
                    <td className="px-4 py-3">{p.mode}</td>
                    <td className="px-4 py-3 text-right font-semibold">{formatCurrency(p.amount, sym)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New Entry Modal */}
      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="Post Costing / Account Entry" subtitle="Manual INR entry — no real tax filing or payment gateway.">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="label-text">Entry Type</label>
              <select
                value={form.entryType}
                onChange={(e) => setForm({ ...form, entryType: e.target.value as AccountEntry['entryType'] })}
                className="input-field"
              >
                <option value="Batch Costing">Batch Costing</option>
                <option value="Sales Invoice">Sales Invoice</option>
                <option value="Supplier Due">Supplier Due</option>
                <option value="Expense">Expense</option>
              </select>
            </div>
            <div>
              <label className="label-text">Counterparty Alias *</label>
              <input
                type="text"
                value={form.counterpartyAlias}
                onChange={(e) => setForm({ ...form, counterpartyAlias: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Raw Material Purchase ({sym})</label>
              <input type="number" step="0.01" min="0" value={form.rawMaterialPurchaseAmount} onChange={(e) => setForm({ ...form, rawMaterialPurchaseAmount: parseFloat(e.target.value) || 0 })} className="input-field" />
            </div>
            <div>
              <label className="label-text">Entered Expenses ({sym})</label>
              <input type="number" step="0.01" min="0" value={form.enteredExpenses} onChange={(e) => setForm({ ...form, enteredExpenses: parseFloat(e.target.value) || 0 })} className="input-field" />
            </div>
            <div>
              <label className="label-text">Recorded Output (kg)</label>
              <input type="number" step="0.1" min="0" value={form.recordedOutputKg} onChange={(e) => setForm({ ...form, recordedOutputKg: parseFloat(e.target.value) || 0 })} className="input-field" />
            </div>
            <div>
              <label className="label-text">Due Date</label>
              <input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} className="input-field" required />
            </div>
          </div>
          {form.entryType === 'Batch Costing' && (
            <div className="rounded-lg bg-amber-50 p-2.5 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              Recorded Unit Cost: <strong>{formatCurrency(previewUnitCost, sym)} / kg</strong> ({formatKg(form.recordedOutputKg)} output)
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setNewOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Post Entry</button>
          </div>
        </form>
      </Modal>

      {/* Settlement Modal */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={payTarget ? `Record Settlement — ${payTarget.refCode}` : ''}
        subtitle={payTarget ? `Outstanding balance: ${formatCurrency(payTarget.outstandingAmount, sym)} (Simulated demo receipt)` : ''}
      >
        <form onSubmit={handlePay} className="space-y-4">
          {payError && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">{payError}</div>}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label-text">Amount ({sym}) *</label>
              <input type="number" step="0.01" min="0.01" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: parseFloat(e.target.value) || 0 })} className="input-field" required />
            </div>
            <div>
              <label className="label-text">Mode (Demo)</label>
              <select value={payForm.mode} onChange={(e) => setPayForm({ ...payForm, mode: e.target.value as PaymentReceipt['mode'] })} className="input-field">
                <option value="UPI (Demo)">UPI (Demo)</option>
                <option value="NEFT/RTGS (Demo)">NEFT/RTGS (Demo)</option>
                <option value="Cash">Cash</option>
                <option value="Cheque">Cheque</option>
              </select>
            </div>
          </div>
          <div>
            <label className="label-text">Receipt Date</label>
            <input type="date" value={payForm.receiptDate} onChange={(e) => setPayForm({ ...payForm, receiptDate: e.target.value })} className="input-field" required />
          </div>
          <div>
            <label className="label-text">Reference Note</label>
            <input type="text" value={payForm.referenceNote} onChange={(e) => setPayForm({ ...payForm, referenceNote: e.target.value })} className="input-field" placeholder="Demo transfer note..." />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPayTarget(null)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Post Demo Receipt</button>
          </div>
        </form>
      </Modal>

      <PrintInvoiceModal
        account={printTarget}
        order={printTarget?.orderId ? db.orders.find((o) => o.id === printTarget.orderId) : null}
        onClose={() => setPrintTarget(null)}
      />
    </div>
  );
}
