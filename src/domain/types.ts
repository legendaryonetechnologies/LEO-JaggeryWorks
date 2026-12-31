export type DemoRole =
  | 'super_admin'
  | 'business_admin'
  | 'unit_owner'
  | 'procurement_clerk'
  | 'batch_recorder'
  | 'quality_reviewer'
  | 'accounts'
  | 'employee';

export type ModuleKey =
  | 'dashboard'
  | 'procurement'
  | 'batches'
  | 'review'
  | 'packing'
  | 'orders'
  | 'accounts'
  | 'reports'
  | 'assistant'
  | 'communications'
  | 'settings';

export type ActionPermission =
  | 'view'
  | 'create'
  | 'edit'
  | 'approve'
  | 'review'
  | 'archive'
  | 'export'
  | 'configure';

export type WeightUnit = 'kg' | 'quintal' | 'tonne';
export type JaggeryFormat = 'Round Ball' | 'Square Block' | 'Powder' | 'Bucket/Paste' | 'Mini Cube';
export type JaggeryGrade = 'Grade A (Light Amber)' | 'Grade B (Golden Brown)' | 'Grade C (Dark Molasses)' | 'Unassigned' | 'Rejected';

export type ProcurementStatus = 'Weighed' | 'Verified' | 'Allocated' | 'Settled' | 'Held' | 'Archived';
export type BatchStatus = 'Planned' | 'Recorded' | 'Pending Review' | 'Reviewed' | 'Closed' | 'Cancelled';
export type ReviewStatus = 'Pending' | 'Accepted' | 'Partially Held' | 'Held' | 'Rejected';
export type StockMovementType = 'Packed In' | 'Reserved' | 'Reservation Released' | 'Dispatched' | 'Return In' | 'Adjustment';
export type OrderStatus = 'Draft' | 'Confirmed' | 'Partially Fulfilled' | 'Dispatched' | 'Delivered' | 'Returned' | 'Cancelled';
export type InvoiceStatus = 'Draft' | 'Posted' | 'Partially Paid' | 'Paid' | 'Voided';

export interface Branch {
  id: string;
  code: string;
  name: string;
  location: string;
  state: string;
  managerAlias: string;
  contactLabel: string;
  active: boolean;
  storageCapacityKg: number;
}

export interface Supplier {
  id: string;
  code: string;
  alias: string;
  villageLabel: string;
  district: string;
  contactPlaceholder: string;
  defaultUnit: WeightUnit;
  active: boolean;
}

export interface Buyer {
  id: string;
  code: string;
  alias: string;
  cityLabel: string;
  state: string;
  gstinDemo: string;
  contactPlaceholder: string;
  creditDays: number;
  active: boolean;
}

export interface ProductSKU {
  id: string;
  code: string;
  name: string;
  format: JaggeryFormat;
  defaultPackSizeKg: number;
  defaultGrade: JaggeryGrade;
  unitPricePerKg: number;
  active: boolean;
}

export interface CaneProcurement {
  id: string;
  refCode: string;
  branchId: string;
  supplierId: string;
  supplierAlias: string;
  lotCode: string;
  deliveryDate: string; // YYYY-MM-DD
  grossWeight: number;
  tareWeight: number;
  netWeight: number;
  unit: WeightUnit;
  netWeightKg: number;
  allocatedKg: number;
  ratePerUnit: number;
  amount: number;
  vehicleLabel: string;
  notes: string;
  status: ProcurementStatus;
  dueDate?: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  createdByRole: DemoRole;
}

export interface BatchRecord {
  id: string;
  refCode: string;
  branchId: string;
  batchCode: string;
  productSkuId: string;
  productSkuCode: string;
  jaggeryFormat: JaggeryFormat;
  sizeWeightLabel: string;
  unitSizeKg: number;
  grade: JaggeryGrade;
  unit: 'kg' | 'packs';
  procurementId: string;
  lotCode: string;
  inputLotQtyKg: number;
  outputQtyKg: number;
  yieldPercent: number;
  batchDate: string; // YYYY-MM-DD
  shiftLabel: string;
  notes: string;
  status: BatchStatus;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  createdByRole: DemoRole;
}

export interface QualityReview {
  id: string;
  refCode: string;
  branchId: string;
  batchId: string;
  batchCode: string;
  lotCode: string;
  enteredObservation: string;
  totalQtyKg: number;
  acceptedQtyKg: number;
  heldQtyKg: number;
  rejectedQtyKg: number;
  grade: JaggeryGrade;
  reviewerAlias: string;
  reviewDate: string; // YYYY-MM-DD
  status: ReviewStatus;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  createdByRole: DemoRole;
}

