import React, { useRef, useState } from 'react';
import { Download, Upload, RotateCcw, Save, ShieldCheck, Building2, Database } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { DEMO_ROLES, ROLE_PERMISSIONS } from '../domain/permissions';
import { repository } from '../data/repository';
import { validateBackupJson } from '../data/backup';
import { downloadBlob } from '../utils/export';
import { BrandLogo, PageHeader, StatusBadge } from '../components/ui';

export default function SettingsPage() {
  const { db, updateSettings, restoreDatabase, resetDemoData, pushToast } = useAppStore();
  const [tab, setTab] = useState<'profile' | 'branches' | 'roles' | 'data' | 'audit'>('profile');
  const fileRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState(db.settings);
  const [restoreMsg, setRestoreMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const saveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings(form);
    pushToast({ type: 'success', title: 'Settings saved', description: 'Changes apply immediately across printable outputs & views.' });
  };

  const handleBackup = () => {
    const json = repository.exportJson(db);
    const blob = new Blob([json], { type: 'application/json' });
    downloadBlob(blob, `leo-jaggeryworks-backup-${new Date().toISOString().slice(0, 10)}.json`);
    pushToast({ type: 'info', title: 'JSON backup downloaded' });
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = validateBackupJson(text);
    if (!res.valid || !res.data) {
      setRestoreMsg({ ok: false, text: `Restore aborted (existing data preserved): ${res.errors.join(' ')}` });
      pushToast({ type: 'error', title: 'Invalid backup file', description: 'Existing records were not modified.' });
      return;
    }
    restoreDatabase(res.data);
    setRestoreMsg({
      ok: true,
      text: `Restored successfully: ${res.summary?.procurements} procurements, ${res.summary?.batches} batches, ${res.summary?.orders} orders.`,
    });
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <div>
      <PageHeader
        title="Settings, Roles & Data"
        description="Configure brand/profile, inspect multi-branch & role permissions, backup/restore JSON, and audit history."
      />

      <div className="mb-4 flex flex-wrap gap-1.5">
        {[
          { id: 'profile', label: 'Company & Defaults' },
          { id: 'branches', label: 'Branches & Master Data' },
          { id: 'roles', label: 'Demo Roles Matrix' },
          { id: 'data', label: 'Backup / Restore / Reset' },
          { id: 'audit', label: `Audit Log (${db.auditLogs.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={tab === t.id ? 'btn-primary py-1.5 text-xs' : 'btn-secondary py-1.5 text-xs'}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'profile' && (
        <form onSubmit={saveProfile} className="card max-w-3xl space-y-4 p-6">
          <div className="flex items-center gap-4 border-b border-[#e5d8be] pb-4 dark:border-[#3d2a20]">
            <BrandLogo className="h-14 w-14 rounded-xl border border-[#e5d8be] bg-white p-1" />
            <div>
              <div className="text-base font-bold">{db.settings.companyName}</div>
              <div className="text-xs text-[#6b4e3d] dark:text-[#cbb59d]">Powered by Legendary One · {db.settings.tagline}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="label-text">Product Name</label>
              <input type="text" value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} className="input-field" />
            </div>
            <div>
              <label className="label-text">Unit Display Name</label>
              <input type="text" value={form.unitDisplayName} onChange={(e) => setForm({ ...form, unitDisplayName: e.target.value })} className="input-field" />
            </div>
            <div className="sm:col-span-2">
              <label className="label-text">Address Label (Demo)</label>
              <input type="text" value={form.addressLabel} onChange={(e) => setForm({ ...form, addressLabel: e.target.value })} className="input-field" />
            </div>
            <div>
              <label className="label-text">GSTIN Demo Placeholder</label>
              <input type="text" value={form.gstinDemo} onChange={(e) => setForm({ ...form, gstinDemo: e.target.value })} className="input-field font-mono" />
            </div>
            <div>
              <label className="label-text">Default Tax Label</label>
              <input type="text" value={form.defaultTaxLabel} onChange={(e) => setForm({ ...form, defaultTaxLabel: e.target.value })} className="input-field" />
            </div>
            <div>
              <label className="label-text">Default Tax Rate (%)</label>
              <input type="number" step="0.5" min="0" max="28" value={form.defaultTaxPercent} onChange={(e) => setForm({ ...form, defaultTaxPercent: parseFloat(e.target.value) || 0 })} className="input-field" />
            </div>
            <div>
              <label className="label-text">Theme</label>
              <select value={form.theme} onChange={(e) => setForm({ ...form, theme: e.target.value as 'light' | 'dark' })} className="input-field">
                <option value="light">Light (Amber & Ivory)</option>
                <option value="dark">Dark (Espresso & Gold)</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end">
            <button type="submit" className="btn-primary">
              <Save className="h-4 w-4" /> Save Preferences
            </button>
          </div>
        </form>
      )}

      {tab === 'branches' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="card p-5">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <Building2 className="h-4 w-4 text-amber-700" /> Branches / Sites ({db.branches.length})
            </h3>
            <div className="space-y-2.5 text-xs">
              {db.branches.map((b) => (
                <div key={b.id} className="rounded-lg border border-[#e5d8be] bg-[#fbf8f1] p-3 dark:border-[#3d2a20] dark:bg-[#2b1d17]">
                  <div className="flex items-center justify-between font-semibold">
                    <span>{b.name} ({b.code})</span>
                    <StatusBadge status={b.active ? 'Active' : 'Inactive'} />
                  </div>
                  <div className="mt-1 text-[#6b4e3d] dark:text-[#cbb59d]">
                    {b.location}, {b.state} · Capacity: {b.storageCapacityKg.toLocaleString('en-IN')} kg · Lead: {b.managerAlias}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="card p-5">
            <h3 className="mb-3 text-sm font-semibold">Master Directory Counts</h3>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg bg-[#fbf8f1] p-3 dark:bg-[#2b1d17]">
                <div className="text-[#6b4e3d] dark:text-[#cbb59d]">Suppliers</div>
                <div className="text-xl font-bold">{db.suppliers.length}</div>
              </div>
              <div className="rounded-lg bg-[#fbf8f1] p-3 dark:bg-[#2b1d17]">
                <div className="text-[#6b4e3d] dark:text-[#cbb59d]">Wholesale Buyers</div>
                <div className="text-xl font-bold">{db.buyers.length}</div>
              </div>
              <div className="rounded-lg bg-[#fbf8f1] p-3 dark:bg-[#2b1d17]">
                <div className="text-[#6b4e3d] dark:text-[#cbb59d]">Product SKUs</div>
                <div className="text-xl font-bold">{db.productSkus.length}</div>
              </div>
              <div className="rounded-lg bg-[#fbf8f1] p-3 dark:bg-[#2b1d17]">
                <div className="text-[#6b4e3d] dark:text-[#cbb59d]">Schema Version</div>
                <div className="text-xl font-bold">v{db.schemaVersion}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'roles' && (
        <div className="card overflow-hidden">
          <div className="border-b border-[#e5d8be] bg-amber-50/70 px-4 py-2.5 text-xs text-amber-900 dark:border-[#3d2a20] dark:bg-amber-950/30 dark:text-amber-200">
            <ShieldCheck className="mr-1.5 inline h-4 w-4" />
            <strong>Demo roles — not secure authentication.</strong> Switch roles from the top navigation bar to verify permission-gated actions.
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#e5d8be] bg-[#f5efe2] text-[11px] uppercase dark:border-[#3d2a20] dark:bg-[#2b1d17]">
                <tr>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Procurement</th>
                  <th className="px-4 py-3">Batches</th>
                  <th className="px-4 py-3">Review</th>
                  <th className="px-4 py-3">Packing</th>
                  <th className="px-4 py-3">Orders</th>
                  <th className="px-4 py-3">Accounts</th>
                  <th className="px-4 py-3">Settings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1e7d3] dark:divide-[#35241b]">
                {DEMO_ROLES.map((r) => {
                  const map = ROLE_PERMISSIONS[r.id];
                  const cell = (k: keyof typeof map) => (map[k]?.length ? map[k]!.join(', ') : '—');
                  return (
                    <tr key={r.id}>
                      <td className="px-4 py-3 font-semibold whitespace-nowrap">{r.label}</td>
                      <td className="px-4 py-3 text-[11px]">{cell('procurement')}</td>
                      <td className="px-4 py-3 text-[11px]">{cell('batches')}</td>
                      <td className="px-4 py-3 text-[11px]">{cell('review')}</td>
                      <td className="px-4 py-3 text-[11px]">{cell('packing')}</td>
                      <td className="px-4 py-3 text-[11px]">{cell('orders')}</td>
                      <td className="px-4 py-3 text-[11px]">{cell('accounts')}</td>
                      <td className="px-4 py-3 text-[11px]">{cell('settings')}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'data' && (
        <div className="card max-w-2xl space-y-4 p-6">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Database className="h-4 w-4 text-amber-700" /> Local Browser Storage Backup & Reset
          </div>
          <p className="text-xs text-[#6b4e3d] dark:text-[#cbb59d]">
            All edits persist in browser LocalStorage. Local storage is <strong>not production-grade security</strong>; do not enter real sensitive personal or financial information.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={handleBackup} className="btn-primary">
              <Download className="h-4 w-4" /> Download JSON Backup
            </button>
            <button type="button" onClick={() => fileRef.current?.click()} className="btn-secondary">
              <Upload className="h-4 w-4" /> Restore from JSON
            </button>
            <input ref={fileRef} type="file" accept=".json,application/json" onChange={handleRestoreFile} className="hidden" />
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Reset all local data back to the initial LEO JaggeryWorks demo dataset?')) {
                  resetDemoData();
                }
              }}
              className="btn-danger"
            >
              <RotateCcw className="h-4 w-4" /> Reset Demo Data
            </button>
          </div>
          {restoreMsg && (
            <div className={`rounded-lg border p-3 text-xs ${restoreMsg.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-800'}`}>
              {restoreMsg.text}
            </div>
          )}
        </div>
      )}

      {tab === 'audit' && (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#e5d8be] bg-[#f5efe2] text-[11px] uppercase dark:border-[#3d2a20] dark:bg-[#2b1d17]">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Module</th>
                  <th className="px-4 py-3">Ref</th>
                  <th className="px-4 py-3">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1e7d3] dark:divide-[#35241b]">
                {db.auditLogs.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-2.5 whitespace-nowrap font-mono text-[11px]">{a.timestamp.replace('T', ' ').slice(0, 19)}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{a.actorRole}</td>
                    <td className="px-4 py-2.5">{a.module}</td>
                    <td className="px-4 py-2.5 font-mono text-amber-800 dark:text-amber-400">{a.entityRef}</td>
                    <td className="px-4 py-2.5">{a.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
