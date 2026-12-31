import React, { useMemo, useState } from 'react';
import { Plus, Search, Download, Eye, Archive, RotateCcw, Factory } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { can } from '../domain/permissions';
import { BatchRecord, JaggeryFormat, JaggeryGrade } from '../domain/types';
import { calcYieldPercent } from '../domain/calculations';
import { formatDate, formatKg, todayIsoDate } from '../utils/format';
import { exportRowsToCsv, exportRowsToXlsx } from '../utils/export';
import { Drawer, EmptyState, Modal, PageHeader, StatusBadge } from '../components/ui';

const FORMATS: JaggeryFormat[] = ['Round Ball', 'Square Block', 'Powder', 'Bucket/Paste', 'Mini Cube'];
const GRADES: JaggeryGrade[] = [
  'Grade A (Light Amber)',
  'Grade B (Golden Brown)',
  'Grade C (Dark Molasses)',
  'Unassigned',
  'Rejected',
];

export default function ProductsBatchPage() {
  const {
    db,
    activeRole,
    activeBranchId,
    addBatch,
    toggleArchiveBatch,
    pushToast,
  } = useAppStore();

  const canCreate = can(activeRole, 'batches', 'create');
  const canArchive = can(activeRole, 'batches', 'archive');
  const canExport = can(activeRole, 'batches', 'export');

  const [search, setSearch] = useState('');
  const [formatFilter, setFormatFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [selected, setSelected] = useState<BatchRecord | null>(null);

  const allocatableProcs = useMemo(
    () =>
      db.procurements.filter(
        (p) =>
          !p.archived &&
          p.status !== 'Held' &&
          p.netWeightKg - p.allocatedKg > 0.5 &&
          (activeBranchId === 'all' ? true : p.branchId === activeBranchId)
      ),
    [db.procurements, activeBranchId]
  );

  const [form, setForm] = useState({
    branchId: activeBranchId === 'all' ? db.branches[0]?.id ?? '' : activeBranchId,
    batchCode: '',
    productSkuId: db.productSkus[0]?.id ?? '',
    procurementId: '',
    jaggeryFormat: 'Round Ball' as JaggeryFormat,
    sizeWeightLabel: '500 g ball',
    unitSizeKg: 0.5,
    grade: 'Unassigned' as JaggeryGrade,
    unit: 'kg' as 'kg' | 'packs',
    inputLotQtyKg: 3000,
    outputQtyKg: 325,
    batchDate: todayIsoDate(),
    shiftLabel: 'Morning Shift',
    notes: '',
    status: 'Pending Review' as BatchRecord['status'],
  });
  const [formError, setFormError] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.batches
      .filter((b) => (activeBranchId === 'all' ? true : b.branchId === activeBranchId))
      .filter((b) => (formatFilter === 'ALL' ? true : b.jaggeryFormat === formatFilter))
      .filter((b) => (statusFilter === 'ALL' ? true : b.status === statusFilter))
      .filter(
        (b) =>
          !q ||
          b.batchCode.toLowerCase().includes(q) ||
          b.lotCode.toLowerCase().includes(q) ||
          b.productSkuCode.toLowerCase().includes(q)
      )
      .sort((a, b) => b.batchDate.localeCompare(a.batchDate));
  }, [db.batches, activeBranchId, formatFilter, statusFilter, search]);

  const openNew = () => {
    setFormError('');
    const proc = allocatableProcs[0];
    setForm({
      branchId: proc?.branchId || (activeBranchId === 'all' ? db.branches[0]?.id ?? '' : activeBranchId),
      batchCode: `BCH-E-${201 + db.batches.length}`,
      productSkuId: db.productSkus[0]?.id ?? '',
      procurementId: proc?.id ?? '',
      jaggeryFormat: db.productSkus[0]?.format ?? 'Round Ball',
      sizeWeightLabel: '500 g ball',
      unitSizeKg: 0.5,
      grade: 'Unassigned',
      unit: 'kg',
      inputLotQtyKg: proc ? Math.min(3000, proc.netWeightKg - proc.allocatedKg) : 0,
      outputQtyKg: proc ? Math.round(Math.min(3000, proc.netWeightKg - proc.allocatedKg) * 0.108) : 0,
      batchDate: todayIsoDate(),
      shiftLabel: 'Morning Shift',
      notes: '',
      status: 'Pending Review',
    });
    setModalOpen(true);
  };

  const selectedProc = db.procurements.find((p) => p.id === form.procurementId);
  const availCaneKg = selectedProc ? Math.max(0, selectedProc.netWeightKg - selectedProc.allocatedKg) : 0;
  const previewYield = calcYieldPercent(form.inputLotQtyKg, form.outputQtyKg);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const res = addBatch(form);
    if (!res.ok) {
      setFormError(res.error || 'Failed to record batch.');
      return;
    }
    pushToast({
      type: 'success',
      title: 'Batch recorded',
      description: `${res.record?.batchCode} allocated from ${res.record?.lotCode} (${res.record?.yieldPercent}% yield).`,
    });
    setModalOpen(false);
  };

  const handleExport = (type: 'csv' | 'xlsx') => {
    const rows = filtered.map((b) => ({
      BatchID: b.batchCode,
      SKU: b.productSkuCode,
      Format: b.jaggeryFormat,
      LotCode: b.lotCode,
      InputCaneKg: b.inputLotQtyKg,
      OutputJaggeryKg: b.outputQtyKg,
      YieldPercent: b.yieldPercent,
      Grade: b.grade,
      Date: b.batchDate,
      Status: b.status,
    }));
    if (type === 'csv') exportRowsToCsv(rows, 'leo-jaggeryworks-batches.csv');
    else exportRowsToXlsx(rows, 'Batches', 'leo-jaggeryworks-batches.xlsx');
    pushToast({ type: 'info', title: `Exported ${rows.length} batch record(s)` });
  };

  return (
    <div>
      <PageHeader
        title="02. Products & Batch Register"
        description="Track cane lot allocation and entered batch output quantities. No processing recipes, heating, or machinery instructions."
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
                <Plus className="h-4 w-4" /> Record Batch
              </button>
            )}
          </>
        }
      />

      {/* Product SKU Reference Strip */}
      <div className="mb-4 grid grid-cols-2 gap-2.5 md:grid-cols-5">
        {db.productSkus.map((sku) => (
          <div key={sku.id} className="card p-3">
            <div className="font-mono text-[10px] font-semibold text-amber-800 dark:text-amber-400">
              {sku.code}
            </div>
            <div className="mt-0.5 truncate text-xs font-semibold">{sku.format}</div>
            <div className="text-[11px] text-[#6b4e3d] dark:text-[#cbb59d]">
              {sku.defaultPackSizeKg} kg pack · ₹{sku.unitPricePerKg}/kg
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="card mb-4 flex flex-wrap items-center gap-3 p-3.5">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9c816d]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search batch ID, lot code, SKU..."
            className="input-field pl-8"
          />
        </div>
        <select value={formatFilter} onChange={(e) => setFormatFilter(e.target.value)} className="input-field w-auto">
          <option value="ALL">All Formats</option>
          {FORMATS.map((f) => (
            <option key={f} value={f}>{f}</option>
          ))}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field w-auto">
          <option value="ALL">All Statuses</option>
          {['Pending Review', 'Reviewed', 'Closed', 'Recorded', 'Cancelled'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Factory className="h-6 w-6" />}
              title="No batch records found"
              description="Allocate an available cane lot to record batch output."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#e5d8be] bg-[#f5efe2] text-[11px] uppercase tracking-wider text-[#5c3d2e] dark:border-[#3d2a20] dark:bg-[#2b1d17] dark:text-[#cbb59d]">
                <tr>
                  <th className="px-4 py-3">Batch ID / Ref</th>
                  <th className="px-4 py-3">Product SKU / Format</th>
                  <th className="px-4 py-3">Source Lot</th>
                  <th className="px-4 py-3 text-right">Input Cane</th>
                  <th className="px-4 py-3 text-right">Output Qty</th>
                  <th className="px-4 py-3 text-right">Yield %</th>
                  <th className="px-4 py-3">Grade</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1e7d3] dark:divide-[#35241b]">
                {filtered.map((b) => (
                  <tr key={b.id} className="hover:bg-[#fbf8f1]/80 dark:hover:bg-[#2b1d17]/60">
                    <td className="px-4 py-3">
                      <div className="font-mono font-semibold">{b.batchCode}</div>
                      <div className="text-[10px] text-[#6b4e3d] dark:text-[#cbb59d]">{b.shiftLabel}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{b.productSkuCode}</div>
                      <div className="text-[11px] text-[#6b4e3d] dark:text-[#cbb59d]">
                        {b.jaggeryFormat} · {b.sizeWeightLabel}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-amber-800 dark:text-amber-400">{b.lotCode}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">{formatKg(b.inputLotQtyKg)}</td>
                    <td className="px-4 py-3 text-right font-semibold whitespace-nowrap">{formatKg(b.outputQtyKg)}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-amber-800 dark:text-amber-400">
                      {b.yieldPercent.toFixed(2)}%
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{b.grade}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{formatDate(b.batchDate, db.settings.dateFormat)}</td>
                    <td className="px-4 py-3"><StatusBadge status={b.status} /></td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setSelected(b)}
                          className="rounded p-1.5 hover:bg-[#f1e7d3] dark:hover:bg-[#3d2a20]"
                          title="Inspect batch lineage"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        {canArchive && (
                          <button
                            type="button"
                            onClick={() => toggleArchiveBatch(b.id, !b.archived)}
                            className="rounded p-1.5 hover:bg-[#f1e7d3] dark:hover:bg-[#3d2a20]"
                            title={b.archived ? 'Restore' : 'Archive'}
                          >
                            {b.archived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Batch Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record New Batch Allocation"
        subtitle="Select an unallocated cane lot and enter observed output quantity."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
              {formError}
            </div>
          )}
          {allocatableProcs.length === 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              No cane lots currently have unallocated balance. Receive a cane lot in Cane Procurement first.
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="label-text">Source Cane Lot *</label>
              <select
                value={form.procurementId}
                onChange={(e) => {
                  const p = db.procurements.find((x) => x.id === e.target.value);
                  setForm({
                    ...form,
                    procurementId: e.target.value,
                    branchId: p?.branchId || form.branchId,
                    inputLotQtyKg: p ? Math.max(0, p.netWeightKg - p.allocatedKg) : 0,
                  });
                }}
                className="input-field"
                required
              >
                <option value="">Select cane lot...</option>
                {allocatableProcs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.lotCode} — {p.supplierAlias} (Avail: {formatKg(p.netWeightKg - p.allocatedKg)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Batch ID *</label>
              <input
                type="text"
                value={form.batchCode}
                onChange={(e) => setForm({ ...form, batchCode: e.target.value })}
                className="input-field font-mono"
                required
              />
            </div>
            <div>
              <label className="label-text">Product SKU *</label>
              <select
                value={form.productSkuId}
                onChange={(e) => {
                  const sku = db.productSkus.find((s) => s.id === e.target.value);
                  setForm({
                    ...form,
                    productSkuId: e.target.value,
                    jaggeryFormat: sku?.format ?? form.jaggeryFormat,
                  });
                }}
                className="input-field"
              >
                {db.productSkus.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Jaggery Format</label>
              <select
                value={form.jaggeryFormat}
                onChange={(e) => setForm({ ...form, jaggeryFormat: e.target.value as JaggeryFormat })}
                className="input-field"
              >
                {FORMATS.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
            </div>
            <div>
              <label className="label-text">Size / Weight Label *</label>
              <input
                type="text"
                value={form.sizeWeightLabel}
                onChange={(e) => setForm({ ...form, sizeWeightLabel: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Initial Grade</label>
              <select
                value={form.grade}
                onChange={(e) => setForm({ ...form, grade: e.target.value as JaggeryGrade })}
                className="input-field"
              >
                {GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </div>
            <div>
              <label className="label-text">Input Cane Qty (kg) * (Avail: {formatKg(availCaneKg)})</label>
              <input
                type="number"
                step="1"
                min="1"
                value={form.inputLotQtyKg}
                onChange={(e) => setForm({ ...form, inputLotQtyKg: parseFloat(e.target.value) || 0 })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Recorded Output Qty (kg) *</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                value={form.outputQtyKg}
                onChange={(e) => setForm({ ...form, outputQtyKg: parseFloat(e.target.value) || 0 })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Batch Date *</label>
              <input
                type="date"
                value={form.batchDate}
                onChange={(e) => setForm({ ...form, batchDate: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Shift Label</label>
              <input
                type="text"
                value={form.shiftLabel}
                onChange={(e) => setForm({ ...form, shiftLabel: e.target.value })}
                className="input-field"
              />
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs dark:border-amber-900/50 dark:bg-amber-950/30">
            Recorded Yield Ratio (Output ÷ Input): <strong>{previewYield.toFixed(2)}%</strong>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary" disabled={allocatableProcs.length === 0}>
              Save Batch Record
            </button>
          </div>
        </form>
      </Modal>

      {/* Lineage Drawer */}
      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Batch ${selected.batchCode}` : ''}
        subtitle={selected ? `Source Cane Lot: ${selected.lotCode}` : ''}
      >
        {selected && (
          <div className="space-y-4 text-xs">
            <div className="card grid grid-cols-2 gap-3 p-4">
              <div><span className="text-[#6b4e3d] dark:text-[#cbb59d]">Product SKU</span><div className="font-semibold">{selected.productSkuCode}</div></div>
              <div><span className="text-[#6b4e3d] dark:text-[#cbb59d]">Format</span><div className="font-semibold">{selected.jaggeryFormat}</div></div>
              <div><span className="text-[#6b4e3d] dark:text-[#cbb59d]">Input Cane</span><div className="font-semibold">{formatKg(selected.inputLotQtyKg)}</div></div>
              <div><span className="text-[#6b4e3d] dark:text-[#cbb59d]">Output Qty</span><div className="font-semibold">{formatKg(selected.outputQtyKg)} ({selected.yieldPercent}%)</div></div>
              <div><span className="text-[#6b4e3d] dark:text-[#cbb59d]">Grade</span><div className="font-semibold">{selected.grade}</div></div>
              <div><span className="text-[#6b4e3d] dark:text-[#cbb59d]">Status</span><div><StatusBadge status={selected.status} /></div></div>
            </div>
            <div>
              <h4 className="mb-2 font-semibold uppercase tracking-wide text-[#6b4e3d] dark:text-[#cbb59d]">
                Manual Reviews Linked ({db.reviews.filter((r) => r.batchId === selected.id).length})
              </h4>
              {db.reviews.filter((r) => r.batchId === selected.id).map((r) => (
                <div key={r.id} className="card mb-2 p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold">{r.refCode}</span>
                    <StatusBadge status={r.status} />
                  </div>
                  <p className="mt-1 text-[#6b4e3d] dark:text-[#cbb59d]">{r.enteredObservation}</p>
                  <div className="mt-1 text-[11px]">
                    Accepted: <strong>{formatKg(r.acceptedQtyKg)}</strong> · Held: <strong>{formatKg(r.heldQtyKg)}</strong> · Rejected: <strong>{formatKg(r.rejectedQtyKg)}</strong>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
