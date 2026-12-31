import React, { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Scale,
  Factory,
  ClipboardCheck,
  Package,
  Truck,
  Wallet,
  BarChart3,
  Bot,
  MessageSquare,
  Settings,
  Search,
  Bell,
  Menu,
  X,
  Moon,
  Sun,
  ChevronLeft,
  ChevronRight,
  Building2,
  ShieldAlert,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { DEMO_ROLES, can, getRoleMeta } from '../domain/permissions';
import { DemoRole, ModuleKey } from '../domain/types';
import { BrandLogo } from './ui';
import { cn } from '../utils/cn';
import { isOverdue } from '../utils/format';

interface NavItem {
  key: ModuleKey;
  label: string;
  to: string;
  icon: React.ReactNode;
  group: 'Operations' | 'Finance & Insights' | 'System';
}

const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', label: 'Dashboard', to: '/', icon: <LayoutDashboard className="h-4 w-4" />, group: 'Operations' },
  { key: 'procurement', label: 'Cane Procurement', to: '/procurement', icon: <Scale className="h-4 w-4" />, group: 'Operations' },
  { key: 'batches', label: 'Products & Batches', to: '/batches', icon: <Factory className="h-4 w-4" />, group: 'Operations' },
  { key: 'review', label: 'Review & Grade', to: '/review', icon: <ClipboardCheck className="h-4 w-4" />, group: 'Operations' },
  { key: 'packing', label: 'Packing & Inventory', to: '/packing', icon: <Package className="h-4 w-4" />, group: 'Operations' },
  { key: 'orders', label: 'Wholesale Orders', to: '/orders', icon: <Truck className="h-4 w-4" />, group: 'Operations' },
  { key: 'accounts', label: 'Costs & Accounts', to: '/accounts', icon: <Wallet className="h-4 w-4" />, group: 'Finance & Insights' },
  { key: 'reports', label: 'Reports Centre', to: '/reports', icon: <BarChart3 className="h-4 w-4" />, group: 'Finance & Insights' },
  { key: 'assistant', label: 'Local Assistant Demo', to: '/assistant', icon: <Bot className="h-4 w-4" />, group: 'Finance & Insights' },
  { key: 'communications', label: 'Communications Demo', to: '/communications', icon: <MessageSquare className="h-4 w-4" />, group: 'System' },
  { key: 'settings', label: 'Settings & Data', to: '/settings', icon: <Settings className="h-4 w-4" />, group: 'System' },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const {
    db,
    activeRole,
    activeBranchId,
    sidebarCollapsed,
    globalSearch,
    setActiveRole,
    setActiveBranchId,
    setSidebarCollapsed,
    setGlobalSearch,
    updateSettings,
  } = useAppStore();

  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const visibleNav = useMemo(
    () => NAV_ITEMS.filter((item) => can(activeRole, item.key, 'view')),
    [activeRole]
  );

  const currentNav = NAV_ITEMS.find((n) =>
    n.to === '/' ? location.pathname === '/' : location.pathname.startsWith(n.to)
  );

  const branchScope = activeBranchId === 'all' ? null : activeBranchId;

  // Derived local notifications
  const alerts = useMemo(() => {
    const list: { title: string; detail: string; to: string; tone: 'red' | 'amber' }[] = [];
    const overdueAccs = db.accounts.filter(
      (a) =>
        !a.archived &&
        a.status !== 'Voided' &&
        (branchScope === null || a.branchId === branchScope) &&
        isOverdue(a.dueDate, a.outstandingAmount)
    );
    overdueAccs.forEach((a) =>
      list.push({
        title: `Overdue: ${a.refCode}`,
        detail: `${a.counterpartyAlias} · Balance ₹${a.outstandingAmount.toLocaleString('en-IN')}`,
        to: '/accounts',
        tone: 'red',
      })
    );
    const pendingBatches = db.batches.filter(
      (b) =>
        !b.archived &&
        (branchScope === null || b.branchId === branchScope) &&
        b.status === 'Pending Review'
    );
    pendingBatches.forEach((b) =>
      list.push({
        title: `Review pending: ${b.batchCode}`,
        detail: `${b.lotCode} · ${b.outputQtyKg} kg recorded`,
        to: '/review',
        tone: 'amber',
      })
    );
    const heldProcs = db.procurements.filter(
      (p) => !p.archived && (branchScope === null || p.branchId === branchScope) && p.status === 'Held'
    );
    heldProcs.forEach((p) =>
      list.push({
        title: `Cane lot held: ${p.lotCode}`,
        detail: `${p.supplierAlias} · Manual tare check`,
        to: '/procurement',
        tone: 'amber',
      })
    );
    return list;
  }, [db, branchScope]);

  const roleMeta = getRoleMeta(activeRole);
  const searchMatches = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q || q.length < 2) return [];
    const out: { label: string; sub: string; to: string }[] = [];
    db.procurements
      .filter((p) => p.refCode.toLowerCase().includes(q) || p.lotCode.toLowerCase().includes(q) || p.supplierAlias.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((p) => out.push({ label: `${p.refCode} · ${p.lotCode}`, sub: `Procurement · ${p.supplierAlias}`, to: '/procurement' }));
    db.batches
      .filter((b) => b.batchCode.toLowerCase().includes(q) || b.lotCode.toLowerCase().includes(q) || b.productSkuCode.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((b) => out.push({ label: `${b.batchCode}`, sub: `Batch · ${b.lotCode} (${b.productSkuCode})`, to: '/batches' }));
    db.orders
      .filter((o) => o.refCode.toLowerCase().includes(q) || o.buyerAlias.toLowerCase().includes(q) || o.lotCode.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((o) => out.push({ label: `${o.refCode}`, sub: `Order · ${o.buyerAlias}`, to: '/orders' }));
    db.accounts
      .filter((a) => a.refCode.toLowerCase().includes(q) || a.counterpartyAlias.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((a) => out.push({ label: `${a.refCode}`, sub: `${a.entryType} · ${a.counterpartyAlias}`, to: '/accounts' }));
    return out.slice(0, 8);
  }, [globalSearch, db]);

  const groups: NavItem['group'][] = ['Operations', 'Finance & Insights', 'System'];

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-[#2b1a13] text-[#f5efe2]">
      {/* Brand header */}
      <div className={cn('flex items-center gap-3 border-b border-[#442a1e] px-4 py-3.5', sidebarCollapsed && !isMobile && 'justify-center px-2')}>
        <BrandLogo className="h-9 w-9 shrink-0 rounded-lg bg-white/95 p-0.5" />
        {(!sidebarCollapsed || isMobile) && (
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-bold tracking-tight text-[#fff8ea]">
              {db.settings.companyName}
            </div>
            <div className="truncate text-[10px] text-[#d6b793]">
              Where Innovation Meets Excellence
            </div>
          </div>
        )}
        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1 text-[#d6b793] hover:bg-[#3f261b]"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Nav Groups */}
      <nav className="flex-1 space-y-4 overflow-y-auto px-2.5 py-4" aria-label="Primary navigation">
        {groups.map((grp) => {
          const items = visibleNav.filter((i) => i.group === grp);
          if (items.length === 0) return null;
          return (
            <div key={grp}>
              {(!sidebarCollapsed || isMobile) && (
                <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-[#b99573]">
                  {grp}
                </div>
              )}
              <div className="space-y-0.5">
                {items.map((item) => {
                  const active =
                    item.to === '/'
                      ? location.pathname === '/'
                      : location.pathname.startsWith(item.to);
                  return (
                    <Link
                      key={item.key}
                      to={item.to}
                      onClick={() => setMobileOpen(false)}
                      title={sidebarCollapsed && !isMobile ? item.label : undefined}
                      className={cn(
                        'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors',
                        active
                          ? 'bg-amber-700 text-white shadow-sm'
                          : 'text-[#e8d9c5] hover:bg-[#3f261b] hover:text-white',
                        sidebarCollapsed && !isMobile && 'justify-center px-2'
                      )}
                    >
                      <span className="shrink-0">{item.icon}</span>
                      {(!sidebarCollapsed || isMobile) && (
                        <span className="truncate">{item.label}</span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Footer */}
      <div className="border-t border-[#442a1e] p-3">
        {(!sidebarCollapsed || isMobile) && (
          <div className="mb-2 rounded-lg bg-[#3a2319] px-2.5 py-2 text-[10px] leading-relaxed text-[#d9c0a3]">
            <div className="font-semibold text-amber-300">Demo Session Active</div>
            <div>Local browser storage only. No external backend.</div>
            <div className="mt-1 opacity-80">Powered by Legendary One</div>
          </div>
        )}
        {!isMobile && (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#4a2f22] py-1.5 text-xs text-[#d6b793] hover:bg-[#3f261b]"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <><ChevronLeft className="h-4 w-4" /> Collapse</>}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#fbf8f1] text-[#261712] dark:bg-[#17100c] dark:text-[#f5efe2]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'no-print sticky top-0 hidden h-screen shrink-0 transition-all duration-200 lg:block',
          sidebarCollapsed ? 'w-16' : 'w-64'
        )}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-64 shrink-0 shadow-2xl">{renderSidebarContent(true)}</div>
          <div
            className="flex-1 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="no-print sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-[#e5d8be] bg-white/95 px-4 backdrop-blur dark:border-[#3d2a20] dark:bg-[#221712]/95">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-lg p-1.5 text-[#5c3d2e] hover:bg-[#f5efe2] dark:text-[#d6b793] dark:hover:bg-[#36241b] lg:hidden"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          {/* Breadcrumb */}
          <div className="hidden min-w-0 items-center gap-1.5 text-xs text-[#6b4e3d] dark:text-[#cbb59d] md:flex">
            <span className="font-semibold text-[#261712] dark:text-[#f5efe2]">
              {db.settings.companyName}
            </span>
            <span>/</span>
            <span className="truncate font-medium text-amber-700 dark:text-amber-400">
              {currentNav?.label ?? 'Workspace'}
            </span>
          </div>

          {/* Global search */}
          <div className="relative ml-auto max-w-xs flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9c816d]" />
            <input
              type="text"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Search lots, batches, orders..."
              className="w-full rounded-lg border border-[#dfd2b8] bg-[#fbf8f1] py-1.5 pl-8 pr-3 text-xs text-[#261712] placeholder-[#9c816d] focus:border-amber-600 focus:outline-none dark:border-[#4b3529] dark:bg-[#1a110d] dark:text-[#f5efe2]"
            />
            {searchMatches.length > 0 && (
              <div className="absolute left-0 right-0 top-full z-40 mt-1 overflow-hidden rounded-xl border border-[#dfd2b8] bg-white shadow-xl dark:border-[#4b3529] dark:bg-[#2b1d17]">
                {searchMatches.map((m, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      setGlobalSearch('');
                      navigate(m.to);
                    }}
                    className="flex w-full flex-col border-b border-[#f1e7d3] px-3 py-2 text-left last:border-0 hover:bg-[#fbf8f1] dark:border-[#3d2a20] dark:hover:bg-[#38261e]"
                  >
                    <span className="text-xs font-semibold text-[#261712] dark:text-[#f5efe2]">
                      {m.label}
                    </span>
                    <span className="text-[11px] text-[#6b4e3d] dark:text-[#cbb59d]">{m.sub}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Branch Switcher */}
          <div className="hidden items-center gap-1.5 sm:flex">
            <Building2 className="h-3.5 w-3.5 text-[#6b4e3d] dark:text-[#cbb59d]" />
            <select
              aria-label="Branch selector"
              value={activeBranchId}
              onChange={(e) => setActiveBranchId(e.target.value)}
              className="rounded-lg border border-[#dfd2b8] bg-[#fbf8f1] px-2 py-1 text-xs font-medium text-[#261712] focus:border-amber-600 focus:outline-none dark:border-[#4b3529] dark:bg-[#1a110d] dark:text-[#f5efe2]"
            >
              <option value="all">All Branches</option>
              {db.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          {/* Role Switcher */}
          <select
            aria-label="Demo role switcher"
            value={activeRole}
            onChange={(e) => setActiveRole(e.target.value as DemoRole)}
            title="Demo roles — not secure authentication"
            className="max-w-[140px] rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-900 focus:border-amber-600 focus:outline-none dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
          >
            {DEMO_ROLES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.shortLabel}
              </option>
            ))}
          </select>

          {/* Theme toggle */}
          <button
            type="button"
            onClick={() => updateSettings({ theme: db.settings.theme === 'dark' ? 'light' : 'dark' })}
            className="rounded-lg p-1.5 text-[#6b4e3d] hover:bg-[#f5efe2] dark:text-[#d6b793] dark:hover:bg-[#36241b]"
            aria-label="Toggle color theme"
          >
            {db.settings.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {/* Alerts popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              className="relative rounded-lg p-1.5 text-[#6b4e3d] hover:bg-[#f5efe2] dark:text-[#d6b793] dark:hover:bg-[#36241b]"
              aria-label="Local alerts"
            >
              <Bell className="h-4 w-4" />
              {alerts.length > 0 && (
                <span className="absolute right-0.5 top-0.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-red-600 px-0.5 text-[9px] font-bold text-white">
                  {alerts.length}
                </span>
              )}
            </button>
            {notifOpen && (
              <div className="absolute right-0 top-full z-40 mt-1.5 w-80 overflow-hidden rounded-xl border border-[#dfd2b8] bg-white shadow-xl dark:border-[#4b3529] dark:bg-[#2b1d17]">
                <div className="flex items-center justify-between border-b border-[#e5d8be] px-3 py-2 dark:border-[#3d2a20]">
                  <span className="text-xs font-semibold">Local Operational Alerts ({alerts.length})</span>
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    className="text-xs text-[#6b4e3d] hover:underline dark:text-[#cbb59d]"
                  >
                    Close
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto">
                  {alerts.length === 0 ? (
                    <div className="p-4 text-center text-xs text-[#6b4e3d] dark:text-[#cbb59d]">
                      No overdue or pending exceptions.
                    </div>
                  ) : (
                    alerts.map((a, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          navigate(a.to);
                        }}
                        className="flex w-full flex-col border-b border-[#f1e7d3] px-3 py-2.5 text-left last:border-0 hover:bg-[#fbf8f1] dark:border-[#3d2a20] dark:hover:bg-[#38261e]"
                      >
                        <span
                          className={cn(
                            'text-xs font-semibold',
                            a.tone === 'red' ? 'text-red-700 dark:text-red-400' : 'text-amber-800 dark:text-amber-300'
                          )}
                        >
                          {a.title}
                        </span>
                        <span className="text-[11px] text-[#6b4e3d] dark:text-[#cbb59d]">
                          {a.detail}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Subtle Demo Disclaimer Strip */}
        {db.settings.showDisclaimerBanner && (
          <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/80 bg-amber-50/80 px-4 py-1.5 text-[11px] text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
            <div className="flex items-center gap-1.5">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              <span>
                <strong>Demo roles ({roleMeta.shortLabel}) — not secure authentication.</strong> Synthetic local data only. Records & reviews do not certify quality, food safety, or agronomic advice.
              </span>
            </div>
            <button
              type="button"
              onClick={() => updateSettings({ showDisclaimerBanner: false })}
              className="text-[10px] underline hover:opacity-80"
            >
              Hide
            </button>
          </div>
        )}

        {/* Main workspace */}
        <main className="flex-1 p-4 sm:p-6">
          {currentNav && !can(activeRole, currentNav.key, 'view') ? (
            <div className="card mx-auto mt-10 max-w-lg p-8 text-center">
              <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-amber-700" />
              <h2 className="text-lg font-semibold">Access Restricted for Demo Role</h2>
              <p className="mt-2 text-sm text-[#6b4e3d] dark:text-[#cbb59d]">
                The active demo role <strong>{roleMeta.label}</strong> does not have view access to{' '}
                <strong>{currentNav.label}</strong>. Switch roles in the top bar to inspect this module.
              </p>
              <button
                type="button"
                onClick={() => navigate('/')}
                className="btn-primary mt-4"
              >
                Return to Dashboard
              </button>
            </div>
          ) : (
            children
          )}
        </main>

        {/* Subtle Footer */}
        <footer className="no-print border-t border-[#e5d8be] bg-white/70 px-6 py-3 text-[11px] text-[#6b4e3d] dark:border-[#3d2a20] dark:bg-[#1e140f] dark:text-[#cbb59d]">
          <div className="flex flex-col items-center justify-between gap-2 sm:flex-row">
            <div>
              © {new Date().getFullYear()} {db.settings.companyName} ·{' '}
              <span className="font-medium">Powered by Legendary One</span> ({db.settings.tagline})
            </div>
            <div className="flex items-center gap-3">
              <a
                href="https://www.legendaryone.in"
                target="_blank"
                rel="noreferrer"
                className="hover:text-amber-700 hover:underline dark:hover:text-amber-400"
              >
                legendaryone.in
              </a>
              <span>·</span>
              <span>LocalStorage Demo · v1.0</span>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
