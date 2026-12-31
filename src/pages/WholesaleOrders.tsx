import React, { useMemo, useState } from 'react';
import { Plus, Search, Truck, RotateCcw, Ban, Download } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { can } from '../domain/permissions';
import { WholesaleOrder } from '../domain/types';
import { calcOrderTotals } from '../domain/calculations';
import { formatCurrency, formatDate, formatKg, todayIsoDate } from '../utils/format';
import { exportRowsToCsv } from '../utils/export';
import { EmptyState, Modal, PageHeader, StatusBadge } from '../components/ui';

export default function WholesaleOrdersPage() {
  const {
    db,
    activeRole,
    activeBranchId,
    addOrder,
    dispatchOrder,
    recordOrderReturn,
    cancelOrder,
    pushToast,
  } = useAppStore();

  const canCreate = can(activeRole, 'orders', 'create');
  const canEdit = can(activeRole, 'orders', 'edit');
  const canExport = can(activeRole, 'orders', 'export');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [createOpen, setCreateOpen] = useState(false);
  const [dispatchTarget, setDispatchTarget] = useState<WholesaleOrder | null>(null);
  const [returnTarget, setReturnTarget] = useState<WholesaleOrder | null>(null);

  const sym = db.settings.currencySymbol;

  const availableLots = useMemo(
    () =>
      db.stockLots.filter(
        (s) =>
          !s.archived &&
          s.availableQtyKg > 0 &&
          (activeBranchId === 'all' ? true : s.branchId === activeBranchId)
      ),
    [db.stockLots, activeBranchId]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.orders
      .filter((o) => (activeBranchId === 'all' ? true : o.branchId === activeBranchId))
      .filter((o) => (statusFilter === 'ALL' ? true : o.status === statusFilter))
      .filter(
        (o) =>
          !q ||
          o.refCode.toLowerCase().includes(q) ||
          o.buyerAlias.toLowerCase().includes(q) ||
          o.lotCode.toLowerCase().includes(q) ||
          (o.invoiceRef || '').toLowerCase().includes(q)
      )
      .sort((a, b) => b.dispatchDate.localeCompare(a.dispatchDate));
  }, [db.orders, activeBranchId, statusFilter, search]);

  const [form, setForm] = useState({
    branchId: '',
    buyerId: db.buyers[0]?.id ?? '',
    stockLotId: '',
    requestedQtyKg: 100,
    agreedRatePerKg: 68,
    discountPercent: 0,
    taxPercent: db.settings.defaultTaxPercent,
    dispatchDate: todayIsoDate(),
    notes: '',
  });
  const [formError, setFormError] = useState('');

  const [dispatchQty, setDispatchQty] = useState(0);
  const [dispatchNote, setDispatchNote] = useState('');
  const [returnQty, setReturnQty] = useState(0);
  const [returnReason, setReturnReason] = useState('');
  const [actionError, setActionError] = useState('');

  const openNew = () => {
    setFormError('');
    const lot = availableLots[0];
    const sku = db.productSkus.find((s) => s.id === lot?.productSkuId);
    setForm({
      branchId: lot?.branchId || db.branches[0]?.id || '',
      buyerId: db.buyers[0]?.id ?? '',
      stockLotId: lot?.id ?? '',
      requestedQtyKg: lot ? Math.min(100, lot.availableQtyKg) : 0,
      agreedRatePerKg: sku?.unitPricePerKg ?? 68,
      discountPercent: 0,
      taxPercent: db.settings.defaultTaxPercent,
      dispatchDate: todayIsoDate(),
      notes: '',
    });
    setCreateOpen(true);
  };

  const totalsPreview = calcOrderTotals(
    form.requestedQtyKg,
    form.agreedRatePerKg,
    form.discountPercent,
    form.taxPercent
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const res = addOrder(form);
    if (!res.ok) {
      setFormError(res.error || 'Could not create order.');
      return;
    }
    pushToast({
      type: 'success',
      title: 'Wholesale order confirmed',
      description: `${res.record?.refCode} reserved ${formatKg(res.record?.requestedQtyKg ?? 0)} from ${res.record?.lotCode}.`,
    });
    setCreateOpen(false);
  };

  const handleDispatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispatchTarget) return;
    setActionError('');
    const res = dispatchOrder(dispatchTarget.id, dispatchQty, dispatchNote);
    if (!res.ok) {
      setActionError(res.error || 'Dispatch failed.');
      return;
    }
    pushToast({
      type: 'success',
      title: 'Dispatch posted',
      description: `Dispatched ${formatKg(dispatchQty)} on ${dispatchTarget.refCode}. Linked invoice created/updated.`,
    });
    setDispatchTarget(null);
  };

  const handleReturn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnTarget) return;
    setActionError('');
    const res = recordOrderReturn(returnTarget.id, returnQty, returnReason);
    if (!res.ok) {
      setActionError(res.error || 'Return failed.');
      return;
    }
    pushToast({
      type: 'warning',
      title: 'Commercial return logged',
      description: `${formatKg(returnQty)} returned to stock; invoice adjusted.`,
    });
    setReturnTarget(null);
  };

  return (
    <div>
      <PageHeader
        title="05. Wholesale Orders"
        description="Reserve available reviewed stock, process partial/full dispatches, and log commercial return records."
        actions={
          <>
            {canExport && (
              <button
                type="button"
                onClick={() => {
                  exportRowsToCsv(
                    filtered.map((o) => ({
                      OrderRef: o.refCode,
                      Buyer: o.buyerAlias,
                      Lot: o.lotCode,
                      SKU: o.productSkuCode,
                      RequestedKg: o.requestedQtyKg,
                      DispatchedKg: o.dispatchedQtyKg,
                      ReturnedKg: o.returnedQtyKg,
                      RatePerKg: o.agreedRatePerKg,
                      TotalINR: o.totalAmount,
                      Invoice: o.invoiceRef || '',
                      Status: o.status,
                    })),
                    'leo-jaggeryworks-orders.csv'
                  );
                }}
                className="btn-secondary"
              >
                <Download className="h-4 w-4" /> CSV
              </button>
            )}
            {canCreate && (
              <button type="button" onClick={openNew} className="btn-primary">
                <Plus className="h-4 w-4" /> New Wholesale Order
              </button>
            )}
          </>
        }
      />

      {/* Filter */}
      <div className="card mb-4 flex flex-wrap items-center gap-3 p-3.5">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9c816d]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order ref, buyer, lot, invoice..."
            className="input-field pl-8"
          />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field w-auto">
          <option value="ALL">All Statuses</option>
          {['Confirmed', 'Partially Fulfilled', 'Dispatched', 'Delivered', 'Returned', 'Cancelled'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Truck className="h-6 w-6" />}
              title="No wholesale orders found"
              description="Create a new order to allocate and reserve packed stock."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#e5d8be] bg-[#f5efe2] text-[11px] uppercase tracking-wider text-[#5c3d2e] dark:border-[#3d2a20] dark:bg-[#2b1d17] dark:text-[#cbb59d]">
                <tr>
                  <th className="px-4 py-3">Order Ref</th>
                  <th className="px-4 py-3">Buyer</th>
                  <th className="px-4 py-3">Product / Lot</th>
                  <th className="px-4 py-3 text-right">Req / Disp / Ret</th>
                  <th className="px-4 py-3 text-right">Rate</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">Dispatch / Invoice</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1e7d3] dark:divide-[#35241b]">
                {filtered.map((o) => {
                  const rem = Math.max(0, o.allocatedQtyKg - o.dispatchedQtyKg);
                  const retMax = Math.max(0, o.dispatchedQtyKg - o.returnedQtyKg);
                  return (
                    <tr key={o.id} className="hover:bg-[#fbf8f1]/80 dark:hover:bg-[#2b1d17]/60">
                      <td className="px-4 py-3 font-mono font-semibold">{o.refCode}</td>
                      <td className="px-4 py-3 font-medium">{o.buyerAlias}</td>
                      <td className="px-4 py-3">
                        <div>{o.productSkuCode}</div>
                        <div className="text-[11px] font-mono text-amber-800 dark:text-amber-400">{o.lotCode}</div>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <span className="font-semibold">{formatKg(o.requestedQtyKg)}</span>
                        <div className="text-[10px] text-[#6b4e3d] dark:text-[#cbb59d]">
                          Disp: {o.dispatchedQtyKg} · Ret: {o.returnedQtyKg}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">{formatCurrency(o.agreedRatePerKg, sym)}/kg</td>
                      <td className="px-4 py-3 text-right font-semibold whitespace-nowrap">{formatCurrency(o.totalAmount, sym)}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div>{formatDate(o.dispatchDate, db.settings.dateFormat)}</div>
                        <div className="text-[10px] font-mono text-[#6b4e3d] dark:text-[#cbb59d]">{o.invoiceRef || 'Not invoiced'}</div>
                      </td>
                      <td className="px-4 py-3"><StatusBadge status={o.status} /></td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          {canEdit && rem > 0 && o.status !== 'Cancelled' && (
                            <button
                              type="button"
                              onClick={() => {
                                setActionError('');
                                setDispatchQty(rem);
                                setDispatchNote('');
                                setDispatchTarget(o);
                              }}
                              className="btn-primary py-1 text-[11px]"
                            >
                              <Truck className="h-3 w-3" /> Dispatch
                            </button>
                          )}
                          {canEdit && retMax > 0 && o.status !== 'Cancelled' && (
                            <button
                              type="button"
                              onClick={() => {
                                setActionError('');
                                setReturnQty(Math.min(30, retMax));
                                setReturnReason('');
                                setReturnTarget(o);
                              }}
                              className="btn-secondary py-1 text-[11px]"
                              title="Log commercial return"
                            >
                              <RotateCcw className="h-3 w-3" /> Return
                            </button>
                          )}
                          {canEdit && o.dispatchedQtyKg === 0 && o.status !== 'Cancelled' && (
                            <button
                              type="button"
                              onClick={() => {
                                const res = cancelOrder(o.id, 'Cancelled by demo user');
                                if (!res.ok) pushToast({ type: 'error', title: res.error || 'Error' });
                                else pushToast({ type: 'info', title: 'Order cancelled', description: 'Reserved stock released.' });
                              }}
                              className="rounded p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                              title="Cancel order & release stock"
                            >
                              <Ban className="h-3.5 w-3.5" />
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

      {/* Create Order Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New Wholesale Order"
        subtitle="Creates a confirmed order and atomically reserves available stock."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {formError && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">{formError}</div>}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="label-text">Buyer *</label>
              <select
                value={form.buyerId}
                onChange={(e) => setForm({ ...form, buyerId: e.target.value })}
                className="input-field"
              >
                {db.buyers.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.alias} ({b.cityLabel})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Available Stock Lot *</label>
              <select
                value={form.stockLotId}
                onChange={(e) => {
                  const lot = availableLots.find((s) => s.id === e.target.value);
                  const sku = db.productSkus.find((s) => s.id === lot?.productSkuId);
                  setForm({
                    ...form,
                    stockLotId: e.target.value,
                    branchId: lot?.branchId || form.branchId,
                    agreedRatePerKg: sku?.unitPricePerKg ?? form.agreedRatePerKg,
                  });
                }}
                className="input-field"
                required
              >
                {availableLots.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.lotCode} · {l.productSkuCode} (Avail: {formatKg(l.availableQtyKg)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Requested Qty (kg) *</label>
              <input
                type="number"
                step="0.5"
                min="1"
                value={form.requestedQtyKg}
                onChange={(e) => setForm({ ...form, requestedQtyKg: parseFloat(e.target.value) || 0 })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Agreed Rate / kg ({sym}) *</label>
              <input
                type="number"
                step="0.5"
                min="1"
                value={form.agreedRatePerKg}
                onChange={(e) => setForm({ ...form, agreedRatePerKg: parseFloat(e.target.value) || 0 })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Discount (%)</label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="50"
                value={form.discountPercent}
                onChange={(e) => setForm({ ...form, discountPercent: parseFloat(e.target.value) || 0 })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Tax % ({db.settings.defaultTaxLabel})</label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="28"
                value={form.taxPercent}
                onChange={(e) => setForm({ ...form, taxPercent: parseFloat(e.target.value) || 0 })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Dispatch Date *</label>
              <input
                type="date"
                value={form.dispatchDate}
                onChange={(e) => setForm({ ...form, dispatchDate: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Notes</label>
              <input
                type="text"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="input-field"
              />
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs dark:border-amber-900/50 dark:bg-amber-950/30">
            <div className="flex flex-wrap gap-5">
              <span>Subtotal: <strong>{formatCurrency(totalsPreview.subtotal, sym)}</strong></span>
              <span>Discount: <strong>-{formatCurrency(totalsPreview.discountAmount, sym)}</strong></span>
              <span>Tax: <strong>{formatCurrency(totalsPreview.taxAmount, sym)}</strong></span>
              <span className="text-amber-900 dark:text-amber-300">Total: <strong>{formatCurrency(totalsPreview.totalAmount, sym)}</strong></span>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary" disabled={availableLots.length === 0}>
              Confirm & Reserve Stock
            </button>
          </div>
        </form>
      </Modal>

      {/* Dispatch Modal */}
      <Modal
        open={Boolean(dispatchTarget)}
        onClose={() => setDispatchTarget(null)}
        title={dispatchTarget ? `Dispatch Order — ${dispatchTarget.refCode}` : ''}
        subtitle={dispatchTarget ? `Remaining to dispatch: ${formatKg(dispatchTarget.allocatedQtyKg - dispatchTarget.dispatchedQtyKg)}` : ''}
      >
        <form onSubmit={handleDispatch} className="space-y-4">
          {actionError && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">{actionError}</div>}
          <div>
            <label className="label-text">Dispatch Quantity (kg) *</label>
            <input
              type="number"
              step="0.5"
              min="1"
              value={dispatchQty}
              onChange={(e) => setDispatchQty(parseFloat(e.target.value) || 0)}
              className="input-field"
              required
            />
          </div>
          <div>
            <label className="label-text">Carrier / Note</label>
            <input
              type="text"
              value={dispatchNote}
              onChange={(e) => setDispatchNote(e.target.value)}
              className="input-field"
              placeholder="Vehicle or carrier note..."
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDispatchTarget(null)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Confirm Dispatch</button>
          </div>
        </form>
      </Modal>

      {/* Return Modal */}
      <Modal
        open={Boolean(returnTarget)}
        onClose={() => setReturnTarget(null)}
        title={returnTarget ? `Commercial Return — ${returnTarget.refCode}` : ''}
        subtitle="Restores returned qty back to available stock and credits the linked invoice."
      >
        <form onSubmit={handleReturn} className="space-y-4">
          {actionError && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">{actionError}</div>}
          <div>
            <label className="label-text">Returned Qty (kg) *</label>
            <input
              type="number"
              step="0.5"
              min="1"
              value={returnQty}
              onChange={(e) => setReturnQty(parseFloat(e.target.value) || 0)}
              className="input-field"
              required
            />
          </div>
          <div>
            <label className="label-text">Return Reason *</label>
            <input
              type="text"
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              className="input-field"
              required
              placeholder="e.g., Transit lid damage"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReturnTarget(null)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-danger">Post Return</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
