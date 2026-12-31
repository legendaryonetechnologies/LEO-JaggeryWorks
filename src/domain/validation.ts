import { z } from 'zod';

export const procurementSchema = z
  .object({
    supplierId: z.string().min(1, 'Select a farmer/supplier alias'),
    lotCode: z.string().trim().min(3, 'Lot code must be at least 3 characters'),
    deliveryDate: z.string().min(1, 'Delivery date is required'),
    grossWeight: z.number().positive('Gross weight must be greater than 0'),
    tareWeight: z.number().min(0, 'Tare weight cannot be negative'),
    unit: z.enum(['kg', 'quintal', 'tonne']),
    ratePerUnit: z.number().positive('Rate must be greater than 0'),
    vehicleLabel: z.string().trim().min(1, 'Vehicle/cart label is required'),
    dueDate: z.string().optional(),
    notes: z.string().optional(),
  })
  .refine((d) => d.grossWeight > d.tareWeight, {
    message: 'Gross weight must be greater than tare weight',
    path: ['tareWeight'],
  });

export const batchSchema = z.object({
  batchCode: z.string().trim().min(3, 'Batch ID is required'),
  productSkuId: z.string().min(1, 'Select a product SKU'),
  procurementId: z.string().min(1, 'Select a source cane lot'),
  jaggeryFormat: z.enum(['Round Ball', 'Square Block', 'Powder', 'Bucket/Paste', 'Mini Cube']),
  sizeWeightLabel: z.string().trim().min(1, 'Size/weight label is required'),
  unitSizeKg: z.number().positive('Unit size (kg) must be > 0'),
  grade: z.enum([
    'Grade A (Light Amber)',
    'Grade B (Golden Brown)',
    'Grade C (Dark Molasses)',
    'Unassigned',
    'Rejected',
  ]),
  unit: z.enum(['kg', 'packs']),
  inputLotQtyKg: z.number().positive('Input lot quantity must be > 0'),
  outputQtyKg: z.number().positive('Output quantity must be > 0'),
  batchDate: z.string().min(1, 'Batch date is required'),
  shiftLabel: z.string().trim().min(1, 'Shift label is required'),
  notes: z.string().optional(),
});

export const reviewSchema = z
  .object({
    batchId: z.string().min(1, 'Select a batch'),
    enteredObservation: z.string().trim().min(5, 'Enter an observation note (min 5 characters)'),
    acceptedQtyKg: z.number().min(0, 'Cannot be negative'),
    heldQtyKg: z.number().min(0, 'Cannot be negative'),
    rejectedQtyKg: z.number().min(0, 'Cannot be negative'),
    grade: z.enum([
      'Grade A (Light Amber)',
      'Grade B (Golden Brown)',
      'Grade C (Dark Molasses)',
      'Unassigned',
      'Rejected',
    ]),
    reviewerAlias: z.string().trim().min(2, 'Reviewer alias is required'),
    reviewDate: z.string().min(1, 'Review date is required'),
  })
  .refine((d) => d.acceptedQtyKg + d.heldQtyKg + d.rejectedQtyKg > 0, {
    message: 'Enter at least one quantity (accepted, held, or rejected)',
    path: ['acceptedQtyKg'],
  });

export const packingSchema = z.object({
  batchId: z.string().min(1, 'Select a reviewed batch'),
  packSizeKg: z.number().positive('Pack/block size must be > 0'),
  packCount: z.number().int().min(0, 'Pack count must be a non-negative integer'),
  looseQtyKg: z.number().min(0, 'Loose quantity cannot be negative'),
  location: z.string().trim().min(2, 'Storage location is required'),
  expiryEntered: z.string().optional(),
  note: z.string().optional(),
});

export const orderSchema = z.object({
  buyerId: z.string().min(1, 'Select a buyer'),
  stockLotId: z.string().min(1, 'Select an available stock lot'),
  requestedQtyKg: z.number().positive('Requested quantity must be > 0'),
  agreedRatePerKg: z.number().positive('Agreed rate must be > 0'),
  discountPercent: z.number().min(0).max(50),
  taxPercent: z.number().min(0).max(28),
  dispatchDate: z.string().min(1, 'Dispatch date is required'),
  notes: z.string().optional(),
});

export const accountSchema = z.object({
  entryType: z.enum(['Batch Costing', 'Sales Invoice', 'Supplier Due', 'Local Receipt', 'Expense']),
  counterpartyAlias: z.string().trim().min(2, 'Counterparty alias is required'),
  batchId: z.string().optional(),
  rawMaterialPurchaseAmount: z.number().min(0),
  enteredExpenses: z.number().min(0),
  recordedOutputKg: z.number().min(0),
  taxPercent: z.number().min(0).max(28),
  extraCharges: z.number().min(0),
  dueDate: z.string().min(1, 'Due date is required'),
  entryDate: z.string().min(1, 'Entry date is required'),
  notes: z.string().optional(),
});
