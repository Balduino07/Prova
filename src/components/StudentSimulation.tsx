import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Pause,
  Play,
  RotateCcw,
  Send,
  XCircle,
} from 'lucide-react';
import type { QuizDocument } from '../types.ts';
import {
  isStudentColumnAnswerCorrect,
  resolveColumnCalculationSpec,
} from '../utils/columnMath.ts';
import { ColumnCalculationGrid } from './ColumnCalculationGrid.tsx';
import { QuestionMediaDisplay } from './QuestionMediaDisplay.tsx';

interface StudentSimulationProps {
  quiz: QuizDocument;
  onExitSimulation: () => void;
}

function formatSeconds(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const StudentSimulation: React.FC<StudentSimulationProps> = ({
  quiz,
  onExitSimulation,
}) => {
  const [studentName, setStudentName] = useState('Alunno di Prova');
  const [answers, setAnswers] = useState<Record<string, number | string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [timerRunning, setTimerRunning] = useState(true);

  useEffect(() => {
    setAnswers({});
    setSubmitted(false);
    setValidationError(null);
    setElapsedSeconds(0);
    setTimerRunning(true);
  }, [quiz.id]);

  useEffect(() => {
    if (!timerRunning || submitted) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, submitted]);

  const answeredCount = quiz.questions.filter((q) => {
    const val = answers[q.id];
    if (q.type === 'open' || q.type === 'column_calculation') {
      return typeof val === 'string' && val.trim().length > 0;
    }
    return typeof val === 'number';
  }).length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const missing = quiz.questions.filter((q) => {
      if (!q.required) return false;
      const val = answers[q.id];
      if (q.type === 'open' || q.type === 'column_calculation') {
        return typeof val !== 'string' || !val.trim();
      }
      return typeof val !== 'number';
    });

    if (missing.length > 0) {
      setValidationError(
        `Rispondi a tutte le domande obbligatorie (*): mancano ${missing.length} quesiti.`
      );
      const el = document.getElementById(`sim-q-${missing[0].id}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    setValidationError(null);
    setSubmitted(true);
    setTimerRunning(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRetry = () => {
    setAnswers({});
    setSubmitted(false);
    setValidationError(null);
    setElapsedSeconds(0);
    setTimerRunning(true);
  };

  const isQuestionAutoGradable = (q: QuizDocument['questions'][number]) =>
    q.type !== 'open' &&
    !(q.type === 'column_calculation' && !q.correctAnswerText?.trim());

  const autoGradableQuestions = quiz.questions.filter(isQuestionAutoGradable);
  const openQuestionsCount = quiz.questions.filter(
    (q) => !isQuestionAutoGradable(q)
  ).length;

  const maxAutoScore = autoGradableQuestions.reduce((acc, q) => acc + q.points, 0);
  const earnedAutoScore = autoGradableQuestions.reduce((acc, q) => {
    const chosen = answers[q.id];
    if (q.type === 'column_calculation') {
      return isStudentColumnAnswerCorrect(chosen, q) ? acc + q.points : acc;
    }
    return chosen === q.correctAnswerIndex ? acc + q.points : acc;
  }, 0);

  const accuracyPct =
    maxAutoScore > 0 ? Math.round((earnedAutoScore / maxAutoScore) * 100) : 100;

  return (
    <div className="space-y-5">
      {/* Barra di controllo simulazione & timer */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-blue-700">
              Modalità Simulazione Studente
            </div>
            <p className="text-xs text-slate-600">
              {submitted
                ? 'Verifica consegnata: consulta il punteggio e la revisione guidata.'
                : 'Stai testando la verifica senza soluzioni visibili.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
              <Clock className="h-4 w-4 text-slate-600" />
              <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                {formatSeconds(elapsedSeconds)}
              </span>
              {!submitted && (
                <button
                  type="button"
                  onClick={() => setTimerRunning((r) => !r)}
                  aria-label={timerRunning ? 'Metti in pausa timer' : 'Avvia timer'}
                  className="ml-1 rounded p-1 text-slate-600 hover:bg-slate-200 cursor-pointer"
                >
                  {timerRunning ? (
                    <Pause className="h-3.5 w-3.5" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                </button>
              )}
            </div>

            <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
              {answeredCount} / {quiz.questions.length} risposte
            </span>
          </div>
        </div>
      </div>

      {/* Risultato Finale dopo Consegna */}
      {submitted && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h3 className="font-display text-2xl font-bold text-slate-900">
                Risultato Simulazione · {studentName || 'Studente'}
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                Tempo impiegato:{' '}
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatSeconds(elapsedSeconds)}
                </span>
                {openQuestionsCount > 0 && (
                  <>
                    {' '}
                    · {openQuestionsCount}{' '}
                    {openQuestionsCount === 1
                      ? 'risposta aperta da valutare con rubrica'
                      : 'risposte aperte da valutare con rubrica'}
                  </>
                )}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-right">
              <div className="text-xs font-medium text-slate-500">
                Punteggio automatico
              </div>
              <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {earnedAutoScore} / {maxAutoScore} pt
              </div>
              <div className="font-mono text-xs font-semibold text-blue-700 tabular-nums">
                {accuracyPct}% di accuratezza
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Riprova Simulazione</span>
            </button>
            <button
              type="button"
              onClick={onExitSimulation}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <span>Torna a Vista Docente</span>
            </button>
          </div>
        </div>
      )}

      {/* Modulo Interattivo Studente */}
      <form
        onSubmit={handleSubmit}
        className={`space-y-4 ${quiz.uppercaseMode ? 'uppercase' : ''}`}
      >
        <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="text-xs font-medium text-slate-500">
            {quiz.grade} · {quiz.questions.length} quesiti · * Domanda obbligatoria
          </div>
          <h2 className="mt-1.5 font-display text-2xl font-bold text-slate-900">
            {quiz.title}
          </h2>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            {quiz.instructions}
          </p>

          {quiz.coverImageUrl && (
            <figure className="mt-4 overflow-hidden rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
              <img
                src={quiz.coverImageUrl}
                alt={`Illustrazione didattica per ${quiz.title}`}
                className="mx-auto max-h-72 w-full rounded-md bg-white object-contain"
              />
            </figure>
          )}

          <div className="mt-4 max-w-sm">
            <label
              htmlFor="sim-student-name"
              className="block text-xs font-semibold text-slate-700"
            >
              Nome e Cognome dell’alunno/a *
            </label>
            <input
              id="sim-student-name"
              type="text"
              required
              disabled={submitted}
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none disabled:bg-slate-50"
            />
          </div>
        </div>

        {validationError && (
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-700" />
            <span>{validationError}</span>
          </div>
        )}

        {quiz.questions.map((q, idx) => {
          const userAnswer = answers[q.id];
          const isAutoGradable = isQuestionAutoGradable(q);
          const isCorrect =
            isAutoGradable &&
            (q.type === 'column_calculation'
              ? isStudentColumnAnswerCorrect(userAnswer, q)
              : userAnswer === q.correctAnswerIndex);

          return (
            <div
              id={`sim-q-${q.id}`}
              key={q.id}
              className={`rounded-xl border bg-white p-5 ${
                submitted
                  ? isAutoGradable
                    ? isCorrect
                      ? 'border-emerald-300'
                      : 'border-rose-300'
                    : 'border-slate-300'
                  : 'border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span className="font-mono font-semibold text-slate-700 tabular-nums">
                  Domanda {idx + 1} di {quiz.questions.length}
                </span>
                <span className="font-mono font-semibold text-slate-700 tabular-nums">
                  {q.points} pt {q.required ? '· Obbligatoria *' : ''}
                </span>
              </div>

              <p className="mt-2.5 text-base font-semibold text-slate-900 leading-snug">
                {q.prompt}{' '}
                {q.required && <span className="text-rose-600">*</span>}
              </p>

              <QuestionMediaDisplay
                imageUrl={q.imageUrl}
                imageCaption={q.imageCaption}
                videoUrl={q.videoUrl}
                videoCaption={q.videoCaption}
                variant="student"
                uppercaseMode={quiz.uppercaseMode}
              />

              {q.type === 'column_calculation' ? (
                <ColumnCalculationGrid
                  spec={resolveColumnCalculationSpec(q)}
                  variant="student"
                  showSolution={submitted}
                  submitted={submitted}
                  studentAnswer={typeof userAnswer === 'string' ? userAnswer : ''}
                  onAnswerChange={(val) => setAnswers({ ...answers, [q.id]: val })}
                />
              ) : q.type === 'open' ? (
                <div className="mt-3">
                  <textarea
                    rows={3}
                    disabled={submitted}
                    value={typeof userAnswer === 'string' ? userAnswer : ''}
                    onChange={(e) =>
                      setAnswers({ ...answers, [q.id]: e.target.value })
                    }
                    placeholder="Scrivi qui la tua risposta..."
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none disabled:bg-slate-50"
                  />
                </div>
              ) : (
                <div className="mt-3 space-y-2">
                  {q.options.map((opt, optIdx) => {
                    const selected = userAnswer === optIdx;
                    const isRightOption = optIdx === q.correctAnswerIndex;

                    let optionStyle =
                      'border-slate-200 bg-white text-slate-800 hover:bg-slate-50';
                    if (!submitted && selected) {
                      optionStyle =
                        'border-blue-700 bg-blue-50/70 text-blue-950 font-medium';
                    } else if (submitted) {
                      if (isRightOption) {
                        optionStyle =
                          'border-emerald-600 bg-emerald-50 text-emerald-950 font-medium';
                      } else if (selected && !isRightOption) {
                        optionStyle =
                          'border-rose-500 bg-rose-50 text-rose-950';
                      } else {
                        optionStyle = 'border-slate-200 bg-slate-50/50 text-slate-500';
                      }
                    }

                    return (
                      <label
                        key={optIdx}
                        className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm transition-colors ${
                          submitted ? 'cursor-default' : 'cursor-pointer'
                        } ${optionStyle}`}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <input
                            type="radio"
                            name={`sim-${q.id}`}
                            disabled={submitted}
                            checked={selected}
                            onChange={() =>
                              setAnswers({ ...answers, [q.id]: optIdx })
                            }
                            className="h-4 w-4 accent-blue-700 shrink-0"
                          />
                          <span>{opt}</span>
                        </span>

                        {submitted && isRightOption && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 whitespace-nowrap shrink-0">
                            <CheckCircle2 className="h-4 w-4" />
                            <span>Risposta esatta</span>
                          </span>
                        )}
                        {submitted && selected && !isRightOption && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-800 whitespace-nowrap shrink-0">
                            <XCircle className="h-4 w-4" />
                            <span>Tua scelta</span>
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              )}

              {/* Revisione guidata degli errori post-consegna */}
              {submitted && (
                <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                    {isAutoGradable ? (
                      isCorrect ? (
                        <>
                          <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                          <span className="text-emerald-800">
                            Esatta ({q.points} pt)
                          </span>
                        </>
                      ) : (
                        <>
                          <XCircle className="h-4 w-4 text-rose-700" />
                          <span className="text-rose-800">
                            Da rivedere (0 / {q.points} pt)
                          </span>
                        </>
                      )
                    ) : (
                      <span className="text-slate-900">
                        Risposta aperta · Autovalutazione con guida docente
                      </span>
                    )}
                  </div>

                  <p className="leading-relaxed">
                    <span className="font-semibold text-slate-900">
                      Spiegazione didattica:{' '}
                    </span>
                    {q.explanation}
                  </p>

                  {q.type === 'open' && (
                    <div className="border-t border-slate-200 pt-1.5 space-y-1">
                      <p>
                        <span className="font-semibold text-slate-900">
                          Risposta modello:{' '}
                        </span>
                        {q.correctAnswerText}
                      </p>
                      {q.suggestedRubric && (
                        <p>
                          <span className="font-semibold text-slate-900">
                            Rubrica docente:{' '}
                          </span>
                          {q.suggestedRubric}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {!submitted && (
          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-800 transition-colors cursor-pointer"
            >
              <Send className="h-4 w-4" />
              <span>Consegna Verifica</span>
            </button>
          </div>
        )}
      </form>
    </div>
  );
};
