import React from 'react';
import { Printer, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { AccountEntry, CaneProcurement, WholesaleOrder } from '../domain/types';
import { BrandLogo } from './ui';
import { formatCurrency, formatDate, formatKg } from '../utils/format';

export function PrintInvoiceModal({
  account,
  order,
  onClose,
}: {
  account: AccountEntry | null;
  order?: WholesaleOrder | null;
  onClose: () => void;
}) {
  const { db } = useAppStore();
  if (!account) return null;
  const sym = db.settings.currencySymbol;
  const branch = db.branches.find((b) => b.id === account.branchId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="no-print flex items-center justify-between border-b border-[#e5d8be] bg-[#fbf8f1] px-5 py-3">
          <span className="text-sm font-semibold text-[#261712]">
            Printable Demo Document Preview — {account.refCode}
          </span>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => window.print()} className="btn-primary py-1.5 text-xs">
              <Printer className="h-3.5 w-3.5" /> Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-[#6b4e3d] hover:bg-[#e5d8be]/60"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="overflow-y-auto p-8 text-[#261712]">
          <div className="mb-4 rounded border border-amber-300 bg-amber-50 px-3 py-1.5 text-center text-[11px] font-semibold uppercase tracking-wide text-amber-900">
            DEMO DOCUMENT — SYNTHETIC DATA ONLY — NOT A VALID TAX INVOICE
          </div>
          <div className="flex items-start justify-between border-b border-stone-200 pb-4">
            <div className="flex items-center gap-3">
              <BrandLogo className="h-12 w-12" />
              <div>
                <h2 className="text-lg font-bold text-[#3e2723]">{db.settings.companyName}</h2>
                <p className="text-xs text-stone-600">{db.settings.unitDisplayName}</p>
                <p className="text-[11px] text-stone-500">{db.settings.addressLabel}</p>
                <p className="text-[11px] text-stone-500">GSTIN (Demo): {db.settings.gstinDemo}</p>
              </div>
            </div>
            <div className="text-right text-xs">
              <div className="text-sm font-bold text-amber-800">{account.entryType.toUpperCase()}</div>
              <div className="mt-1 font-mono font-semibold">{account.refCode}</div>
              <div className="text-stone-500">Date: {formatDate(account.entryDate, db.settings.dateFormat)}</div>
              <div className="text-stone-500">Due: {formatDate(account.dueDate, db.settings.dateFormat)}</div>
              {branch && <div className="text-stone-500">Branch: {branch.name}</div>}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-4 text-xs">
            <div className="rounded-lg bg-stone-50 p-3">
              <div className="font-semibold uppercase text-stone-500">Party / Alias</div>
              <div className="mt-1 text-sm font-semibold">{account.counterpartyAlias}</div>
            </div>
            <div className="rounded-lg bg-stone-50 p-3 text-right">
              <div className="font-semibold uppercase text-stone-500">Status</div>
              <div className="mt-1 text-sm font-semibold text-amber-800">{account.status}</div>
            </div>
          </div>

          <table className="mt-5 w-full border-collapse text-xs">
            <thead>
              <tr className="border-y border-stone-300 bg-stone-100 text-left">
                <th className="p-2 font-semibold">Description</th>
                <th className="p-2 text-right font-semibold">Qty</th>
                <th className="p-2 text-right font-semibold">Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-stone-200">
                <td className="p-2">
                  {order
                    ? `Jaggery Wholesale — ${order.productSkuCode} (Lot ${order.lotCode}, ${order.grade}) @ ${formatCurrency(order.agreedRatePerKg, sym)}/kg`
                    : `${account.entryType} ${account.batchCode ? `(Batch ${account.batchCode})` : ''}`}
                </td>
                <td className="p-2 text-right">
                  {account.recordedOutputKg > 0 ? formatKg(account.recordedOutputKg) : '—'}
                </td>
                <td className="p-2 text-right">{formatCurrency(account.subtotal, sym)}</td>
              </tr>
              {account.taxAmount > 0 && (
                <tr className="border-b border-stone-200">
                  <td className="p-2">{account.taxLabel} ({account.taxPercent}%)</td>
                  <td className="p-2 text-right">—</td>
                  <td className="p-2 text-right">{formatCurrency(account.taxAmount, sym)}</td>
                </tr>
              )}
              {account.extraCharges > 0 && (
                <tr className="border-b border-stone-200">
                  <td className="p-2">Extra Charges</td>
                  <td className="p-2 text-right">—</td>
                  <td className="p-2 text-right">{formatCurrency(account.extraCharges, sym)}</td>
                </tr>
              )}
            </tbody>
          </table>

          <div className="mt-4 ml-auto w-64 space-y-1 text-xs">
            <div className="flex justify-between font-bold text-sm border-t border-stone-300 pt-2">
              <span>Total Amount</span>
              <span>{formatCurrency(account.totalAmount, sym)}</span>
            </div>
            <div className="flex justify-between text-emerald-700">
              <span>Paid</span>
              <span>{formatCurrency(account.paidAmount, sym)}</span>
            </div>
            <div className="flex justify-between font-semibold text-red-700">
              <span>Outstanding Balance</span>
              <span>{formatCurrency(account.outstandingAmount, sym)}</span>
            </div>
          </div>

          {account.notes && (
            <div className="mt-6 rounded-lg border border-stone-200 p-3 text-[11px] text-stone-600">
              <strong>Notes:</strong> {account.notes}
            </div>
          )}

          <div className="mt-8 border-t border-stone-200 pt-3 text-center text-[10px] text-stone-500">
            Powered by Legendary One · {db.settings.tagline} · Demo Print Output Only
          </div>
        </div>
      </div>
    </div>
  );
}

export function PrintWeighmentModal({
  procurement,
  onClose,
}: {
  procurement: CaneProcurement | null;
  onClose: () => void;
}) {
  const { db } = useAppStore();
  if (!procurement) return null;
  const sym = db.settings.currencySymbol;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="no-print flex items-center justify-between border-b border-[#e5d8be] bg-[#fbf8f1] px-5 py-3">
          <span className="text-sm font-semibold text-[#261712]">
            Weighment Slip (Demo) — {procurement.refCode}
          </span>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => window.print()} className="btn-primary py-1.5 text-xs">
              <Printer className="h-3.5 w-3.5" /> Print
            </button>
            <button type="button" onClick={onClose} className="rounded-lg p-1.5 hover:bg-[#e5d8be]/60">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="p-6 text-xs text-[#261712]">
          <div className="flex items-center gap-3 border-b border-stone-200 pb-3">
            <BrandLogo className="h-10 w-10" />
            <div>
              <div className="text-sm font-bold">{db.settings.companyName}</div>
              <div className="text-[11px] text-stone-500">Demo Cane Weighment Slip</div>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div><span className="text-stone-500">Ref:</span> <strong>{procurement.refCode}</strong></div>
            <div><span className="text-stone-500">Lot Code:</span> <strong>{procurement.lotCode}</strong></div>
            <div><span className="text-stone-500">Supplier:</span> <strong>{procurement.supplierAlias}</strong></div>
            <div><span className="text-stone-500">Delivery Date:</span> <strong>{formatDate(procurement.deliveryDate, db.settings.dateFormat)}</strong></div>
            <div><span className="text-stone-500">Vehicle:</span> {procurement.vehicleLabel}</div>
            <div><span className="text-stone-500">Status:</span> <strong>{procurement.status}</strong></div>
          </div>
          <div className="mt-4 rounded-lg border border-stone-200 bg-stone-50 p-3 space-y-1.5">
            <div className="flex justify-between"><span>Gross Weight</span><span>{procurement.grossWeight} {procurement.unit}</span></div>
            <div className="flex justify-between"><span>Tare Weight</span><span>- {procurement.tareWeight} {procurement.unit}</span></div>
            <div className="flex justify-between border-t border-stone-300 pt-1.5 font-bold"><span>Net Weight</span><span>{procurement.netWeight} {procurement.unit} ({formatKg(procurement.netWeightKg)})</span></div>
            <div className="flex justify-between"><span>Rate / {procurement.unit}</span><span>{formatCurrency(procurement.ratePerUnit, sym)}</span></div>
            <div className="flex justify-between border-t border-stone-300 pt-1.5 text-sm font-bold text-amber-900"><span>Purchase Amount</span><span>{formatCurrency(procurement.amount, sym)}</span></div>
          </div>
          <div className="mt-6 text-center text-[10px] text-stone-500">
            Synthetic demo weighment slip · Powered by Legendary One
          </div>
        </div>
      </div>
    </div>
  );
}
