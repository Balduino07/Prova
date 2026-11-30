import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Image as ImageIcon,
  Loader2,
  Trash2,
  Upload,
  Video,
  Wand2,
  X,
} from 'lucide-react';
import type {
  ColumnCalculationSpec,
  ColumnMathOperator,
  QuestionType,
  QuizQuestion,
} from '../types.ts';
import {
  computeColumnCalculation,
  normalizeMathNumberText,
  resolveColumnCalculationSpec,
} from '../utils/columnMath.ts';
import {
  isValidImageInput,
  normalizeDataImageForForms,
  parseVideoUrl,
  readImageFileOptimized,
  readVideoFileAsDataUrl,
} from '../utils/media.ts';
import { ColumnCalculationGrid } from './ColumnCalculationGrid.tsx';
import { QuestionMediaDisplay } from './QuestionMediaDisplay.tsx';

interface QuestionEditorModalProps {
  isOpen: boolean;
  question: QuizQuestion | null;
  mode: 'edit' | 'add';
  onClose: () => void;
  onSave: (question: QuizQuestion) => void;
}

export const QuestionEditorModal: React.FC<QuestionEditorModalProps> = ({
  isOpen,
  question,
  mode,
  onClose,
  onSave,
}) => {
  const [type, setType] = useState<QuestionType>('multiple_choice');
  const [prompt, setPrompt] = useState('');
  const [points, setPoints] = useState(1);
  const [required, setRequired] = useState(true);
  const [options, setOptions] = useState<string[]>([
    'Opzione A',
    'Opzione B',
    'Opzione C',
    'Opzione D',
  ]);
  const [correctIndex, setCorrectIndex] = useState<number>(0);
  const [correctAnswerText, setCorrectAnswerText] = useState('');
  const [explanation, setExplanation] = useState('');
  const [suggestedRubric, setSuggestedRubric] = useState('');

  // Contenuti multimediali (Immagine e Video)
  const [imageUrl, setImageUrl] = useState('');
  const [imageCaption, setImageCaption] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [videoCaption, setVideoCaption] = useState('');
  const [mediaError, setMediaError] = useState<string | null>(null);

  // Generatore rapido immagine AI inline
  const [showAiGenerator, setShowAiGenerator] = useState(false);
  const [aiImagePrompt, setAiImagePrompt] = useState('');
  const [isGeneratingAiImage, setIsGeneratingAiImage] = useState(false);

  const [colOperator, setColOperator] = useState<ColumnMathOperator>('+');
  const [colOperands, setColOperands] = useState<string[]>(['348', '175']);
  const [colEmptyGrid, setColEmptyGrid] = useState(false);
  const [colShowHeaders, setColShowHeaders] = useState(true);
  const [colRemainder, setColRemainder] = useState('');

  const imageFileInputRef = useRef<HTMLInputElement>(null);
  const videoFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen || !question) return;
    setType(question.type);
    setPrompt(question.prompt);
    setPoints(question.points);
    setRequired(question.required);

    if (question.type === 'multiple_choice') {
      const filled = [...question.options];
      while (filled.length < 4) {
        filled.push(`Opzione ${filled.length + 1}`);
      }
      setOptions(filled.slice(0, 4));
      setCorrectIndex(
        typeof question.correctAnswerIndex === 'number'
          ? question.correctAnswerIndex
          : 0
      );
    } else if (question.type === 'true_false') {
      setOptions(['Vero', 'Falso']);
      setCorrectIndex(question.correctAnswerIndex === 1 ? 1 : 0);
    } else {
      setOptions([]);
      setCorrectIndex(0);
    }

    if (question.type === 'column_calculation' || question.columnCalculation) {
      const resolvedSpec = resolveColumnCalculationSpec(question);
      setColOperator(resolvedSpec.operator);
      setColOperands(
        resolvedSpec.operands.length >= 2 ? resolvedSpec.operands : ['348', '175']
      );
      setColEmptyGrid(Boolean(resolvedSpec.emptyGrid));
      setColShowHeaders(resolvedSpec.showPlaceHeaders !== false);
      setColRemainder(resolvedSpec.remainder || '');
    } else {
      setColOperator('+');
      setColOperands(['348', '175']);
      setColEmptyGrid(false);
      setColShowHeaders(true);
      setColRemainder('');
    }

    setCorrectAnswerText(question.correctAnswerText || '');
    setExplanation(question.explanation || '');
    setSuggestedRubric(question.suggestedRubric || '');

    setImageUrl(question.imageUrl || '');
    setImageCaption(question.imageCaption || '');
    setVideoUrl(question.videoUrl || '');
    setVideoCaption(question.videoCaption || '');
    setMediaError(null);
    setShowAiGenerator(false);
    setAiImagePrompt('');
  }, [isOpen, question]);

  if (!isOpen || !question) return null;

  const syncColumnPreview = (
    nextOp: ColumnMathOperator,
    nextOps: string[],
    nextEmpty: boolean
  ) => {
    if (nextEmpty) {
      setColRemainder('');
      return;
    }
    const computed = computeColumnCalculation(nextOp, nextOps);
    if (computed.correctAnswerText) {
      setCorrectAnswerText(computed.correctAnswerText);
    }
    setColRemainder(computed.remainder || '');
  };

  const handleTypeChange = (nextType: QuestionType) => {
    setType(nextType);
    if (nextType === 'true_false') {
      setOptions(['Vero', 'Falso']);
      setCorrectIndex(0);
      if (points === 0) setPoints(1);
    } else if (nextType === 'multiple_choice') {
      if (options.length !== 4 || (options[0] === 'Vero' && options[1] === 'Falso')) {
        setOptions(['Opzione A', 'Opzione B', 'Opzione C', 'Opzione D']);
      }
      setCorrectIndex(0);
      if (points === 0) setPoints(1);
    } else if (nextType === 'column_calculation') {
      if (points === 0) setPoints(2);
      if (!prompt.trim()) {
        setPrompt(
          `Esegui in colonna la seguente operazione: ${colOperands.join(` ${colOperator} `)} =`
        );
      }
      syncColumnPreview(colOperator, colOperands, colEmptyGrid);
    } else {
      setPoints(0);
    }
  };

  const handleImageFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMediaError(null);
    try {
      const rawDataUrl = await readImageFileOptimized(file);
      const normalized = await normalizeDataImageForForms(rawDataUrl);
      setImageUrl(normalized || rawDataUrl);
    } catch (err) {
      setMediaError(
        err instanceof Error ? err.message : 'Errore nel caricamento dell’immagine.'
      );
    }
  };

  const handleVideoFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMediaError(null);
    try {
      const dataUrl = await readVideoFileAsDataUrl(file);
      setVideoUrl(dataUrl);
    } catch (err) {
      setMediaError(
        err instanceof Error ? err.message : 'Errore nel caricamento del video.'
      );
    }
  };

  const handleGenerateQuestionImage = async () => {
    const finalPrompt =
      aiImagePrompt.trim() ||
      (prompt.trim()
        ? `Illustrazione didattica chiara e semplice per Scuola Primaria su sfondo bianco relativa a questa domanda: "${prompt.trim()}". Stile libro scolastico senza testo piccolo illeggibile.`
        : '');
    if (!finalPrompt || isGeneratingAiImage) return;

    setIsGeneratingAiImage(true);
    setMediaError(null);
    try {
      const response = await fetch('/api/images/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: finalPrompt,
          aspectRatio: '4:3',
          imageSize: '1K',
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        imageDataUrl?: string;
        error?: string;
      };
      if (!response.ok || !data.imageDataUrl) {
        throw new Error(
          data.error || 'Impossibile generare l’immagine per la domanda.'
        );
      }
      const normalizedUrl = await normalizeDataImageForForms(data.imageDataUrl);
      setImageUrl(normalizedUrl || data.imageDataUrl);
      setShowAiGenerator(false);
    } catch (err) {
      setMediaError(
        err instanceof Error
          ? err.message
          : 'Errore durante la generazione dell’immagine.'
      );
    } finally {
      setIsGeneratingAiImage(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;

    const cleanImage = imageUrl.trim();
    const cleanVideo = videoUrl.trim();

    if (cleanImage && !isValidImageInput(cleanImage)) {
      setMediaError(
        'Inserisci un URL immagine valido (https://...) oppure carica un file immagine.'
      );
      return;
    }

    if (cleanVideo && !parseVideoUrl(cleanVideo)) {
      setMediaError(
        'Inserisci un link video valido (YouTube, Vimeo, Google Drive, link .mp4) oppure carica un file video.'
      );
      return;
    }

    let finalOptions: string[] = [];
    let finalCorrectIndex: number | null = null;
    let finalCorrectText = correctAnswerText.trim();
    let finalColumnSpec: ColumnCalculationSpec | undefined;

    if (type === 'multiple_choice') {
      finalOptions = options.map((opt, idx) => opt.trim() || `Opzione ${idx + 1}`);
      finalCorrectIndex = Math.max(0, Math.min(3, correctIndex));
      finalCorrectText = finalOptions[finalCorrectIndex];
    } else if (type === 'true_false') {
      finalOptions = ['Vero', 'Falso'];
      finalCorrectIndex = correctIndex === 1 ? 1 : 0;
      finalCorrectText = finalOptions[finalCorrectIndex];
    } else if (type === 'column_calculation') {
      const cleanedOperands = colOperands
        .map((o) => normalizeMathNumberText(o) || o.trim())
        .filter(Boolean);
      const computed = !colEmptyGrid
        ? computeColumnCalculation(colOperator, cleanedOperands)
        : { result: '', remainder: undefined, correctAnswerText: '' };
      const finalRes = computed.result || finalCorrectText;
      finalCorrectText = finalCorrectText || computed.correctAnswerText || finalRes;
      finalColumnSpec = {
        operator: colOperator,
        operands: colEmptyGrid
          ? ['', '']
          : cleanedOperands.length >= 2
            ? cleanedOperands
            : ['348', '175'],
        result: colEmptyGrid ? '' : finalRes,
        remainder: colRemainder.trim() || computed.remainder,
        showPlaceHeaders: colShowHeaders,
        emptyGrid: colEmptyGrid,
      };
    } else {
      finalOptions = [];
      finalCorrectIndex = null;
      finalCorrectText =
        finalCorrectText || 'Risposta aperta coerente con gli obiettivi della verifica.';
    }

    onSave({
      id: question.id,
      type,
      prompt: prompt.trim(),
      required,
      points: Math.max(0, Number(points) || 0),
      options: finalOptions,
      correctAnswerIndex: finalCorrectIndex,
      correctAnswerText: finalCorrectText,
      explanation:
        explanation.trim() ||
        'Spiegazione didattica per accompagnare la correzione dello studente.',
      suggestedRubric:
        suggestedRubric.trim() ||
        (type === 'open'
          ? 'Valuta correttezza dei concetti, chiarezza e lessico specifico.'
          : type === 'column_calculation'
            ? 'Valuta il corretto incolonnamento delle cifre, riporti/prestiti e il risultato finale.'
            : 'Correzione automatica con chiave di risposta.'),
      columnCalculation: finalColumnSpec,
      imageUrl: cleanImage || undefined,
      imageCaption: cleanImage && imageCaption.trim() ? imageCaption.trim() : undefined,
      videoUrl: cleanVideo || undefined,
      videoCaption: cleanVideo && videoCaption.trim() ? videoCaption.trim() : undefined,
    });
  };

  const hasValidImagePreview = Boolean(imageUrl.trim() && isValidImageInput(imageUrl));
  const hasValidVideoPreview = Boolean(videoUrl.trim() && parseVideoUrl(videoUrl));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-question-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h3
            id="modal-question-title"
            className="font-display text-lg font-bold text-slate-900"
          >
            {mode === 'add' ? 'Aggiungi nuova domanda' : 'Modifica domanda'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi finestra"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-5">
          {/* Tipologia + Punteggio + Obbligatoria */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Tipologia
              </label>
              <select
                value={type}
                onChange={(e) => handleTypeChange(e.target.value as QuestionType)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-blue-700 focus:outline-none"
              >
                <option value="multiple_choice">Scelta multipla</option>
                <option value="true_false">Vero / Falso</option>
                <option value="open">Risposta aperta</option>
                <option value="column_calculation">Calcoli in colonna (griglia)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Punteggio (pt)
              </label>
              <input
                type="number"
                min={0}
                max={20}
                step={0.5}
                value={points}
                onChange={(e) => setPoints(Math.max(0, Number(e.target.value)))}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={required}
                  onChange={(e) => setRequired(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-blue-700"
                />
                <span>Obbligatoria (*)</span>
              </label>
            </div>
          </div>

          {/* Testo domanda */}
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Testo della domanda
            </label>
            <textarea
              required
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Scrivi qui il testo chiaro del quesito..."
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
          </div>

          {/* Contenuti multimediali: Immagine e Video */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
            <div>
              <h4 className="text-xs font-bold text-slate-900">
                Contenuti multimediali della domanda (opzionali)
              </h4>
              <p className="mt-0.5 text-[11px] text-slate-600">
                Aggiungi un’immagine o un video di riferimento visibili nella verifica, nella simulazione e nella stampa.
              </p>
            </div>

            {mediaError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-900"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-700" />
                <span>{mediaError}</span>
              </div>
            )}

            {/* Sezione Immagine */}
            <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <ImageIcon className="h-4 w-4 text-blue-700" />
                  <span>Immagine</span>
                </span>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => imageFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Carica file</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAiGenerator((prev) => !prev);
                      if (!aiImagePrompt && prompt.trim()) {
                        setAiImagePrompt(
                          `Illustrazione didattica semplice su sfondo bianco per Scuola Primaria: ${prompt.trim()}`
                        );
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800 hover:bg-blue-100 cursor-pointer"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    <span>Genera immagine AI</span>
                  </button>
                  {imageUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setImageUrl('');
                        setImageCaption('');
                        setMediaError(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Rimuovi</span>
                    </button>
                  )}
                </div>

                <input
                  ref={imageFileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                  onChange={handleImageFileSelect}
                  className="hidden"
                />
              </div>

              {showAiGenerator && (
                <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-3 space-y-2">
                  <label className="block text-[11px] font-semibold text-slate-800">
                    Descrivi l’immagine didattica da generare
                  </label>
                  <textarea
                    rows={2}
                    value={aiImagePrompt}
                    onChange={(e) => setAiImagePrompt(e.target.value)}
                    placeholder="Es. Disegno semplice di una pianta con radici, fusto, foglie e fiore su sfondo bianco..."
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAiGenerator(false)}
                      className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-white cursor-pointer"
                    >
                      Chiudi
                    </button>
                    <button
                      type="button"
                      disabled={isGeneratingAiImage || (!aiImagePrompt.trim() && !prompt.trim())}
                      onClick={handleGenerateQuestionImage}
                      className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                    >
                      {isGeneratingAiImage ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Generazione...</span>
                        </>
                      ) : (
                        <>
                          <Wand2 className="h-3.5 w-3.5" />
                          <span>Crea e allega</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600">
                    URL immagine (oppure file caricato)
                  </label>
                  <input
                    type="text"
                    value={imageUrl.startsWith('data:image/') ? '[Immagine caricata dal dispositivo]' : imageUrl}
                    readOnly={imageUrl.startsWith('data:image/')}
                    onChange={(e) => {
                      setMediaError(null);
                      setImageUrl(e.target.value);
                    }}
                    placeholder="https://esempio.it/immagine.jpg"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-700 focus:outline-none read-only:bg-slate-50 read-only:text-slate-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600">
                    Didascalia immagine (opzionale)
                  </label>
                  <input
                    type="text"
                    value={imageCaption}
                    onChange={(e) => setImageCaption(e.target.value)}
                    placeholder="Es. Osserva la figura e rispondi"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>
              </div>

              {hasValidImagePreview && (
                <QuestionMediaDisplay
                  imageUrl={imageUrl}
                  imageCaption={imageCaption}
                  variant="teacher"
                />
              )}
            </div>

            {/* Sezione Video */}
            <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <Video className="h-4 w-4 text-blue-700" />
                  <span>Video</span>
                </span>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => videoFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Carica video (max 4 MB)</span>
                  </button>
                  {videoUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setVideoUrl('');
                        setVideoCaption('');
                        setMediaError(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Rimuovi</span>
                    </button>
                  )}
                </div>

                <input
                  ref={videoFileInputRef}
                  type="file"
                  accept="video/mp4,video/webm,video/ogg"
                  onChange={handleVideoFileSelect}
                  className="hidden"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600">
                    Link video (YouTube, Vimeo, Drive o .mp4)
                  </label>
                  <input
                    type="text"
                    value={videoUrl.startsWith('data:video/') ? '[Clip video caricata dal dispositivo]' : videoUrl}
                    readOnly={videoUrl.startsWith('data:video/')}
                    onChange={(e) => {
                      setMediaError(null);
                      setVideoUrl(e.target.value);
                    }}
                    placeholder="https://www.youtube.com/watch?v=..."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-700 focus:outline-none read-only:bg-slate-50 read-only:text-slate-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600">
                    Nota / didascalia video (opzionale)
                  </label>
                  <input
                    type="text"
                    value={videoCaption}
                    onChange={(e) => setVideoCaption(e.target.value)}
                    placeholder="Es. Guarda il video prima di rispondere"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>
              </div>

              {hasValidVideoPreview && (
                <QuestionMediaDisplay
                  videoUrl={videoUrl}
                  videoCaption={videoCaption}
                  variant="teacher"
                />
              )}
            </div>
          </div>

          {/* Opzioni di risposta */}
          {type === 'multiple_choice' && (
            <div>
              <span className="block text-xs font-semibold text-slate-700">
                Opzioni di risposta (seleziona quella esatta)
              </span>
              <div className="mt-2 space-y-2">
                {options.map((opt, idx) => {
                  const isCorrect = correctIndex === idx;
                  return (
                    <div key={idx} className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setCorrectIndex(idx)}
                        aria-label={`Imposta opzione ${idx + 1} come esatta`}
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                          isCorrect
                            ? 'border-emerald-700 bg-emerald-700 text-white'
                            : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {isCorrect ? <Check className="h-4 w-4" /> : String.fromCharCode(65 + idx)}
                      </button>
                      <input
                        type="text"
                        required
                        value={opt}
                        onChange={(e) => {
                          const next = [...options];
                          next[idx] = e.target.value;
                          setOptions(next);
                        }}
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {type === 'true_false' && (
            <div>
              <span className="block text-xs font-semibold text-slate-700">
                Risposta corretta
              </span>
              <div className="mt-2 grid grid-cols-2 gap-3">
                {['Vero', 'Falso'].map((label, idx) => {
                  const active = correctIndex === idx;
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setCorrectIndex(idx)}
                      className={`flex items-center justify-center gap-2 rounded-lg border py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {active && <Check className="h-4 w-4 text-emerald-700" />}
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {type === 'open' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Risposta modello attesa (riferimento docente)
              </label>
              <textarea
                rows={2}
                value={correctAnswerText}
                onChange={(e) => setCorrectAnswerText(e.target.value)}
                placeholder="Inserisci gli elementi essenziali di una risposta completa..."
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>
          )}

          {type === 'column_calculation' && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold text-slate-900">
                    Modello griglia per calcolo in colonna
                  </h4>
                  <p className="text-[11px] text-slate-600">
                    Imposta operazione e numeri oppure lascia la griglia vuota per lo svolgimento libero.
                  </p>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={colEmptyGrid}
                    onChange={(e) => {
                      const nextEmpty = e.target.checked;
                      setColEmptyGrid(nextEmpty);
                      syncColumnPreview(colOperator, colOperands, nextEmpty);
                    }}
                    className="h-3.5 w-3.5 accent-blue-700"
                  />
                  <span>Griglia vuota</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Operazione
                  </span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        { op: '+', label: '+ Add.' },
                        { op: '-', label: '− Sott.' },
                        { op: '×', label: '× Molt.' },
                        { op: ':', label: ': Div.' },
                      ] as { op: ColumnMathOperator; label: string }[]
                    ).map((item) => (
                      <button
                        key={item.op}
                        type="button"
                        onClick={() => {
                          const nextOps =
                            item.op !== '+' && colOperands.length > 2
                              ? colOperands.slice(0, 2)
                              : colOperands;
                          setColOperator(item.op);
                          setColOperands(nextOps);
                          syncColumnPreview(item.op, nextOps, colEmptyGrid);
                        }}
                        className={`rounded-lg border px-2 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                          colOperator === item.op
                            ? 'border-blue-700 bg-blue-700 text-white'
                            : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col justify-end">
                  <label className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={colShowHeaders}
                      onChange={(e) => setColShowHeaders(e.target.checked)}
                      className="h-4 w-4 accent-blue-700"
                    />
                    <span>Mostra intestazione colonne (uk, h, da, u)</span>
                  </label>
                </div>
              </div>

              {!colEmptyGrid && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">
                      {colOperator === ':' ? 'Dividendo e Divisore' : 'Numeri in colonna'}
                    </span>
                    {colOperator === '+' && colOperands.length < 4 && (
                      <button
                        type="button"
                        onClick={() => {
                          const nextOps = [...colOperands, '12'];
                          setColOperands(nextOps);
                          syncColumnPreview(colOperator, nextOps, false);
                        }}
                        className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                      >
                        + Aggiungi addendo
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {colOperands.map((val, oIdx) => (
                      <div key={oIdx} className="space-y-1">
                        <label className="block text-[11px] font-medium text-slate-600">
                          {colOperator === ':'
                            ? oIdx === 0
                              ? 'Dividendo'
                              : 'Divisore'
                            : `${oIdx + 1}° termine`}
                        </label>
                        <input
                          type="text"
                          value={val}
                          onChange={(e) => {
                            const nextOps = colOperands.map((v, i) =>
                              i === oIdx ? e.target.value : v
                            );
                            setColOperands(nextOps);
                            syncColumnPreview(colOperator, nextOps, false);
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm font-semibold text-slate-900 focus:border-blue-700 focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Risultato esatto atteso (per correzione automatica)
                </label>
                <input
                  type="text"
                  value={correctAnswerText}
                  onChange={(e) => setCorrectAnswerText(e.target.value)}
                  placeholder="Es. 523 oppure 24 (resto 3)"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm font-semibold text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>

              <div>
                <span className="block text-[11px] font-semibold text-slate-700">
                  Anteprima griglia (Vista Docente)
                </span>
                <ColumnCalculationGrid
                  spec={{
                    operator: colOperator,
                    operands: colEmptyGrid ? ['', ''] : colOperands,
                    result: colEmptyGrid
                      ? ''
                      : computeColumnCalculation(colOperator, colOperands).result ||
                        correctAnswerText,
                    remainder: colRemainder,
                    showPlaceHeaders: colShowHeaders,
                    emptyGrid: colEmptyGrid,
                  }}
                  variant="teacher"
                  showSolution
                />
              </div>
            </div>
          )}

          {/* Spiegazione didattica */}
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Spiegazione didattica (mostrata nel feedback del quiz)
            </label>
            <textarea
              rows={2}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder="Spiega perché la risposta è corretta per aiutare l'alunno..."
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>

          {/* Rubrica di valutazione */}
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Criterio / Rubrica di valutazione
            </label>
            <textarea
              rows={2}
              value={suggestedRubric}
              onChange={(e) => setSuggestedRubric(e.target.value)}
              placeholder="Criteri osservabili per l'assegnazione del punteggio..."
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Annulla
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-700 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer"
            >
              {mode === 'add' ? 'Inserisci domanda' : 'Salva modifiche'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
