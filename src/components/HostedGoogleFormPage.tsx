import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Send,
  XCircle,
} from 'lucide-react';
import type { QuizDocument } from '../types.ts';
import {
  isStudentColumnAnswerCorrect,
  resolveColumnCalculationSpec,
} from '../utils/columnMath.ts';
import { loadHostedFormFromFirestore } from '../lib/firestoreQuizzes.ts';
import {
  loadHostedFormBackup,
  parseSharedQuizWithMeta,
} from '../utils/exporters.ts';
import { ColumnCalculationGrid } from './ColumnCalculationGrid.tsx';
import { QuestionMediaDisplay } from './QuestionMediaDisplay.tsx';

interface HostedGoogleFormPageProps {
  formId: string;
  initialQuiz?: QuizDocument | null;
  initialTeacherEmail?: string;
  onCloseEmbedded?: () => void;
}

function readUrlSharedQuiz(): { quiz: QuizDocument; teacherEmail: string } | null {
  if (typeof window === 'undefined') return null;
  const rawHash = window.location.hash || '';
  if (rawHash.startsWith('#m=')) {
    const fromHash = parseSharedQuizWithMeta(rawHash.slice(3));
    if (fromHash) return fromHash;
  }
  const hashParams = new URLSearchParams(rawHash.replace(/^#/, ''));
  const hashM = hashParams.get('m');
  if (hashM) {
    const fromHashParam = parseSharedQuizWithMeta(hashM);
    if (fromHashParam) return fromHashParam;
  }
  const param = new URLSearchParams(window.location.search).get('m');
  return param ? parseSharedQuizWithMeta(param) : null;
}

export const HostedGoogleFormPage: React.FC<HostedGoogleFormPageProps> = ({
  formId,
  initialQuiz = null,
  initialTeacherEmail = '',
  onCloseEmbedded,
}) => {
  const initialSharedFromUrl = React.useMemo(
    () => (initialQuiz ? null : readUrlSharedQuiz()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [formId]
  );

  const [quiz, setQuiz] = useState<QuizDocument | null>(
    () => initialQuiz || initialSharedFromUrl?.quiz || null
  );
  const [teacherEmail, setTeacherEmail] = useState<string>(
    () => initialTeacherEmail || initialSharedFromUrl?.teacherEmail || ''
  );
  const [loading, setLoading] = useState(
    () => !initialQuiz && !initialSharedFromUrl?.quiz
  );
  const [notFound, setNotFound] = useState(false);

  const [studentName, setStudentName] = useState('');
  const [studentClass, setStudentClass] = useState('');
  const [answers, setAnswers] = useState<Record<string, number | string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [resetCount, setResetCount] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const containerRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialQuiz) {
      setQuiz(initialQuiz);
      setTeacherEmail(initialTeacherEmail);
      setLoading(false);
      setNotFound(false);
      return;
    }

    let active = true;
    const urlFallback = readUrlSharedQuiz();

    const mergeMediaFromStoredQuiz = (
      baseQuiz: QuizDocument,
      storedQuiz?: QuizDocument | null
    ): QuizDocument => {
      if (!storedQuiz || !Array.isArray(storedQuiz.questions)) return baseQuiz;
      return {
        ...baseQuiz,
        coverImageUrl: baseQuiz.coverImageUrl || storedQuiz.coverImageUrl,
        questions: baseQuiz.questions.map((q, idx) => {
          const match = storedQuiz.questions[idx];
          if (!match) return q;
          return {
            ...q,
            imageUrl: q.imageUrl || match.imageUrl,
            videoUrl: q.videoUrl || match.videoUrl,
          };
        }),
      };
    };

    if (urlFallback) {
      setQuiz(urlFallback.quiz);
      if (urlFallback.teacherEmail) {
        setTeacherEmail(urlFallback.teacherEmail);
      }
      setLoading(false);
      setNotFound(false);
    } else {
      setLoading(true);
    }

    fetch(`/api/forms/${encodeURIComponent(formId)}`)
      .then((res) => {
        if (!res.ok) throw new Error('NOT_FOUND');
        return res.json();
      })
      .then((data) => {
        if (!active) return;
        if (!data?.quiz || !Array.isArray(data.quiz.questions)) {
          throw new Error('NOT_FOUND');
        }
        setQuiz(
          urlFallback?.quiz
            ? mergeMediaFromStoredQuiz(urlFallback.quiz, data.quiz)
            : data.quiz
        );
        setTeacherEmail(urlFallback?.teacherEmail || data.teacherEmail || '');
        setLoading(false);
        setNotFound(false);
      })
      .catch(async () => {
        if (!active) return;
        const backup = loadHostedFormBackup(formId);
        if (backup?.quiz) {
          setQuiz(
            urlFallback?.quiz
              ? mergeMediaFromStoredQuiz(urlFallback.quiz, backup.quiz)
              : backup.quiz
          );
          setTeacherEmail(urlFallback?.teacherEmail || backup.teacherEmail || '');
          setLoading(false);
          return;
        }
        try {
          const cloudForm = await loadHostedFormFromFirestore(formId);
          if (!active) return;
          if (cloudForm?.quiz) {
            setQuiz(
              urlFallback?.quiz
                ? mergeMediaFromStoredQuiz(urlFallback.quiz, cloudForm.quiz)
                : cloudForm.quiz
            );
            setTeacherEmail(
              urlFallback?.teacherEmail || cloudForm.teacherLabel || ''
            );
            setLoading(false);
            return;
          }
        } catch {
          // ignore Firestore lookup error and fall back
        }
        if (!active) return;
        if (urlFallback?.quiz) {
          setQuiz(urlFallback.quiz);
          setTeacherEmail(urlFallback.teacherEmail || '');
        } else {
          setNotFound(true);
        }
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [formId, initialQuiz, initialTeacherEmail]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-8 text-center text-sm text-slate-600">
          Caricamento modulo autovalutante...
        </div>
      </div>
    );
  }

  if (notFound || !quiz) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center space-y-4">
          <h1 className="font-display text-xl font-bold text-slate-900">
            Modulo non disponibile
          </h1>
          <p className="text-sm text-slate-600">
            Questo modulo non è stato trovato nella sessione corrente. Torna
            all’editor per rigenerarlo.
          </p>
          <a
            href="/"
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Torna a Veri App</span>
          </a>
        </div>
      </div>
    );
  }

  const isQuestionAuto = (q: QuizDocument['questions'][number]) =>
    q.type !== 'open' &&
    !(q.type === 'column_calculation' && !q.correctAnswerText?.trim());

  const autoQuestions = quiz.questions.filter(isQuestionAuto);
  const maxAutoScore = autoQuestions.reduce((acc, q) => acc + q.points, 0);
  const earnedScore = autoQuestions.reduce((acc, q) => {
    if (q.type === 'column_calculation') {
      return isStudentColumnAnswerCorrect(answers[q.id], q)
        ? acc + q.points
        : acc;
    }
    return answers[q.id] === q.correctAnswerIndex ? acc + q.points : acc;
  }, 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentName.trim()) {
      setErrorMsg('Inserisci Nome e Cognome prima di inviare la verifica.');
      return;
    }
    const missing = quiz.questions.filter((q) => {
      if (!q.required) return false;
      const val = answers[q.id];
      if (q.type === 'open' || q.type === 'column_calculation') {
        return typeof val !== 'string' || !val.trim();
      }
      return typeof val !== 'number';
    });

    if (missing.length > 0) {
      setErrorMsg(
        `Completa tutte le domande obbligatorie (*): mancano ${missing.length} risposte.`
      );
      return;
    }

    setErrorMsg(null);
    setSubmitted(true);
    if (containerRef.current) {
      containerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div
      ref={containerRef}
      className={`${
        onCloseEmbedded ? 'h-full overflow-y-auto' : 'min-h-screen'
      } bg-slate-100 py-8 px-4`}
    >
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="flex items-center justify-between text-xs text-slate-600">
          {onCloseEmbedded ? (
            <button
              type="button"
              onClick={onCloseEmbedded}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Torna a Veri App</span>
            </button>
          ) : (
            <a
              href="/"
              className="inline-flex items-center gap-1.5 font-semibold text-slate-700 hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Torna all’Editor Docente</span>
            </a>
          )}
          <span>Modulo Autovalutante · {teacherEmail || 'Docente'}</span>
        </div>

        {/* Scheda intestazione stile Google Moduli */}
        <div
          className={`overflow-hidden rounded-xl border border-slate-200 bg-white ${
            quiz.uppercaseMode ? 'uppercase' : ''
          }`}
        >
          <div className="h-2.5 bg-blue-700" />
          <div className="p-6">
            <h1 className="font-display text-2xl font-bold text-slate-900">
              {quiz.title}
            </h1>
            <p className="mt-2 text-sm text-slate-700 leading-relaxed">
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
            <div className="mt-4 border-t border-slate-100 pt-3 text-xs font-medium text-rose-700">
              * Indica una domanda obbligatoria
            </div>
          </div>
        </div>

        {submitted && (
          <div className="rounded-xl border border-emerald-700/30 bg-white p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs font-semibold text-emerald-800">
                  Risposta registrata
                </div>
                <h2 className="mt-1 font-display text-xl font-bold text-slate-900">
                  Punteggio automatico di {studentName}
                  {studentClass ? ` (${studentClass})` : ''}
                </h2>
              </div>
              <div className="rounded-lg bg-emerald-50 px-4 py-2.5 text-right">
                <div className="font-mono text-2xl font-bold text-emerald-900 tabular-nums">
                  {earnedScore} / {maxAutoScore} pt
                </div>
              </div>
            </div>
            <p className="text-xs text-slate-600">
              Qui sotto puoi consultare le risposte esatte e le spiegazioni
              didattiche per ogni quesito.
            </p>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className={`space-y-4 ${quiz.uppercaseMode ? 'uppercase' : ''}`}
        >
          {/* Dati alunno */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-900">
                  Nome e Cognome dell’alunno/a{' '}
                  <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  disabled={submitted}
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="La tua risposta"
                  className="mt-2 w-full border-b border-slate-300 py-1.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none disabled:bg-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-900">
                  Classe e Sezione
                </label>
                <input
                  type="text"
                  disabled={submitted}
                  value={studentClass}
                  onChange={(e) => setStudentClass(e.target.value)}
                  placeholder="Es. 5ª A"
                  className="mt-2 w-full border-b border-slate-300 py-1.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none disabled:bg-transparent"
                />
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-700" />
              <span>{errorMsg}</span>
            </div>
          )}

          {quiz.questions.map((q, idx) => {
            const val = answers[q.id];
            const isAuto = isQuestionAuto(q);
            const isCorrect =
              isAuto &&
              (q.type === 'column_calculation'
                ? isStudentColumnAnswerCorrect(val, q)
                : val === q.correctAnswerIndex);

            return (
              <div
                key={q.id}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="text-sm font-semibold text-slate-900 leading-snug">
                    {idx + 1}. {q.prompt}{' '}
                    {q.required && <span className="text-rose-600">*</span>}
                  </div>
                  <span className="font-mono text-xs font-semibold text-slate-500 whitespace-nowrap shrink-0 tabular-nums">
                    {q.points} punti
                  </span>
                </div>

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
                    key={`${q.id}-${resetCount}`}
                    spec={resolveColumnCalculationSpec(q)}
                    variant="student"
                    showSolution={submitted}
                    submitted={submitted}
                    studentAnswer={typeof val === 'string' ? val : ''}
                    onAnswerChange={(nextVal) =>
                      setAnswers({ ...answers, [q.id]: nextVal })
                    }
                  />
                ) : q.type === 'open' ? (
                  <textarea
                    rows={3}
                    disabled={submitted}
                    value={typeof val === 'string' ? val : ''}
                    onChange={(e) =>
                      setAnswers({ ...answers, [q.id]: e.target.value })
                    }
                    placeholder="La tua risposta"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none disabled:bg-slate-50"
                  />
                ) : (
                  <div className="space-y-2">
                    {q.options.map((opt, optIdx) => {
                      const selected = val === optIdx;
                      const right = optIdx === q.correctAnswerIndex;
                      return (
                        <label
                          key={optIdx}
                          className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm ${
                            submitted
                              ? right
                                ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-medium'
                                : selected
                                  ? 'border-rose-400 bg-rose-50 text-rose-950'
                                  : 'border-slate-200 text-slate-600'
                              : selected
                                ? 'border-blue-700 bg-blue-50/70 text-blue-950 font-medium cursor-pointer'
                                : 'border-slate-200 hover:bg-slate-50 cursor-pointer'
                          }`}
                        >
                          <span className="flex items-center gap-3">
                            <input
                              type="radio"
                              name={`hosted-${q.id}`}
                              disabled={submitted}
                              checked={selected}
                              onChange={() =>
                                setAnswers({ ...answers, [q.id]: optIdx })
                              }
                              className="h-4 w-4 accent-blue-700"
                            />
                            <span>{opt}</span>
                          </span>
                          {submitted && right && (
                            <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                          )}
                          {submitted && selected && !right && (
                            <XCircle className="h-4 w-4 text-rose-700 shrink-0" />
                          )}
                        </label>
                      );
                    })}
                  </div>
                )}

                {submitted && (
                  <div className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700 space-y-1">
                    <div className="font-semibold text-slate-900">
                      {isAuto
                        ? isCorrect
                          ? 'Feedback risposta esatta:'
                          : 'Feedback didattico:'
                        : 'Guida per la correzione:'}
                    </div>
                    <p>{q.explanation}</p>
                    {q.type === 'open' && q.suggestedRubric && (
                      <p className="text-slate-600">
                        Criterio docente: {q.suggestedRubric}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {!submitted && (
            <div className="flex items-center justify-between pt-2">
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer"
              >
                <Send className="h-4 w-4" />
                <span>Invia</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAnswers({});
                  setErrorMsg(null);
                  setResetCount((c) => c + 1);
                }}
                className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
              >
                Cancella modulo
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
};
