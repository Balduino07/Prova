import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckSquare,
  FileText,
  FileUp,
  Gamepad2,
  Globe,
  Grid3x3,
  ListChecks,
  Loader2,
  PenLine,
  Plus,
  RotateCcw,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  ALL_QUESTION_TYPES,
  deriveQuestionTypeMode,
  getActiveQuestionTypes,
} from '../data/presets.ts';
import type {
  DifficultyLevel,
  QuestionType,
  QuizConfig,
  SourceDocumentPayload,
} from '../types.ts';
import { readSourceDocumentFile } from '../utils/media.ts';
import {
  WebLoginModal,
  type WebLoginPendingState,
} from './WebLoginModal.tsx';

interface ConfigPanelProps {
  config: QuizConfig;
  isGenerating: boolean;
  isPreparingCanvas?: boolean;
  canOpenCanvas?: boolean;
  onChange: (next: QuizConfig) => void;
  onGenerate: (overrideConfig?: QuizConfig) => void;
  onOpenCanvasActivity: (overrideConfig?: QuizConfig) => void;
  onUsageChanged?: () => void;
  onResetAll: () => void;
  hasGeneratedQuiz: boolean;
  teacherAccount?: { name: string; email: string } | null;
  firebaseUserEmail?: string | null;
  firebaseUserName?: string | null;
  onPickGoogleAccount?: () => Promise<{
    email: string;
    displayName?: string | null;
  } | null>;
}

const DIFFICULTIES: DifficultyLevel[] = ['Facile', 'Medio', 'Difficile'];

const QUESTION_TYPE_CARDS: {
  value: QuestionType;
  label: string;
  desc: string;
}[] = [
  {
    value: 'multiple_choice',
    label: 'Scelta multipla',
    desc: '4 opzioni ben distinte con 1 sola risposta esatta.',
  },
  {
    value: 'true_false',
    label: 'Vero / Falso',
    desc: 'Affermazioni dirette per verifica rapida dei concetti.',
  },
  {
    value: 'open',
    label: 'Risposta Aperta',
    desc: 'Sintetica o a sviluppo con rubrica di valutazione.',
  },
  {
    value: 'column_calculation',
    label: 'Calcoli in colonna',
    desc: 'Modello con griglia a quadretti per eseguire calcoli in colonna (+, −, ×, :).',
  },
];

