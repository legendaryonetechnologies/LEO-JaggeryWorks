import { create } from 'zustand';
import {
  AccountEntry,
  AppDatabase,
  AppSettings,
  AuditLogEntry,
  BatchRecord,
  BatchStatus,
  Branch,
  Buyer,
  CaneProcurement,
  CommMessageLog,
  DemoRole,
  ModuleKey,
  OrderStatus,
  PaymentReceipt,
  ProcurementStatus,
  ProductSKU,
  QualityReview,
  StockLotItem,
  StockMovement,
  Supplier,
  ToastItem,
  WholesaleOrder,
} from '../domain/types';
import {
  calcBatchUnitCost,
  calcNetWeight,
  calcOrderTotals,
  calcPackBreakdown,
  calcProcurementAmount,
  calcTotalPackedKg,
  calcYieldPercent,
  roundMoney,
  roundQty,
  toKg,
} from '../domain/calculations';
import { repository } from '../data/repository';
import { todayIsoDate, uid } from '../utils/format';

interface AppState {
  db: AppDatabase;
  activeRole: DemoRole;
  activeBranchId: string; // 'all' or specific branch id
  sidebarCollapsed: boolean;
  globalSearch: string;
  toasts: ToastItem[];

  // UI controls
  setActiveRole: (role: DemoRole) => void;
  setActiveBranchId: (branchId: string) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setGlobalSearch: (term: string) => void;
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;

  // Settings & System
  updateSettings: (partial: Partial<AppSettings>) => void;
  restoreDatabase: (newDb: AppDatabase) => void;
  resetDemoData: () => void;

  // Master Data
  addBranch: (b: Omit<Branch, 'id'>) => { ok: boolean; error?: string };
  addSupplier: (s: Omit<Supplier, 'id'>) => { ok: boolean; error?: string };
  addBuyer: (b: Omit<Buyer, 'id'>) => { ok: boolean; error?: string };
  addProductSku: (p: Omit<ProductSKU, 'id'>) => { ok: boolean; error?: string };

  // 01. Cane Procurement
  addProcurement: (input: Omit<CaneProcurement, 'id' | 'refCode' | 'netWeight' | 'netWeightKg' | 'allocatedKg' | 'amount' | 'supplierAlias' | 'archived' | 'createdAt' | 'updatedAt' | 'createdByRole'>) => { ok: boolean; error?: string; record?: CaneProcurement };
  updateProcurement: (id: string, input: Partial<CaneProcurement>) => { ok: boolean; error?: string };
  setProcurementStatus: (id: string, status: ProcurementStatus, note?: string) => void;
  toggleArchiveProcurement: (id: string, archived: boolean) => void;

  // 02. Products & Batch Register
  addBatch: (input: Omit<BatchRecord, 'id' | 'refCode' | 'productSkuCode' | 'lotCode' | 'yieldPercent' | 'archived' | 'createdAt' | 'updatedAt' | 'createdByRole'>) => { ok: boolean; error?: string; record?: BatchRecord };
  updateBatch: (id: string, input: Partial<BatchRecord>) => { ok: boolean; error?: string };
  setBatchStatus: (id: string, status: BatchStatus) => void;
  toggleArchiveBatch: (id: string, archived: boolean) => void;

  // 03. Review & Grade
  addReview: (input: Omit<QualityReview, 'id' | 'refCode' | 'batchCode' | 'lotCode' | 'totalQtyKg' | 'status' | 'archived' | 'createdAt' | 'updatedAt' | 'createdByRole'>) => { ok: boolean; error?: string; record?: QualityReview };
  updateReviewStatus: (id: string, status: QualityReview['status'], note?: string) => void;

  // 04. Packing & Inventory
  packFromBatch: (input: {
    branchId: string;
    batchId: string;
    packSizeKg: number;
    packCount: number;
    looseQtyKg: number;
    location: string;
    expiryEntered?: string;
    note?: string;
  }) => { ok: boolean; error?: string; record?: StockLotItem };
  adjustStockLot: (input: {
    stockLotId: string;
    movementType: 'Adjustment' | 'Reservation Released' | 'Reserved';
    qtyKg: number;
    note: string;
  }) => { ok: boolean; error?: string };

  // 05. Wholesale Orders
  addOrder: (input: {
    branchId: string;
    buyerId: string;
    stockLotId: string;
    requestedQtyKg: number;
    agreedRatePerKg: number;
    discountPercent: number;
    taxPercent: number;
    dispatchDate: string;
    notes: string;
  }) => { ok: boolean; error?: string; record?: WholesaleOrder };
  dispatchOrder: (orderId: string, dispatchQtyKg: number, note?: string) => { ok: boolean; error?: string };
  recordOrderReturn: (orderId: string, returnedQtyKg: number, reason: string) => { ok: boolean; error?: string };
  cancelOrder: (orderId: string, reason: string) => { ok: boolean; error?: string };

  // 06. Costs & Accounts
  addAccountEntry: (input: {
    branchId: string;
    entryType: AccountEntry['entryType'];
    counterpartyAlias: string;
    batchId?: string;
    procurementId?: string;
    rawMaterialPurchaseAmount: number;
    enteredExpenses: number;
    recordedOutputKg: number;
    taxPercent: number;
    extraCharges: number;
    dueDate: string;
    entryDate: string;
    notes: string;
  }) => { ok: boolean; error?: string; record?: AccountEntry };
  recordPayment: (input: {
    accountEntryId: string;
    amount: number;
    mode: PaymentReceipt['mode'];
    receiptDate: string;
    referenceNote: string;
  }) => { ok: boolean; error?: string };
  voidAccountEntry: (id: string, reason: string) => void;

  // Communications
  addCommLog: (input: Omit<CommMessageLog, 'id' | 'refCode' | 'createdAt' | 'createdByRole'>) => CommMessageLog;
  updateCommStatus: (id: string, status: CommMessageLog['status']) => void;
}

const THEME_KEY = 'leo_jaggeryworks_theme';
const ROLE_KEY = 'leo_jaggeryworks_role';
const BRANCH_KEY = 'leo_jaggeryworks_branch';

function applyThemeClass(theme: 'light' | 'dark') {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }
}

function appendAudit(
  db: AppDatabase,
  actorRole: DemoRole,
  branchId: string,
  module: ModuleKey,
  action: string,
  entityRef: string,
  summary: string
): AuditLogEntry[] {
  const entry: AuditLogEntry = {
    id: uid('aud'),
    timestamp: new Date().toISOString(),
    actorRole,
    branchId,
    module,
    action,
    entityRef,
    summary,
  };
  return [entry, ...db.auditLogs].slice(0, 200);
}

