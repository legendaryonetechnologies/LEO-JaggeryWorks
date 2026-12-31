import { describe, expect, it } from 'vitest';
import {
  calcBatchUnitCost,
  calcNetWeight,
  calcOrderTotals,
  calcPackBreakdown,
  calcProcurementAmount,
  calcTotalPackedKg,
  calcYieldPercent,
  toKg,
} from '../calculations';
import { validateBackupJson } from '../../data/backup';
import { createSeedDatabase } from '../../data/seed';
import { runLocalAssistantQuery } from '../../utils/assistant';

describe('LEO JaggeryWorks domain calculations', () => {
  it('computes net cane weight and purchase amount accurately', () => {
    expect(calcNetWeight(10.4, 1.9)).toBe(8.5);
    expect(calcNetWeight(2, 5)).toBe(0);
    expect(toKg(8.5, 'tonne')).toBe(8500);
    expect(toKg(60, 'quintal')).toBe(6000);
    expect(calcProcurementAmount(8.5, 3350)).toBe(28475);
  });

  it('computes recorded batch yield percentage', () => {
    expect(calcYieldPercent(8500, 935)).toBe(11);
    expect(calcYieldPercent(0, 100)).toBe(0);
  });

  it('reconciles pack breakdown and total packed weight', () => {
    expect(calcPackBreakdown(630, 25)).toEqual({ packCount: 25, looseQtyKg: 5 });
    expect(calcTotalPackedKg(25, 25, 5)).toBe(630);
  });

  it('computes order totals with discount and tax snapshots', () => {
    const totals = calcOrderTotals(600, 68, 2, 5);
    expect(totals.subtotal).toBe(40800);
    expect(totals.discountAmount).toBe(816);
    expect(totals.taxAmount).toBe(1999.2);
    expect(totals.totalAmount).toBe(41983.2);
  });

  it('computes batch unit cost per kg', () => {
    expect(calcBatchUnitCost(28475, 9650, 935)).toBe(40.78);
    expect(calcBatchUnitCost(28475, 9650, 0)).toBe(0);
  });
});

describe('Backup validation & integrity checks', () => {
  it('validates the seeded database backup JSON', () => {
    const seed = createSeedDatabase();
    const res = validateBackupJson(JSON.stringify(seed));
    expect(res.valid).toBe(true);
    expect(res.errors).toHaveLength(0);
    expect(res.summary?.procurements).toBe(seed.procurements.length);
  });

  it('rejects broken JSON or invalid schema', () => {
    expect(validateBackupJson('not json').valid).toBe(false);
    expect(validateBackupJson(JSON.stringify({ schemaVersion: 99 })).valid).toBe(false);
  });
});

describe('Simulated local assistant queries', () => {
  it('answers overdue balance questions from real seed data', () => {
    const db = createSeedDatabase();
    const ans = runLocalAssistantQuery('Show overdue supplier dues', db, 'all');
    expect(ans.abstained).toBeFalsy();
    expect(ans.records.length).toBeGreaterThan(0);
  });

  it('abstains cleanly on unsupported questions', () => {
    const db = createSeedDatabase();
    const ans = runLocalAssistantQuery('Give me sugarcane pesticide schedule', db, 'all');
    expect(ans.abstained).toBe(true);
    expect(ans.records).toHaveLength(0);
  });
});
