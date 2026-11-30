import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  Info,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import type {
  CustomTopicGroupsStore,
  PresetSubject,
  QuestionType,
  QuizDocument,
  QuizPreset,
  QuizQuestion,
  SavePresetDestination,
  SavedPresetEntry,
  SchoolGrade,
} from '../types.ts';
import {
  findCorrespondingGroupName,
  resolveBelongingClassification,
  resolveGradesList,
  resolveSubjectsList,
  resolveTopicGroupsForScope,
} from '../utils/topicGroups.ts';
import { ColumnCalculationGrid } from './ColumnCalculationGrid.tsx';
import { QuestionEditorModal } from './QuestionEditorModal.tsx';
import { QuestionMediaDisplay } from './QuestionMediaDisplay.tsx';
import { resolveColumnCalculationSpec } from '../utils/columnMath.ts';

const NEW_GROUP_OPTION = '__new_group__';

interface TeacherEditorProps {
  quiz: QuizDocument;
  onUpdateQuiz: (next: QuizDocument) => void;
  onSaveToPreset: (destination?: SavePresetDestination) => void;
  matchedPresetLabel: string | null;
  matchedPresetGroup: string | null;
  targetSubjectLabel: PresetSubject;
  justSavedPreset: boolean;
  isSavedInPresets: boolean;
  allCandidatePresets: QuizPreset[];
  savedPresets: Record<string, SavedPresetEntry>;
  groupsStore: CustomTopicGroupsStore;
}

function getTypeDisplayName(type: QuestionType): string {
  if (type === 'multiple_choice') return 'Scelta multipla';
  if (type === 'true_false') return 'Vero / Falso';
  if (type === 'column_calculation') return 'Calcoli in colonna';
  return 'Risposta aperta';
}