export const ConfigPanel: React.FC<ConfigPanelProps> = ({
  config,
  isGenerating,
  isPreparingCanvas = false,
  canOpenCanvas,
  onChange,
  onGenerate,
  onOpenCanvasActivity,
  onUsageChanged,
  onResetAll,
  hasGeneratedQuiz,
  teacherAccount = null,
  firebaseUserEmail = null,
  firebaseUserName = null,
  onPickGoogleAccount,
}) => {
  const [docError, setDocError] = useState<string | null>(null);
  const [isDraggingDoc, setIsDraggingDoc] = useState(false);
  const [webUrlInput, setWebUrlInput] = useState('');
  const [isFetchingUrl, setIsFetchingUrl] = useState(false);
  const [pendingWebLogin, setPendingWebLogin] =
    useState<WebLoginPendingState | null>(null);
  const docFileInputRef = useRef<HTMLInputElement>(null);
  const activeTypes = getActiveQuestionTypes(config);

  const toggleQuestionType = (targetType: QuestionType) => {
    const exists = activeTypes.includes(targetType);
    if (exists && activeTypes.length === 1) {
      return;
    }
    const nextRaw = exists
      ? activeTypes.filter((t) => t !== targetType)
      : [...activeTypes, targetType];
    const nextTypes = ALL_QUESTION_TYPES.filter((t) => nextRaw.includes(t));
    onChange({
      ...config,
      selectedQuestionTypes: nextTypes,
      questionTypeMode: deriveQuestionTypeMode(nextTypes),
    });
  };

  const selectAllQuestionTypes = () => {
    onChange({
      ...config,
      selectedQuestionTypes: [...ALL_QUESTION_TYPES],
      questionTypeMode: 'mista',
    });
  };

  const pointsFor = (t: QuestionType) => {
    if (t === 'multiple_choice') return config.scoringGrid.multipleChoicePoints;
    if (t === 'true_false') return config.scoringGrid.trueFalsePoints;
    if (t === 'column_calculation') {
      return config.scoringGrid.columnCalculationPoints ?? 2;
    }
    return config.scoringGrid.openQuestionPoints;
  };

  const estimatedAutoScore = (() => {
    const n = config.numQuestions;
    if (activeTypes.length === 1) {
      return n * pointsFor(activeTypes[0]);
    }
    if (activeTypes.length === 2) {
      let total = 0;
      for (let i = 0; i < n; i++) {
        total += pointsFor(activeTypes[i % 2]);
      }
      return total;
    }
    if (
      activeTypes.length === 3 &&
      !activeTypes.includes('column_calculation')
    ) {
      let total = 0;
      for (let i = 0; i < n; i++) {
        const mod = i % 5;
        if (mod === 0 || mod === 2) total += config.scoringGrid.multipleChoicePoints;
        else if (mod === 1 || mod === 3) total += config.scoringGrid.trueFalsePoints;
        else total += config.scoringGrid.openQuestionPoints;
      }
      return total;
    }
    let total = 0;
    for (let i = 0; i < n; i++) {
      total += pointsFor(activeTypes[i % activeTypes.length]);
    }
    return total;
  })();

  const MAX_DOCS = 5;
  const MAX_TOTAL_DOC_BYTES = 16 * 1024 * 1024;

  const attachedDocs: SourceDocumentPayload[] =
    config.sourceDocuments && config.sourceDocuments.length > 0
      ? config.sourceDocuments
      : config.sourceDocument
        ? [config.sourceDocument]
        : [];

  const handleDocumentFiles = async (fileList: FileList | File[]) => {
    const incomingFiles = Array.from(fileList);
    if (incomingFiles.length === 0) return;

    setDocError(null);
    const errors: string[] = [];
    const nextDocs: SourceDocumentPayload[] = [...attachedDocs];
    let runningBytes = nextDocs.reduce((acc, d) => acc + d.sizeBytes, 0);

    for (const file of incomingFiles) {
      if (nextDocs.length >= MAX_DOCS) {
        errors.push(`Puoi allegare al massimo ${MAX_DOCS} documenti per verifica.`);
        break;
      }
      const alreadySame = nextDocs.some(
        (d) => d.fileName === file.name && d.sizeBytes === file.size
      );
      if (alreadySame) {
        errors.push(`"${file.name}" è già stato allegato.`);
        continue;
      }
      if (runningBytes + file.size > MAX_TOTAL_DOC_BYTES) {
        errors.push(
          `"${file.name}" supera il limite complessivo di 16 MB per tutti i documenti.`
        );
        continue;
      }
      try {
        const payload = await readSourceDocumentFile(file);
        nextDocs.push(payload);
        runningBytes += payload.sizeBytes;
      } catch (err) {
        errors.push(
          err instanceof Error
            ? err.message
            : `Errore nel caricamento di "${file.name}".`
        );
      }
    }

    if (nextDocs.length !== attachedDocs.length) {
      onChange({
        ...config,
        sourceDocument: undefined,
        sourceDocuments: nextDocs,
      });
    }
    if (errors.length > 0) {
      setDocError(errors.join(' '));
    }
  };

  const removeDocumentAt = (index: number) => {
    setDocError(null);
    const nextDocs = attachedDocs.filter((_, idx) => idx !== index);
    onChange({
      ...config,
      sourceDocument: undefined,
      sourceDocuments: nextDocs.length > 0 ? nextDocs : undefined,
    });
  };

  const clearAllDocuments = () => {
    setDocError(null);
    onChange({
      ...config,
      sourceDocument: undefined,
      sourceDocuments: undefined,
    });
  };

  const appendImportedWebDocument = (
    doc: SourceDocumentPayload
  ): QuizConfig | null => {
    const runningBytes = attachedDocs.reduce((acc, d) => acc + d.sizeBytes, 0);
    if (runningBytes + doc.sizeBytes > MAX_TOTAL_DOC_BYTES) {
      setDocError(
        'Il contenuto estratto supera il limite complessivo di 16 MB per tutte le fonti.'
      );
      return null;
    }

    const nextConfig: QuizConfig = {
      ...config,
      sourceDocument: undefined,
      sourceDocuments: [...attachedDocs, doc],
    };
    onChange(nextConfig);
    setWebUrlInput('');
    onUsageChanged?.();
    return nextConfig;
  };

  const importWebUrlToConfig = async (
    pendingAction: 'add' | 'quiz' | 'canvas' = 'add'
  ): Promise<QuizConfig | null> => {
    const trimmed = webUrlInput.trim();
    if (!trimmed) return config;
    if (isFetchingUrl) return null;

    if (attachedDocs.length >= MAX_DOCS) {
      setDocError(`Puoi allegare al massimo ${MAX_DOCS} fonti per verifica.`);
      return null;
    }

    const normalizedCandidate = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    if (
      attachedDocs.some(
        (d) =>
          d.sourceUrl &&
          d.sourceUrl.replace(/\/+$/, '').toLowerCase() ===
            normalizedCandidate.replace(/\/+$/, '').toLowerCase()
      )
    ) {
      setWebUrlInput('');
      return config;
    }

    setDocError(null);
    setIsFetchingUrl(true);
    try {
      const response = await fetch('/api/source-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        document?: SourceDocumentPayload;
        error?: string;
        requiresLogin?: boolean;
        loginUrl?: string;
        siteName?: string;
        authType?: 'basic' | 'form' | 'sso' | 'unknown';
      };

      if (response.status === 401 || data.requiresLogin) {
        let fallbackHost = trimmed;
        try {
          fallbackHost = new URL(normalizedCandidate).hostname;
        } catch {
          // ignore invalid URL parse
        }
        setPendingWebLogin({
          url: normalizedCandidate,
          loginUrl: data.loginUrl || normalizedCandidate,
          siteName: data.siteName || fallbackHost,
          authType: data.authType || 'unknown',
          reason: data.error,
          pendingAction,
        });
        return null;
      }

      if (!response.ok || !data.document) {
        throw new Error(
          data.error || 'Impossibile importare i contenuti della pagina web.'
        );
      }

      return appendImportedWebDocument(data.document);
    } catch (err) {
      setDocError(
        err instanceof Error
          ? err.message
          : 'Errore durante l’importazione della pagina web.'
      );
      return null;
    } finally {
      setIsFetchingUrl(false);
    }
  };

  const handleAddWebPage = async () => {
    await importWebUrlToConfig('add');
  };

  const handleAuthenticatedWebDoc = (
    doc: SourceDocumentPayload,
    pendingAction: 'add' | 'quiz' | 'canvas'
  ) => {
    setPendingWebLogin(null);
    const nextConfig = appendImportedWebDocument(doc);
    if (!nextConfig) return;
    if (pendingAction === 'quiz') {
      onGenerate(nextConfig);
    } else if (pendingAction === 'canvas') {
      onOpenCanvasActivity(nextConfig);
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const hasSourceInputs = Boolean(attachedDocs.length > 0 || webUrlInput.trim());
  const canGenerate = Boolean(config.topic.trim() || hasSourceInputs);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canGenerate || isGenerating || isFetchingUrl) return;
    if (webUrlInput.trim()) {
      const updated = await importWebUrlToConfig('quiz');
      if (!updated) return;
      onGenerate(updated);
      return;
    }
    onGenerate();
  };

  const handleCanvasAction = async () => {
    if (isGenerating || isPreparingCanvas || isFetchingUrl) return;
    if (webUrlInput.trim()) {
      const updated = await importWebUrlToConfig('canvas');
      if (!updated) return;
      onOpenCanvasActivity(updated);
      return;
    }
    onOpenCanvasActivity();
  };

  return (
    <section
      id="configura"
      aria-labelledby="config-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="min-w-0 flex-1">
          <h2 id="config-heading" className="font-display text-xl font-bold text-slate-900">
            Configurazione della verifica
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Imposta argomento, livello, tipologia dei quesiti e griglia di punteggio.
          </p>
        </div>
        <button
          type="button"
          disabled={isGenerating}
          onClick={() => {
            setWebUrlInput('');
            setDocError(null);
            setPendingWebLogin(null);
            onResetAll();
          }}
          title="Azzera configurazione e anteprima della verifica"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Azzera verifica</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-6">
        {/* 1. Argomento didattico */}
        <div id="step-argomento">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="topic-input"
              className="block text-sm font-semibold text-slate-800"
            >
              Argomento didattico
            </label>
            <span className="text-xs font-medium text-slate-600">
              {config.subject ? `${config.subject} · ` : ''}
              {config.grade}
            </span>
          </div>
          <input
            id="topic-input"
            type="text"
            required={!hasSourceInputs}
            value={config.topic}
            onChange={(e) => onChange({ ...config, topic: e.target.value })}
            placeholder={
              hasSourceInputs
                ? 'Facoltativo: con documenti o link allegati, l’IA estrae i dati solo da quelli...'
                : 'Es. Il Sistema Solare, Le proprietà dell\'addizione, Il ciclo vitale...'
            }
            className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
          />
        </div>

        {/* 2. Numero Quesiti */}
        <div id="step-classe">
          <div className="flex items-center justify-between">
            <label
              htmlFor="num-questions-range"
              className="text-sm font-semibold text-slate-800"
            >
              Numero di quesiti
            </label>
            <span className="font-mono text-sm font-semibold text-blue-700 tabular-nums">
              {config.numQuestions} / 30
            </span>
          </div>
          <div className="mt-2.5 flex items-center gap-3">
            <button
              type="button"
              aria-label="Diminuisci numero di quesiti"
              onClick={() =>
                onChange({
                  ...config,
                  numQuestions: Math.max(1, config.numQuestions - 1),
                })
              }
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              -
            </button>
            <input
              id="num-questions-range"
              type="range"
              min={1}
              max={30}
              value={config.numQuestions}
              onChange={(e) =>
                onChange({ ...config, numQuestions: Number(e.target.value) })
              }
              className="h-2 w-full cursor-pointer accent-blue-700"
            />
            <button
              type="button"
              aria-label="Aumenta numero di quesiti"
              onClick={() =>
                onChange({
                  ...config,
                  numQuestions: Math.min(30, config.numQuestions + 1),
                })
              }
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              +
            </button>
          </div>
        </div>

        {/* 3. Livello di difficoltà */}
        <div id="step-tipologia">
          <span className="block text-sm font-semibold text-slate-800">
            Livello di difficoltà
          </span>
          <div
            role="radiogroup"
            aria-label="Livello di difficoltà"
            className="mt-2 grid grid-cols-3 gap-2 rounded-lg bg-slate-100 p-1"
          >
            {DIFFICULTIES.map((level) => {
              const active = config.difficulty === level;
              return (
                <button
                  key={level}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onChange({ ...config, difficulty: level })}
                  className={`rounded-md px-3 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {level}
                </button>
              );
            })}
          </div>
        </div>

        {/* 4. Tipologia quesiti (selezione multipla libera) */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="block text-sm font-semibold text-slate-800">
                Tipologia quesiti
              </span>
              <span className="text-xs text-slate-500">
                Seleziona una o più tipologie da includere nella verifica:
              </span>
            </div>
            {activeTypes.length < ALL_QUESTION_TYPES.length && (
              <button
                type="button"
                onClick={selectAllQuestionTypes}
                className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Seleziona tutte
              </button>
            )}
          </div>
          <div
            role="group"
            aria-label="Tipologia quesiti"
            className="mt-2.5 grid grid-cols-1 gap-2"
          >
            {QUESTION_TYPE_CARDS.map((opt) => {
              const active = activeTypes.includes(opt.value);
              const isOnlySelected = active && activeTypes.length === 1;
              const Icon =
                opt.value === 'multiple_choice'
                  ? ListChecks
                  : opt.value === 'true_false'
                    ? CheckSquare
                    : opt.value === 'column_calculation'
                      ? Grid3x3
                      : PenLine;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="checkbox"
                  aria-checked={active}
                  onClick={() => toggleQuestionType(opt.value)}
                  className={`flex items-center justify-between gap-3 rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-blue-700 bg-blue-50/70'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                        active
                          ? 'border-blue-700 bg-blue-700 text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {active && <Check className="h-3 w-3 stroke-[2.5]" />}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Icon
                          className={`h-3.5 w-3.5 shrink-0 ${
                            active ? 'text-blue-700' : 'text-slate-500'
                          }`}
                        />
                        <span
                          className={`text-sm font-semibold ${
                            active ? 'text-blue-950' : 'text-slate-900'
                          }`}
                        >
                          {opt.label}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-slate-600 leading-snug">
                        {opt.desc}
                      </div>
                    </div>
                  </div>
                  {isOnlySelected && (
                    <span className="text-[11px] font-medium text-blue-700 whitespace-nowrap shrink-0">
                      Unica attiva
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* 4b. Formato carattere per tutta la verifica */}
        <div>
          <span className="block text-sm font-semibold text-slate-800">
            Carattere del testo
          </span>
          <div
            role="radiogroup"
            aria-label="Carattere del testo della verifica"
            className="mt-2 grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1"
          >
            <button
              type="button"
              role="radio"
              aria-checked={!config.uppercaseMode}
              onClick={() => onChange({ ...config, uppercaseMode: false })}
              className={`rounded-md px-3 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                !config.uppercaseMode
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Minuscolo
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={Boolean(config.uppercaseMode)}
              onClick={() => onChange({ ...config, uppercaseMode: true })}
              className={`rounded-md px-3 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                config.uppercaseMode
                  ? 'bg-white text-blue-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Maiuscolo
            </button>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            Applica il formato scelto a tutta la verifica (titolo, istruzioni, quesiti, opzioni, stampa A4, file .txt e Google Moduli).
          </p>
        </div>

        {/* 5. Istruzioni personalizzate per l'IA */}
        <div>
          <label
            htmlFor="custom-instructions"
            className="block text-sm font-semibold text-slate-800"
          >
            Istruzioni personalizzate per l’IA (opzionale)
          </label>
          <textarea
            id="custom-instructions"
            rows={2}
            value={config.customInstructions}
            onChange={(e) =>
              onChange({ ...config, customInstructions: e.target.value })
            }
            placeholder="Es. Focus su date importanti, formule semplici, collegamenti interdisciplinari con geografia, frasi brevi..."
            className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
          />
        </div>

        {/* 6. Configurazione griglia punteggio */}
        <div id="step-punteggio" className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Configurazione griglia punteggio
              </h3>
              <p className="text-xs text-slate-600">
                Punti assegnati automaticamente in Google Moduli e nella simulazione.
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
              Totale stimato: {estimatedAutoScore} pt
            </span>
          </div>

          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <label
                htmlFor="pts-mc"
                className="block text-xs font-semibold text-slate-700"
              >
                Scelta Multipla
              </label>
              <input
                id="pts-mc"
                type="number"
                min={0}
                max={20}
                step={0.5}
                value={config.scoringGrid.multipleChoicePoints}
                onChange={(e) =>
                  onChange({
                    ...config,
                    scoringGrid: {
                      ...config.scoringGrid,
                      multipleChoicePoints: Math.max(0, Number(e.target.value)),
                    },
                  })
                }
                className="mt-1.5 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <label
                htmlFor="pts-tf"
                className="block text-xs font-semibold text-slate-700"
              >
                Vero / Falso
              </label>
              <input
                id="pts-tf"
                type="number"
                min={0}
                max={20}
                step={0.5}
                value={config.scoringGrid.trueFalsePoints}
                onChange={(e) =>
                  onChange({
                    ...config,
                    scoringGrid: {
                      ...config.scoringGrid,
                      trueFalsePoints: Math.max(0, Number(e.target.value)),
                    },
                  })
                }
                className="mt-1.5 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <label
                htmlFor="pts-open"
                className="block text-xs font-semibold text-slate-700"
              >
                Risposta Aperta
              </label>
              <input
                id="pts-open"
                type="number"
                min={0}
                max={20}
                step={0.5}
                value={config.scoringGrid.openQuestionPoints}
                onChange={(e) =>
                  onChange({
                    ...config,
                    scoringGrid: {
                      ...config.scoringGrid,
                      openQuestionPoints: Math.max(0, Number(e.target.value)),
                    },
                  })
                }
                className="mt-1.5 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <label
                htmlFor="pts-col"
                className="block text-xs font-semibold text-slate-700"
              >
                Calcoli in colonna
              </label>
              <input
                id="pts-col"
                type="number"
                min={0}
                max={20}
                step={0.5}
                value={config.scoringGrid.columnCalculationPoints ?? 2}
                onChange={(e) =>
                  onChange({
                    ...config,
                    scoringGrid: {
                      ...config.scoringGrid,
                      columnCalculationPoints: Math.max(0, Number(e.target.value)),
                    },
                  })
                }
                className="mt-1.5 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* 7. Documenti e pagine web di origine (opzionale) prima del tasto Genera Verifica */}
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Documento o link da cui generare la verifica (opzionale)
              </h3>
              <p className="mt-0.5 text-xs text-slate-600">
                Carica file (PDF, Word .docx, TXT/MD/CSV, immagini) oppure inserisci un link web: quando alleghi fonti, l’IA viene usata solo per estrarre i dati da quelle e la verifica viene generata esclusivamente da esse.
              </p>
            </div>
            {hasSourceInputs && (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-800 shrink-0">
                Modalità Solo Fonti {attachedDocs.length > 0 ? `(${attachedDocs.length}/${MAX_DOCS})` : '(Link pronto)'}
              </span>
            )}
          </div>

          <input
            ref={docFileInputRef}
            type="file"
            multiple
            accept=".pdf,.docx,.txt,.md,.markdown,.csv,.png,.jpg,.jpeg,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const files = e.target.files ? Array.from(e.target.files) : [];
              e.target.value = '';
              if (files.length > 0) void handleDocumentFiles(files);
            }}
            className="hidden"
          />

          {attachedDocs.length > 0 && (
            <div className="space-y-2">
              {attachedDocs.map((doc, idx) => (
                <div
                  key={doc.id || `${doc.fileName}_${idx}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-200 bg-white px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    {doc.sourceUrl ? (
                      <Globe className="h-4 w-4 shrink-0 text-blue-700" />
                    ) : (
                      <FileText className="h-4 w-4 shrink-0 text-blue-700" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-semibold text-slate-900">
                        {doc.fileName}
                      </div>
                      <div className="truncate text-[11px] text-slate-500 tabular-nums">
                        {doc.sourceUrl
                          ? `Pagina web · ${formatFileSize(doc.sizeBytes)} · ${doc.sourceUrl}`
                          : `${formatFileSize(doc.sizeBytes)} · Pronto per la generazione`}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeDocumentAt(idx)}
                    aria-label={`Rimuovi ${doc.fileName}`}
                    className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Rimuovi</span>
                  </button>
                </div>
              ))}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                {attachedDocs.length < MAX_DOCS ? (
                  <button
                    type="button"
                    onClick={() => docFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-700 bg-white px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-50 transition-colors cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Aggiungi altri documenti</span>
                  </button>
                ) : (
                  <span className="text-[11px] font-medium text-slate-500">
                    Limite massimo di {MAX_DOCS} fonti raggiunto.
                  </span>
                )}

                {attachedDocs.length > 1 && (
                  <button
                    type="button"
                    onClick={clearAllDocuments}
                    className="text-xs font-semibold text-rose-700 hover:underline cursor-pointer"
                  >
                    Rimuovi tutti ({attachedDocs.length})
                  </button>
                )}
              </div>
            </div>
          )}

          {attachedDocs.length < MAX_DOCS && (
            <div className="space-y-2.5">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingDoc(true);
                }}
                onDragLeave={() => setIsDraggingDoc(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingDoc(false);
                  const files = e.dataTransfer.files
                    ? Array.from(e.dataTransfer.files)
                    : [];
                  if (files.length > 0) void handleDocumentFiles(files);
                }}
                className={`flex flex-col items-center justify-center rounded-lg border border-dashed px-4 ${
                  attachedDocs.length > 0 ? 'py-3' : 'py-4'
                } text-center transition-colors ${
                  isDraggingDoc
                    ? 'border-blue-700 bg-blue-50/70'
                    : 'border-slate-300 bg-white hover:border-slate-400'
                }`}
              >
                <FileUp className="h-5 w-5 text-blue-700 mb-1.5" />
                <p className="text-xs font-medium text-slate-700">
                  {attachedDocs.length > 0
                    ? 'Trascina qui altri documenti per aggiungerli'
                    : 'Trascina qui uno o più documenti oppure selezionali dal dispositivo'}
                </p>
                {attachedDocs.length === 0 && (
                  <button
                    type="button"
                    onClick={() => docFileInputRef.current?.click()}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    <FileUp className="h-3.5 w-3.5 text-blue-700" />
                    <span>Inserisci documenti</span>
                  </button>
                )}
                <span className="mt-1.5 text-[11px] text-slate-500">
                  PDF, Word (.docx), TXT/MD/CSV, immagini PNG/JPG (max {MAX_DOCS} fonti, 8 MB ciascuna)
                </span>
              </div>

              {/* Inserimento URL pagina web */}
              <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                <label
                  htmlFor="source-webpage-url"
                  className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 mb-1.5"
                >
                  <Globe className="h-3.5 w-3.5 text-blue-700" />
                  <span>Oppure aggiungi una pagina web (link URL)</span>
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="source-webpage-url"
                    type="text"
                    inputMode="url"
                    value={webUrlInput}
                    onChange={(e) => setWebUrlInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleAddWebPage();
                      }
                    }}
                    placeholder="https://it.wikipedia.org/wiki/..."
                    className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!webUrlInput.trim() || isFetchingUrl}
                    onClick={() => void handleAddWebPage()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-md border border-blue-700 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-900 hover:bg-blue-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isFetchingUrl ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Lettura pagina...</span>
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" />
                        <span>Aggiungi pagina web</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}

          {docError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-900"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-700" />
              <span>{docError}</span>
            </div>
          )}
        </div>

        {/* Submit */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-slate-500 flex-1 min-w-[200px]">
            Tutte le domande sono generate come obbligatorie (*) con spiegazione didattica.
          </p>
          <div className="flex w-full sm:w-auto flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            <button
              type="submit"
              disabled={!canGenerate || isGenerating || isFetchingUrl}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              {isGenerating || isFetchingUrl ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>
                    {isFetchingUrl
                      ? 'Estrazione dati dal link...'
                      : 'Generazione verifica in corso...'}
                  </span>
                </>
              ) : (
                <>
                  <Wand2 className="h-4 w-4" />
                  <span>Genera Verifica</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleCanvasAction()}
              disabled={
                isGenerating ||
                isPreparingCanvas ||
                isFetchingUrl ||
                !(canOpenCanvas || hasGeneratedQuiz || canGenerate)
              }
              title={
                !(canOpenCanvas || hasGeneratedQuiz || canGenerate)
                  ? 'Seleziona un argomento o allega un file per generare l’attività interattiva'
                  : `Genera l’attività interattiva per ${config.grade} (senza creare la verifica)`
              }
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-blue-700 bg-blue-50 px-5 py-3 text-sm font-semibold text-blue-900 hover:bg-blue-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isPreparingCanvas ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-blue-700" />
                  <span>Creazione attività...</span>
                </>
              ) : (
                <>
                  <Gamepad2 className="h-4 w-4 text-blue-700" />
                  <span>Genera Attività</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      <WebLoginModal
        pending={pendingWebLogin}
        teacherAccount={teacherAccount}
        firebaseUserEmail={firebaseUserEmail}
        firebaseUserName={firebaseUserName}
        onPickGoogleAccount={onPickGoogleAccount}
        onClose={() => setPendingWebLogin(null)}
        onAuthenticatedDocument={handleAuthenticatedWebDoc}
      />
    </section>
  );
};
