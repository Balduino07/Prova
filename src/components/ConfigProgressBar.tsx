import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Circle,
  Loader2,
  Wand2,
} from 'lucide-react';
import { ALL_QUESTION_TYPES, getActiveQuestionTypes } from '../data/presets.ts';
import type { QuestionType, QuizConfig } from '../types.ts';

interface ConfigProgressBarProps {
  config: QuizConfig;
  isGenerating: boolean;
  hasGeneratedQuiz: boolean;
  onFocusStep: (elementId: string, focusInputId?: string) => void;
  onGenerate: () => void;
}

function getShortGrade(grade: string): string {
  if (grade.includes('Classe')) {
    return grade.replace('Scuola Primaria · ', '');
  }
  return 'Primaria';
}

function getShortTypesLabel(config: QuizConfig): string {
  const active = getActiveQuestionTypes(config);
  if (active.length >= ALL_QUESTION_TYPES.length) return 'Mista (tutte)';
  const labelMap: Record<QuestionType, string> = {
    multiple_choice: 'Scelta multipla',
    true_false: 'Vero / Falso',
    open: 'Risposta aperta',
  };
  return active.map((t) => labelMap[t]).join(' + ');
}

export const ConfigProgressBar: React.FC<ConfigProgressBarProps> = ({
  config,
  isGenerating,
  hasGeneratedQuiz,
  onFocusStep,
  onGenerate,
}) => {
  const docs =
    config.sourceDocuments && config.sourceDocuments.length > 0
      ? config.sourceDocuments
      : config.sourceDocument
        ? [config.sourceDocument]
        : [];
  const hasTopic = config.topic.trim().length >= 2;
  const hasDocument = docs.length > 0;
  const hasStepOneReady = hasTopic || hasDocument;
  const hasGradeAndCount =
    Boolean(config.grade) &&
    config.numQuestions >= 1 &&
    config.numQuestions <= 30;
  const hasLevelAndType =
    Boolean(config.difficulty) && Boolean(config.questionTypeMode);
  const hasValidScoring =
    Number.isFinite(config.scoringGrid.multipleChoicePoints) &&
    config.scoringGrid.multipleChoicePoints >= 0 &&
    Number.isFinite(config.scoringGrid.trueFalsePoints) &&
    config.scoringGrid.trueFalsePoints >= 0 &&
    Number.isFinite(config.scoringGrid.openQuestionPoints) &&
    config.scoringGrid.openQuestionPoints >= 0;

  const subjectPrefix = config.subject ? `${config.subject} · ` : '';

  const steps = [
    {
      id: 'argomento',
      index: '01',
      label: 'Argomento o documenti',
      detail: hasTopic
        ? `${subjectPrefix}${config.topic.trim()}`
        : hasDocument
          ? docs.length === 1
            ? `Documento: ${docs[0].fileName}`
            : `${docs.length} documenti allegati`
          : 'Obbligatorio per generare',
      completed: hasStepOneReady,
      requiredMissing: !hasStepOneReady,
      targetSectionId: 'step-argomento',
      focusInputId: 'topic-input',
    },
    {
      id: 'classe',
      index: '02',
      label: 'Materia, classe e quesiti',
      detail: `${subjectPrefix}${getShortGrade(config.grade)} · ${config.numQuestions} quesiti`,
      completed: hasGradeAndCount,
      requiredMissing: !hasGradeAndCount,
      targetSectionId: 'step-classe',
      focusInputId: 'num-questions-range',
    },
    {
      id: 'tipologia',
      index: '03',
      label: 'Difficoltà e tipologia',
      detail: `${config.difficulty} · ${getShortTypesLabel(config)}${config.uppercaseMode ? ' · MAIUSCOLO' : ''}`,
      completed: hasLevelAndType,
      requiredMissing: !hasLevelAndType,
      targetSectionId: 'step-tipologia',
      focusInputId: undefined,
    },
    {
      id: 'punteggio',
      index: '04',
      label: 'Griglia punteggio',
      detail: `${config.scoringGrid.multipleChoicePoints} / ${config.scoringGrid.trueFalsePoints} / ${config.scoringGrid.openQuestionPoints} pt`,
      completed: hasValidScoring,
      requiredMissing: !hasValidScoring,
      targetSectionId: 'step-punteggio',
      focusInputId: 'pts-mc',
    },
  ];

  const completedCount = steps.filter((s) => s.completed).length;
  const percentage = Math.round((completedCount / steps.length) * 100);
  const isReadyToGenerate = completedCount === steps.length;

  let statusMessage =
    'Inserisci l’argomento didattico o allega un documento per sbloccare la generazione.';
  if (isGenerating) {
    statusMessage = 'Generazione della verifica con Intelligenza Artificiale in corso...';
  } else if (isReadyToGenerate && hasGeneratedQuiz) {
    statusMessage = 'Configurazione completa · Verifica generata e pronta per modifica o esportazione.';
  } else if (isReadyToGenerate) {
    statusMessage = 'Configurazione completa · Tutti i passaggi pronti per generare la verifica.';
  } else if (!hasStepOneReady) {
    statusMessage =
      'Inserisci l’argomento didattico oppure carica un documento (Passo 01) per generare la verifica.';
  }

  return (
    <section
      aria-label="Avanzamento configurazione verifica"
      className="no-print border-b border-slate-200 bg-slate-50/90"
    >
      <div className="mx-auto max-w-[1440px] px-4 py-3 sm:px-6 lg:px-8 space-y-2.5">
        {/* Riga superiore: stato configurazione, percentuale e azione rapida */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            {isGenerating ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-blue-700" />
            ) : isReadyToGenerate ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-blue-700" />
            )}
            <p className="text-xs font-semibold text-slate-800 truncate">
              {statusMessage}
            </p>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="flex items-center gap-2 text-xs text-slate-600 tabular-nums">
              <span className="font-medium">
                {completedCount}/{steps.length} passaggi
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={`font-mono font-bold ${
                  isReadyToGenerate ? 'text-emerald-700' : 'text-blue-700'
                }`}
              >
                {percentage}%
              </span>
            </div>

            {isReadyToGenerate && !isGenerating && (
              <button
                type="button"
                onClick={onGenerate}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span>{hasGeneratedQuiz ? 'Rigenera Verifica' : 'Genera Ora'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Barra di progresso dinamica */}
        <div
          role="progressbar"
          aria-valuenow={percentage}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Completamento configurazione verifica"
          className="h-2 w-full overflow-hidden rounded-full bg-slate-200"
        >
          <div
            className={`h-full transition-all duration-300 ease-out ${
              isGenerating
                ? 'bg-blue-600'
                : isReadyToGenerate
                  ? 'bg-emerald-600'
                  : 'bg-blue-700'
            }`}
            style={{ width: `${percentage}%` }}
          />
        </div>

        {/* Indicatori interattivi dei passaggi */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 pt-0.5">
          {steps.map((step) => (
            <button
              key={step.id}
              type="button"
              onClick={() => onFocusStep(step.targetSectionId, step.focusInputId)}
              className={`flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-left transition-colors cursor-pointer ${
                step.completed
                  ? 'border-slate-200 bg-white hover:border-slate-300'
                  : 'border-blue-300 bg-blue-50/80 hover:border-blue-500'
              }`}
            >
              {step.completed ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
              ) : (
                <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-700" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 truncate">
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {step.index}.
                  </span>
                  <span className="truncate">{step.label}</span>
                </div>
                <div
                  className={`text-[11px] truncate ${
                    step.requiredMissing
                      ? 'font-medium text-blue-800'
                      : 'text-slate-500'
                  }`}
                >
                  {step.detail}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};
