import React from 'react';
import type { QuizDocument } from '../types.ts';
import { resolveColumnCalculationSpec } from '../utils/columnMath.ts';
import { ColumnCalculationGrid } from './ColumnCalculationGrid.tsx';
import { QuestionMediaDisplay } from './QuestionMediaDisplay.tsx';

interface PrintPreviewSheetProps {
  quiz: QuizDocument | null;
  includeSolutions: boolean;
}

export const PrintPreviewSheet: React.FC<PrintPreviewSheetProps> = ({
  quiz,
  includeSolutions,
}) => {
  if (!quiz) return null;

  const totalAutoPoints = quiz.questions.reduce((acc, q) => acc + q.points, 0);

  return (
    <div
      className={`hidden print-only text-slate-900 ${
        quiz.uppercaseMode ? 'uppercase' : ''
      }`}
    >
      <header className="border-b-2 border-slate-800 pb-4 mb-5">
        <div className="flex items-baseline justify-between gap-4">
          <h1 className="font-display text-2xl font-bold">{quiz.title}</h1>
          <span className="font-mono text-xs font-semibold tabular-nums">
            Punteggio max: {totalAutoPoints} pt
          </span>
        </div>
        <p className="mt-1 text-xs text-slate-700">
          {quiz.grade} · Difficoltà {quiz.difficulty} · {quiz.questions.length}{' '}
          quesiti {includeSolutions ? '· VERSIONE DOCENTE CON SOLUZIONI' : ''}
        </p>

        {!includeSolutions && (
          <div className="mt-4 grid grid-cols-3 gap-4 border border-slate-400 p-3 text-xs">
            <div>
              <span className="font-semibold">Nome e Cognome:</span>
              <div className="mt-3 border-b border-slate-500" />
            </div>
            <div>
              <span className="font-semibold">Classe / Sezione:</span>
              <div className="mt-3 border-b border-slate-500" />
            </div>
            <div>
              <span className="font-semibold">Data e Valutazione:</span>
              <div className="mt-3 border-b border-slate-500" />
            </div>
          </div>
        )}

        <p className="mt-3 text-xs italic text-slate-700">{quiz.instructions}</p>

        {quiz.coverImageUrl && (
          <div className="mt-4 border border-slate-300 p-2 text-center">
            <img
              src={quiz.coverImageUrl}
              alt={`Illustrazione per ${quiz.title}`}
              className="mx-auto max-h-56 object-contain"
            />
          </div>
        )}
      </header>

      <div className="space-y-5">
        {quiz.questions.map((q, idx) => {
          const opts =
            q.type === 'true_false' &&
            (!Array.isArray(q.options) || q.options.length === 0)
              ? ['Vero', 'Falso']
              : Array.isArray(q.options)
                ? q.options
                : [];
          let resolvedCorrectIdx =
            typeof q.correctAnswerIndex === 'number' &&
            q.correctAnswerIndex >= 0 &&
            q.correctAnswerIndex < opts.length
              ? q.correctAnswerIndex
              : -1;
          if (resolvedCorrectIdx === -1 && q.correctAnswerText) {
            const target = q.correctAnswerText.trim().toLocaleLowerCase('it-IT');
            resolvedCorrectIdx = opts.findIndex(
              (o) => (o || '').trim().toLocaleLowerCase('it-IT') === target
            );
          }

          return (
            <div
              key={q.id}
              className="print-question-block border-b border-slate-200 pb-4"
            >
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-sm font-semibold">
                  {idx + 1}. {q.prompt}
                  {q.required !== false ? ' (*)' : ''}
                </p>
                <span className="font-mono text-xs shrink-0 tabular-nums">
                  [{Math.max(0, Number(q.points) || 0)} pt]
                </span>
              </div>

              <QuestionMediaDisplay
                imageUrl={q.imageUrl}
                imageCaption={q.imageCaption}
                videoUrl={q.videoUrl}
                videoCaption={q.videoCaption}
                variant="print"
                uppercaseMode={quiz.uppercaseMode}
              />

              {q.type === 'column_calculation' ? (
                <div className="mt-2.5 space-y-2">
                  <ColumnCalculationGrid
                    spec={resolveColumnCalculationSpec(q)}
                    variant="print"
                    showSolution={includeSolutions}
                  />
                  {includeSolutions && q.correctAnswerText?.trim() && (
                    <div className="text-xs text-slate-800">
                      <strong>Risultato:</strong> {q.correctAnswerText}
                    </div>
                  )}
                </div>
              ) : q.type === 'open' ? (
                <div className="mt-3 space-y-5">
                  {!includeSolutions ? (
                    <>
                      <div className="border-b border-slate-400 h-5" />
                      <div className="border-b border-slate-400 h-5" />
                      <div className="border-b border-slate-400 h-5" />
                    </>
                  ) : (
                    <div className="rounded border border-slate-300 bg-slate-50 p-2.5 text-xs space-y-1">
                      {q.correctAnswerText?.trim() && (
                        <div>
                          <strong>Risposta attesa:</strong> {q.correctAnswerText}
                        </div>
                      )}
                      {q.explanation?.trim() && (
                        <div>
                          <strong>Spiegazione:</strong> {q.explanation}
                        </div>
                      )}
                      {q.suggestedRubric?.trim() && (
                        <div>
                          <strong>Rubrica:</strong> {q.suggestedRubric}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <ul className="mt-2.5 space-y-1.5 pl-2">
                  {opts.map((opt, optIdx) => {
                    const isCorrect =
                      includeSolutions && optIdx === resolvedCorrectIdx;
                    const letter =
                      q.type === 'multiple_choice'
                        ? `${String.fromCharCode(65 + optIdx)}) `
                        : '';
                    return (
                      <li
                        key={optIdx}
                        className={`flex items-center gap-2 text-xs ${
                          isCorrect ? 'font-bold underline' : ''
                        }`}
                      >
                        <span className="inline-block h-3.5 w-3.5 border border-slate-700 text-center leading-3 text-[10px]">
                          {isCorrect ? 'X' : ''}
                        </span>
                        <span>
                          {letter}
                          {opt}
                          {isCorrect ? ' (Esatta)' : ''}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}

              {includeSolutions && q.type !== 'open' && q.explanation?.trim() && (
                <p className="mt-2 text-[11px] text-slate-700">
                  <strong>Spiegazione:</strong> {q.explanation}
                </p>
              )}
            </div>
          );
        })}
      </div>

      <footer className="mt-6 pt-3 border-t border-slate-300 text-[10px] text-slate-500 flex justify-between">
        <span>Veri App · di Balduino Montoneri</span>
        <span>Documento stampabile A4</span>
      </footer>
    </div>
  );
};
