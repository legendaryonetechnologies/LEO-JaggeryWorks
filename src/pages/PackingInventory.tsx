import React, { useMemo, useState } from 'react';
import { Plus, Package, History, Search, SlidersHorizontal, Download } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { can } from '../domain/permissions';
import { StockLotItem } from '../domain/types';
import { calcTotalPackedKg } from '../domain/calculations';
import { formatDate, formatKg } from '../utils/format';
import { exportRowsToCsv } from '../utils/export';
import { EmptyState, Modal, PageHeader, StatusBadge } from '../components/ui';

export default function PackingInventoryPage() {
  const { db, activeRole, activeBranchId, packFromBatch, adjustStockLot, pushToast } = useAppStore();

  const canCreate = can(activeRole, 'packing', 'create');
  const canEdit = can(activeRole, 'packing', 'edit');
  const canExport = can(activeRole, 'packing', 'export');

  const [tab, setTab] = useState<'lots' | 'ledger'>('lots');
  const [search, setSearch] = useState('');
  const [packModalOpen, setPackModalOpen] = useState(false);
  const [adjustLot, setAdjustLot] = useState<StockLotItem | null>(null);

  const packableBatches = useMemo(() => {
    return db.batches
      .filter((b) => !b.archived && (activeBranchId === 'all' ? true : b.branchId === activeBranchId))
      .map((b) => {
        const accepted = db.reviews
          .filter((r) => r.batchId === b.id && !r.archived)
          .reduce((s, r) => s + r.acceptedQtyKg, 0);
        const packed = db.stockLots
          .filter((l) => l.batchId === b.id && !l.archived)
          .reduce((s, l) => s + l.totalQtyKg, 0);
        return { batch: b, accepted, packed, remaining: Math.max(0, accepted - packed) };
      })
      .filter((x) => x.remaining > 0.1);
  }, [db.batches, db.reviews, db.stockLots, activeBranchId]);

  const filteredLots = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.stockLots
      .filter((s) => !s.archived && (activeBranchId === 'all' ? true : s.branchId === activeBranchId))
      .filter(
        (s) =>
          !q ||
          s.refCode.toLowerCase().includes(q) ||
          s.lotCode.toLowerCase().includes(q) ||
          s.batchCode.toLowerCase().includes(q) ||
          s.location.toLowerCase().includes(q)
      );
  }, [db.stockLots, activeBranchId, search]);

  const filteredMovements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.stockMovements
      .filter((m) => (activeBranchId === 'all' ? true : m.branchId === activeBranchId))
      .filter(
        (m) =>
          !q ||
          m.refCode.toLowerCase().includes(q) ||
          m.lotCode.toLowerCase().includes(q) ||
          m.note.toLowerCase().includes(q)
      );
  }, [db.stockMovements, activeBranchId, search]);

  const [packForm, setPackForm] = useState({
    branchId: '',
    batchId: '',
    packSizeKg: 25,
    packCount: 10,
    looseQtyKg: 0,
    location: 'Bay A-03 (Main Godown)',
    expiryEntered: '2027-06-30',
    note: '',
  });
  const [packError, setPackError] = useState('');

  const [adjForm, setAdjForm] = useState({
    movementType: 'Reserved' as 'Adjustment' | 'Reservation Released' | 'Reserved',
    qtyKg: 50,
    note: '',
  });
  const [adjError, setAdjError] = useState('');

  const openPackModal = () => {
    setPackError('');
    const first = packableBatches[0];
    setPackForm({
      branchId: first?.batch.branchId || db.branches[0]?.id || '',
      batchId: first?.batch.id || '',
      packSizeKg: 20,
      packCount: first ? Math.floor(first.remaining / 20) : 0,
      looseQtyKg: first ? Math.round((first.remaining % 20) * 100) / 100 : 0,
      location: 'Bay A-03 (Main Godown)',
      expiryEntered: '2027-06-30',
      note: '',
    });
    setPackModalOpen(true);
  };

  const previewPackKg = calcTotalPackedKg(packForm.packCount, packForm.packSizeKg, packForm.looseQtyKg);

  const handlePackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPackError('');
    const res = packFromBatch(packForm);
    if (!res.ok) {
      setPackError(res.error || 'Packing failed.');
      return;
    }
    pushToast({
      type: 'success',
      title: 'Stock packed',
      description: `${res.record?.refCode} (${formatKg(res.record?.totalQtyKg ?? 0)}) added to ${res.record?.location}.`,
    });
    setPackModalOpen(false);
  };

  const handleAdjustSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustLot) return;
    setAdjError('');
    const res = adjustStockLot({ stockLotId: adjustLot.id, ...adjForm });
    if (!res.ok) {
      setAdjError(res.error || 'Adjustment failed.');
      return;
    }
    pushToast({ type: 'success', title: 'Stock ledger updated', description: `${adjForm.movementType} on ${adjustLot.refCode}.` });
    setAdjustLot(null);
  };

  const stats = useMemo(() => {
    return {
      total: filteredLots.reduce((s, l) => s + l.totalQtyKg, 0),
      available: filteredLots.reduce((s, l) => s + l.availableQtyKg, 0),
      reserved: filteredLots.reduce((s, l) => s + l.reservedQtyKg, 0),
      dispatched: filteredLots.reduce((s, l) => s + l.dispatchedQtyKg, 0),
    };
  }, [filteredLots]);

  return (
    <div>
      <PageHeader
        title="04. Packing & Inventory"
        description="Pack accepted batches into blocks/packs + loose qty, reserve stock, and audit the authoritative movement ledger."
        actions={
          <>
            {canExport && (
              <button
                type="button"
                onClick={() => {
                  const rows = filteredLots.map((l) => ({
                    Ref: l.refCode,
                    Lot: l.lotCode,
                    Batch: l.batchCode,
                    SKU: l.productSkuCode,
                    PackSizeKg: l.packSizeKg,
                    Packs: l.packCount,
                    LooseKg: l.looseQtyKg,
                    AvailableKg: l.availableQtyKg,
                    ReservedKg: l.reservedQtyKg,
                    Location: l.location,
                  }));
                  exportRowsToCsv(rows, 'leo-jaggeryworks-inventory.csv');
                }}
                className="btn-secondary"
              >
                <Download className="h-4 w-4" /> Export CSV
              </button>
            )}
            {canCreate && (
              <button type="button" onClick={openPackModal} className="btn-primary">
                <Plus className="h-4 w-4" /> Pack Accepted Batch
              </button>
            )}
          </>
        }
      />

      {/* Summary Cards */}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card p-3.5">
          <div className="text-[11px] font-medium uppercase text-[#6b4e3d] dark:text-[#cbb59d]">Total Packed In</div>
          <div className="mt-1 text-xl font-bold">{formatKg(stats.total)}</div>
        </div>
        <div className="card p-3.5">
          <div className="text-[11px] font-medium uppercase text-[#6b4e3d] dark:text-[#cbb59d]">Available Stock</div>
          <div className="mt-1 text-xl font-bold text-emerald-700 dark:text-emerald-400">{formatKg(stats.available)}</div>
        </div>
        <div className="card p-3.5">
          <div className="text-[11px] font-medium uppercase text-[#6b4e3d] dark:text-[#cbb59d]">Reserved Qty</div>
          <div className="mt-1 text-xl font-bold text-amber-700 dark:text-amber-400">{formatKg(stats.reserved)}</div>
        </div>
        <div className="card p-3.5">
          <div className="text-[11px] font-medium uppercase text-[#6b4e3d] dark:text-[#cbb59d]">Dispatched Out</div>
          <div className="mt-1 text-xl font-bold">{formatKg(stats.dispatched)}</div>
        </div>
      </div>

      {/* Tabs + Search */}
      <div className="card mb-4 flex flex-wrap items-center justify-between gap-3 p-3.5">
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setTab('lots')}
            className={tab === 'lots' ? 'btn-primary py-1.5 text-xs' : 'btn-secondary py-1.5 text-xs'}
          >
            <Package className="h-3.5 w-3.5" /> Stock Lots ({filteredLots.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('ledger')}
            className={tab === 'ledger' ? 'btn-primary py-1.5 text-xs' : 'btn-secondary py-1.5 text-xs'}
          >
            <History className="h-3.5 w-3.5" /> Movement Ledger ({filteredMovements.length})
          </button>
        </div>
        <div className="relative min-w-[200px] max-w-xs flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9c816d]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search lot, batch, bay..."
            className="input-field pl-8"
          />
        </div>
      </div>

      {tab === 'lots' ? (
        <div className="card overflow-hidden">
          {filteredLots.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Package className="h-6 w-6" />}
                title="No packed stock lots"
                description="Pack manually accepted quantities from Review & Grade to populate inventory."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#e5d8be] bg-[#f5efe2] text-[11px] uppercase tracking-wider text-[#5c3d2e] dark:border-[#3d2a20] dark:bg-[#2b1d17] dark:text-[#cbb59d]">
                  <tr>
                    <th className="px-4 py-3">Ref / Lot</th>
                    <th className="px-4 py-3">SKU / Grade</th>
                    <th className="px-4 py-3">Pack / Loose</th>
                    <th className="px-4 py-3">Location</th>
                    <th className="px-4 py-3 text-right">Available</th>
                    <th className="px-4 py-3 text-right">Reserved</th>
                    <th className="px-4 py-3 text-right">Dispatched</th>
                    <th className="px-4 py-3">Expiry Entered</th>
                    <th className="px-4 py-3">Last Move</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f1e7d3] dark:divide-[#35241b]">
                  {filteredLots.map((l) => (
                    <tr key={l.id} className="hover:bg-[#fbf8f1]/80 dark:hover:bg-[#2b1d17]/60">
                      <td className="px-4 py-3">
                        <div className="font-mono font-semibold">{l.refCode}</div>
                        <div className="text-[11px] text-amber-800 dark:text-amber-400">{l.lotCode} · {l.batchCode}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium">{l.productSkuCode}</div>
                        <div className="text-[11px] text-[#6b4e3d] dark:text-[#cbb59d]">{l.grade}</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {l.packCount} × {l.packSizeKg} kg + {l.looseQtyKg} kg
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">{l.location}</td>
                      <td className="px-4 py-3 text-right font-semibold text-emerald-700 dark:text-emerald-400">{formatKg(l.availableQtyKg)}</td>
                      <td className="px-4 py-3 text-right font-semibold text-amber-700 dark:text-amber-400">{formatKg(l.reservedQtyKg)}</td>
                      <td className="px-4 py-3 text-right">{formatKg(l.dispatchedQtyKg)}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{formatDate(l.expiryEntered, db.settings.dateFormat)}</td>
                      <td className="px-4 py-3"><StatusBadge status={l.lastMovementType} /></td>
                      <td className="px-4 py-3 text-right">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => {
                              setAdjError('');
                              setAdjForm({ movementType: 'Reserved', qtyKg: 50, note: '' });
                              setAdjustLot(l);
                            }}
                            className="btn-secondary py-1 text-[11px]"
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5" /> Adjust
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
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#e5d8be] bg-[#f5efe2] text-[11px] uppercase tracking-wider text-[#5c3d2e] dark:border-[#3d2a20] dark:bg-[#2b1d17] dark:text-[#cbb59d]">
                <tr>
                  <th className="px-4 py-3">Ref</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Lot</th>
                  <th className="px-4 py-3">Movement</th>
                  <th className="px-4 py-3 text-right">Qty (kg)</th>
                  <th className="px-4 py-3">Location / Order</th>
                  <th className="px-4 py-3">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1e7d3] dark:divide-[#35241b]">
                {filteredMovements.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 font-mono font-semibold">{m.refCode}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{formatDate(m.movementDate, db.settings.dateFormat)}</td>
                    <td className="px-4 py-3 font-mono text-amber-800 dark:text-amber-400">{m.lotCode}</td>
                    <td className="px-4 py-3"><StatusBadge status={m.movementType} /></td>
                    <td className="px-4 py-3 text-right font-semibold">{formatKg(m.qtyKg)}</td>
                    <td className="px-4 py-3">{m.relatedOrderRef ? `${m.relatedOrderRef} · ` : ''}{m.location}</td>
                    <td className="px-4 py-3 text-[#6b4e3d] dark:text-[#cbb59d]">{m.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Pack Modal */}
      <Modal
        open={packModalOpen}
        onClose={() => setPackModalOpen(false)}
        title="Pack Accepted Batch into Stock"
        subtitle="Only manually accepted quantities from Review & Grade can be packed."
      >
        <form onSubmit={handlePackSubmit} className="space-y-4">
          {packError && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">{packError}</div>}
          {packableBatches.length === 0 ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              No unpacked accepted batch balance available. Accept a batch in Review & Grade first.
            </div>
          ) : (
            <>
              <div>
                <label className="label-text">Reviewed Batch with Unpacked Balance *</label>
                <select
                  value={packForm.batchId}
                  onChange={(e) => {
                    const hit = packableBatches.find((x) => x.batch.id === e.target.value);
                    setPackForm({
                      ...packForm,
                      batchId: e.target.value,
                      branchId: hit?.batch.branchId || packForm.branchId,
                    });
                  }}
                  className="input-field"
                >
                  {packableBatches.map(({ batch, remaining }) => (
                    <option key={batch.id} value={batch.id}>
                      {batch.batchCode} ({batch.lotCode}) — Unpacked Accepted: {formatKg(remaining)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="label-text">Pack/Block Size (kg)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    value={packForm.packSizeKg}
                    onChange={(e) => setPackForm({ ...packForm, packSizeKg: parseFloat(e.target.value) || 0 })}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="label-text">Pack Count</label>
                  <input
                    type="number"
                    min="0"
                    value={packForm.packCount}
                    onChange={(e) => setPackForm({ ...packForm, packCount: parseInt(e.target.value, 10) || 0 })}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="label-text">Loose Qty (kg)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={packForm.looseQtyKg}
                    onChange={(e) => setPackForm({ ...packForm, looseQtyKg: parseFloat(e.target.value) || 0 })}
                    className="input-field"
                  />
                </div>
              </div>
              <div className="rounded-lg bg-amber-50 p-2.5 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                Total Packed Weight: <strong>{formatKg(previewPackKg)}</strong>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label-text">Storage Location *</label>
                  <input
                    type="text"
                    value={packForm.location}
                    onChange={(e) => setPackForm({ ...packForm, location: e.target.value })}
                    className="input-field"
                    required
                  />
                </div>
                <div>
                  <label className="label-text">Expiry Entered (Staff Ref)</label>
                  <input
                    type="date"
                    value={packForm.expiryEntered}
                    onChange={(e) => setPackForm({ ...packForm, expiryEntered: e.target.value })}
                    className="input-field"
                  />
                </div>
              </div>
            </>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPackModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary" disabled={packableBatches.length === 0}>Post Packed Stock</button>
          </div>
        </form>
      </Modal>

      {/* Adjust Stock Modal */}
      <Modal
        open={Boolean(adjustLot)}
        onClose={() => setAdjustLot(null)}
        title={adjustLot ? `Adjust Stock — ${adjustLot.refCode}` : ''}
        subtitle={adjustLot ? `Available: ${formatKg(adjustLot.availableQtyKg)} · Reserved: ${formatKg(adjustLot.reservedQtyKg)}` : ''}
      >
        <form onSubmit={handleAdjustSubmit} className="space-y-4">
          {adjError && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">{adjError}</div>}
          <div>
            <label className="label-text">Movement Type</label>
            <select
              value={adjForm.movementType}
              onChange={(e) => setAdjForm({ ...adjForm, movementType: e.target.value as typeof adjForm.movementType })}
              className="input-field"
            >
              <option value="Reserved">Reserve Stock</option>
              <option value="Reservation Released">Release Reservation</option>
              <option value="Adjustment">Manual Qty Adjustment (+/- kg)</option>
            </select>
          </div>
          <div>
            <label className="label-text">Quantity (kg)</label>
            <input
              type="number"
              step="0.5"
              value={adjForm.qtyKg}
              onChange={(e) => setAdjForm({ ...adjForm, qtyKg: parseFloat(e.target.value) || 0 })}
              className="input-field"
              required
            />
          </div>
          <div>
            <label className="label-text">Reason / Note *</label>
            <input
              type="text"
              value={adjForm.note}
              onChange={(e) => setAdjForm({ ...adjForm, note: e.target.value })}
              className="input-field"
              required
              placeholder="Explain movement..."
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAdjustLot(null)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Post Movement</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
