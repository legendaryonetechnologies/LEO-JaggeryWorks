import React, { useEffect, useState } from 'react';
import { X, AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import { cn } from '../../utils/cn';
import { useAppStore } from '../../store/useAppStore';

export function BrandLogo({
  className,
  showFallbackText = false,
}: {
  className?: string;
  showFallbackText?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={cn(
          'flex items-center justify-center rounded-lg bg-amber-700 px-2 py-1 text-xs font-bold tracking-wider text-white',
          className
        )}
        aria-label="Legendary One"
      >
        {showFallbackText ? 'LEGENDARY ONE' : 'LO'}
      </div>
    );
  }

  return (
    <img
      src="/logo.png"
      alt="Legendary One logo"
      onError={() => setFailed(true)}
      className={cn('object-contain', className)}
    />
  );
}

const BADGE_VARIANTS: Record<string, string> = {
  green: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/50',
  amber: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/50',
  red: 'bg-red-100 text-red-800 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800/50',
  blue: 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/50',
  brown: 'bg-[#f1e7d3] text-[#4e342e] border-[#dfd2b8] dark:bg-[#36241b] dark:text-[#e6d5be] dark:border-[#4f3629]',
  gray: 'bg-stone-100 text-stone-700 border-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:border-stone-700',
};

export function statusTone(status: string): keyof typeof BADGE_VARIANTS {
  const s = status.toLowerCase();
  if (['settled', 'paid', 'accepted', 'delivered', 'closed', 'reviewed', 'verified', 'simulated sent'].some((k) => s.includes(k))) return 'green';
  if (['held', 'pending', 'partially', 'draft', 'weighed', 'confirmed', 'allocated'].some((k) => s.includes(k))) return 'amber';
  if (['rejected', 'cancelled', 'voided', 'overdue', 'returned'].some((k) => s.includes(k))) return 'red';
  if (['dispatched', 'posted'].some((k) => s.includes(k))) return 'blue';
  if (['archived'].some((k) => s.includes(k))) return 'gray';
  return 'brown';
}

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const tone = statusTone(status);
  return (
    <span
      className={cn(
        'inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium',
        BADGE_VARIANTS[tone],
        className
      )}
    >
      {status}
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={cn(
          'flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl border border-[#dfd2b8] bg-[#fbf8f1] shadow-2xl dark:border-[#4b3529] dark:bg-[#221712]',
          maxWidth
        )}
      >
        <div className="flex items-start justify-between border-b border-[#e5d8be] bg-white px-5 py-4 dark:border-[#3d2a20] dark:bg-[#2b1d17]">
          <div>
            <h2 id="modal-title" className="text-base font-semibold text-[#261712] dark:text-[#f5efe2]">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-[#6b4e3d] dark:text-[#cbb59d]">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#6b4e3d] hover:bg-[#f5efe2] dark:text-[#cbb59d] dark:hover:bg-[#3d2a20]"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-xl flex-col border-l border-[#dfd2b8] bg-[#fbf8f1] shadow-2xl dark:border-[#4b3529] dark:bg-[#1e140f]">
        <div className="flex items-start justify-between border-b border-[#e5d8be] bg-white px-5 py-4 dark:border-[#3d2a20] dark:bg-[#2b1d17]">
          <div>
            <h2 className="text-base font-semibold text-[#261712] dark:text-[#f5efe2]">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-[#6b4e3d] dark:text-[#cbb59d]">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#6b4e3d] hover:bg-[#f5efe2] dark:text-[#cbb59d] dark:hover:bg-[#3d2a20]"
            aria-label="Close drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#d8c8aa] bg-[#fbf8f1]/70 px-6 py-12 text-center dark:border-[#4b3529] dark:bg-[#221712]/60">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-[#261712] dark:text-[#f5efe2]">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-[#6b4e3d] dark:text-[#cbb59d]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-[#261712] dark:text-[#f5efe2] sm:text-2xl">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-sm text-[#6b4e3d] dark:text-[#cbb59d]">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function ToastContainer() {
  const { toasts, dismissToast } = useAppStore();
  if (toasts.length === 0) return null;

  return (
    <div className="no-print fixed bottom-4 right-4 z-[60] flex max-w-sm flex-col gap-2">
      {toasts.map((t) => {
        const icon =
          t.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          ) : t.type === 'error' ? (
            <XCircle className="h-4 w-4 text-red-600" />
          ) : t.type === 'warning' ? (
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          ) : (
            <Info className="h-4 w-4 text-sky-600" />
          );
        return (
          <div
            key={t.id}
            role="status"
            className="flex items-start gap-3 rounded-xl border border-[#dfd2b8] bg-white p-3.5 shadow-lg dark:border-[#4b3529] dark:bg-[#2b1d17]"
          >
            <div className="mt-0.5 shrink-0">{icon}</div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#261712] dark:text-[#f5efe2]">{t.title}</p>
              {t.description && (
                <p className="mt-0.5 text-xs text-[#6b4e3d] dark:text-[#cbb59d]">{t.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="rounded p-0.5 text-[#8c6e59] hover:bg-[#f5efe2] dark:hover:bg-[#3d2a20]"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
