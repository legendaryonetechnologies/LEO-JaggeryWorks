import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Scale,
  Factory,
  ClipboardCheck,
  Package,
  Wallet,
  ArrowRight,
  AlertTriangle,
  TrendingUp,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
} from 'recharts';
import { useAppStore } from '../store/useAppStore';
import { formatCurrency, formatDate, formatKg, isOverdue } from '../utils/format';
import { PageHeader, StatusBadge } from '../components/ui';

const PIE_COLORS = ['#b45309', '#d97706', '#6d4c41', '#a1887f'];

export default function Dashboard() {
  const { db, activeBranchId } = useAppStore();
  const sym = db.settings.currencySymbol;
  const branchScope = activeBranchId === 'all' ? null : activeBranchId;

  const data = useMemo(() => {
    const procs = db.procurements.filter((p) => !p.archived && (branchScope === null || p.branchId === branchScope));
    const batches = db.batches.filter((b) => !b.archived && b.status !== 'Cancelled' && (branchScope === null || b.branchId === branchScope));
    const reviews = db.reviews.filter((r) => !r.archived && (branchScope === null || r.branchId === branchScope));
    const stocks = db.stockLots.filter((s) => !s.archived && (branchScope === null || s.branchId === branchScope));
    const orders = db.orders.filter((o) => !o.archived && o.status !== 'Cancelled' && (branchScope === null || o.branchId === branchScope));
    const accounts = db.accounts.filter((a) => !a.archived && a.status !== 'Voided' && (branchScope === null || a.branchId === branchScope));

    const totalCaneKg = procs.reduce((s, p) => s + p.netWeightKg, 0);
    const totalBatchInputKg = batches.reduce((s, b) => s + b.inputLotQtyKg, 0);
    const totalBatchOutputKg = batches.reduce((s, b) => s + b.outputQtyKg, 0);
    const yieldPct = totalBatchInputKg > 0 ? (totalBatchOutputKg / totalBatchInputKg) * 100 : 0;

    const acceptedKg = reviews.reduce((s, r) => s + r.acceptedQtyKg, 0);
    const heldKg = reviews.reduce((s, r) => s + r.heldQtyKg, 0);
    const availableStockKg = stocks.reduce((s, l) => s + l.availableQtyKg, 0);
    const reservedStockKg = stocks.reduce((s, l) => s + l.reservedQtyKg, 0);
    const totalPacks = stocks.reduce((s, l) => s + l.packCount, 0);

    const dealerReceivables = accounts
      .filter((a) => a.entryType === 'Sales Invoice')
      .reduce((s, a) => s + a.outstandingAmount, 0);
    const supplierDues = accounts
      .filter((a) => a.entryType === 'Supplier Due')
      .reduce((s, a) => s + a.outstandingAmount, 0);

    const pendingBatches = batches.filter((b) => b.status === 'Pending Review');
    const overdueAccounts = accounts.filter((a) => isOverdue(a.dueDate, a.outstandingAmount));
    const heldProcs = procs.filter((p) => p.status === 'Held');

    const batchChart = batches.map((b) => ({
      name: b.batchCode,
      outputKg: b.outputQtyKg,
      yieldPct: b.yieldPercent,
    }));

    const formatMap = new Map<string, number>();
    batches.forEach((b) => {
      formatMap.set(b.jaggeryFormat, (formatMap.get(b.jaggeryFormat) || 0) + b.outputQtyKg);
    });
    const formatPie = Array.from(formatMap.entries()).map(([name, value]) => ({ name, value }));

    return {
      totalCaneKg,
      procCount: procs.length,
      totalBatchInputKg,
      totalBatchOutputKg,
      yieldPct,
      acceptedKg,
      heldKg,
      availableStockKg,
      reservedStockKg,
      totalPacks,
      dealerReceivables,
      supplierDues,
      pendingBatches,
      overdueAccounts,
      heldProcs,
      batchChart,
      formatPie,
      openOrders: orders.filter((o) => o.status === 'Confirmed' || o.status === 'Partially Fulfilled'),
      recentAudit: db.auditLogs.slice(0, 6),
    };
  }, [db, branchScope]);

  const branchName =
    branchScope === null
      ? 'All Branches (Combined)'
      : db.branches.find((b) => b.id === branchScope)?.name ?? 'Branch';

  return (
    <div>
      <PageHeader
        title="Operations Dashboard"
        description={`Live summary derived from stored local records — ${branchName}.`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to="/procurement" className="btn-secondary">
              <Scale className="h-4 w-4" /> Receive Cane
            </Link>
            <Link to="/batches" className="btn-secondary">
              <Factory className="h-4 w-4" /> Record Batch
            </Link>
            <Link to="/orders" className="btn-primary">
              New Order <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        }
      />

      {/* Primary KPI Row */}
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Link to="/procurement" className="card p-4 transition hover:border-amber-400">
          <div className="flex items-center justify-between text-[#6b4e3d] dark:text-[#cbb59d]">
            <span className="text-[11px] font-semibold uppercase">Cane Receipts</span>
            <Scale className="h-4 w-4 text-amber-700" />
          </div>
          <div className="mt-2 text-2xl font-bold">{formatKg(data.totalCaneKg)}</div>
          <div className="mt-1 text-[11px] text-[#6b4e3d] dark:text-[#cbb59d]">
            {data.procCount} active receipt(s)
          </div>
        </Link>

        <Link to="/batches" className="card p-4 transition hover:border-amber-400">
          <div className="flex items-center justify-between text-[#6b4e3d] dark:text-[#cbb59d]">
            <span className="text-[11px] font-semibold uppercase">Recorded Yield</span>
            <TrendingUp className="h-4 w-4 text-amber-700" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-800 dark:text-amber-400">
            {data.yieldPct.toFixed(2)}%
          </div>
          <div className="mt-1 text-[11px] text-[#6b4e3d] dark:text-[#cbb59d]">
            {formatKg(data.totalBatchOutputKg)} ÷ {formatKg(data.totalBatchInputKg)} cane
          </div>
        </Link>

        <Link to="/review" className="card p-4 transition hover:border-amber-400">
          <div className="flex items-center justify-between text-[#6b4e3d] dark:text-[#cbb59d]">
            <span className="text-[11px] font-semibold uppercase">Accepted Output</span>
            <ClipboardCheck className="h-4 w-4 text-emerald-700" />
          </div>
          <div className="mt-2 text-2xl font-bold">{formatKg(data.acceptedKg)}</div>
          <div className="mt-1 text-[11px] text-[#6b4e3d] dark:text-[#cbb59d]">
            {formatKg(data.heldKg)} currently held
          </div>
        </Link>

        <Link to="/packing" className="card p-4 transition hover:border-amber-400">
          <div className="flex items-center justify-between text-[#6b4e3d] dark:text-[#cbb59d]">
            <span className="text-[11px] font-semibold uppercase">Available Stock</span>
            <Package className="h-4 w-4 text-amber-700" />
          </div>
          <div className="mt-2 text-2xl font-bold">{formatKg(data.availableStockKg)}</div>
          <div className="mt-1 text-[11px] text-[#6b4e3d] dark:text-[#cbb59d]">
            {data.totalPacks} packs · {formatKg(data.reservedStockKg)} reserved
          </div>
        </Link>

        <Link to="/accounts" className="card p-4 transition hover:border-amber-400">
          <div className="flex items-center justify-between text-[#6b4e3d] dark:text-[#cbb59d]">
            <span className="text-[11px] font-semibold uppercase">Dealer Balances</span>
            <Wallet className="h-4 w-4 text-amber-700" />
          </div>
          <div className="mt-2 text-2xl font-bold">{formatCurrency(data.dealerReceivables, sym)}</div>
          <div className="mt-1 text-[11px] text-[#6b4e3d] dark:text-[#cbb59d]">
            Supplier due: {formatCurrency(data.supplierDues, sym)}
          </div>
        </Link>
      </div>

      {/* End-to-End Workflow Visual Ribbon */}
      <div className="card mb-5 p-4">
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[#6b4e3d] dark:text-[#cbb59d]">
          Operational Flow — Click any stage to continue
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: '1. Receive Cane', sub: `${data.procCount} lots`, to: '/procurement' },
            { label: '2. Record Batch', sub: `${data.batchChart.length} batches`, to: '/batches' },
            { label: '3. Manual Review', sub: `${data.pendingBatches.length} pending`, to: '/review' },
            { label: '4. Pack & Reserve', sub: `${formatKg(data.availableStockKg)} avail`, to: '/packing' },
            { label: '5. Dispatch Order', sub: `${data.openOrders.length} open`, to: '/orders' },
            { label: '6. Settle Accounts', sub: `${data.overdueAccounts.length} overdue`, to: '/accounts' },
          ].map((step) => (
            <Link
              key={step.to}
              to={step.to}
              className="rounded-lg border border-[#e5d8be] bg-[#fbf8f1] px-3 py-2.5 text-center transition hover:border-amber-500 hover:bg-amber-50 dark:border-[#3d2a20] dark:bg-[#2b1d17] dark:hover:border-amber-600"
            >
              <div className="text-xs font-semibold text-[#261712] dark:text-[#f5efe2]">{step.label}</div>
              <div className="mt-0.5 text-[11px] text-amber-800 dark:text-amber-400">{step.sub}</div>
            </Link>
          ))}
        </div>
      </div>

      {/* Charts */}
      <div className="mb-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="card p-4 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Batch Output (kg)</h2>
            <span className="text-[11px] text-[#6b4e3d] dark:text-[#cbb59d]">From stored BatchRegister records</span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.batchChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5d8be" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="outputKg" name="Output (kg)" fill="#b45309" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Output by Format</h2>
            <span className="text-[11px] text-[#6b4e3d] dark:text-[#cbb59d]">kg share</span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.formatPie}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={45}
                  outerRadius={78}
                  paddingAngle={3}
                >
                  {data.formatPie.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[11px]">
            {data.formatPie.map((entry, i) => (
              <span key={entry.name} className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }} />
                {entry.name}: {formatKg(entry.value)}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Actionable Queue + Recent Activity */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold">
              <AlertTriangle className="h-4 w-4 text-amber-600" /> Actionable Exceptions & Queue
            </h2>
          </div>
          <div className="space-y-2 text-xs">
            {data.overdueAccounts.map((a) => (
              <Link key={a.id} to="/accounts" className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50/60 p-2.5 hover:bg-red-50 dark:border-red-900/50 dark:bg-red-950/30">
                <div>
                  <div className="font-semibold text-red-800 dark:text-red-300">Overdue: {a.refCode} · {a.counterpartyAlias}</div>
                  <div className="text-[11px] text-red-700/80 dark:text-red-400">Due {formatDate(a.dueDate, db.settings.dateFormat)} · Balance {formatCurrency(a.outstandingAmount, sym)}</div>
                </div>
                <StatusBadge status="Overdue" />
              </Link>
            ))}
            {data.pendingBatches.map((b) => (
              <Link key={b.id} to="/review" className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/60 p-2.5 hover:bg-amber-50 dark:border-amber-900/50 dark:bg-amber-950/30">
                <div>
                  <div className="font-semibold text-amber-900 dark:text-amber-300">Manual Review Pending: {b.batchCode}</div>
                  <div className="text-[11px] text-amber-800/80 dark:text-amber-400">{b.lotCode} · {formatKg(b.outputQtyKg)}</div>
                </div>
                <StatusBadge status="Pending Review" />
              </Link>
            ))}
            {data.heldProcs.map((p) => (
              <Link key={p.id} to="/procurement" className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/60 p-2.5 hover:bg-amber-50 dark:border-amber-900/50 dark:bg-amber-950/30">
                <div>
                  <div className="font-semibold text-amber-900 dark:text-amber-300">Cane Lot Held: {p.lotCode}</div>
                  <div className="text-[11px] text-amber-800/80 dark:text-amber-400">{p.supplierAlias} · Manual tare check</div>
                </div>
                <StatusBadge status="Held" />
              </Link>
            ))}
            {data.overdueAccounts.length === 0 && data.pendingBatches.length === 0 && data.heldProcs.length === 0 && (
              <div className="rounded-lg bg-[#fbf8f1] p-4 text-center text-[#6b4e3d] dark:bg-[#2b1d17]">
                No pending exceptions in the current branch scope.
              </div>
            )}
          </div>
        </div>

        <div className="card p-4">
          <h2 className="mb-3 text-sm font-semibold">Recent Activity Audit</h2>
          <div className="space-y-2.5 text-xs">
            {data.recentAudit.map((aud) => (
              <div key={aud.id} className="flex items-start justify-between gap-2 border-b border-[#f1e7d3] pb-2 last:border-0 dark:border-[#35241b]">
                <div>
                  <div className="font-medium">
                    <span className="font-mono text-amber-800 dark:text-amber-400">{aud.entityRef}</span> · {aud.action}
                  </div>
                  <div className="text-[11px] text-[#6b4e3d] dark:text-[#cbb59d]">{aud.summary}</div>
                </div>
                <span className="shrink-0 text-[10px] text-[#8c6e59]">{aud.actorRole.replace('_', ' ')}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