export interface StockLotItem {
  id: string;
  refCode: string;
  branchId: string;
  batchId: string;
  batchCode: string;
  lotCode: string;
  productSkuId: string;
  productSkuCode: string;
  grade: JaggeryGrade;
  packSizeKg: number;
  packCount: number;
  looseQtyKg: number;
  totalQtyKg: number;
  reservedQtyKg: number;
  dispatchedQtyKg: number;
  availableQtyKg: number;
  location: string;
  expiryEntered?: string;
  lastMovementType: StockMovementType;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StockMovement {
  id: string;
  refCode: string;
  branchId: string;
  stockLotId: string;
  lotCode: string;
  movementType: StockMovementType;
  qtyKg: number;
  packSizeKg: number;
  packDelta: number;
  looseDeltaKg: number;
  location: string;
  relatedOrderRef?: string;
  note: string;
  movementDate: string;
  createdAt: string;
  createdByRole: DemoRole;
}

export interface OrderReturnRecord {
  id: string;
  refCode: string;
  returnDate: string;
  returnedQtyKg: number;
  reason: string;
  creditAmount: number;
}

export interface WholesaleOrder {
  id: string;
  refCode: string;
  branchId: string;
  buyerId: string;
  buyerAlias: string;
  stockLotId: string;
  lotCode: string;
  productSkuCode: string;
  grade: JaggeryGrade;
  requestedQtyKg: number;
  allocatedQtyKg: number;
  dispatchedQtyKg: number;
  returnedQtyKg: number;
  agreedRatePerKg: number;
  discountPercent: number;
  taxPercent: number;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  dispatchDate: string;
  invoiceId?: string;
  invoiceRef?: string;
  returns: OrderReturnRecord[];
  notes: string;
  status: OrderStatus;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  createdByRole: DemoRole;
}

export interface AccountEntry {
  id: string;
  refCode: string;
  branchId: string;
  entryType: 'Batch Costing' | 'Sales Invoice' | 'Supplier Due' | 'Local Receipt' | 'Expense';
  batchId?: string;
  batchCode?: string;
  procurementId?: string;
  orderId?: string;
  counterpartyAlias: string;
  rawMaterialPurchaseAmount: number;
  enteredExpenses: number;
  recordedOutputKg: number;
  unitCostPerKg: number;
  invoiceRef?: string;
  subtotal: number;
  taxLabel: string;
  taxPercent: number;
  taxAmount: number;
  extraCharges: number;
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  dueDate: string;
  entryDate: string;
  status: InvoiceStatus;
  notes: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  createdByRole: DemoRole;
}

export interface PaymentReceipt {
  id: string;
  refCode: string;
  branchId: string;
  accountEntryId: string;
  invoiceRef: string;
  counterpartyAlias: string;
  direction: 'Inward (Buyer)' | 'Outward (Supplier)';
  amount: number;
  mode: 'Cash' | 'UPI (Demo)' | 'NEFT/RTGS (Demo)' | 'Cheque';
  receiptDate: string;
  referenceNote: string;
  createdAt: string;
  createdByRole: DemoRole;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorRole: DemoRole;
  branchId: string;
  module: ModuleKey;
  action: string;
  entityRef: string;
  summary: string;
}

export interface CommTemplate {
  id: string;
  eventKey: string;
  title: string;
  body: string;
}

export interface CommMessageLog {
  id: string;
  refCode: string;
  branchId: string;
  recipientAlias: string;
  channel: 'WhatsApp notification demo' | 'Internal Reminder';
  eventKey: string;
  relatedRef?: string;
  messageBody: string;
  status: 'Draft' | 'Simulated Sent' | 'Cancelled';
  createdAt: string;
  createdByRole: DemoRole;
}

export interface AppSettings {
  companyName: string;
  unitDisplayName: string;
  tagline: string;
  addressLabel: string;
  gstinDemo: string;
  currencySymbol: string;
  currencyCode: string;
  defaultTaxLabel: string;
  defaultTaxPercent: number;
  defaultWeightUnit: WeightUnit;
  theme: 'light' | 'dark';
  dateFormat: 'dd MMM yyyy' | 'yyyy-MM-dd' | 'dd/MM/yyyy';
  workingHoursLabel: string;
  invoicePrefix: string;
  procurementPrefix: string;
  batchPrefix: string;
  orderPrefix: string;
  showDisclaimerBanner: boolean;
}

export interface AppDatabase {
  schemaVersion: number;
  seededAt: string;
  lastUpdatedAt: string;
  branches: Branch[];
  suppliers: Supplier[];
  buyers: Buyer[];
  productSkus: ProductSKU[];
  procurements: CaneProcurement[];
  batches: BatchRecord[];
  reviews: QualityReview[];
  stockLots: StockLotItem[];
  stockMovements: StockMovement[];
  orders: WholesaleOrder[];
  accounts: AccountEntry[];
  payments: PaymentReceipt[];
  commTemplates: CommTemplate[];
  commLogs: CommMessageLog[];
  auditLogs: AuditLogEntry[];
  settings: AppSettings;
}

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  description?: string;
}
