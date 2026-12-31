import { AppDatabase } from '../domain/types';
import { formatCurrency, formatKg, isOverdue } from './format';

export interface AssistantRecordLink {
  label: string;
  sublabel: string;
  route: string;
}

export interface AssistantAnswer {
  question: string;
  summary: string;
  appliedFilters: string;
  metrics?: { label: string; value: string }[];
  records: AssistantRecordLink[];
  abstained?: boolean;
}

export const SUGGESTED_QUESTIONS: string[] = [
  'Show overdue supplier dues and buyer balances',
  'Which batches are pending manual review or held?',
  'Summarize cane receipts and recorded batch yield',
  'Show current packed stock and reserved quantities',
  'List wholesale orders awaiting dispatch or returned',
];

export function runLocalAssistantQuery(
  query: string,
  db: AppDatabase,
  activeBranchId: string
): AssistantAnswer {
  const q = query.trim().toLowerCase();
  const branchScope = activeBranchId === 'all' ? null : activeBranchId;
  const branchLabel =
    branchScope === null
      ? 'All Branches'
      : db.branches.find((b) => b.id === branchScope)?.name ?? branchScope;
  const sym = db.settings.currencySymbol;

  const inBranch = <T extends { branchId: string; archived?: boolean }>(items: T[]) =>
    items.filter((i) => !i.archived && (branchScope === null || i.branchId === branchScope));

  if (!q) {
    return {
      question: query,
      summary: 'Enter a question about cane receipts, batches, manual reviews, packed stock, wholesale orders, or balances.',
      appliedFilters: `Branch: ${branchLabel}`,
      records: [],
      abstained: true,
    };
  }

  // Abstain cleanly on agronomic, processing recipe, certification, or predictive advice
  const blockedKeywords = [
    'pesticide',
    'fertilizer',
    'recipe',
    'heating',
    'boil',
    'machinery',
    'cultivat',
    'treatment',
    'diagnos',
    'predict',
    'forecast',
    'certif',
    'food safety',
    'tax advice',
    'recommend',
  ];
  if (blockedKeywords.some((k) => q.includes(k))) {
    return {
      question: query,
      summary:
        'I cannot provide agronomic advice, pesticide/fertilizer schedules, processing recipes, heating instructions, quality/food safety certification, or predictions. I can only summarize verified counts and linked records currently stored in LEO JaggeryWorks.',
      appliedFilters: `Branch: ${branchLabel} · Out-of-scope advisory query abstained`,
      records: [],
      abstained: true,
    };
  }

  // Overdue / balances / dealer / invoice / due
  if (
    q.includes('overdue') ||
    q.includes('due') ||
    q.includes('balance') ||
    q.includes('dealer') ||
    q.includes('invoice') ||
    q.includes('payment')
  ) {
    const accounts = inBranch(db.accounts).filter((a) => a.status !== 'Voided');
    const overdue = accounts.filter((a) => isOverdue(a.dueDate, a.outstandingAmount));
    const buyerOutstanding = accounts
      .filter((a) => a.entryType === 'Sales Invoice')
      .reduce((s, a) => s + a.outstandingAmount, 0);
    const supplierOutstanding = accounts
      .filter((a) => a.entryType === 'Supplier Due')
      .reduce((s, a) => s + a.outstandingAmount, 0);

    return {
      question: query,
      summary: `Found ${overdue.length} overdue account record(s) in ${branchLabel}. Total open buyer receivables: ${formatCurrency(buyerOutstanding, sym)}. Open supplier dues: ${formatCurrency(supplierOutstanding, sym)}.`,
      appliedFilters: `Branch: ${branchLabel} · Status ≠ Voided · Checked dueDate < today with outstanding > 0`,
      metrics: [
        { label: 'Overdue Items', value: String(overdue.length) },
        { label: 'Buyer Balances', value: formatCurrency(buyerOutstanding, sym) },
        { label: 'Supplier Dues', value: formatCurrency(supplierOutstanding, sym) },
      ],
      records: (overdue.length > 0 ? overdue : accounts.filter((a) => a.outstandingAmount > 0)).slice(0, 6).map((a) => ({
        label: `${a.refCode} · ${a.counterpartyAlias}`,
        sublabel: `${a.entryType} · Due ${a.dueDate} · Balance ${formatCurrency(a.outstandingAmount, sym)}`,
        route: '/accounts',
      })),
    };
  }

  // Pending review / held / quality / grade
  if (
    q.includes('review') ||
    q.includes('held') ||
    q.includes('hold') ||
    q.includes('grade') ||
    q.includes('pending')
  ) {
    const pendingBatches = inBranch(db.batches).filter((b) => b.status === 'Pending Review' || b.status === 'Recorded');
    const heldReviews = inBranch(db.reviews).filter((r) => r.status === 'Held' || r.status === 'Partially Held' || r.heldQtyKg > 0);
    const heldProcurements = inBranch(db.procurements).filter((p) => p.status === 'Held');

    return {
      question: query,
      summary: `Found ${pendingBatches.length} batch(es) awaiting review, ${heldReviews.length} review record(s) with held quantities, and ${heldProcurements.length} held cane procurement slip(s) in ${branchLabel}. Note: Manual observations do not certify quality or food safety.`,
      appliedFilters: `Branch: ${branchLabel} · Batch status in [Pending Review, Recorded] · Review heldQtyKg > 0`,
      metrics: [
        { label: 'Pending Batches', value: String(pendingBatches.length) },
        { label: 'Held Reviews', value: String(heldReviews.length) },
        { label: 'Held Cane Lots', value: String(heldProcurements.length) },
      ],
      records: [
        ...pendingBatches.map((b) => ({
          label: `${b.batchCode} · ${b.lotCode}`,
          sublabel: `Batch Pending Review · Output ${formatKg(b.outputQtyKg)}`,
          route: '/review',
        })),
        ...heldReviews.map((r) => ({
          label: `${r.refCode} · ${r.batchCode}`,
          sublabel: `${r.status} · Held ${formatKg(r.heldQtyKg)}`,
          route: '/review',
        })),
        ...heldProcurements.map((p) => ({
          label: `${p.refCode} · ${p.lotCode}`,
          sublabel: `Procurement Held · ${p.supplierAlias}`,
          route: '/procurement',
        })),
      ].slice(0, 6),
    };
  }

  // Cane procurement / yield / batch
  if (q.includes('cane') || q.includes('yield') || q.includes('procure') || q.includes('batch') || q.includes('receipt')) {
    const procs = inBranch(db.procurements);
    const batches = inBranch(db.batches).filter((b) => b.status !== 'Cancelled');
    const totalCaneKg = procs.reduce((s, p) => s + p.netWeightKg, 0);
    const totalInputKg = batches.reduce((s, b) => s + b.inputLotQtyKg, 0);
    const totalOutputKg = batches.reduce((s, b) => s + b.outputQtyKg, 0);
    const avgYield = totalInputKg > 0 ? ((totalOutputKg / totalInputKg) * 100).toFixed(2) : '0.00';

    return {
      question: query,
      summary: `In ${branchLabel}, ${procs.length} cane procurement receipt(s) total ${formatKg(totalCaneKg)}. Across ${batches.length} batch record(s), recorded input is ${formatKg(totalInputKg)} and output is ${formatKg(totalOutputKg)} (${avgYield}% recorded yield ratio = output ÷ input).`,
      appliedFilters: `Branch: ${branchLabel} · Active non-archived records`,
      metrics: [
        { label: 'Cane Receipts', value: formatKg(totalCaneKg) },
        { label: 'Batch Output', value: formatKg(totalOutputKg) },
        { label: 'Recorded Yield', value: `${avgYield}%` },
      ],
      records: batches.slice(0, 5).map((b) => ({
        label: `${b.batchCode} · ${b.productSkuCode}`,
        sublabel: `${b.lotCode} · ${formatKg(b.outputQtyKg)} (${b.yieldPercent}%)`,
        route: '/batches',
      })),
    };
  }

  // Stock / pack / reserve / inventory
  if (q.includes('stock') || q.includes('pack') || q.includes('reserve') || q.includes('inventory')) {
    const lots = inBranch(db.stockLots);
    const availableKg = lots.reduce((s, l) => s + l.availableQtyKg, 0);
    const reservedKg = lots.reduce((s, l) => s + l.reservedQtyKg, 0);
    const dispatchedKg = lots.reduce((s, l) => s + l.dispatchedQtyKg, 0);

    return {
      question: query,
      summary: `In ${branchLabel}, ${lots.length} packed stock lot(s) hold ${formatKg(availableKg)} available, ${formatKg(reservedKg)} reserved for orders, and ${formatKg(dispatchedKg)} historically dispatched.`,
      appliedFilters: `Branch: ${branchLabel} · Active StockLots`,
      metrics: [
        { label: 'Available Stock', value: formatKg(availableKg) },
        { label: 'Reserved Qty', value: formatKg(reservedKg) },
        { label: 'Dispatched Qty', value: formatKg(dispatchedKg) },
      ],
      records: lots.slice(0, 6).map((l) => ({
        label: `${l.refCode} · ${l.lotCode}`,
        sublabel: `${l.location} · Avail ${formatKg(l.availableQtyKg)} / Res ${formatKg(l.reservedQtyKg)}`,
        route: '/packing',
      })),
    };
  }

  // Orders / dispatch / return / wholesale
  if (q.includes('order') || q.includes('dispatch') || q.includes('return') || q.includes('wholesale') || q.includes('buyer')) {
    const orders = inBranch(db.orders).filter((o) => o.status !== 'Cancelled');
    const openOrders = orders.filter((o) => o.status === 'Confirmed' || o.status === 'Partially Fulfilled' || o.status === 'Draft');
    const returnedOrders = orders.filter((o) => o.returnedQtyKg > 0 || o.status === 'Returned');

    return {
      question: query,
      summary: `In ${branchLabel}, there are ${orders.length} active wholesale order(s): ${openOrders.length} awaiting full dispatch and ${returnedOrders.length} with commercial return record(s).`,
      appliedFilters: `Branch: ${branchLabel} · Order status ≠ Cancelled`,
      metrics: [
        { label: 'Active Orders', value: String(orders.length) },
        { label: 'Open / Partial', value: String(openOrders.length) },
        { label: 'With Returns', value: String(returnedOrders.length) },
      ],
      records: [...openOrders, ...returnedOrders].slice(0, 6).map((o) => ({
        label: `${o.refCode} · ${o.buyerAlias}`,
        sublabel: `${o.status} · Req ${formatKg(o.requestedQtyKg)} · Disp ${formatKg(o.dispatchedQtyKg)}`,
        route: '/orders',
      })),
    };
  }

  // Abstain cleanly when unsupported
  return {
    question: query,
    summary:
      'I can only summarize verified counts and linked records currently stored in LEO JaggeryWorks (cane procurement, batches, manual reviews, packed stock, wholesale orders, and account balances). I cannot provide predictions, agronomic/processing recipes, food safety certification, or external advice.',
    appliedFilters: `Branch: ${branchLabel} · No matching keyword rule`,
    records: [],
    abstained: true,
  };
}
