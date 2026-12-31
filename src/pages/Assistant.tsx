import React, { useState } from 'react';
import { Bot, Send, ArrowRight, Info } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { AssistantAnswer, SUGGESTED_QUESTIONS, runLocalAssistantQuery } from '../utils/assistant';
import { PageHeader } from '../components/ui';

export default function AssistantPage() {
  const { db, activeBranchId } = useAppStore();
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<AssistantAnswer[]>(() => [
    runLocalAssistantQuery(SUGGESTED_QUESTIONS[0], db, activeBranchId),
  ]);

  const ask = (question: string) => {
    const q = question.trim();
    if (!q) return;
    const answer = runLocalAssistantQuery(q, db, activeBranchId);
    setHistory((h) => [answer, ...h]);
    setInput('');
  };

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Local Assistant Demo"
        description="Simulated local assistant — no external AI. Answers strictly from stored fictional app records using transparent keyword rules."
      />

      <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
        <Info className="h-4 w-4 shrink-0" />
        <span>
          <strong>Simulated local assistant — no external AI.</strong> Zero API calls, no predictions, no agronomic/food safety/financial advice. Returns verified counts and filtered links only.
        </span>
      </div>

      {/* Input box */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
        className="card mb-4 flex gap-2 p-3"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about overdue dues, pending reviews, cane yield, stock, or orders..."
          className="input-field flex-1"
        />
        <button type="submit" className="btn-primary">
          <Send className="h-4 w-4" /> Ask Local Data
        </button>
      </form>

      {/* Suggested prompts */}
      <div className="mb-5 flex flex-wrap gap-2">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => ask(q)}
            className="rounded-full border border-[#dfd2b8] bg-white px-3 py-1.5 text-xs text-[#3e2723] transition hover:border-amber-500 hover:bg-amber-50 dark:border-[#4b3529] dark:bg-[#221712] dark:text-[#f5efe2] dark:hover:bg-[#35241b]"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Answers */}
      <div className="space-y-4">
        {history.map((ans, idx) => (
          <div key={idx} className="card p-5">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-400">
              <Bot className="h-4 w-4" />
              <span>Q: {ans.question}</span>
            </div>
            <p className="text-sm leading-relaxed text-[#261712] dark:text-[#f5efe2]">{ans.summary}</p>
            <div className="mt-2 text-[11px] text-[#6b4e3d] dark:text-[#cbb59d]">
              <strong>Applied filter scope:</strong> {ans.appliedFilters}
            </div>

            {ans.metrics && ans.metrics.length > 0 && (
              <div className="mt-3 grid grid-cols-3 gap-2">
                {ans.metrics.map((m) => (
                  <div key={m.label} className="rounded-lg bg-[#fbf8f1] p-2.5 text-center dark:bg-[#2b1d17]">
                    <div className="text-[10px] uppercase text-[#6b4e3d] dark:text-[#cbb59d]">{m.label}</div>
                    <div className="text-sm font-bold">{m.value}</div>
                  </div>
                ))}
              </div>
            )}

            {ans.records.length > 0 && (
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {ans.records.map((rec, rIdx) => (
                  <Link
                    key={rIdx}
                    to={rec.route}
                    className="flex items-center justify-between rounded-lg border border-[#e5d8be] bg-[#fbf8f1]/70 px-3 py-2 text-xs hover:border-amber-500 dark:border-[#3d2a20] dark:bg-[#2b1d17]"
                  >
                    <div>
                      <div className="font-semibold">{rec.label}</div>
                      <div className="text-[11px] text-[#6b4e3d] dark:text-[#cbb59d]">{rec.sublabel}</div>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                  </Link>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
