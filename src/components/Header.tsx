import React from 'react';
import { Coins, UserCircle2 } from 'lucide-react';
import type { AiUsageSummary, TeacherAccount } from '../types.ts';

interface HeaderProps {
  account: TeacherAccount;
  historyCount: number;
  hasQuiz: boolean;
  aiUsage?: AiUsageSummary | null;
  onNavigateSection: (section: 'config' | 'preview' | 'export') => void;
  onOpenImages: () => void;
  onOpenChat: () => void;
  onOpenCredits: () => void;
  onOpenAuth: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  account,
  hasQuiz,
  aiUsage,
  onNavigateSection,
  onOpenImages,
  onOpenChat,
  onOpenCredits,
  onOpenAuth,
}) => {
  const hasBudget =
    aiUsage?.budgetCredits !== null &&
    aiUsage?.budgetCredits !== undefined &&
    aiUsage?.remainingCredits !== null &&
    aiUsage?.remainingCredits !== undefined;
  const isLowCredits = Boolean(
    hasBudget &&
      aiUsage!.budgetCredits! > 0 &&
      aiUsage!.remainingCredits! <= Math.max(3, Math.ceil(aiUsage!.budgetCredits! * 0.2))
  );

  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-6 px-4 py-3 sm:px-6 lg:px-8">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onNavigateSection('config');
          }}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700"
        >
          Veri App
        </a>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          aria-label="Navigazione principale"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
        >
          <button
            type="button"
            onClick={() => onNavigateSection('config')}
            className="whitespace-nowrap shrink-0 py-1 hover:text-slate-900 hover:underline underline-offset-4 transition-colors cursor-pointer"
          >
            Configura
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('preview')}
            disabled={!hasQuiz}
            className="whitespace-nowrap shrink-0 py-1 hover:text-slate-900 hover:underline underline-offset-4 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            Anteprima
          </button>
          <button
            type="button"
            onClick={onOpenImages}
            className="whitespace-nowrap shrink-0 py-1 hover:text-slate-900 hover:underline underline-offset-4 transition-colors cursor-pointer"
          >
            Immagini
          </button>
          <button
            type="button"
            onClick={onOpenChat}
            className="whitespace-nowrap shrink-0 py-1 hover:text-slate-900 hover:underline underline-offset-4 transition-colors cursor-pointer"
          >
            Assistente AI
          </button>
        </nav>

        {/* Zone 3: Credits meter + primary account action */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenCredits}
            title="Visualizza crediti rimanenti e consumi AI"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isLowCredits
                ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50 hover:border-slate-400'
            }`}
          >
            <Coins
              className={`h-4 w-4 shrink-0 ${
                isLowCredits ? 'text-amber-600' : 'text-blue-700'
              }`}
            />
            <span className="font-mono tabular-nums">
              {hasBudget
                ? `Crediti: ${aiUsage!.remainingCredits}/${aiUsage!.budgetCredits}`
                : `Crediti AI (${aiUsage?.totalCalls ?? 0})`}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenAuth}
            title={`Account docente attivo: ${account.email}`}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 hover:border-slate-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            <UserCircle2 className="h-4 w-4 text-blue-700 shrink-0" />
            <span className="max-w-[160px] truncate">{account.name}</span>
          </button>
        </div>
      </div>
    </header>
  );
};
