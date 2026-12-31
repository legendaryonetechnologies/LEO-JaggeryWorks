import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Download,
  Printer,
  Archive,
  RotateCcw,
  Eye,
  Edit2,
  CheckCircle2,
  PauseCircle,
  Scale,
  ArrowUpDown,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { can } from '../domain/permissions';
import { CaneProcurement, ProcurementStatus, WeightUnit } from '../domain/types';
import { calcNetWeight, calcProcurementAmount, toKg } from '../domain/calculations';
import { formatCurrency, formatDate, formatKg, todayIsoDate } from '../utils/format';
import { exportRowsToCsv, exportRowsToXlsx } from '../utils/export';
import { Drawer, EmptyState, Modal, PageHeader, StatusBadge } from '../components/ui';
import { PrintWeighmentModal } from '../components/PrintPreview';

const STATUSES: ProcurementStatus[] = ['Weighed', 'Verified', 'Allocated', 'Settled', 'Held', 'Archived'];

export default function CaneProcurementPage() {
  const {
    db,
    activeRole,
    activeBranchId,
    addProcurement,
    updateProcurement,
    setProcurementStatus,
    toggleArchiveProcurement,
    pushToast,
  } = useAppStore();

  const canCreate = can(activeRole, 'procurement', 'create');
  const canEdit = can(activeRole, 'procurement', 'edit');
  const canArchive = can(activeRole, 'procurement', 'archive');
  const canExport = can(activeRole, 'procurement', 'export');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [showArchived, setShowArchived] = useState(false);
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CaneProcurement | null>(null);
  const [selected, setSelected] = useState<CaneProcurement | null>(null);
  const [printRec, setPrintRec] = useState<CaneProcurement | null>(null);

  const [form, setForm] = useState({
    branchId: activeBranchId === 'all' ? db.branches[0]?.id ?? '' : activeBranchId,
    supplierId: db.suppliers[0]?.id ?? '',
    lotCode: '',
    deliveryDate: todayIsoDate(),
    dueDate: todayIsoDate(),
    grossWeight: 6.5,
    tareWeight: 1.5,
    unit: 'tonne' as WeightUnit,
    ratePerUnit: 3350,
    vehicleLabel: 'TN-33 Demo Tractor',
    notes: '',
    status: 'Weighed' as ProcurementStatus,
  });
  const [formError, setFormError] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.procurements
      .filter((p) => (activeBranchId === 'all' ? true : p.branchId === activeBranchId))
      .filter((p) => (showArchived ? p.archived : !p.archived))
      .filter((p) => (statusFilter === 'ALL' ? true : p.status === statusFilter))
      .filter(
        (p) =>
          !q ||
          p.refCode.toLowerCase().includes(q) ||
          p.lotCode.toLowerCase().includes(q) ||
          p.supplierAlias.toLowerCase().includes(q) ||
          p.vehicleLabel.toLowerCase().includes(q)
      )
      .sort((a, b) =>
        sortDir === 'desc'
          ? b.deliveryDate.localeCompare(a.deliveryDate)
          : a.deliveryDate.localeCompare(b.deliveryDate)
      );
  }, [db.procurements, activeBranchId, showArchived, statusFilter, search, sortDir]);

  const totals = useMemo(() => {
    const active = filtered;
    return {
      count: active.length,
      netKg: active.reduce((s, p) => s + p.netWeightKg, 0),
      allocatedKg: active.reduce((s, p) => s + p.allocatedKg, 0),
      amount: active.reduce((s, p) => s + p.amount, 0),
    };
  }, [filtered]);

  const previewNet = calcNetWeight(Number(form.grossWeight) || 0, Number(form.tareWeight) || 0);
  const previewNetKg = toKg(previewNet, form.unit);
  const previewAmount = calcProcurementAmount(previewNet, Number(form.ratePerUnit) || 0);
  const sym = db.settings.currencySymbol;

  const openNew = () => {
    setEditing(null);
    setFormError('');
    const nextNum = 2601 + db.procurements.length;
    setForm({
      branchId: activeBranchId === 'all' ? db.branches[0]?.id ?? '' : activeBranchId,
      supplierId: db.suppliers[0]?.id ?? '',
      lotCode: `LOT-E-${nextNum}`,
      deliveryDate: todayIsoDate(),
      dueDate: todayIsoDate(),
      grossWeight: 6.5,
      tareWeight: 1.5,
      unit: 'tonne',
      ratePerUnit: 3350,
      vehicleLabel: 'TN-33 Demo Tractor',
      notes: '',
      status: 'Weighed',
    });
    setModalOpen(true);
  };

  const openEdit = (p: CaneProcurement) => {
    setEditing(p);
    setFormError('');
    setForm({
      branchId: p.branchId,
      supplierId: p.supplierId,
      lotCode: p.lotCode,
      deliveryDate: p.deliveryDate,
      dueDate: p.dueDate || p.deliveryDate,
      grossWeight: p.grossWeight,
      tareWeight: p.tareWeight,
      unit: p.unit,
      ratePerUnit: p.ratePerUnit,
      vehicleLabel: p.vehicleLabel,
      notes: p.notes,
      status: p.status,
    });
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!form.lotCode.trim()) {
      setFormError('Lot code is required.');
      return;
    }
    if (form.grossWeight <= form.tareWeight) {
      setFormError('Gross weight must be greater than tare weight.');
      return;
    }
    if (form.ratePerUnit <= 0) {
      setFormError('Rate per unit must be greater than 0.');
      return;
    }

    if (editing) {
      const res = updateProcurement(editing.id, form);
      if (!res.ok) {
        setFormError(res.error || 'Update failed.');
        return;
      }
      pushToast({ type: 'success', title: 'Procurement updated', description: `${editing.refCode} saved.` });
    } else {
      const res = addProcurement(form);
      if (!res.ok) {
        setFormError(res.error || 'Could not create record.');
        return;
      }
      pushToast({
        type: 'success',
        title: 'Cane lot received',
        description: `${res.record?.lotCode} (${formatKg(res.record?.netWeightKg ?? 0)}) recorded & supplier due posted.`,
      });
    }
    setModalOpen(false);
  };

  const handleExport = (type: 'csv' | 'xlsx') => {
    const rows = filtered.map((p) => ({
      Reference: p.refCode,
      LotCode: p.lotCode,
      Supplier: p.supplierAlias,
      DeliveryDate: p.deliveryDate,
      Gross: p.grossWeight,
      Tare: p.tareWeight,
      Net: p.netWeight,
      Unit: p.unit,
      NetKg: p.netWeightKg,
      AllocatedKg: p.allocatedKg,
      RatePerUnit: p.ratePerUnit,
      AmountINR: p.amount,
      Status: p.status,
    }));
    if (type === 'csv') exportRowsToCsv(rows, 'leo-jaggeryworks-cane-procurement.csv');
    else exportRowsToXlsx(rows, 'Procurement', 'leo-jaggeryworks-cane-procurement.xlsx');
    pushToast({ type: 'info', title: `Exported ${rows.length} row(s)`, description: type.toUpperCase() });
  };

  const linkedBatches = selected ? db.batches.filter((b) => b.procurementId === selected.id) : [];

  return (
    <div>
      <PageHeader
        title="01. Cane Procurement"
        description="Weighment arithmetic, supplier lot tracing, and purchase ledger. Manual entries only — no cultivation advice."
        actions={
          <>
            {canExport && (
              <>
                <button type="button" onClick={() => handleExport('csv')} className="btn-secondary">
                  <Download className="h-4 w-4" /> CSV
                </button>
                <button type="button" onClick={() => handleExport('xlsx')} className="btn-secondary">
                  <Download className="h-4 w-4" /> Excel
                </button>
              </>
            )}
            {canCreate && (
              <button type="button" onClick={openNew} className="btn-primary">
                <Plus className="h-4 w-4" /> Receive Cane Lot
              </button>
            )}
          </>
        }
      />

      {/* Summary strip */}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card p-3.5">
          <div className="text-[11px] font-medium uppercase text-[#6b4e3d] dark:text-[#cbb59d]">Receipts</div>
          <div className="mt-1 text-xl font-bold">{totals.count}</div>
        </div>
        <div className="card p-3.5">
          <div className="text-[11px] font-medium uppercase text-[#6b4e3d] dark:text-[#cbb59d]">Total Net Cane</div>
          <div className="mt-1 text-xl font-bold">{formatKg(totals.netKg)}</div>
        </div>
        <div className="card p-3.5">
          <div className="text-[11px] font-medium uppercase text-[#6b4e3d] dark:text-[#cbb59d]">Unallocated Balance</div>
          <div className="mt-1 text-xl font-bold text-amber-700 dark:text-amber-400">
            {formatKg(Math.max(0, totals.netKg - totals.allocatedKg))}
          </div>
        </div>
        <div className="card p-3.5">
          <div className="text-[11px] font-medium uppercase text-[#6b4e3d] dark:text-[#cbb59d]">Purchase Value</div>
          <div className="mt-1 text-xl font-bold">{formatCurrency(totals.amount, sym)}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="card mb-4 flex flex-wrap items-center gap-3 p-3.5">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9c816d]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search reference, lot, supplier, vehicle..."
            className="input-field pl-8"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="input-field w-auto"
          aria-label="Filter by status"
        >
          <option value="ALL">All Statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
          className="btn-secondary"
        >
          <ArrowUpDown className="h-3.5 w-3.5" /> Date ({sortDir === 'desc' ? 'Newest' : 'Oldest'})
        </button>
        <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#6b4e3d] dark:text-[#cbb59d]">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className="rounded border-[#dfd2b8] text-amber-700"
          />
          Archived only
        </label>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Scale className="h-6 w-6" />}
              title="No cane procurement records match"
              description="Try clearing filters or record a new cane lot weighment."
              action={
                canCreate ? (
                  <button type="button" onClick={openNew} className="btn-primary">
                    <Plus className="h-4 w-4" /> Receive Cane Lot
                  </button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#e5d8be] bg-[#f5efe2] text-[11px] uppercase tracking-wider text-[#5c3d2e] dark:border-[#3d2a20] dark:bg-[#2b1d17] dark:text-[#cbb59d]">
                <tr>
                  <th className="px-4 py-3">Ref / Lot</th>
                  <th className="px-4 py-3">Supplier Alias</th>
                  <th className="px-4 py-3">Delivery</th>
                  <th className="px-4 py-3 text-right">Gross / Tare / Net</th>
                  <th className="px-4 py-3 text-right">Rate</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Allocated</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1e7d3] dark:divide-[#35241b]">
                {filtered.map((p) => {
                  const pct = p.netWeightKg > 0 ? Math.min(100, Math.round((p.allocatedKg / p.netWeightKg) * 100)) : 0;
                  return (
                    <tr key={p.id} className="hover:bg-[#fbf8f1]/80 dark:hover:bg-[#2b1d17]/60">
                      <td className="px-4 py-3">
                        <div className="font-mono font-semibold text-[#261712] dark:text-[#f5efe2]">{p.refCode}</div>
                        <div className="text-[11px] font-medium text-amber-800 dark:text-amber-400">{p.lotCode}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium">{p.supplierAlias}</div>
                        <div className="text-[11px] text-[#6b4e3d] dark:text-[#cbb59d]">{p.vehicleLabel}</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">{formatDate(p.deliveryDate, db.settings.dateFormat)}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="font-semibold">
                          {p.netWeight} {p.unit}
                        </div>
                        <div className="text-[10px] text-[#6b4e3d] dark:text-[#cbb59d]">
                          {p.grossWeight} − {p.tareWeight} ({formatKg(p.netWeightKg)})
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {formatCurrency(p.ratePerUnit, sym)}/{p.unit}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold whitespace-nowrap">
                        {formatCurrency(p.amount, sym)}
                      </td>
                      <td className="px-4 py-3 min-w-[110px]">
                        <div className="flex justify-between text-[10px] mb-1">
                          <span>{pct}%</span>
                          <span>{formatKg(p.allocatedKg)}</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e5d8be] dark:bg-[#3d2a20]">
                          <div className="h-full bg-amber-600" style={{ width: `${pct}%` }} />
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={p.status} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setSelected(p)}
                            className="rounded p-1.5 hover:bg-[#f1e7d3] dark:hover:bg-[#3d2a20]"
                            title="View lineage & details"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPrintRec(p)}
                            className="rounded p-1.5 hover:bg-[#f1e7d3] dark:hover:bg-[#3d2a20]"
                            title="Print weighment slip"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                          {canEdit && !p.archived && (
                            <button
                              type="button"
                              onClick={() => openEdit(p)}
                              className="rounded p-1.5 hover:bg-[#f1e7d3] dark:hover:bg-[#3d2a20]"
                              title="Edit"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canArchive && (
                            <button
                              type="button"
                              onClick={() => {
                                toggleArchiveProcurement(p.id, !p.archived);
                                pushToast({
                                  type: 'info',
                                  title: p.archived ? 'Restored receipt' : 'Archived receipt',
                                  description: p.refCode,
                                });
                              }}
                              className="rounded p-1.5 hover:bg-[#f1e7d3] dark:hover:bg-[#3d2a20]"
                              title={p.archived ? 'Restore' : 'Archive'}
                            >
                              {p.archived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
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

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Cane Receipt — ${editing.refCode}` : 'Receive New Cane Lot'}
        subtitle="Enter weighment figures manually. Net weight and purchase amount recalculate automatically."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="label-text">Branch / Unit</label>
              <select
                value={form.branchId}
                onChange={(e) => setForm({ ...form, branchId: e.target.value })}
                className="input-field"
              >
                {db.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Farmer / Supplier Alias *</label>
              <select
                value={form.supplierId}
                onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
                className="input-field"
              >
                {db.suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.alias} ({s.villageLabel})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Lot Code *</label>
              <input
                type="text"
                value={form.lotCode}
                onChange={(e) => setForm({ ...form, lotCode: e.target.value })}
                className="input-field font-mono"
                required
                disabled={Boolean(editing)}
              />
            </div>
            <div>
              <label className="label-text">Vehicle / Cart Label *</label>
              <input
                type="text"
                value={form.vehicleLabel}
                onChange={(e) => setForm({ ...form, vehicleLabel: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Delivery Date *</label>
              <input
                type="date"
                value={form.deliveryDate}
                onChange={(e) => setForm({ ...form, deliveryDate: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Supplier Due Date</label>
              <input
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                className="input-field"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="label-text">Gross Weight *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.grossWeight}
                onChange={(e) => setForm({ ...form, grossWeight: parseFloat(e.target.value) || 0 })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Tare Weight *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.tareWeight}
                onChange={(e) => setForm({ ...form, tareWeight: parseFloat(e.target.value) || 0 })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Unit</label>
              <select
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value as WeightUnit })}
                className="input-field"
              >
                <option value="tonne">tonne (1,000 kg)</option>
                <option value="quintal">quintal (100 kg)</option>
                <option value="kg">kg</option>
              </select>
            </div>
            <div>
              <label className="label-text">Rate / {form.unit} ({sym}) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.ratePerUnit}
                onChange={(e) => setForm({ ...form, ratePerUnit: parseFloat(e.target.value) || 0 })}
                className="input-field"
                required
              />
            </div>
          </div>

          {/* Live Calculation Preview */}
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs dark:border-amber-900/50 dark:bg-amber-950/30">
            <div className="font-semibold text-amber-900 dark:text-amber-300">Live Arithmetic Preview</div>
            <div className="mt-1.5 flex flex-wrap gap-6">
              <div>
                Net Weight: <strong>{previewNet} {form.unit}</strong> ({formatKg(previewNetKg)})
              </div>
              <div>
                Computed Amount: <strong>{formatCurrency(previewAmount, sym)}</strong>
              </div>
            </div>
          </div>

          <div>
            <label className="label-text">Notes</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="input-field"
              placeholder="Optional weighment observation..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              {editing ? 'Save Changes' : 'Post Cane Receipt'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Detail & Lineage Drawer */}
      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `${selected.refCode} · ${selected.lotCode}` : ''}
        subtitle={selected ? `Supplier: ${selected.supplierAlias}` : ''}
      >
        {selected && (
          <div className="space-y-5 text-xs">
            <div className="flex items-center justify-between">
              <StatusBadge status={selected.status} />
              <div className="flex gap-2">
                {canEdit && selected.status !== 'Verified' && selected.status !== 'Allocated' && selected.status !== 'Settled' && (
                  <button
                    type="button"
                    onClick={() => {
                      setProcurementStatus(selected.id, 'Verified');
                      setSelected({ ...selected, status: 'Verified' });
                      pushToast({ type: 'success', title: 'Lot verified' });
                    }}
                    className="btn-secondary py-1 text-xs"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Verify
                  </button>
                )}
                {canEdit && selected.status !== 'Held' && (
                  <button
                    type="button"
                    onClick={() => {
                      setProcurementStatus(selected.id, 'Held', 'Placed on manual hold.');
                      setSelected({ ...selected, status: 'Held' });
                      pushToast({ type: 'warning', title: 'Lot placed on hold' });
                    }}
                    className="btn-secondary py-1 text-xs"
                  >
                    <PauseCircle className="h-3.5 w-3.5 text-amber-600" /> Hold
                  </button>
                )}
              </div>
            </div>

            <div className="card p-4 grid grid-cols-2 gap-3">
              <div><span className="text-[#6b4e3d] dark:text-[#cbb59d]">Delivery Date</span><div className="font-semibold">{formatDate(selected.deliveryDate, db.settings.dateFormat)}</div></div>
              <div><span className="text-[#6b4e3d] dark:text-[#cbb59d]">Vehicle</span><div className="font-semibold">{selected.vehicleLabel}</div></div>
              <div><span className="text-[#6b4e3d] dark:text-[#cbb59d]">Net Weight</span><div className="font-semibold">{selected.netWeight} {selected.unit} ({formatKg(selected.netWeightKg)})</div></div>
              <div><span className="text-[#6b4e3d] dark:text-[#cbb59d]">Purchase Amount</span><div className="font-semibold">{formatCurrency(selected.amount, sym)}</div></div>
              <div><span className="text-[#6b4e3d] dark:text-[#cbb59d]">Allocated to Batches</span><div className="font-semibold">{formatKg(selected.allocatedKg)}</div></div>
              <div><span className="text-[#6b4e3d] dark:text-[#cbb59d]">Available to Allocate</span><div className="font-semibold text-amber-700">{formatKg(Math.max(0, selected.netWeightKg - selected.allocatedKg))}</div></div>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#6b4e3d] dark:text-[#cbb59d]">
                Downstream Batch Lineage ({linkedBatches.length})
              </h3>
              {linkedBatches.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#dfd2b8] p-4 text-center text-[#6b4e3d] dark:border-[#4b3529]">
                  No batches allocated from this cane lot yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {linkedBatches.map((b) => (
                    <div key={b.id} className="card flex items-center justify-between p-3">
                      <div>
                        <div className="font-mono font-semibold">{b.batchCode}</div>
                        <div className="text-[11px] text-[#6b4e3d] dark:text-[#cbb59d]">
                          {formatKg(b.inputLotQtyKg)} cane → {formatKg(b.outputQtyKg)} jaggery ({b.yieldPercent}%)
                        </div>
                      </div>
                      <StatusBadge status={b.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {selected.notes && (
              <div className="rounded-lg bg-[#f5efe2] p-3 dark:bg-[#2b1d17]">
                <div className="font-semibold mb-1">Notes</div>
                <p>{selected.notes}</p>
              </div>
            )}
          </div>
        )}
      </Drawer>

      <PrintWeighmentModal procurement={printRec} onClose={() => setPrintRec(null)} />
    </div>
  );
}
