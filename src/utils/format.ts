import { format, isValid, parseISO } from 'date-fns';
import { AppSettings } from '../domain/types';

export function formatCurrency(amount: number, symbol = '₹'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${symbol}${safe.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatNumber(value: number, decimals = 0): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatKg(kg: number): string {
  const safe = Number.isFinite(kg) ? kg : 0;
  return `${safe.toLocaleString('en-IN', { maximumFractionDigits: 2 })} kg`;
}

export function formatDate(dateStr: string | undefined, pattern: AppSettings['dateFormat'] = 'dd MMM yyyy'): string {
  if (!dateStr) return '—';
  const parsed = parseISO(dateStr);
  if (!isValid(parsed)) return dateStr;
  return format(parsed, pattern);
}

export function todayIsoDate(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function isOverdue(dueDate: string | undefined, outstandingAmount: number): boolean {
  if (!dueDate || outstandingAmount <= 0.01) return false;
  return dueDate < todayIsoDate();
}

export function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
