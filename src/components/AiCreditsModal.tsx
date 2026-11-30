import React, { useEffect, useState } from 'react';
import {
  Activity,
  Check,
  Coins,
  Info,
  RefreshCw,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import type { AiUsageCategory, AiUsageSummary } from '../types.ts';

interface AiCreditsModalProps {
  isOpen: boolean;
  usage: AiUsageSummary | null;
  onClose: () => void;
  onRefresh: () => Promise<void> | void;
  onUpdated: (next: AiUsageSummary) => void;
}

const CATEGORY_LABELS: Array<{ id: AiUsageCategory; label: string }> = [
  { id: 'quiz', label: 'Verifiche generate' },
  { id: 'extraction', label: 'Estrazione Documenti / Link' },
  { id: 'canvas', label: 'Attività Canvas' },
  { id: 'chat', label: 'Assistente AI' },
  { id: 'image', label: 'Immagini didattiche' },
];

const QUICK_BUDGET_PRESETS = [25, 50, 100, 250];

export const AiCreditsModal: React.FC<AiCreditsModalProps> = ({
  isOpen,
  usage,
  onClose,
  onRefresh,
  onUpdated,
}) => {
  const [budgetInput, setBudgetInput] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setBudgetInput(
      usage?.budgetCredits !== null && usage?.budgetCredits !== undefined
        ? String(usage.budgetCredits)
        : ''
    );
    setErrorMsg(null);
    setSavedNotice(false);
  }, [isOpen, usage?.budgetCredits]);

  if (!isOpen) return null;

  const totalCalls = usage?.totalCalls ?? 0;
  const totalTokens = usage?.totalTokens ?? 0;
  const totalPromptTokens = usage?.totalPromptTokens ?? 0;
  const totalCandidatesTokens = usage?.totalCandidatesTokens ?? 0;
  const budget = usage?.budgetCredits ?? null;
  const remaining = usage?.remainingCredits ?? null;

  const usedPercent =
    budget && budget > 0
      ? Math.min(100, Math.round((totalCalls / budget) * 100))
      : 0;
  const isLow = budget !== null && remaining !== null && budget > 0 && remaining <= Math.max(3, Math.ceil(budget * 0.2));

  const saveBudget = async (nextVal: number | null) => {
    setIsSaving(true);
    setErrorMsg(null);
    setSavedNotice(false);
    try {
      const response = await fetch('/api/ai-usage/budget', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ budgetCredits: nextVal }),
      });
      const data = (await response.json().catch(() => ({}))) as AiUsageSummary & {
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error || 'Impossibile salvare il budget crediti.');
      }
      onUpdated(data);
      setBudgetInput(nextVal !== null ? String(nextVal) : '');
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Errore nel salvataggio del budget.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleBudgetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = budgetInput.trim();
    if (!trimmed) {
      void saveBudget(null);
      return;
    }
    const parsed = Math.round(Number(trimmed));
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1000000) {
      setErrorMsg('Inserisci un numero intero positivo (es. 50 oppure 100).');
      return;
    }
    void saveBudget(parsed);
  };

  const handleResetCounters = async () => {
    setIsSaving(true);
    setErrorMsg(null);
    try {
      const response = await fetch('/api/ai-usage/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resetBudget: false }),
      });
      const data = (await response.json().catch(() => ({}))) as AiUsageSummary & {
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error || 'Impossibile azzerare il conteggio.');
      }
      onUpdated(data);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Errore durante il reset.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-credits-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Coins className="h-5 w-5 text-blue-700 shrink-0" />
            <div>
              <h2
                id="ai-credits-modal-title"
                className="font-display text-lg font-bold text-slate-900"
              >
                Crediti e Consumi AI
              </h2>
              <p className="text-xs text-slate-500">
                Monitoraggio reale delle operazioni AI e del budget disponibile per le modifiche
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void onRefresh()}
              title="Aggiorna conteggio"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Chiudi monitor crediti AI"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-6 space-y-5">
          {/* Riepilogo principale */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div
              className={`rounded-xl border p-4 ${
                isLow
                  ? 'border-amber-300 bg-amber-50'
                  : 'border-blue-200 bg-blue-50/70'
              }`}
            >
              <div className="text-xs font-semibold text-slate-600">
                Crediti rimanenti
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {budget !== null && remaining !== null
                  ? `${remaining} / ${budget}`
                  : 'Non impostato'}
              </div>
              <div className="mt-1 text-[11px] text-slate-600">
                {budget !== null
                  ? '1 credito = 1 operazione AI eseguita'
                  : 'Imposta qui sotto il tuo budget crediti'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="text-xs font-semibold text-slate-600">
                Operazioni AI svolte
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {totalCalls}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Verifiche, estrazioni, Canvas, chat, immagini
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="text-xs font-semibold text-slate-600">
                Token reali consumati
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {totalTokens.toLocaleString('it-IT')}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
                Input: {totalPromptTokens.toLocaleString('it-IT')} · Output:{' '}
                {totalCandidatesTokens.toLocaleString('it-IT')}
              </div>
            </div>
          </div>

          {budget !== null && budget > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">
                  Utilizzo budget impostato
                </span>
                <span className="font-mono font-semibold text-slate-700 tabular-nums">
                  {usedPercent}% usato
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className={`h-full transition-all ${
                    isLow ? 'bg-amber-500' : 'bg-blue-700'
                  }`}
                  style={{ width: `${usedPercent}%` }}
                />
              </div>
            </div>
          )}

          {/* Configurazione Budget */}
          <form
            onSubmit={handleBudgetSubmit}
            className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="ai-budget-input"
                className="text-xs font-semibold text-slate-800"
              >
                Imposta budget crediti disponibili (1 credito per richiesta AI)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_BUDGET_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={isSaving}
                    onClick={() => void saveBudget(preset)}
                    className={`rounded-md border px-2 py-0.5 font-mono text-xs font-semibold transition-colors cursor-pointer ${
                      budget === preset
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                id="ai-budget-input"
                type="number"
                min={0}
                max={1000000}
                value={budgetInput}
                onChange={(e) => setBudgetInput(e.target.value)}
                placeholder="Es. 100 (lascia vuoto per solo conteggio)"
                className="flex-1 min-w-[180px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              />
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
              >
                {savedNotice ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>Salvato</span>
                  </>
                ) : (
                  <span>Salva budget</span>
                )}
              </button>
              <button
                type="button"
                disabled={isSaving || totalCalls === 0}
                onClick={() => void handleResetCounters()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Azzera consumi</span>
              </button>
            </div>

            {errorMsg && (
              <p className="text-xs font-medium text-rose-700">{errorMsg}</p>
            )}
          </form>

          {/* Dettaglio per funzione */}
          <div className="space-y-2">
            <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
              <Sparkles className="h-3.5 w-3.5 text-blue-700" />
              <span>Consumo per funzionalità</span>
            </h3>
            <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
              {CATEGORY_LABELS.map((cat) => {
                const bucket = usage?.byCategory?.[cat.id] || {
                  calls: 0,
                  promptTokens: 0,
                  candidatesTokens: 0,
                  totalTokens: 0,
                };
                return (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                  >
                    <span className="font-semibold text-slate-800">
                      {cat.label}
                    </span>
                    <div className="flex items-center gap-4 font-mono text-slate-600 tabular-nums">
                      <span>{bucket.calls} op.</span>
                      <span>{bucket.totalTokens.toLocaleString('it-IT')} tok.</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Registro operazioni recenti */}
          {usage && usage.recentEvents.length > 0 && (
            <div className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                <Activity className="h-3.5 w-3.5 text-blue-700" />
                <span>Ultime operazioni AI registrate</span>
              </h3>
              <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                {usage.recentEvents.slice(0, 10).map((evt) => (
                  <div
                    key={evt.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-800">
                        {evt.label}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {new Date(evt.createdAt).toLocaleString('it-IT', {
                          hour: '2-digit',
                          minute: '2-digit',
                          day: '2-digit',
                          month: '2-digit',
                        })}
                      </div>
                    </div>
                    <span className="font-mono text-[11px] font-semibold text-slate-700 tabular-nums shrink-0">
                      {evt.totalTokens.toLocaleString('it-IT')} tok.
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Nota trasparenza */}
          <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 leading-relaxed">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
            <p>
              Il contatore misura in tempo reale le operazioni AI e i token
              effettivamente consumati dalle richieste dell&rsquo;applicazione
              rispetto al budget crediti che imposti. Il saldo residuo esterno
              del tuo account o piano di fatturazione non è leggibile
              automaticamente via API.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
