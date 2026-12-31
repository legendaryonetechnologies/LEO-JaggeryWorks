import { AppDatabase } from '../domain/types';
import { SCHEMA_VERSION } from './seed';

export interface BackupValidationResult {
  valid: boolean;
  errors: string[];
  data?: AppDatabase;
  summary?: {
    branches: number;
    procurements: number;
    batches: number;
    reviews: number;
    stockLots: number;
    orders: number;
    accounts: number;
  };
}

export function validateBackupJson(rawJson: string): BackupValidationResult {
  const errors: string[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { valid: false, errors: ['File is not valid JSON.'] };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { valid: false, errors: ['Backup root must be a JSON object.'] };
  }

  const db = parsed as Partial<AppDatabase>;

  if (db.schemaVersion !== SCHEMA_VERSION) {
    errors.push(`Unsupported schema version: ${String(db.schemaVersion)} (expected ${SCHEMA_VERSION}).`);
  }

  const requiredArrays: (keyof AppDatabase)[] = [
    'branches',
    'suppliers',
    'buyers',
    'productSkus',
    'procurements',
    'batches',
    'reviews',
    'stockLots',
    'stockMovements',
    'orders',
    'accounts',
    'payments',
    'commTemplates',
    'commLogs',
    'auditLogs',
  ];

  for (const key of requiredArrays) {
    if (!Array.isArray(db[key])) {
      errors.push(`Missing or invalid collection: "${key}".`);
    }
  }

  if (!db.settings || typeof db.settings !== 'object') {
    errors.push('Missing settings object.');
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const typed = db as AppDatabase;
  const branchIds = new Set(typed.branches.map((b) => b.id));
  const procIds = new Set(typed.procurements.map((p) => p.id));
  const batchIds = new Set(typed.batches.map((b) => b.id));
  const stockIds = new Set(typed.stockLots.map((s) => s.id));

  for (const p of typed.procurements) {
    if (!branchIds.has(p.branchId)) {
      errors.push(`Procurement ${p.refCode} references missing branchId "${p.branchId}".`);
    }
  }
  for (const b of typed.batches) {
    if (!procIds.has(b.procurementId)) {
      errors.push(`Batch ${b.batchCode} references missing procurementId "${b.procurementId}".`);
    }
  }
  for (const r of typed.reviews) {
    if (!batchIds.has(r.batchId)) {
      errors.push(`Review ${r.refCode} references missing batchId "${r.batchId}".`);
    }
  }
  for (const o of typed.orders) {
    if (!stockIds.has(o.stockLotId)) {
      errors.push(`Order ${o.refCode} references missing stockLotId "${o.stockLotId}".`);
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: [],
    data: typed,
    summary: {
      branches: typed.branches.length,
      procurements: typed.procurements.length,
      batches: typed.batches.length,
      reviews: typed.reviews.length,
      stockLots: typed.stockLots.length,
      orders: typed.orders.length,
      accounts: typed.accounts.length,
    },
  };
}
