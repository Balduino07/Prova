import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  ImagePlus,
  Loader2,
  Paintbrush,
  Paperclip,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import type { ImageAspectRatio, ImageResolution, QuizDocument } from '../types.ts';

interface ImageStudioModalProps {
  isOpen: boolean;
  currentQuiz: QuizDocument | null;
  topicDraft: string;
  onClose: () => void;
  onAttachToQuiz?: (imageDataUrl: string) => void;
  onUsageChanged?: () => void;
}

const PROMPT_PRESETS = [
  'Illustrazione didattica semplice e pulita per bambini di scuola primaria su sfondo bianco: il Sistema Solare con il Sole e gli otto pianeti ordinati, stile libro scolastico.',
  'Schema didattico chiaro e colorato su sfondo bianco del ciclo vitale della farfalla (uovo, bruco, crisalide, farfalla) con frecce ordinate.',
  'Disegno educativo ad alto contrasto su sfondo bianco di frazioni rappresentate con torte e rettangoli colorati per matematica primaria.',
];

export const ImageStudioModal: React.FC<ImageStudioModalProps> = ({
  isOpen,
  currentQuiz,
  topicDraft,
  onClose,
  onAttachToQuiz,
  onUsageChanged,
}) => {
  const [mode, setMode] = useState<'create' | 'edit'>('create');
  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState<ImageAspectRatio>('4:3');
  const [imageSize, setImageSize] = useState<ImageResolution>('1K');

  const [sourceImageDataUrl, setSourceImageDataUrl] = useState<string | null>(null);
  const [sourceMimeType, setSourceMimeType] = useState<string>('image/png');
  const [previousSvg, setPreviousSvg] = useState<string | null>(null);
  const [generatedImageUrl, setGeneratedImageUrl] = useState<string | null>(null);
  const [generatedSvg, setGeneratedSvg] = useState<string | null>(null);
  const [activeModelLabel, setActiveModelLabel] = useState<string>('gemini-4-hydrogen');
  const [modelNote, setModelNote] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [attachedSuccess, setAttachedSuccess] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const activeTopic = currentQuiz?.topic || topicDraft.trim();

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSourceImageDataUrl(reader.result);
        setSourceMimeType(file.type || 'image/png');
        setPreviousSvg(null);
        setMode('edit');
        setErrorMsg(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const extractBase64Payload = (dataUrl: string): { base64: string; mime: string } | null => {
    const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) return null;
    return { mime: match[1], base64: match[2] };
  };

  const rasterizeSvgToPng = (
    svgMarkup: string,
    width: number,
    height: number,
    scale: number,
    fallbackUrl: string
  ): Promise<string> => {
    return new Promise((resolve) => {
      try {
        const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          try {
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(width * scale);
            canvas.height = Math.round(height * scale);
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              URL.revokeObjectURL(url);
              resolve(fallbackUrl);
              return;
            }
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            const pngUrl = canvas.toDataURL('image/png');
            URL.revokeObjectURL(url);
            resolve(pngUrl);
          } catch {
            URL.revokeObjectURL(url);
            resolve(fallbackUrl);
          }
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          resolve(fallbackUrl);
        };
        img.src = url;
      } catch {
        resolve(fallbackUrl);
      }
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || isLoading) return;
    if (mode === 'edit' && !sourceImageDataUrl) {
      setErrorMsg('Carica un’immagine o usa l’immagine generata prima di modificarla.');
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);
    setAttachedSuccess(false);
    setModelNote('');

    let sourceImageBase64: string | undefined;
    let sourceImageMimeType: string | undefined;
    if (mode === 'edit' && sourceImageDataUrl) {
      const parsed = extractBase64Payload(sourceImageDataUrl);
      if (parsed) {
        sourceImageBase64 = parsed.base64;
        sourceImageMimeType = parsed.mime || sourceMimeType;
      }
    }

    try {
      const response = await fetch('/api/images/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          aspectRatio,
          imageSize,
          sourceImageBase64,
          sourceImageMimeType,
          previousSvg: mode === 'edit' ? previousSvg || undefined : undefined,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        svg?: string;
        imageDataUrl?: string;
        note?: string;
        modelUsed?: string;
        dimensions?: { width: number; height: number; scale?: number };
        error?: string;
      };

      if (!response.ok || !data.imageDataUrl) {
        throw new Error(
          data.error || 'Impossibile completare la generazione dell’immagine.'
        );
      }

      if (data.modelUsed) setActiveModelLabel(data.modelUsed);

      let finalImageUrl = data.imageDataUrl;
      if (data.svg) {
        setGeneratedSvg(data.svg);
        const w = data.dimensions?.width || 1200;
        const h = data.dimensions?.height || 900;
        const sc = data.dimensions?.scale || (imageSize === '2K' ? 2 : 1);
        finalImageUrl = await rasterizeSvgToPng(
          data.svg,
          w,
          h,
          sc,
          data.imageDataUrl
        );
      } else {
        setGeneratedSvg(null);
      }

      setGeneratedImageUrl(finalImageUrl);
      if (data.note) setModelNote(data.note);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Errore durante la generazione dell’immagine.'
      );
    } finally {
      setIsLoading(false);
      onUsageChanged?.();
    }
  };

  const handleDownload = () => {
    if (!generatedImageUrl) return;
    const link = document.createElement('a');
    link.href = generatedImageUrl;
    link.download = `illustrazione_verifica_${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadSvg = () => {
    if (!generatedSvg) return;
    const blob = new Blob([generatedSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `illustrazione_verifica_${Date.now()}.svg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleAttach = () => {
    if (!generatedImageUrl || !onAttachToQuiz) return;
    onAttachToQuiz(generatedImageUrl);
    setAttachedSuccess(true);
    setTimeout(() => setAttachedSuccess(false), 3000);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="image-studio-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <ImagePlus className="h-5 w-5 text-blue-700" />
            <div>
              <h2
                id="image-studio-title"
                className="font-display text-lg font-bold text-slate-900"
              >
                Laboratorio Immagini Didattiche · {activeModelLabel}
              </h2>
              <p className="text-xs text-slate-500">
                Crea o modifica illustrazioni e schemi didattici (servizio AI gratuito Gemini)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi laboratorio immagini"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12 overflow-y-auto">
          {/* Controlli sinistra */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-6 border-b lg:border-b-0 lg:border-r border-slate-200 p-6 space-y-5"
          >
            {/* Switch Crea / Modifica */}
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setMode('create')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  mode === 'create'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span>Crea da testo</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('edit')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  mode === 'edit'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Paintbrush className="h-3.5 w-3.5" />
                <span>Modifica immagine</span>
              </button>
            </div>

            {/* Sorgente per modifica */}
            {mode === 'edit' && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    Immagine di partenza
                  </span>
                  <div className="flex items-center gap-2">
                    {generatedImageUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setSourceImageDataUrl(generatedImageUrl);
                          setSourceMimeType('image/png');
                          setPreviousSvg(generatedSvg);
                        }}
                        className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer whitespace-nowrap"
                      >
                        Usa risultato attuale
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>Carica file</span>
                    </button>
                  </div>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileUpload}
                  className="hidden"
                />

                {sourceImageDataUrl ? (
                  <div className="relative overflow-hidden rounded-lg border border-slate-200 bg-white">
                    <img
                      src={sourceImageDataUrl}
                      alt="Immagine di riferimento da modificare"
                      className="h-36 w-full object-contain"
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex w-full flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white py-5 text-xs text-slate-500 hover:border-blue-600 hover:text-blue-700 cursor-pointer"
                  >
                    <Upload className="h-5 w-5 mb-1.5" />
                    <span>Seleziona un’immagine PNG, JPG o WebP da modificare</span>
                  </button>
                )}
              </div>
            )}

            {/* Prompt */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="image-prompt-input"
                  className="text-xs font-semibold text-slate-800"
                >
                  {mode === 'create'
                    ? 'Descrizione dell’illustrazione da generare'
                    : 'Istruzioni di modifica sull’immagine'}
                </label>
                {activeTopic && mode === 'create' && (
                  <button
                    type="button"
                    onClick={() =>
                      setPrompt(
                        `Illustrazione didattica chiara e colorata su sfondo bianco per Scuola Primaria sull’argomento "${activeTopic}", stile libro di testo scolastico senza testo piccolo illeggibile.`
                      )
                    }
                    className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                  >
                    Usa argomento verifica
                  </button>
                )}
              </div>
              <textarea
                id="image-prompt-input"
                rows={4}
                required
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={
                  mode === 'create'
                    ? 'Es. Disegno scientifico semplice del ciclo dell’acqua con nuvole, pioggia, fiume e mare per bambini della quarta elementare...'
                    : 'Es. Aggiungi uno sfondo bianco pulito pronto per la stampa e colora gli elementi principali con tinte pastello...'
                }
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
              />

              {mode === 'create' && (
                <div className="mt-2 space-y-1.5">
                  <span className="block text-[11px] font-medium text-slate-500">
                    Esempi rapidi:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {PROMPT_PRESETS.map((p, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setPrompt(p)}
                        className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        Esempio {idx + 1}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Formato e Risoluzione */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="image-ratio-select"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Proporzioni
                </label>
                <select
                  id="image-ratio-select"
                  value={aspectRatio}
                  onChange={(e) =>
                    setAspectRatio(e.target.value as ImageAspectRatio)
                  }
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-700 focus:outline-none"
                >
                  <option value="4:3">4:3 (Scheda A4)</option>
                  <option value="16:9">16:9 (Intestazione)</option>
                  <option value="1:1">1:1 (Quadrata)</option>
                  <option value="3:4">3:4 (Verticale)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="image-size-select"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Risoluzione
                </label>
                <select
                  id="image-size-select"
                  value={imageSize}
                  onChange={(e) =>
                    setImageSize(e.target.value as ImageResolution)
                  }
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-700 focus:outline-none"
                >
                  <option value="1K">1K (Standard)</option>
                  <option value="2K">2K (Alta stampa)</option>
                </select>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={!prompt.trim() || isLoading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Elaborazione immagine...</span>
                </>
              ) : (
                <>
                  <Wand2 className="h-4 w-4" />
                  <span>
                    {mode === 'create'
                      ? 'Genera immagine'
                      : 'Applica modifica con IA'}
                  </span>
                </>
              )}
            </button>
          </form>

          {/* Anteprima destra */}
          <div className="lg:col-span-6 bg-slate-50 p-6 flex flex-col justify-between gap-4">
            <div className="flex-1 flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-4 min-h-[280px]">
              {isLoading ? (
                <div className="flex flex-col items-center gap-2 text-xs text-slate-600">
                  <Loader2 className="h-7 w-7 animate-spin text-blue-700" />
                  <span>Creazione illustrazione didattica con {activeModelLabel}...</span>
                </div>
              ) : generatedImageUrl ? (
                <img
                  src={generatedImageUrl}
                  alt="Illustrazione didattica generata"
                  className="max-h-[340px] w-full object-contain rounded-lg"
                />
              ) : (
                <div className="text-center space-y-2 max-w-xs">
                  <ImagePlus className="mx-auto h-9 w-9 text-slate-400" />
                  <p className="text-sm font-semibold text-slate-800">
                    Nessuna immagine generata ancora
                  </p>
                  <p className="text-xs text-slate-500">
                    Scrivi una descrizione a sinistra oppure carica una figura da
                    modificare per la tua verifica scolastica.
                  </p>
                </div>
              )}
            </div>

            {modelNote && (
              <p className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
                {modelNote}
              </p>
            )}

            {generatedImageUrl && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Scarica PNG</span>
                </button>

                {generatedSvg && (
                  <button
                    type="button"
                    onClick={handleDownloadSvg}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Scarica SVG</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setSourceImageDataUrl(generatedImageUrl);
                    setSourceMimeType('image/png');
                    setPreviousSvg(generatedSvg);
                    setMode('edit');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Paintbrush className="h-3.5 w-3.5" />
                  <span>Modifica</span>
                </button>

                {currentQuiz && onAttachToQuiz && (
                  <button
                    type="button"
                    onClick={handleAttach}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer ml-auto whitespace-nowrap shrink-0"
                  >
                    {attachedSuccess ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>Allegata alla verifica!</span>
                      </>
                    ) : (
                      <>
                        <Paperclip className="h-3.5 w-3.5" />
                        <span>Allega alla verifica</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
