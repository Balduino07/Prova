import React, { useMemo, useState } from 'react';
import { Copy, FolderOpen, RotateCcw, Search, Trash2, X } from 'lucide-react';
import type { QuizDocument, TeacherAccount } from '../types.ts';

interface RecentQuizzesDrawerProps {
  isOpen: boolean;
  account: TeacherAccount;
  history: QuizDocument[];
  onClose: () => void;
  onLoadQuiz: (quiz: QuizDocument) => void;
  onDuplicateQuiz: (quiz: QuizDocument) => void;
  onDeleteQuiz: (quizId: string) => void;
  onRecoverAll: () => void;
}

export const RecentQuizzesDrawer: React.FC<RecentQuizzesDrawerProps> = ({
  isOpen,
  account,
  history,
  onClose,
  onLoadQuiz,
  onDuplicateQuiz,
  onDeleteQuiz,
  onRecoverAll,
}) => {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.topic.toLowerCase().includes(q) ||
        item.grade.toLowerCase().includes(q)
    );
  }, [history, search]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="recent-drawer-title"
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs"
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2
              id="recent-drawer-title"
              className="font-display text-lg font-bold text-slate-900"
            >
              Verifiche Recenti
            </h2>
            <p className="text-xs text-slate-500 truncate max-w-[260px]">
              Sessione personale: {account.email}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi cronologia"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-slate-100 px-5 py-3 space-y-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cerca per argomento o titolo..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              onRecoverAll();
              onClose();
            }}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-blue-700 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100 transition-colors cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Recupera tutte in Verifiche di Balduino</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {filtered.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center">
              <p className="text-sm font-semibold text-slate-800">
                {history.length === 0
                  ? 'Nessuna verifica salvata ancora'
                  : 'Nessun risultato trovato'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {history.length === 0
                  ? 'Le verifiche che generi vengono salvate automaticamente qui per riaprirle in qualsiasi momento.'
                  : 'Prova a cercare con un’altra parola chiave.'}
              </p>
            </div>
          ) : (
            filtered.map((item) => {
              const dateLabel = new Date(item.updatedAt || item.createdAt).toLocaleDateString(
                'it-IT',
                {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                }
              );
              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 hover:border-slate-300 transition-colors"
                >
                  <div className="text-xs text-slate-500">
                    <span>{dateLabel}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="tabular-nums">{item.questions.length} quesiti</span>
                    <span aria-hidden="true"> · </span>
                    <span>{item.difficulty}</span>
                  </div>
                  <h3 className="mt-1 text-sm font-bold text-slate-900 leading-snug">
                    {item.title}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600 truncate">
                    {item.grade}
                  </p>

                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onLoadQuiz(item);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      <span>Riapri</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateQuiz(item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>Duplica</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteQuiz(item.id)}
                      aria-label="Elimina verifica dalla cronologia"
                      className="ml-auto rounded-lg p-1.5 text-rose-700 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
