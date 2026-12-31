import React, { useMemo, useState } from 'react';
import { Plus, ClipboardCheck, CheckCircle2, AlertTriangle, Search } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { can } from '../domain/permissions';
import { JaggeryGrade } from '../domain/types';
import { formatDate, formatKg, todayIsoDate } from '../utils/format';
import { EmptyState, Modal, PageHeader, StatusBadge } from '../components/ui';

const GRADES: JaggeryGrade[] = [
  'Grade A (Light Amber)',
  'Grade B (Golden Brown)',
  'Grade C (Dark Molasses)',
  'Rejected',
];

export default function ReviewGradePage() {
  const {
    db,
    activeRole,
    activeBranchId,
    addReview,
    updateReviewStatus,
    pushToast,
  } = useAppStore();

  const canReview = can(activeRole, 'review', 'review') || can(activeRole, 'review', 'create');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);

  const pendingBatches = useMemo(
    () =>
      db.batches.filter(
        (b) =>
          !b.archived &&
          b.status === 'Pending Review' &&
          (activeBranchId === 'all' ? true : b.branchId === activeBranchId)
      ),
    [db.batches, activeBranchId]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.reviews
      .filter((r) => (activeBranchId === 'all' ? true : r.branchId === activeBranchId))
      .filter((r) => (statusFilter === 'ALL' ? true : r.status === statusFilter))
      .filter(
        (r) =>
          !q ||
          r.refCode.toLowerCase().includes(q) ||
          r.batchCode.toLowerCase().includes(q) ||
          r.lotCode.toLowerCase().includes(q) ||
          r.reviewerAlias.toLowerCase().includes(q)
      )
      .sort((a, b) => b.reviewDate.localeCompare(a.reviewDate));
  }, [db.reviews, activeBranchId, statusFilter, search]);

  const [form, setForm] = useState({
    branchId: activeBranchId === 'all' ? db.branches[0]?.id ?? '' : activeBranchId,
    batchId: '',
    enteredObservation: '',
    acceptedQtyKg: 0,
    heldQtyKg: 0,
    rejectedQtyKg: 0,
    grade: 'Grade A (Light Amber)' as JaggeryGrade,
    reviewerAlias: 'S. Revathi (Manual Reviewer)',
    reviewDate: todayIsoDate(),
  });
  const [formError, setFormError] = useState('');

  const openForBatch = (batchId?: string) => {
    setFormError('');
    const target = db.batches.find((b) => b.id === batchId) || pendingBatches[0] || db.batches[0];
    setForm({
      branchId: target?.branchId || db.branches[0]?.id || '',
      batchId: target?.id || '',
      enteredObservation: '',
      acceptedQtyKg: target?.outputQtyKg ?? 0,
      heldQtyKg: 0,
      rejectedQtyKg: 0,
      grade: 'Grade A (Light Amber)',
      reviewerAlias: 'S. Revathi (Manual Reviewer)',
      reviewDate: todayIsoDate(),
    });
    setModalOpen(true);
  };

  const selectedBatch = db.batches.find((b) => b.id === form.batchId);
  const splitTotal = (Number(form.acceptedQtyKg) || 0) + (Number(form.heldQtyKg) || 0) + (Number(form.rejectedQtyKg) || 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const res = addReview(form);
    if (!res.ok) {
      setFormError(res.error || 'Could not save review.');
      return;
    }
    pushToast({
      type: 'success',
      title: 'Manual review recorded',
      description: `${res.record?.refCode} (${res.record?.status}) saved for ${res.record?.batchCode}.`,
    });
    setModalOpen(false);
  };

  return (
    <div>
      <PageHeader
        title="03. Review & Grade"
        description="Manual disposition and observation register only. Does not certify food safety, quality standards, or regulatory compliance."
        actions={
          canReview && (
            <button type="button" onClick={() => openForBatch()} className="btn-primary">
              <Plus className="h-4 w-4" /> Log Manual Review
            </button>
          )
        }
      />

      {/* Non-certification disclaimer */}
      <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <span>
          <strong>Manual Disposition Notice:</strong> Entered visual observations, accepted/held/rejected splits, and grade labels reflect staff notes only — they do not constitute food safety or quality certification.
        </span>
      </div>

      {/* Pending Review Queue Cards */}
      {pendingBatches.length > 0 && (
        <div className="mb-5">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#6b4e3d] dark:text-[#cbb59d]">
            Pending Review Queue ({pendingBatches.length})
          </h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {pendingBatches.map((b) => (
              <div key={b.id} className="card flex items-center justify-between gap-3 p-4 border-l-4 border-l-amber-500">
                <div>
                  <div className="font-mono text-sm font-bold">{b.batchCode}</div>
                  <div className="text-xs text-[#6b4e3d] dark:text-[#cbb59d]">
                    {b.lotCode} · {b.productSkuCode}
                  </div>
                  <div className="mt-1 text-xs font-semibold text-amber-800 dark:text-amber-400">
                    Output: {formatKg(b.outputQtyKg)}
                  </div>
                </div>
                {canReview && (
                  <button
                    type="button"
                    onClick={() => openForBatch(b.id)}
                    className="btn-primary py-1.5 text-xs shrink-0"
                  >
                    Review Now
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="card mb-4 flex flex-wrap items-center gap-3 p-3.5">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9c816d]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search review ref, batch, lot, reviewer..."
            className="input-field pl-8"
          />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field w-auto">
          <option value="ALL">All Dispositions</option>
          {['Accepted', 'Partially Held', 'Held', 'Rejected'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<ClipboardCheck className="h-6 w-6" />}
              title="No review records match"
              description="Record a manual disposition for a batch to see it here."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#e5d8be] bg-[#f5efe2] text-[11px] uppercase tracking-wider text-[#5c3d2e] dark:border-[#3d2a20] dark:bg-[#2b1d17] dark:text-[#cbb59d]">
                <tr>
                  <th className="px-4 py-3">Ref / Batch</th>
                  <th className="px-4 py-3">Observation</th>
                  <th className="px-4 py-3 text-right">Accepted</th>
                  <th className="px-4 py-3 text-right">Held</th>
                  <th className="px-4 py-3 text-right">Rejected</th>
                  <th className="px-4 py-3">Grade</th>
                  <th className="px-4 py-3">Reviewer / Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1e7d3] dark:divide-[#35241b]">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-[#fbf8f1]/80 dark:hover:bg-[#2b1d17]/60">
                    <td className="px-4 py-3">
                      <div className="font-mono font-semibold">{r.refCode}</div>
                      <div className="text-[11px] text-amber-800 dark:text-amber-400">{r.batchCode} ({r.lotCode})</div>
                    </td>
                    <td className="px-4 py-3 max-w-xs">
                      <p className="line-clamp-2">{r.enteredObservation}</p>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-emerald-700 dark:text-emerald-400">
                      {formatKg(r.acceptedQtyKg)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-amber-700 dark:text-amber-400">
                      {formatKg(r.heldQtyKg)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-red-700 dark:text-red-400">
                      {formatKg(r.rejectedQtyKg)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{r.grade}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div>{r.reviewerAlias}</div>
                      <div className="text-[10px] text-[#6b4e3d] dark:text-[#cbb59d]">{formatDate(r.reviewDate, db.settings.dateFormat)}</div>
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                    <td className="px-4 py-3 text-right">
                      {canReview && (r.status === 'Held' || r.status === 'Partially Held') && (
                        <button
                          type="button"
                          onClick={() => {
                            updateReviewStatus(r.id, 'Accepted', 'Hold released after manual re-check.');
                            pushToast({ type: 'success', title: 'Released hold', description: `${r.refCode} moved to Accepted.` });
                          }}
                          className="btn-secondary py-1 text-[11px]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Release Hold
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Log Manual Review & Grade"
        subtitle="Split batch output into accepted, held, and rejected quantities."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">{formError}</div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="label-text">Batch *</label>
              <select
                value={form.batchId}
                onChange={(e) => {
                  const b = db.batches.find((x) => x.id === e.target.value);
                  setForm({
                    ...form,
                    batchId: e.target.value,
                    branchId: b?.branchId || form.branchId,
                    acceptedQtyKg: b?.outputQtyKg ?? 0,
                    heldQtyKg: 0,
                    rejectedQtyKg: 0,
                  });
                }}
                className="input-field"
                required
              >
                {db.batches.filter((b) => !b.archived).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.batchCode} ({b.lotCode}) — {formatKg(b.outputQtyKg)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Assigned Grade *</label>
              <select
                value={form.grade}
                onChange={(e) => setForm({ ...form, grade: e.target.value as JaggeryGrade })}
                className="input-field"
              >
                {GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </div>
            <div>
              <label className="label-text">Reviewer Alias *</label>
              <input
                type="text"
                value={form.reviewerAlias}
                onChange={(e) => setForm({ ...form, reviewerAlias: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="label-text">Review Date *</label>
              <input
                type="date"
                value={form.reviewDate}
                onChange={(e) => setForm({ ...form, reviewDate: e.target.value })}
                className="input-field"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="label-text">Accepted (kg)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                value={form.acceptedQtyKg}
                onChange={(e) => setForm({ ...form, acceptedQtyKg: parseFloat(e.target.value) || 0 })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Held (kg)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                value={form.heldQtyKg}
                onChange={(e) => setForm({ ...form, heldQtyKg: parseFloat(e.target.value) || 0 })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Rejected (kg)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                value={form.rejectedQtyKg}
                onChange={(e) => setForm({ ...form, rejectedQtyKg: parseFloat(e.target.value) || 0 })}
                className="input-field"
              />
            </div>
          </div>

          <div className="rounded-lg bg-[#f5efe2] p-2.5 text-xs dark:bg-[#2b1d17]">
            Split Total: <strong>{formatKg(splitTotal)}</strong> / Batch Output:{' '}
            <strong>{formatKg(selectedBatch?.outputQtyKg ?? 0)}</strong>
          </div>

          <div>
            <label className="label-text">Entered Observation *</label>
            <textarea
              rows={3}
              value={form.enteredObservation}
              onChange={(e) => setForm({ ...form, enteredObservation: e.target.value })}
              className="input-field"
              placeholder="Visual colour, texture, mould shape notes..."
              required
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Submit Manual Review</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
