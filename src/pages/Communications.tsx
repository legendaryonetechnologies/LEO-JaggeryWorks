import React, { useState } from 'react';
import { MessageSquare, Copy, CheckCircle2, Info } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { formatDate } from '../utils/format';
import { PageHeader, StatusBadge } from '../components/ui';

export default function CommunicationsPage() {
  const { db, activeBranchId, addCommLog, updateCommStatus, pushToast } = useAppStore();

  const [recipientAlias, setRecipientAlias] = useState(db.buyers[0]?.alias ?? 'Demo Recipient');
  const [templateId, setTemplateId] = useState(db.commTemplates[0]?.id ?? '');
  const [relatedRef, setRelatedRef] = useState('INV-JW-2026-004');
  const [messageBody, setMessageBody] = useState(
    db.commTemplates[0]?.body ?? ''
  );

  const applyTemplate = (id: string) => {
    setTemplateId(id);
    const tpl = db.commTemplates.find((t) => t.id === id);
    if (tpl) {
      setMessageBody(
        tpl.body
          .replace('{{alias}}', recipientAlias)
          .replace('{{ref}}', relatedRef)
          .replace('{{date}}', new Date().toLocaleDateString('en-IN'))
          .replace('{{lotCode}}', 'LOT-E-2602')
          .replace('{{qty}}', '250 kg')
          .replace('{{invoice}}', 'INV-JW-2026-002')
          .replace('{{amount}}', '₹18,900.00')
      );
    }
  };

  const handleSaveDraft = (status: 'Draft' | 'Simulated Sent') => {
    addCommLog({
      branchId: activeBranchId === 'all' ? db.branches[0]?.id ?? '' : activeBranchId,
      recipientAlias,
      channel: 'WhatsApp notification demo',
      eventKey: templateId,
      relatedRef,
      messageBody,
      status,
    });
    pushToast({
      type: 'success',
      title: status === 'Simulated Sent' ? 'Marked as Simulated Sent (local only)' : 'Draft saved locally',
      description: 'No external WhatsApp message was transmitted.',
    });
  };

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Communications Demo"
        description="WhatsApp notification demo — prepare, review, copy, and log simulated local notification drafts only."
      />

      <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
        <Info className="h-4 w-4 shrink-0" />
        <span>
          <strong>Simulation Only:</strong> No external WhatsApp integration exists. Saving or marking “Simulated Sent” records the draft strictly in your local browser storage.
        </span>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="card space-y-4 p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <MessageSquare className="h-4 w-4 text-amber-700" /> Draft Preview Composer
          </h2>
          <div>
            <label className="label-text">Template</label>
            <select
              value={templateId}
              onChange={(e) => applyTemplate(e.target.value)}
              className="input-field"
            >
              {db.commTemplates.map((t) => (
                <option key={t.id} value={t.id}>{t.title}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label-text">Fictional Recipient Alias</label>
              <input type="text" value={recipientAlias} onChange={(e) => setRecipientAlias(e.target.value)} className="input-field" />
            </div>
            <div>
              <label className="label-text">Related Ref</label>
              <input type="text" value={relatedRef} onChange={(e) => setRelatedRef(e.target.value)} className="input-field font-mono" />
            </div>
          </div>
          <div>
            <label className="label-text">Message Body</label>
            <textarea rows={5} value={messageBody} onChange={(e) => setMessageBody(e.target.value)} className="input-field" />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(messageBody);
                pushToast({ type: 'info', title: 'Draft copied to clipboard' });
              }}
              className="btn-secondary"
            >
              <Copy className="h-4 w-4" /> Copy
            </button>
            <button type="button" onClick={() => handleSaveDraft('Draft')} className="btn-secondary">
              Save Draft
            </button>
            <button type="button" onClick={() => handleSaveDraft('Simulated Sent')} className="btn-primary">
              <CheckCircle2 className="h-4 w-4" /> Mark Simulated Sent
            </button>
          </div>
        </div>

        <div className="card p-5">
          <h2 className="mb-3 text-sm font-semibold">Local Notification Log ({db.commLogs.length})</h2>
          <div className="max-h-[420px] space-y-3 overflow-y-auto">
            {db.commLogs.map((log) => (
              <div key={log.id} className="rounded-lg border border-[#e5d8be] bg-[#fbf8f1]/70 p-3 text-xs dark:border-[#3d2a20] dark:bg-[#2b1d17]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold">{log.refCode} · {log.recipientAlias}</span>
                  <StatusBadge status={log.status} />
                </div>
                <p className="mt-1.5 text-[#3e2723] dark:text-[#e8d9c5]">{log.messageBody}</p>
                <div className="mt-2 flex items-center justify-between text-[10px] text-[#6b4e3d] dark:text-[#cbb59d]">
                  <span>{log.channel} · {formatDate(log.createdAt.slice(0, 10), db.settings.dateFormat)}</span>
                  {log.status === 'Draft' && (
                    <button
                      type="button"
                      onClick={() => updateCommStatus(log.id, 'Simulated Sent')}
                      className="font-semibold text-amber-800 hover:underline dark:text-amber-400"
                    >
                      Mark Simulated Sent
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
