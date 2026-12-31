import { WeightUnit } from './types';

export const WEIGHT_TO_KG_FACTOR: Record<WeightUnit, number> = {
  kg: 1,
  quintal: 100,
  tonne: 1000,
};

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function roundQty(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

export function toKg(value: number, unit: WeightUnit): number {
  return roundQty(value * WEIGHT_TO_KG_FACTOR[unit]);
}

export function fromKg(kg: number, unit: WeightUnit): number {
  return roundQty(kg / WEIGHT_TO_KG_FACTOR[unit]);
}

export function calcNetWeight(gross: number, tare: number): number {
  return roundQty(Math.max(0, gross - tare));
}

export function calcProcurementAmount(netWeight: number, ratePerUnit: number): number {
  return roundMoney(Math.max(0, netWeight) * Math.max(0, ratePerUnit));
}

export function calcYieldPercent(inputKg: number, outputKg: number): number {
  if (inputKg <= 0) return 0;
  return roundMoney((outputKg / inputKg) * 100);
}

export function calcPackBreakdown(totalQtyKg: number, packSizeKg: number): { packCount: number; looseQtyKg: number } {
  if (packSizeKg <= 0 || totalQtyKg <= 0) {
    return { packCount: 0, looseQtyKg: Math.max(0, roundQty(totalQtyKg)) };
  }
  const packCount = Math.floor(totalQtyKg / packSizeKg);
  const looseQtyKg = roundQty(totalQtyKg - packCount * packSizeKg);
  return { packCount, looseQtyKg };
}

export function calcTotalPackedKg(packCount: number, packSizeKg: number, looseQtyKg: number): number {
  return roundQty(Math.max(0, packCount) * Math.max(0, packSizeKg) + Math.max(0, looseQtyKg));
}

export function calcOrderTotals(
  qtyKg: number,
  ratePerKg: number,
  discountPercent = 0,
  taxPercent = 0
): { subtotal: number; discountAmount: number; taxAmount: number; totalAmount: number } {
  const subtotal = roundMoney(Math.max(0, qtyKg) * Math.max(0, ratePerKg));
  const discountAmount = roundMoney(subtotal * (Math.max(0, Math.min(100, discountPercent)) / 100));
  const taxable = Math.max(0, subtotal - discountAmount);
  const taxAmount = roundMoney(taxable * (Math.max(0, taxPercent) / 100));
  const totalAmount = roundMoney(taxable + taxAmount);
  return { subtotal, discountAmount, taxAmount, totalAmount };
}

export function calcBatchUnitCost(
  rawMaterialPurchaseAmount: number,
  enteredExpenses: number,
  recordedOutputKg: number
): number {
  if (recordedOutputKg <= 0) return 0;
  return roundMoney((Math.max(0, rawMaterialPurchaseAmount) + Math.max(0, enteredExpenses)) / recordedOutputKg);
}
