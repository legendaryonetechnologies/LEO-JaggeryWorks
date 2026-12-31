import React, { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { useAppStore } from '../store/useAppStore';
import { formatCurrency, formatKg } from '../utils/format';
import { exportRowsToCsv, exportRowsToXlsx } from '../utils/export';
import { PageHeader, StatusBadge } from '../components/ui';

type ReportTab = 'yield' | 'stock' | 'orders' | 'accounts';

export default function ReportsPage() {
  const { db, activeBranchId, pushToast } = useAppStore();
  const [tab, setTab] = useState<ReportTab>('yield');
  const [fromDate, setFromDate] = useState('2026-12-01');
  const [toDate, setToDate] = useState('2027-01-31');
  const sym = db.settings.currencySymbol;
  const branchScope = activeBranchId === 'all' ? null : activeBranchId;

  const yieldRows = useMemo(
    () =>
      db.batches
        .filter((b) => !b.archived && (branchScope === null || b.branchId === branchScope))
        .filter((b) => b.batchDate >= fromDate && b.batchDate <= toDate)
        .map((b) => ({
          Batch: b.batchCode,
          Lot: b.lotCode,
          Format: b.jaggeryFormat,
          Date: b.batchDate,
          InputKg: b.inputLotQtyKg,
          OutputKg: b.outputQtyKg,
          YieldPct: b.yieldPercent,
          Status: b.status,
        })),
    [db.batches, branchScope, fromDate, toDate]
  );

  const stockRows = useMemo(
    () =>
      db.stockLots
        .filter((s) => !s.archived && (branchScope === null || s.branchId === branchScope))
        .map((s) => ({
          Ref: s.refCode,
          Lot: s.lotCode,
          SKU: s.productSkuCode,
          Location: s.location,
          Packs: s.packCount,
          AvailableKg: s.availableQtyKg,
          ReservedKg: s.reservedQtyKg,
          DispatchedKg: s.dispatchedQtyKg,
        })),
    [db.stockLots, branchScope]
  );

  const orderRows = useMemo(
    () =>
      db.orders
        .filter((o) => !o.archived && (branchScope === null || o.branchId === branchScope))
        .filter((o) => o.dispatchDate >= fromDate && o.dispatchDate <= toDate)
        .map((o) => ({
          Order: o.refCode,
          Buyer: o.buyerAlias,
          Lot: o.lotCode,
          Date: o.dispatchDate,
          RequestedKg: o.requestedQtyKg,
          DispatchedKg: o.dispatchedQtyKg,
          TotalINR: o.totalAmount,
          Status: o.status,
        })),
    [db.orders, branchScope, fromDate, toDate]
  );

  const accountRows = useMemo(
    () =>
      db.accounts
        .filter((a) => !a.archived && (branchScope === null || a.branchId === branchScope))
        .filter((a) => a.entryDate >= fromDate && a.entryDate <= toDate)
        .map((a) => ({
          Ref: a.refCode,
          Type: a.entryType,
          Party: a.counterpartyAlias,
          Date: a.entryDate,
          TotalINR: a.totalAmount,
          PaidINR: a.paidAmount,
          BalanceINR: a.outstandingAmount,
          Status: a.status,
        })),
    [db.accounts, branchScope, fromDate, toDate]
  );

  const currentRows: Record<string, unknown>[] = tab === 'yield' ? yieldRows : tab === 'stock' ? stockRows : tab === 'orders' ? orderRows : accountRows;

  const handleExport = (type: 'csv' | 'xlsx') => {
    if (type === 'csv') exportRowsToCsv(currentRows, `leo-jaggeryworks-report-${tab}.csv`);
    else exportRowsToXlsx(currentRows, tab, `leo-jaggeryworks-report-${tab}.xlsx`);
    pushToast({ type: 'info', title: `Exported ${currentRows.length} report row(s)` });
  };

  return (
    <div>
      <PageHeader
        title="Reports Centre"
        description="Filterable operational, yield, stock, order, and accounts reports matching your live records."
        actions={
          <>
            <button type="button" onClick={() => window.print()} className="btn-secondary no-print">
              <Printer className="h-4 w-4" /> Print / PDF
            </button>
            <button type="button" onClick={() => handleExport('csv')} className="btn-secondary no-print">
              <Download className="h-4 w-4" /> CSV
            </button>
            <button type="button" onClick={() => handleExport('xlsx')} className="btn-primary no-print">
              <Download className="h-4 w-4" /> Excel
            </button>
          </>
        }
      />

      <div className="card no-print mb-4 flex flex-wrap items-center justify-between gap-3 p-3.5">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'yield', label: 'Batch Yield' },
            { id: 'stock', label: 'Stock Summary' },
            { id: 'orders', label: 'Wholesale Orders' },
            { id: 'accounts', label: 'Accounts Ledger' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as ReportTab)}
              className={tab === t.id ? 'btn-primary py-1.5 text-xs' : 'btn-secondary py-1.5 text-xs'}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 text-xs">
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="input-field w-auto py-1" />
          <span>to</span>
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="input-field w-auto py-1" />
        </div>
      </div>

      {tab === 'yield' && yieldRows.length > 0 && (
        <div className="card mb-4 p-4">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#6b4e3d] dark:text-[#cbb59d]">
            Recorded Yield % by Batch (Output ÷ Input)
          </h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={yieldRows}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5d8be" />
                <XAxis dataKey="Batch" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} domain={[0, 15]} />
                <Tooltip />
                <Bar dataKey="YieldPct" name="Yield %" fill="#d97706" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#e5d8be] bg-[#f5efe2] text-[11px] uppercase tracking-wider text-[#5c3d2e] dark:border-[#3d2a20] dark:bg-[#2b1d17] dark:text-[#cbb59d]">
              <tr>
                {currentRows.length > 0 &&
                  Object.keys(currentRows[0]).map((col) => (
                    <th key={col} className="px-4 py-3 whitespace-nowrap">
                      {col}
                    </th>
                  ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1e7d3] dark:divide-[#35241b]">
              {currentRows.length === 0 ? (
                <tr>
                  <td className="p-6 text-center text-[#6b4e3d]">No records match the selected date range and branch.</td>
                </tr>
              ) : (
                currentRows.map((row, i) => (
                  <tr key={i}>
                    {Object.entries(row).map(([k, v]) => (
                      <td key={k} className="px-4 py-2.5 whitespace-nowrap">
                        {k === 'Status' ? (
                          <StatusBadge status={String(v)} />
                        ) : k.endsWith('INR') ? (
                          formatCurrency(Number(v), sym)
                        ) : k.endsWith('Kg') ? (
                          formatKg(Number(v))
                        ) : k === 'YieldPct' ? (
                          `${Number(v).toFixed(2)}%`
                        ) : (
                          String(v)
                        )}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