export const TeacherEditor: React.FC<TeacherEditorProps> = ({
  quiz,
  onUpdateQuiz,
  onSaveToPreset,
  matchedPresetLabel,
  matchedPresetGroup,
  targetSubjectLabel,
  justSavedPreset,
  isSavedInPresets,
  allCandidatePresets,
  savedPresets,
  groupsStore,
}) => {
  const [editingQuestion, setEditingQuestion] = useState<QuizQuestion | null>(null);
  const [modalMode, setModalMode] = useState<'edit' | 'add'>('edit');
  const [editingHeader, setEditingHeader] = useState(false);

  const [destGrade, setDestGrade] = useState<SchoolGrade>(quiz.grade);
  const [destSubject, setDestSubject] = useState<PresetSubject>(targetSubjectLabel);
  const [destGroup, setDestGroup] = useState<string>('');
  const [newGroupName, setNewGroupName] = useState<string>('');

  const { grades: availableGrades } = resolveGradesList({
    allPresets: allCandidatePresets,
    savedPresets,
    groupsStore,
  });

  const gradeOptionsForSelect = availableGrades.some(
    (g) => g.value === destGrade
  )
    ? availableGrades
    : [
        ...availableGrades,
        { value: destGrade, shortLabel: destGrade },
      ];

  const { subjects: availableSubjects } = resolveSubjectsList({
    allPresets: allCandidatePresets,
    savedPresets,
    groupsStore,
  });

  const resolvedDestSubject = availableSubjects.includes(destSubject)
    ? destSubject
    : availableSubjects[0] || destSubject;

  const { groupNames: availableDestGroups } = resolveTopicGroupsForScope({
    grade: destGrade,
    subject: resolvedDestSubject,
    allPresets: allCandidatePresets,
    savedPresets,
    groupsStore,
  });
  const availableDestGroupsKey = availableDestGroups.join('\u0000');

  const autoClassification = resolveBelongingClassification({
    quiz,
    preferredGrade: quiz.grade,
    preferredSubject: targetSubjectLabel,
    groupsStore,
    mode: 'smart_auto',
  });

  useEffect(() => {
    if (matchedPresetLabel && matchedPresetGroup) {
      setDestGrade(quiz.grade);
      setDestSubject(targetSubjectLabel);
      return;
    }
    setDestGrade(autoClassification.grade);
    setDestSubject(autoClassification.subject);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quiz.id, quiz.grade, targetSubjectLabel, matchedPresetLabel, matchedPresetGroup]);

  useEffect(() => {
    if (
      matchedPresetGroup &&
      availableDestGroups.includes(matchedPresetGroup)
    ) {
      setDestGroup(matchedPresetGroup);
      setNewGroupName('');
      return;
    }

    const syntheticPreset: QuizPreset = {
      id: quiz.id,
      label: quiz.title,
      category: resolvedDestSubject,
      subject: '',
      description: '',
      config: {
        topic: quiz.topic,
        numQuestions: quiz.questions.length,
        grade: destGrade,
        difficulty: quiz.difficulty,
      },
    };
    const matchedGroup = findCorrespondingGroupName(
      syntheticPreset,
      availableDestGroups,
      quiz
    );
    if (matchedGroup) {
      setDestGroup(matchedGroup);
      setNewGroupName('');
      return;
    }

    if (
      autoClassification.grade === destGrade &&
      autoClassification.subject === resolvedDestSubject &&
      availableDestGroups.includes(autoClassification.topicGroup)
    ) {
      setDestGroup(autoClassification.topicGroup);
      setNewGroupName('');
      return;
    }

    const trimmedTopic = quiz.topic.trim() || quiz.title.trim();
    if (trimmedTopic) {
      setDestGroup(NEW_GROUP_OPTION);
      setNewGroupName(trimmedTopic);
      return;
    }

    setDestGroup(availableDestGroups[0] || NEW_GROUP_OPTION);
    setNewGroupName('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    quiz.id,
    quiz.topic,
    quiz.title,
    destGrade,
    resolvedDestSubject,
    matchedPresetGroup,
    availableDestGroupsKey,
  ]);

  const totalAutoPoints = quiz.questions.reduce((sum, q) => sum + q.points, 0);

  const updateQuestions = (nextQuestions: QuizQuestion[]) => {
    onUpdateQuiz({
      ...quiz,
      updatedAt: new Date().toISOString(),
      questions: nextQuestions,
    });
  };

  const moveQuestion = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= quiz.questions.length) return;
    const copy = [...quiz.questions];
    const [removed] = copy.splice(index, 1);
    copy.splice(target, 0, removed);
    updateQuestions(copy);
  };

  const duplicateQuestion = (index: number) => {
    const original = quiz.questions[index];
    const clone: QuizQuestion = {
      ...original,
      id: `q_copy_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      prompt: `${original.prompt} (Copia)`,
      options: [...original.options],
    };
    const copy = [...quiz.questions];
    copy.splice(index + 1, 0, clone);
    updateQuestions(copy);
  };

  const deleteQuestion = (index: number) => {
    if (quiz.questions.length <= 1) return;
    const copy = quiz.questions.filter((_, i) => i !== index);
    updateQuestions(copy);
  };

  const adjustPoints = (index: number, delta: number) => {
    const copy = quiz.questions.map((q, i) =>
      i === index
        ? { ...q, points: Math.max(0, Math.round((q.points + delta) * 2) / 2) }
        : q
    );
    updateQuestions(copy);
  };

  const openAddModal = (type: QuestionType) => {
    const newQuestion: QuizQuestion = {
      id: `q_manual_${Date.now()}`,
      type,
      prompt:
        type === 'column_calculation'
          ? 'Esegui in colonna la seguente operazione: 348 + 175 ='
          : '',
      required: true,
      points: type === 'open' ? 0 : type === 'column_calculation' ? 2 : 1,
      options:
        type === 'multiple_choice'
          ? ['Prima opzione', 'Seconda opzione', 'Terza opzione', 'Quarta opzione']
          : type === 'true_false'
            ? ['Vero', 'Falso']
            : [],
      correctAnswerIndex:
        type === 'open' || type === 'column_calculation' ? null : 0,
      correctAnswerText:
        type === 'multiple_choice'
          ? 'Prima opzione'
          : type === 'true_false'
            ? 'Vero'
            : type === 'column_calculation'
              ? '523'
              : '',
      explanation: '',
      suggestedRubric:
        type === 'open'
          ? 'Valuta correttezza del contenuto, chiarezza espositiva e uso dei termini appropriati.'
          : type === 'column_calculation'
            ? 'Valuta il corretto incolonnamento delle cifre, riporti/prestiti e il risultato finale.'
            : 'Verifica automatica tramite chiave di risposta.',
      ...(type === 'column_calculation'
        ? {
            columnCalculation: {
              operator: '+' as const,
              operands: ['348', '175'],
              result: '523',
              showPlaceHeaders: true,
              emptyGrid: false,
            },
          }
        : {}),
    };
    setModalMode('add');
    setEditingQuestion(newQuestion);
  };

  const handleSaveModal = (saved: QuizQuestion) => {
    if (modalMode === 'add') {
      updateQuestions([...quiz.questions, saved]);
    } else {
      updateQuestions(
        quiz.questions.map((q) => (q.id === saved.id ? saved : q))
      );
    }
    setEditingQuestion(null);
  };

  return (
    <div className="space-y-5">
      {/* Intestazione della Verifica */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
              {quiz.subject && (
                <>
                  <span className="font-semibold text-slate-700">
                    {quiz.subject}
                  </span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span>{quiz.grade}</span>
              <span aria-hidden="true">·</span>
              <span>Difficoltà {quiz.difficulty}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{quiz.questions.length} quesiti</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-semibold text-slate-800 tabular-nums">
                {totalAutoPoints} pt totali automatici
              </span>
              {quiz.uppercaseMode && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-blue-700">
                    MAIUSCOLO
                  </span>
                </>
              )}
              {isSavedInPresets && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-emerald-700">
                    Salvata in Verifiche di Balduino
                  </span>
                </>
              )}
            </div>

            {editingHeader ? (
              <div className="mt-3 space-y-3">
                <input
                  type="text"
                  value={quiz.title}
                  onChange={(e) =>
                    onUpdateQuiz({ ...quiz, title: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-display text-lg font-bold text-slate-900 focus:border-blue-700 focus:outline-none"
                />
                <textarea
                  rows={2}
                  value={quiz.instructions}
                  onChange={(e) =>
                    onUpdateQuiz({ ...quiz, instructions: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-blue-700 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setEditingHeader(false)}
                  className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                >
                  Fine modifica intestazione
                </button>
              </div>
            ) : (
              <>
                <h2
                  className={`mt-2 font-display text-2xl font-bold text-slate-900 ${
                    quiz.uppercaseMode ? 'uppercase' : ''
                  }`}
                >
                  {quiz.title}
                </h2>
                <p
                  className={`mt-2 text-sm text-slate-600 leading-relaxed ${
                    quiz.uppercaseMode ? 'uppercase' : ''
                  }`}
                >
                  {quiz.instructions}
                </p>
              </>
            )}

            <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2">
              <div>
                <span className="text-xs font-semibold text-slate-800">
                  {matchedPresetLabel
                    ? `Verifica salvata (${matchedPresetLabel}) · Gruppo di appartenenza:`
                    : 'Gruppo di appartenenza:'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  aria-label="Classe di destinazione"
                  value={destGrade}
                  onChange={(e) => setDestGrade(e.target.value as SchoolGrade)}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-700 focus:outline-none"
                >
                  {gradeOptionsForSelect.map((gOpt) => (
                    <option key={gOpt.value} value={gOpt.value}>
                      {gOpt.shortLabel}
                    </option>
                  ))}
                  {!gradeOptionsForSelect.some(
                    (g) => g.value === 'Scuola Primaria'
                  ) && <option value="Scuola Primaria">Generico</option>}
                </select>

                <select
                  aria-label="Materia di destinazione"
                  value={resolvedDestSubject}
                  onChange={(e) =>
                    setDestSubject(e.target.value as PresetSubject)
                  }
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-700 focus:outline-none"
                >
                  {availableSubjects.map((subj) => (
                    <option key={subj} value={subj}>
                      {subj}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Gruppo argomento di destinazione"
                  value={destGroup}
                  onChange={(e) => setDestGroup(e.target.value)}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-700 focus:outline-none"
                >
                  {availableDestGroups.map((gName) => (
                    <option key={gName} value={gName}>
                      {gName}
                    </option>
                  ))}
                  <option value={NEW_GROUP_OPTION}>
                    + Nuovo gruppo argomento...
                  </option>
                </select>
              </div>

              {destGroup === NEW_GROUP_OPTION && (
                <input
                  type="text"
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="Scrivi il nome del nuovo gruppo argomento..."
                  className="w-full rounded-md border border-blue-600 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                const chosenTopicGroup =
                  destGroup === NEW_GROUP_OPTION
                    ? newGroupName.trim() ||
                      quiz.topic.trim() ||
                      'Verifiche personalizzate'
                    : destGroup ||
                      quiz.topic.trim() ||
                      'Verifiche personalizzate';
                onSaveToPreset({
                  grade: destGrade,
                  subject: resolvedDestSubject,
                  topicGroup: chosenTopicGroup,
                });
                if (destGroup === NEW_GROUP_OPTION && chosenTopicGroup) {
                  setDestGroup(chosenTopicGroup);
                  setNewGroupName('');
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                justSavedPreset
                  ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                  : 'bg-blue-700 text-white hover:bg-blue-800'
              }`}
            >
              {justSavedPreset ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Salvato nel gruppo</span>
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" />
                  <span>Salva nel gruppo</span>
                </>
              )}
            </button>

            {!editingHeader && (
              <button
                type="button"
                onClick={() => setEditingHeader(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>Modifica titolo</span>
              </button>
            )}
          </div>
        </div>

        {quiz.coverImageUrl && (
          <div className="mt-4 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold text-slate-700">
                Illustrazione allegata alla scheda verifica
              </span>
              <button
                type="button"
                onClick={() => onUpdateQuiz({ ...quiz, coverImageUrl: undefined })}
                className="text-xs font-semibold text-rose-700 hover:underline cursor-pointer"
              >
                Rimuovi illustrazione
              </button>
            </div>
            <img
              src={quiz.coverImageUrl}
              alt={`Illustrazione didattica per ${quiz.title}`}
              className="max-h-64 w-full rounded-md object-contain bg-white"
            />
          </div>
        )}
      </div>

      {/* Lista Quesiti */}
      <div className="space-y-4">
        {quiz.questions.map((q, idx) => (
          <article
            key={q.id}
            className="rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300"
          >
            {/* Riga superiore: indice, tipologia, punteggio rapido, azioni */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-slate-100 px-1.5 font-mono font-semibold text-slate-800 tabular-nums">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-semibold text-slate-700">
                  {getTypeDisplayName(q.type)}
                </span>
                {q.required && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-rose-700">Obbligatoria *</span>
                  </>
                )}
                {q.imageUrl && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-blue-700">Con immagine</span>
                  </>
                )}
                {q.videoUrl && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-blue-700">Con video</span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Modifica rapida punteggio */}
                <div
                  className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50"
                  aria-label={`Punteggio domanda ${idx + 1}`}
                >
                  <button
                    type="button"
                    onClick={() => adjustPoints(idx, -0.5)}
                    title="Diminuisci punteggio"
                    className="px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200/70 rounded-l-lg cursor-pointer"
                  >
                    -
                  </button>
                  <span className="px-2 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                    {q.points} pt
                  </span>
                  <button
                    type="button"
                    onClick={() => adjustPoints(idx, 0.5)}
                    title="Aumenta punteggio"
                    className="px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200/70 rounded-r-lg cursor-pointer"
                  >
                    +
                  </button>
                </div>

                {/* Pulsanti di gestione */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveQuestion(idx, -1)}
                    disabled={idx === 0}
                    title="Sposta su"
                    aria-label="Sposta su"
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveQuestion(idx, 1)}
                    disabled={idx === quiz.questions.length - 1}
                    title="Sposta giù"
                    aria-label="Sposta giù"
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateQuestion(idx)}
                    title="Duplica domanda"
                    aria-label="Duplica domanda"
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setModalMode('edit');
                      setEditingQuestion(q);
                    }}
                    title="Modifica domanda"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>Modifica</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteQuestion(idx)}
                    disabled={quiz.questions.length <= 1}
                    title="Elimina domanda"
                    aria-label="Elimina domanda"
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-rose-700 hover:bg-rose-50 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Testo della domanda */}
            <h3
              className={`mt-3.5 text-base font-semibold text-slate-900 leading-snug ${
                quiz.uppercaseMode ? 'uppercase' : ''
              }`}
            >
              {q.prompt}
            </h3>

            {/* Immagini o Video allegati alla domanda */}
            <QuestionMediaDisplay
              imageUrl={q.imageUrl}
              imageCaption={q.imageCaption}
              videoUrl={q.videoUrl}
              videoCaption={q.videoCaption}
              variant="teacher"
              uppercaseMode={quiz.uppercaseMode}
            />

            {/* Opzioni, Risposta Aperta o Griglia Calcoli in Colonna */}
            {q.type === 'column_calculation' ? (
              <div className="mt-3 space-y-2.5">
                <ColumnCalculationGrid
                  spec={resolveColumnCalculationSpec(q)}
                  variant="teacher"
                  showSolution
                />
                {q.correctAnswerText?.trim() && (
                  <div className="text-xs text-emerald-900 font-semibold">
                    Risultato atteso: <span className="font-mono">{q.correctAnswerText}</span>
                  </div>
                )}
              </div>
            ) : q.type === 'open' ? (
              <div
                className={`mt-3 space-y-2.5 ${
                  quiz.uppercaseMode ? 'uppercase' : ''
                }`}
              >
                <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3.5 py-3 text-xs text-slate-500">
                  Spazio per la risposta estesa dello studente
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-700">
                  <div className="font-semibold text-slate-900">
                    Risposta modello attesa:
                  </div>
                  <p className="mt-0.5 leading-relaxed">{q.correctAnswerText}</p>
                  {q.suggestedRubric && (
                    <div className="mt-2 border-t border-slate-200 pt-2">
                      <span className="font-semibold text-slate-900">
                        Rubrica di valutazione:{' '}
                      </span>
                      <span>{q.suggestedRubric}</span>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <ul
                className={`mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 ${
                  quiz.uppercaseMode ? 'uppercase' : ''
                }`}
              >
                {q.options.map((opt, optIdx) => {
                  const isCorrect = optIdx === q.correctAnswerIndex;
                  const letter =
                    q.type === 'multiple_choice'
                      ? `${String.fromCharCode(65 + optIdx)}. `
                      : '';
                  return (
                    <li
                      key={optIdx}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm ${
                        isCorrect
                          ? 'border-emerald-700/40 bg-emerald-50/80 text-emerald-950 font-medium'
                          : 'border-slate-200 bg-slate-50/40 text-slate-700'
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="font-mono text-xs text-slate-500">
                          {letter}
                        </span>
                        {opt}
                      </span>
                      {isCorrect && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 whitespace-nowrap shrink-0">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Esatta</span>
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Spiegazione didattica */}
            <div
              className={`mt-3 flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2.5 text-xs text-slate-700 ${
                quiz.uppercaseMode ? 'uppercase' : ''
              }`}
            >
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-700" />
              <div>
                <span className="font-semibold text-slate-900">
                  Spiegazione didattica:{' '}
                </span>
                <span>{q.explanation}</span>
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* Pulsante Aggiungi domanda manuale */}
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-slate-900">
              Aggiungi domanda manuale
            </div>
            <div className="text-xs text-slate-600">
              Inserisci un ulteriore quesito personalizzato nella verifica.
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openAddModal('multiple_choice')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 text-blue-700" />
              <span>Scelta multipla</span>
            </button>
            <button
              type="button"
              onClick={() => openAddModal('true_false')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 text-blue-700" />
              <span>Vero / Falso</span>
            </button>
            <button
              type="button"
              onClick={() => openAddModal('open')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 text-blue-700" />
              <span>Risposta aperta</span>
            </button>
            <button
              type="button"
              onClick={() => openAddModal('column_calculation')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 text-blue-700" />
              <span>Calcoli in colonna</span>
            </button>
          </div>
        </div>
      </div>

      <QuestionEditorModal
        isOpen={Boolean(editingQuestion)}
        question={editingQuestion}
        mode={modalMode}
        onClose={() => setEditingQuestion(null)}
        onSave={handleSaveModal}
      />
    </div>
  );
};