const initialDb = repository.load();
const savedTheme = (typeof localStorage !== 'undefined' && localStorage.getItem(THEME_KEY)) as 'light' | 'dark' | null;
if (savedTheme === 'light' || savedTheme === 'dark') {
  initialDb.settings.theme = savedTheme;
}
applyThemeClass(initialDb.settings.theme);

const savedRole = (typeof localStorage !== 'undefined' && localStorage.getItem(ROLE_KEY)) as DemoRole | null;
const savedBranch = typeof localStorage !== 'undefined' ? localStorage.getItem(BRANCH_KEY) : null;

export const useAppStore = create<AppState>((set, get) => {
  const commit = (nextDb: AppDatabase) => {
    repository.save(nextDb);
    set({ db: nextDb });
  };

  return {
    db: initialDb,
    activeRole: savedRole || 'super_admin',
    activeBranchId: savedBranch || 'all',
    sidebarCollapsed: false,
    globalSearch: '',
    toasts: [],

    setActiveRole: (role) => {
      try {
        localStorage.setItem(ROLE_KEY, role);
      } catch {
        // ignore
      }
      set({ activeRole: role });
      get().pushToast({
        type: 'info',
        title: `Switched demo role`,
        description: `Viewing as ${role.replace('_', ' ')} (demo role only — not secure auth).`,
      });
    },

    setActiveBranchId: (branchId) => {
      try {
        localStorage.setItem(BRANCH_KEY, branchId);
      } catch {
        // ignore
      }
      set({ activeBranchId: branchId });
    },

    setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
    setGlobalSearch: (term) => set({ globalSearch: term }),

    pushToast: (toast) => {
      const id = uid('toast');
      set((s) => ({ toasts: [...s.toasts, { ...toast, id }] }));
      setTimeout(() => {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      }, 4000);
    },

    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

    updateSettings: (partial) => {
      const { db, activeRole, activeBranchId } = get();
      const nextSettings = { ...db.settings, ...partial };
      if (partial.theme) {
        applyThemeClass(partial.theme);
        try {
          localStorage.setItem(THEME_KEY, partial.theme);
        } catch {
          // ignore
        }
      }
      commit({
        ...db,
        settings: nextSettings,
        auditLogs: appendAudit(
          db,
          activeRole,
          activeBranchId === 'all' ? db.branches[0]?.id ?? 'all' : activeBranchId,
          'settings',
          'Update Settings',
          'SETTINGS',
          `Updated application configuration (${Object.keys(partial).join(', ')}).`
        ),
      });
    },

    restoreDatabase: (newDb) => {
      applyThemeClass(newDb.settings.theme);
      commit(newDb);
      get().pushToast({
        type: 'success',
        title: 'Backup restored',
        description: 'All records passed integrity checks and replaced local demo data.',
      });
    },

    resetDemoData: () => {
      const seeded = repository.reset();
      applyThemeClass(seeded.settings.theme);
      try {
        localStorage.setItem(THEME_KEY, seeded.settings.theme);
      } catch {
        // ignore
      }
      set({ db: seeded, activeBranchId: 'all', activeRole: 'super_admin' });
      get().pushToast({
        type: 'success',
        title: 'Demo data reset',
        description: 'Restored initial realistic Tamil Nadu jaggery demo fixtures.',
      });
    },

    addBranch: (b) => {
      const { db, activeRole } = get();
      if (db.branches.some((x) => x.code.toLowerCase() === b.code.trim().toLowerCase())) {
        return { ok: false, error: 'Branch code already exists.' };
      }
      const created: Branch = { ...b, id: uid('br') };
      commit({
        ...db,
        branches: [...db.branches, created],
        auditLogs: appendAudit(db, activeRole, created.id, 'settings', 'Create Branch', created.code, `Added branch ${created.name}.`),
      });
      return { ok: true };
    },

    addSupplier: (s) => {
      const { db, activeRole, activeBranchId } = get();
      if (db.suppliers.some((x) => x.alias.toLowerCase() === s.alias.trim().toLowerCase())) {
        return { ok: false, error: 'Supplier alias already exists.' };
      }
      const created: Supplier = { ...s, id: uid('sup') };
      commit({
        ...db,
        suppliers: [...db.suppliers, created],
        auditLogs: appendAudit(db, activeRole, activeBranchId, 'settings', 'Create Supplier', created.code, `Added supplier ${created.alias}.`),
      });
      return { ok: true };
    },

    addBuyer: (b) => {
      const { db, activeRole, activeBranchId } = get();
      if (db.buyers.some((x) => x.alias.toLowerCase() === b.alias.trim().toLowerCase())) {
        return { ok: false, error: 'Buyer alias already exists.' };
      }
      const created: Buyer = { ...b, id: uid('buy') };
      commit({
        ...db,
        buyers: [...db.buyers, created],
        auditLogs: appendAudit(db, activeRole, activeBranchId, 'settings', 'Create Buyer', created.code, `Added buyer ${created.alias}.`),
      });
      return { ok: true };
    },

    addProductSku: (p) => {
      const { db, activeRole, activeBranchId } = get();
      if (db.productSkus.some((x) => x.code.toLowerCase() === p.code.trim().toLowerCase())) {
        return { ok: false, error: 'SKU code already exists.' };
      }
      const created: ProductSKU = { ...p, id: uid('sku') };
      commit({
        ...db,
        productSkus: [...db.productSkus, created],
        auditLogs: appendAudit(db, activeRole, activeBranchId, 'settings', 'Create SKU', created.code, `Added SKU ${created.name}.`),
      });
      return { ok: true };
    },

    // 01. Cane Procurement
    addProcurement: (input) => {
      const { db, activeRole } = get();
      if (input.grossWeight <= input.tareWeight) {
        return { ok: false, error: 'Gross weight must be greater than tare weight.' };
      }
      if (db.procurements.some((p) => p.lotCode.toLowerCase() === input.lotCode.trim().toLowerCase())) {
        return { ok: false, error: `Lot code "${input.lotCode}" already exists.` };
      }
      const supplier = db.suppliers.find((s) => s.id === input.supplierId);
      if (!supplier) {
        return { ok: false, error: 'Selected supplier was not found.' };
      }
      const netWeight = calcNetWeight(input.grossWeight, input.tareWeight);
      const netWeightKg = toKg(netWeight, input.unit);
      const amount = calcProcurementAmount(netWeight, input.ratePerUnit);
      const seq = 101 + db.procurements.length;
      const refCode = `${db.settings.procurementPrefix}-2026-${seq}`;
      const now = new Date().toISOString();

      const record: CaneProcurement = {
        ...input,
        id: uid('proc'),
        refCode,
        supplierAlias: supplier.alias,
        lotCode: input.lotCode.trim().toUpperCase(),
        netWeight,
        netWeightKg,
        allocatedKg: 0,
        amount,
        archived: false,
        createdAt: now,
        updatedAt: now,
        createdByRole: activeRole,
      };

      // Also automatically record a linked Supplier Due entry
      const dueEntry: AccountEntry = {
        id: uid('acc'),
        refCode: `DUE-2026-${String(db.accounts.length + 1).padStart(3, '0')}`,
        branchId: record.branchId,
        entryType: 'Supplier Due',
        procurementId: record.id,
        counterpartyAlias: record.supplierAlias,
        rawMaterialPurchaseAmount: record.amount,
        enteredExpenses: 0,
        recordedOutputKg: record.netWeightKg,
        unitCostPerKg: record.netWeightKg > 0 ? roundMoney(record.amount / record.netWeightKg) : 0,
        subtotal: record.amount,
        taxLabel: 'N/A',
        taxPercent: 0,
        taxAmount: 0,
        extraCharges: 0,
        totalAmount: record.amount,
        paidAmount: 0,
        outstandingAmount: record.amount,
        dueDate: record.dueDate || record.deliveryDate,
        entryDate: record.deliveryDate,
        status: 'Posted',
        notes: `Auto-linked from cane receipt ${record.refCode} (${record.lotCode}).`,
        archived: false,
        createdAt: now,
        updatedAt: now,
        createdByRole: activeRole,
      };

      commit({
        ...db,
        procurements: [record, ...db.procurements],
        accounts: [dueEntry, ...db.accounts],
        auditLogs: appendAudit(
          db,
          activeRole,
          record.branchId,
          'procurement',
          'Create',
          record.refCode,
          `Weighed cane lot ${record.lotCode} (${record.netWeight} ${record.unit} = ${record.netWeightKg} kg) from ${record.supplierAlias}.`
        ),
      });
      return { ok: true, record };
    },

    updateProcurement: (id, input) => {
      const { db, activeRole } = get();
      const existing = db.procurements.find((p) => p.id === id);
      if (!existing) return { ok: false, error: 'Record not found.' };

      const grossWeight = input.grossWeight ?? existing.grossWeight;
      const tareWeight = input.tareWeight ?? existing.tareWeight;
      const unit = input.unit ?? existing.unit;
      const ratePerUnit = input.ratePerUnit ?? existing.ratePerUnit;
      if (grossWeight <= tareWeight) {
        return { ok: false, error: 'Gross weight must be greater than tare weight.' };
      }
      const netWeight = calcNetWeight(grossWeight, tareWeight);
      const netWeightKg = toKg(netWeight, unit);
      if (netWeightKg < existing.allocatedKg) {
        return { ok: false, error: `Net weight (${netWeightKg} kg) cannot be less than already allocated quantity (${existing.allocatedKg} kg).` };
      }
      const amount = calcProcurementAmount(netWeight, ratePerUnit);
      const supplier = input.supplierId ? db.suppliers.find((s) => s.id === input.supplierId) : undefined;

      const updated: CaneProcurement = {
        ...existing,
        ...input,
        supplierAlias: supplier ? supplier.alias : existing.supplierAlias,
        grossWeight,
        tareWeight,
        netWeight,
        unit,
        netWeightKg,
        ratePerUnit,
        amount,
        updatedAt: new Date().toISOString(),
      };

      commit({
        ...db,
        procurements: db.procurements.map((p) => (p.id === id ? updated : p)),
        auditLogs: appendAudit(db, activeRole, updated.branchId, 'procurement', 'Update', updated.refCode, `Updated cane receipt ${updated.lotCode}.`),
      });
      return { ok: true };
    },

    setProcurementStatus: (id, status, note) => {
      const { db, activeRole } = get();
      const existing = db.procurements.find((p) => p.id === id);
      if (!existing) return;
      commit({
        ...db,
        procurements: db.procurements.map((p) =>
          p.id === id ? { ...p, status, notes: note ? `${p.notes} ${note}`.trim() : p.notes, updatedAt: new Date().toISOString() } : p
        ),
        auditLogs: appendAudit(db, activeRole, existing.branchId, 'procurement', `Status: ${status}`, existing.refCode, `Changed ${existing.lotCode} status to ${status}.`),
      });
    },

    toggleArchiveProcurement: (id, archived) => {
      const { db, activeRole } = get();
      const existing = db.procurements.find((p) => p.id === id);
      if (!existing) return;
      commit({
        ...db,
        procurements: db.procurements.map((p) =>
          p.id === id ? { ...p, archived, updatedAt: new Date().toISOString() } : p
        ),
        auditLogs: appendAudit(db, activeRole, existing.branchId, 'procurement', archived ? 'Archive' : 'Restore', existing.refCode, `${archived ? 'Archived' : 'Restored'} cane receipt ${existing.lotCode}.`),
      });
    },

    // 02. Products & Batch Register
    addBatch: (input) => {
      const { db, activeRole } = get();
      if (db.batches.some((b) => b.batchCode.toLowerCase() === input.batchCode.trim().toLowerCase())) {
        return { ok: false, error: `Batch ID "${input.batchCode}" already exists.` };
      }
      const proc = db.procurements.find((p) => p.id === input.procurementId);
      if (!proc) return { ok: false, error: 'Source cane lot not found.' };
      if (proc.status === 'Held' || proc.archived) {
        return { ok: false, error: 'Cannot allocate from a Held or Archived cane lot.' };
      }
      const remainingKg = roundQty(proc.netWeightKg - proc.allocatedKg);
      if (input.inputLotQtyKg > remainingKg + 0.001) {
        return {
          ok: false,
          error: `Requested input (${input.inputLotQtyKg} kg) exceeds unallocated cane balance (${remainingKg} kg) for ${proc.lotCode}.`,
        };
      }
      if (input.outputQtyKg > input.inputLotQtyKg) {
        return {
          ok: false,
          error: 'Recorded jaggery output cannot exceed input cane lot quantity.',
        };
      }
      const sku = db.productSkus.find((s) => s.id === input.productSkuId);
      if (!sku) return { ok: false, error: 'Product SKU not found.' };

      const now = new Date().toISOString();
      const refCode = `${db.settings.batchPrefix}-2026-${201 + db.batches.length}`;
      const record: BatchRecord = {
        ...input,
        id: uid('bat'),
        refCode,
        batchCode: input.batchCode.trim().toUpperCase(),
        productSkuCode: sku.code,
        lotCode: proc.lotCode,
        yieldPercent: calcYieldPercent(input.inputLotQtyKg, input.outputQtyKg),
        archived: false,
        createdAt: now,
        updatedAt: now,
        createdByRole: activeRole,
      };

      const nextAllocated = roundQty(proc.allocatedKg + input.inputLotQtyKg);
      const nextProcStatus: ProcurementStatus =
        nextAllocated >= proc.netWeightKg ? 'Allocated' : proc.status === 'Weighed' ? 'Verified' : proc.status;

      commit({
        ...db,
        batches: [record, ...db.batches],
        procurements: db.procurements.map((p) =>
          p.id === proc.id ? { ...p, allocatedKg: nextAllocated, status: nextProcStatus, updatedAt: now } : p
        ),
        auditLogs: appendAudit(
          db,
          activeRole,
          record.branchId,
          'batches',
          'Create',
          record.batchCode,
          `Allocated ${record.inputLotQtyKg} kg from ${proc.lotCode} → output ${record.outputQtyKg} kg (${record.yieldPercent}% yield).`
        ),
      });
      return { ok: true, record };
    },

    updateBatch: (id, input) => {
      const { db, activeRole } = get();
      const existing = db.batches.find((b) => b.id === id);
      if (!existing) return { ok: false, error: 'Batch not found.' };
      const outputQtyKg = input.outputQtyKg ?? existing.outputQtyKg;
      const inputLotQtyKg = input.inputLotQtyKg ?? existing.inputLotQtyKg;
      if (outputQtyKg > inputLotQtyKg) {
        return { ok: false, error: 'Output quantity cannot exceed input quantity.' };
      }
      const updated: BatchRecord = {
        ...existing,
        ...input,
        outputQtyKg,
        inputLotQtyKg,
        yieldPercent: calcYieldPercent(inputLotQtyKg, outputQtyKg),
        updatedAt: new Date().toISOString(),
      };
      commit({
        ...db,
        batches: db.batches.map((b) => (b.id === id ? updated : b)),
        auditLogs: appendAudit(db, activeRole, updated.branchId, 'batches', 'Update', updated.batchCode, `Updated batch record ${updated.batchCode}.`),
      });
      return { ok: true };
    },

    setBatchStatus: (id, status) => {
      const { db, activeRole } = get();
      const existing = db.batches.find((b) => b.id === id);
      if (!existing) return;
      commit({
        ...db,
        batches: db.batches.map((b) => (b.id === id ? { ...b, status, updatedAt: new Date().toISOString() } : b)),
        auditLogs: appendAudit(db, activeRole, existing.branchId, 'batches', `Status: ${status}`, existing.batchCode, `Changed batch ${existing.batchCode} to ${status}.`),
      });
    },

    toggleArchiveBatch: (id, archived) => {
      const { db, activeRole } = get();
      const existing = db.batches.find((b) => b.id === id);
      if (!existing) return;
      commit({
        ...db,
        batches: db.batches.map((b) => (b.id === id ? { ...b, archived, updatedAt: new Date().toISOString() } : b)),
        auditLogs: appendAudit(db, activeRole, existing.branchId, 'batches', archived ? 'Archive' : 'Restore', existing.batchCode, `${archived ? 'Archived' : 'Restored'} batch ${existing.batchCode}.`),
      });
    },

    // 03. Review & Grade
    addReview: (input) => {
      const { db, activeRole } = get();
      const batch = db.batches.find((b) => b.id === input.batchId);
      if (!batch) return { ok: false, error: 'Selected batch not found.' };
      const sumQty = roundQty(input.acceptedQtyKg + input.heldQtyKg + input.rejectedQtyKg);
      if (sumQty <= 0) return { ok: false, error: 'Total reviewed quantity must be greater than 0.' };
      if (sumQty > batch.outputQtyKg + 0.001) {
        return {
          ok: false,
          error: `Total (${sumQty} kg) exceeds batch output (${batch.outputQtyKg} kg).`,
        };
      }
      const status: QualityReview['status'] =
        input.acceptedQtyKg === 0 && input.rejectedQtyKg > 0 && input.heldQtyKg === 0
          ? 'Rejected'
          : input.acceptedQtyKg === 0 && input.heldQtyKg > 0
            ? 'Held'
            : input.heldQtyKg > 0
              ? 'Partially Held'
              : 'Accepted';

      const now = new Date().toISOString();
      const refCode = `RVW-2026-${301 + db.reviews.length}`;
      const record: QualityReview = {
        ...input,
        id: uid('rev'),
        refCode,
        batchCode: batch.batchCode,
        lotCode: batch.lotCode,
        totalQtyKg: sumQty,
        status,
        archived: false,
        createdAt: now,
        updatedAt: now,
        createdByRole: activeRole,
      };

      const nextBatchStatus: BatchStatus = status === 'Held' ? 'Pending Review' : 'Reviewed';

      commit({
        ...db,
        reviews: [record, ...db.reviews],
        batches: db.batches.map((b) =>
          b.id === batch.id
            ? { ...b, grade: record.grade, status: nextBatchStatus, updatedAt: now }
            : b
        ),
        auditLogs: appendAudit(
          db,
          activeRole,
          record.branchId,
          'review',
          `Review: ${status}`,
          record.refCode,
          `Manual review on ${batch.batchCode}: Accepted ${record.acceptedQtyKg} kg, Held ${record.heldQtyKg} kg, Rejected ${record.rejectedQtyKg} kg.`
        ),
      });
      return { ok: true, record };
    },

    updateReviewStatus: (id, status, note) => {
      const { db, activeRole } = get();
      const existing = db.reviews.find((r) => r.id === id);
      if (!existing) return;
      const now = new Date().toISOString();
      let acceptedQtyKg = existing.acceptedQtyKg;
      let heldQtyKg = existing.heldQtyKg;
      if (status === 'Accepted' && heldQtyKg > 0) {
        acceptedQtyKg = roundQty(acceptedQtyKg + heldQtyKg);
        heldQtyKg = 0;
      }
      commit({
        ...db,
        reviews: db.reviews.map((r) =>
          r.id === id
            ? {
                ...r,
                status,
                acceptedQtyKg,
                heldQtyKg,
                enteredObservation: note ? `${r.enteredObservation} | ${note}` : r.enteredObservation,
                updatedAt: now,
              }
            : r
        ),
        batches: db.batches.map((b) =>
          b.id === existing.batchId
            ? { ...b, status: status === 'Accepted' || status === 'Partially Held' ? 'Reviewed' : 'Pending Review', updatedAt: now }
            : b
        ),
        auditLogs: appendAudit(db, activeRole, existing.branchId, 'review', `Status: ${status}`, existing.refCode, `Updated review ${existing.refCode} to ${status}.`),
      });
    },

    // 04. Packing & Inventory
    packFromBatch: (input) => {
      const { db, activeRole } = get();
      const batch = db.batches.find((b) => b.id === input.batchId);
      if (!batch) return { ok: false, error: 'Selected batch not found.' };
      const reviews = db.reviews.filter((r) => r.batchId === batch.id && !r.archived);
      const totalAccepted = reviews.reduce((s, r) => s + r.acceptedQtyKg, 0);
      if (totalAccepted <= 0) {
        return { ok: false, error: 'This batch has no manually accepted quantity yet. Complete Review & Grade first.' };
      }
      const alreadyPacked = db.stockLots
        .filter((s) => s.batchId === batch.id && !s.archived)
        .reduce((s, l) => s + l.totalQtyKg, 0);
      const packTotalKg = calcTotalPackedKg(input.packCount, input.packSizeKg, input.looseQtyKg);
      if (packTotalKg <= 0) {
        return { ok: false, error: 'Packed quantity must be greater than 0.' };
      }
      if (alreadyPacked + packTotalKg > totalAccepted + 0.001) {
        return {
          ok: false,
          error: `Packed qty (${packTotalKg} kg) exceeds unpacked accepted balance (${roundQty(totalAccepted - alreadyPacked)} kg).`,
        };
      }

      const now = new Date().toISOString();
      const latestReview = reviews[0];
      const stockLot: StockLotItem = {
        id: uid('stk'),
        refCode: `STK-2026-${401 + db.stockLots.length}`,
        branchId: input.branchId || batch.branchId,
        batchId: batch.id,
        batchCode: batch.batchCode,
        lotCode: batch.lotCode,
        productSkuId: batch.productSkuId,
        productSkuCode: batch.productSkuCode,
        grade: latestReview?.grade || batch.grade,
        packSizeKg: input.packSizeKg,
        packCount: input.packCount,
        looseQtyKg: input.looseQtyKg,
        totalQtyKg: packTotalKg,
        reservedQtyKg: 0,
        dispatchedQtyKg: 0,
        availableQtyKg: packTotalKg,
        location: input.location.trim(),
        expiryEntered: input.expiryEntered,
        lastMovementType: 'Packed In',
        archived: false,
        createdAt: now,
        updatedAt: now,
      };

      const movement: StockMovement = {
        id: uid('mov'),
        refCode: `MOV-${101 + db.stockMovements.length}`,
        branchId: stockLot.branchId,
        stockLotId: stockLot.id,
        lotCode: stockLot.lotCode,
        movementType: 'Packed In',
        qtyKg: packTotalKg,
        packSizeKg: input.packSizeKg,
        packDelta: input.packCount,
        looseDeltaKg: input.looseQtyKg,
        location: stockLot.location,
        note: input.note || `Packed from reviewed batch ${batch.batchCode}`,
        movementDate: todayIsoDate(),
        createdAt: now,
        createdByRole: activeRole,
      };

      commit({
        ...db,
        stockLots: [stockLot, ...db.stockLots],
        stockMovements: [movement, ...db.stockMovements],
        auditLogs: appendAudit(
          db,
          activeRole,
          stockLot.branchId,
          'packing',
          'Pack In',
          stockLot.refCode,
          `Packed ${input.packCount} × ${input.packSizeKg} kg + ${input.looseQtyKg} kg loose (${packTotalKg} kg) from ${batch.batchCode}.`
        ),
      });
      return { ok: true, record: stockLot };
    },

    adjustStockLot: ({ stockLotId, movementType, qtyKg, note }) => {
      const { db, activeRole } = get();
      const lot = db.stockLots.find((s) => s.id === stockLotId);
      if (!lot) return { ok: false, error: 'Stock lot not found.' };
      if (qtyKg === 0) return { ok: false, error: 'Adjustment quantity must be non-zero.' };

      let availableQtyKg = lot.availableQtyKg;
      let reservedQtyKg = lot.reservedQtyKg;
      let totalQtyKg = lot.totalQtyKg;

      if (movementType === 'Reserved') {
        if (qtyKg < 0 || qtyKg > availableQtyKg) {
          return { ok: false, error: `Cannot reserve ${qtyKg} kg; only ${availableQtyKg} kg available.` };
        }
        availableQtyKg = roundQty(availableQtyKg - qtyKg);
        reservedQtyKg = roundQty(reservedQtyKg + qtyKg);
      } else if (movementType === 'Reservation Released') {
        if (qtyKg < 0 || qtyKg > reservedQtyKg) {
          return { ok: false, error: `Cannot release ${qtyKg} kg; only ${reservedQtyKg} kg reserved.` };
        }
        reservedQtyKg = roundQty(reservedQtyKg - qtyKg);
        availableQtyKg = roundQty(availableQtyKg + qtyKg);
      } else {
        if (availableQtyKg + qtyKg < 0) {
          return { ok: false, error: `Adjustment would result in negative stock (${roundQty(availableQtyKg + qtyKg)} kg).` };
        }
        availableQtyKg = roundQty(availableQtyKg + qtyKg);
        totalQtyKg = roundQty(totalQtyKg + qtyKg);
      }

      const { packCount, looseQtyKg } = calcPackBreakdown(availableQtyKg + reservedQtyKg, lot.packSizeKg);
      const now = new Date().toISOString();

      const movement: StockMovement = {
        id: uid('mov'),
        refCode: `MOV-${101 + db.stockMovements.length}`,
        branchId: lot.branchId,
        stockLotId: lot.id,
        lotCode: lot.lotCode,
        movementType,
        qtyKg,
        packSizeKg: lot.packSizeKg,
        packDelta: 0,
        looseDeltaKg: 0,
        location: lot.location,
        note,
        movementDate: todayIsoDate(),
        createdAt: now,
        createdByRole: activeRole,
      };

      commit({
        ...db,
        stockLots: db.stockLots.map((s) =>
          s.id === lot.id
            ? { ...s, availableQtyKg, reservedQtyKg, totalQtyKg, packCount, looseQtyKg, lastMovementType: movementType, updatedAt: now }
            : s
        ),
        stockMovements: [movement, ...db.stockMovements],
        auditLogs: appendAudit(db, activeRole, lot.branchId, 'packing', movementType, lot.refCode, `${movementType}: ${qtyKg} kg (${note}).`),
      });
      return { ok: true };
    },

    // 05. Wholesale Orders
    addOrder: (input) => {
      const { db, activeRole } = get();
      const buyer = db.buyers.find((b) => b.id === input.buyerId);
      if (!buyer) return { ok: false, error: 'Selected buyer not found.' };
      const stock = db.stockLots.find((s) => s.id === input.stockLotId);
      if (!stock) return { ok: false, error: 'Selected stock lot not found.' };
      if (input.requestedQtyKg > stock.availableQtyKg + 0.001) {
        return {
          ok: false,
          error: `Requested ${input.requestedQtyKg} kg exceeds available stock (${stock.availableQtyKg} kg) in ${stock.refCode}.`,
        };
      }
      const totals = calcOrderTotals(input.requestedQtyKg, input.agreedRatePerKg, input.discountPercent, input.taxPercent);
      const now = new Date().toISOString();
      const refCode = `${db.settings.orderPrefix}-2026-${501 + db.orders.length}`;

      const order: WholesaleOrder = {
        id: uid('ord'),
        refCode,
        branchId: input.branchId || stock.branchId,
        buyerId: buyer.id,
        buyerAlias: buyer.alias,
        stockLotId: stock.id,
        lotCode: stock.lotCode,
        productSkuCode: stock.productSkuCode,
        grade: stock.grade,
        requestedQtyKg: input.requestedQtyKg,
        allocatedQtyKg: input.requestedQtyKg,
        dispatchedQtyKg: 0,
        returnedQtyKg: 0,
        agreedRatePerKg: input.agreedRatePerKg,
        discountPercent: input.discountPercent,
        taxPercent: input.taxPercent,
        ...totals,
        dispatchDate: input.dispatchDate,
        returns: [],
        notes: input.notes,
        status: 'Confirmed',
        archived: false,
        createdAt: now,
        updatedAt: now,
        createdByRole: activeRole,
      };

      const movement: StockMovement = {
        id: uid('mov'),
        refCode: `MOV-${101 + db.stockMovements.length}`,
        branchId: stock.branchId,
        stockLotId: stock.id,
        lotCode: stock.lotCode,
        movementType: 'Reserved',
        qtyKg: input.requestedQtyKg,
        packSizeKg: stock.packSizeKg,
        packDelta: 0,
        looseDeltaKg: 0,
        location: stock.location,
        relatedOrderRef: order.refCode,
        note: `Reserved for wholesale order ${order.refCode} (${buyer.alias})`,
        movementDate: todayIsoDate(),
        createdAt: now,
        createdByRole: activeRole,
      };

      commit({
        ...db,
        orders: [order, ...db.orders],
        stockLots: db.stockLots.map((s) =>
          s.id === stock.id
            ? {
                ...s,
                availableQtyKg: roundQty(s.availableQtyKg - input.requestedQtyKg),
                reservedQtyKg: roundQty(s.reservedQtyKg + input.requestedQtyKg),
                lastMovementType: 'Reserved',
                updatedAt: now,
              }
            : s
        ),
        stockMovements: [movement, ...db.stockMovements],
        auditLogs: appendAudit(db, activeRole, order.branchId, 'orders', 'Create Order', order.refCode, `Confirmed ${order.refCode} (${order.requestedQtyKg} kg) for ${buyer.alias}; stock reserved.`),
      });
      return { ok: true, record: order };
    },

    dispatchOrder: (orderId, dispatchQtyKg, note) => {
      const { db, activeRole } = get();
      const order = db.orders.find((o) => o.id === orderId);
      if (!order) return { ok: false, error: 'Order not found.' };
      if (order.status === 'Cancelled') return { ok: false, error: 'Cannot dispatch a cancelled order.' };
      const remainingToDispatch = roundQty(order.allocatedQtyKg - order.dispatchedQtyKg);
      if (dispatchQtyKg <= 0 || dispatchQtyKg > remainingToDispatch + 0.001) {
        return { ok: false, error: `Enter a dispatch quantity between 1 and ${remainingToDispatch} kg.` };
      }
      const stock = db.stockLots.find((s) => s.id === order.stockLotId);
      if (!stock) return { ok: false, error: 'Linked stock lot not found.' };
      if (stock.reservedQtyKg + 0.001 < dispatchQtyKg) {
        return { ok: false, error: 'Reserved stock balance is insufficient for this dispatch.' };
      }

      const now = new Date().toISOString();
      const nextDispatched = roundQty(order.dispatchedQtyKg + dispatchQtyKg);
      const nextStatus: OrderStatus = nextDispatched >= order.requestedQtyKg - 0.001 ? 'Dispatched' : 'Partially Fulfilled';

      let nextAccounts = db.accounts;
      let invoiceId = order.invoiceId;
      let invoiceRef = order.invoiceRef;

      if (!invoiceId) {
        const invNum = String(db.accounts.filter((a) => a.entryType === 'Sales Invoice').length + 1).padStart(3, '0');
        invoiceRef = `${db.settings.invoicePrefix}-2026-${invNum}`;
        invoiceId = uid('acc');
        const buyer = db.buyers.find((b) => b.id === order.buyerId);
        const dueDate = todayIsoDate();
        const invEntry: AccountEntry = {
          id: invoiceId,
          refCode: invoiceRef,
          branchId: order.branchId,
          entryType: 'Sales Invoice',
          orderId: order.id,
          counterpartyAlias: order.buyerAlias,
          rawMaterialPurchaseAmount: 0,
          enteredExpenses: 0,
          recordedOutputKg: order.requestedQtyKg,
          unitCostPerKg: 0,
          invoiceRef,
          subtotal: roundMoney(order.subtotal - order.discountAmount),
          taxLabel: db.settings.defaultTaxLabel,
          taxPercent: order.taxPercent,
          taxAmount: order.taxAmount,
          extraCharges: 0,
          totalAmount: order.totalAmount,
          paidAmount: 0,
          outstandingAmount: order.totalAmount,
          dueDate,
          entryDate: todayIsoDate(),
          status: 'Posted',
          notes: `Auto-generated from dispatch of ${order.refCode} (credit ${buyer?.creditDays ?? 0}d demo).`,
          archived: false,
          createdAt: now,
          updatedAt: now,
          createdByRole: activeRole,
        };
        nextAccounts = [invEntry, ...db.accounts];
      }

      const movement: StockMovement = {
        id: uid('mov'),
        refCode: `MOV-${101 + db.stockMovements.length}`,
        branchId: stock.branchId,
        stockLotId: stock.id,
        lotCode: stock.lotCode,
        movementType: 'Dispatched',
        qtyKg: dispatchQtyKg,
        packSizeKg: stock.packSizeKg,
        packDelta: -Math.floor(dispatchQtyKg / stock.packSizeKg),
        looseDeltaKg: 0,
        location: stock.location,
        relatedOrderRef: order.refCode,
        note: note || `Dispatched ${dispatchQtyKg} kg for ${order.refCode}`,
        movementDate: todayIsoDate(),
        createdAt: now,
        createdByRole: activeRole,
      };

      commit({
        ...db,
        orders: db.orders.map((o) =>
          o.id === order.id
            ? { ...o, dispatchedQtyKg: nextDispatched, status: nextStatus, invoiceId, invoiceRef, updatedAt: now }
            : o
        ),
        stockLots: db.stockLots.map((s) =>
          s.id === stock.id
            ? {
                ...s,
                reservedQtyKg: roundQty(Math.max(0, s.reservedQtyKg - dispatchQtyKg)),
                dispatchedQtyKg: roundQty(s.dispatchedQtyKg + dispatchQtyKg),
                lastMovementType: 'Dispatched',
                updatedAt: now,
              }
            : s
        ),
        stockMovements: [movement, ...db.stockMovements],
        accounts: nextAccounts,
        auditLogs: appendAudit(db, activeRole, order.branchId, 'orders', 'Dispatch', order.refCode, `Dispatched ${dispatchQtyKg} kg (${nextStatus}); linked invoice ${invoiceRef}.`),
      });
      return { ok: true };
    },

    recordOrderReturn: (orderId, returnedQtyKg, reason) => {
      const { db, activeRole } = get();
      const order = db.orders.find((o) => o.id === orderId);
      if (!order) return { ok: false, error: 'Order not found.' };
      const maxReturn = roundQty(order.dispatchedQtyKg - order.returnedQtyKg);
      if (returnedQtyKg <= 0 || returnedQtyKg > maxReturn + 0.001) {
        return { ok: false, error: `Return qty must be between 1 and ${maxReturn} kg.` };
      }
      const stock = db.stockLots.find((s) => s.id === order.stockLotId);
      if (!stock) return { ok: false, error: 'Linked stock lot not found.' };
      const totals = calcOrderTotals(returnedQtyKg, order.agreedRatePerKg, order.discountPercent, order.taxPercent);
      const now = new Date().toISOString();
      const returnRec = {
        id: uid('ret'),
        refCode: `RET-2026-${String(order.returns.length + 1).padStart(2, '0')}`,
        returnDate: todayIsoDate(),
        returnedQtyKg,
        reason: reason.trim() || 'Commercial return',
        creditAmount: totals.totalAmount,
      };

      const movement: StockMovement = {
        id: uid('mov'),
        refCode: `MOV-${101 + db.stockMovements.length}`,
        branchId: stock.branchId,
        stockLotId: stock.id,
        lotCode: stock.lotCode,
        movementType: 'Return In',
        qtyKg: returnedQtyKg,
        packSizeKg: stock.packSizeKg,
        packDelta: Math.floor(returnedQtyKg / stock.packSizeKg),
        looseDeltaKg: 0,
        location: stock.location,
        relatedOrderRef: order.refCode,
        note: `Return ${returnRec.refCode}: ${returnRec.reason}`,
        movementDate: todayIsoDate(),
        createdAt: now,
        createdByRole: activeRole,
      };

      const nextAccounts = db.accounts.map((a) => {
        if (a.id !== order.invoiceId) return a;
        const newTotal = roundMoney(Math.max(0, a.totalAmount - returnRec.creditAmount));
        const newOut = roundMoney(Math.max(0, newTotal - a.paidAmount));
        return {
          ...a,
          totalAmount: newTotal,
          outstandingAmount: newOut,
          status: newOut <= 0.01 ? ('Paid' as const) : a.paidAmount > 0 ? ('Partially Paid' as const) : a.status,
          notes: `${a.notes} | Credit ₹${returnRec.creditAmount.toFixed(2)} for ${returnRec.refCode}`.trim(),
          updatedAt: now,
        };
      });

      commit({
        ...db,
        orders: db.orders.map((o) =>
          o.id === order.id
            ? { ...o, returnedQtyKg: roundQty(o.returnedQtyKg + returnedQtyKg), returns: [...o.returns, returnRec], status: 'Returned', updatedAt: now }
            : o
        ),
        stockLots: db.stockLots.map((s) =>
          s.id === stock.id
            ? {
                ...s,
                availableQtyKg: roundQty(s.availableQtyKg + returnedQtyKg),
                dispatchedQtyKg: roundQty(Math.max(0, s.dispatchedQtyKg - returnedQtyKg)),
                lastMovementType: 'Return In',
                updatedAt: now,
              }
            : s
        ),
        stockMovements: [movement, ...db.stockMovements],
        accounts: nextAccounts,
        auditLogs: appendAudit(db, activeRole, order.branchId, 'orders', 'Return', order.refCode, `Commercial return ${returnRec.refCode}: ${returnedQtyKg} kg (${reason}).`),
      });
      return { ok: true };
    },

    cancelOrder: (orderId, reason) => {
      const { db, activeRole } = get();
      const order = db.orders.find((o) => o.id === orderId);
      if (!order) return { ok: false, error: 'Order not found.' };
      if (order.dispatchedQtyKg > 0) {
        return { ok: false, error: 'Cannot cancel an order with dispatched quantity. Use Commercial Return instead.' };
      }
      const stock = db.stockLots.find((s) => s.id === order.stockLotId);
      const now = new Date().toISOString();
      commit({
        ...db,
        orders: db.orders.map((o) =>
          o.id === order.id ? { ...o, status: 'Cancelled', notes: `${o.notes} | Cancelled: ${reason}`.trim(), updatedAt: now } : o
        ),
        stockLots: stock
          ? db.stockLots.map((s) =>
              s.id === stock.id
                ? {
                    ...s,
                    reservedQtyKg: roundQty(Math.max(0, s.reservedQtyKg - order.allocatedQtyKg)),
                    availableQtyKg: roundQty(s.availableQtyKg + order.allocatedQtyKg),
                    lastMovementType: 'Reservation Released',
                    updatedAt: now,
                  }
                : s
            )
          : db.stockLots,
        auditLogs: appendAudit(db, activeRole, order.branchId, 'orders', 'Cancel', order.refCode, `Cancelled order ${order.refCode}: ${reason}.`),
      });
      return { ok: true };
    },

    // 06. Costs & Accounts
    addAccountEntry: (input) => {
      const { db, activeRole } = get();
      const batch = input.batchId ? db.batches.find((b) => b.id === input.batchId) : undefined;
      const subtotal = roundMoney(input.rawMaterialPurchaseAmount + input.enteredExpenses);
      const taxAmount = roundMoney(subtotal * (input.taxPercent / 100));
      const totalAmount = roundMoney(subtotal + taxAmount + input.extraCharges);
      const prefix =
        input.entryType === 'Batch Costing'
          ? 'CST'
          : input.entryType === 'Supplier Due'
            ? 'DUE'
            : input.entryType === 'Expense'
              ? 'EXP'
              : db.settings.invoicePrefix;
      const refCode = `${prefix}-2026-${String(db.accounts.length + 1).padStart(3, '0')}`;
      const now = new Date().toISOString();
      const entry: AccountEntry = {
        id: uid('acc'),
        refCode,
        branchId: input.branchId,
        entryType: input.entryType,
        batchId: batch?.id,
        batchCode: batch?.batchCode,
        procurementId: input.procurementId,
        counterpartyAlias: input.counterpartyAlias,
        rawMaterialPurchaseAmount: input.rawMaterialPurchaseAmount,
        enteredExpenses: input.enteredExpenses,
        recordedOutputKg: input.recordedOutputKg,
        unitCostPerKg: calcBatchUnitCost(input.rawMaterialPurchaseAmount, input.enteredExpenses, input.recordedOutputKg),
        invoiceRef: input.entryType === 'Sales Invoice' ? refCode : undefined,
        subtotal,
        taxLabel: input.taxPercent > 0 ? db.settings.defaultTaxLabel : 'N/A',
        taxPercent: input.taxPercent,
        taxAmount,
        extraCharges: input.extraCharges,
        totalAmount,
        paidAmount: 0,
        outstandingAmount: totalAmount,
        dueDate: input.dueDate,
        entryDate: input.entryDate,
        status: 'Posted',
        notes: input.notes,
        archived: false,
        createdAt: now,
        updatedAt: now,
        createdByRole: activeRole,
      };
      commit({
        ...db,
        accounts: [entry, ...db.accounts],
        auditLogs: appendAudit(db, activeRole, entry.branchId, 'accounts', 'Create', entry.refCode, `Posted ${entry.entryType} ${entry.refCode} (₹${totalAmount.toFixed(2)}).`),
      });
      return { ok: true, record: entry };
    },

    recordPayment: ({ accountEntryId, amount, mode, receiptDate, referenceNote }) => {
      const { db, activeRole } = get();
      const entry = db.accounts.find((a) => a.id === accountEntryId);
      if (!entry) return { ok: false, error: 'Account entry not found.' };
      if (entry.status === 'Voided') return { ok: false, error: 'Cannot record payment on a voided entry.' };
      if (amount <= 0 || amount > entry.outstandingAmount + 0.01) {
        return { ok: false, error: `Amount must be between ₹0.01 and ₹${entry.outstandingAmount.toFixed(2)}.` };
      }
      const now = new Date().toISOString();
      const paidAmount = roundMoney(entry.paidAmount + amount);
      const outstandingAmount = roundMoney(Math.max(0, entry.totalAmount - paidAmount));
      const status = outstandingAmount <= 0.01 ? 'Paid' : 'Partially Paid';

      const direction = entry.entryType === 'Supplier Due' || entry.entryType === 'Expense' ? 'Outward (Supplier)' : 'Inward (Buyer)';
      const receipt: PaymentReceipt = {
        id: uid('pay'),
        refCode: `${direction.startsWith('Inward') ? 'RCPT' : 'PAY'}-${String(db.payments.length + 1).padStart(3, '0')}`,
        branchId: entry.branchId,
        accountEntryId: entry.id,
        invoiceRef: entry.refCode,
        counterpartyAlias: entry.counterpartyAlias,
        direction,
        amount: roundMoney(amount),
        mode,
        receiptDate,
        referenceNote: referenceNote || `Settlement for ${entry.refCode}`,
        createdAt: now,
        createdByRole: activeRole,
      };

      // If linked to procurement and now paid, mark procurement Settled
      const nextProcs =
        entry.procurementId && status === 'Paid'
          ? db.procurements.map((p) => (p.id === entry.procurementId ? { ...p, status: 'Settled' as const, updatedAt: now } : p))
          : db.procurements;

      commit({
        ...db,
        accounts: db.accounts.map((a) =>
          a.id === entry.id ? { ...a, paidAmount, outstandingAmount, status, updatedAt: now } : a
        ),
        procurements: nextProcs,
        payments: [receipt, ...db.payments],
        auditLogs: appendAudit(db, activeRole, entry.branchId, 'accounts', 'Payment', receipt.refCode, `Recorded ${direction} ${mode} ₹${amount.toFixed(2)} against ${entry.refCode}.`),
      });
      return { ok: true };
    },

    voidAccountEntry: (id, reason) => {
      const { db, activeRole } = get();
      const entry = db.accounts.find((a) => a.id === id);
      if (!entry) return;
      commit({
        ...db,
        accounts: db.accounts.map((a) =>
          a.id === id ? { ...a, status: 'Voided', outstandingAmount: 0, notes: `${a.notes} | Voided: ${reason}`.trim(), updatedAt: new Date().toISOString() } : a
        ),
        auditLogs: appendAudit(db, activeRole, entry.branchId, 'accounts', 'Void', entry.refCode, `Voided ${entry.refCode}: ${reason}.`),
      });
    },

    addCommLog: (input) => {
      const { db, activeRole } = get();
      const created: CommMessageLog = {
        ...input,
        id: uid('com'),
        refCode: `COM-${101 + db.commLogs.length}`,
        createdAt: new Date().toISOString(),
        createdByRole: activeRole,
      };
      commit({
        ...db,
        commLogs: [created, ...db.commLogs],
        auditLogs: appendAudit(db, activeRole, created.branchId, 'communications', created.status, created.refCode, `Logged ${created.channel} to ${created.recipientAlias}.`),
      });
      return created;
    },

    updateCommStatus: (id, status) => {
      const { db, activeRole } = get();
      const existing = db.commLogs.find((c) => c.id === id);
      if (!existing) return;
      commit({
        ...db,
        commLogs: db.commLogs.map((c) => (c.id === id ? { ...c, status } : c)),
        auditLogs: appendAudit(db, activeRole, existing.branchId, 'communications', `Status: ${status}`, existing.refCode, `Updated message draft ${existing.refCode} to ${status}.`),
      });
    },
  };
});
