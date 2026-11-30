import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  Maximize2,
  Minimize2,
  QrCode,
  Tablet,
} from 'lucide-react';
import {
  copyTextToClipboard,
  slugifyFilename,
} from '../utils/exporters.ts';

export interface QrLinkOption {
  id: 'short' | 'full' | 'converted';
  label: string;
  description: string;
  url: string;
}

interface QrCodePanelProps {
  quizTitle: string;
  quizMeta?: string;
  options: QrLinkOption[];
  selectedOptionId: QrLinkOption['id'];
  onSelectOption: (id: QrLinkOption['id']) => void;
  isDevPreviewHost?: boolean;
  onEnsureBackedUp?: () => void;
}

const MAX_QR_URL_LENGTH = 2200;

export const QrCodePanel: React.FC<QrCodePanelProps> = ({
  quizTitle,
  quizMeta,
  options,
  selectedOptionId,
  onSelectOption,
  isDevPreviewHost = false,
  onEnsureBackedUp,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrError, setQrError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [showManualUrl, setShowManualUrl] = useState(false);

  const activeOption = useMemo(() => {
    const match = options.find((opt) => opt.id === selectedOptionId);
    return match || options[0] || null;
  }, [options, selectedOptionId]);

  const activeUrl = activeOption?.url || '';
  const isTooLongForQr = activeUrl.length > MAX_QR_URL_LENGTH;

  useEffect(() => {
    onEnsureBackedUp?.();
  }, [onEnsureBackedUp, activeUrl]);

  useEffect(() => {
    let cancelled = false;
    if (!activeUrl) {
      setQrDataUrl('');
      setQrError('Nessun collegamento disponibile per generare il codice QR.');
      return;
    }
    if (isTooLongForQr) {
      setQrDataUrl('');
      setQrError(
        'Il collegamento completo #m= supera la capienza di un codice QR leggibile da tablet. Seleziona il Link breve (/apri/...) qui sopra.'
      );
      return;
    }

    setQrError(null);
    QRCode.toDataURL(activeUrl, {
      width: 640,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((dataUrl) => {
        if (!cancelled) {
          setQrDataUrl(dataUrl);
          setQrError(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrDataUrl('');
          setQrError(
            'Impossibile generare il codice QR per questo collegamento. Usa il Link breve (/apri/...).'
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeUrl, isTooLongForQr]);

  useEffect(() => {
    if (!isFullscreen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullscreen]);

  const handleCopyUrl = async () => {
    if (!activeUrl) return;
    const ok = await copyTextToClipboard(activeUrl);
    if (ok) {
      setCopiedUrl(true);
      setShowManualUrl(false);
      setTimeout(() => setCopiedUrl(false), 2500);
    } else {
      setShowManualUrl(true);
    }
  };

  const handleDownloadPng = () => {
    if (!qrDataUrl) return;
    const filename = `${slugifyFilename(quizTitle, 'verifica')}_qr_aula.png`;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
        <div className="flex items-start gap-2.5">
          <Tablet className="h-4 w-4 shrink-0 text-blue-700 mt-0.5" />
          <div>
            <div className="font-semibold text-slate-900">
              Codice QR immediato per i tablet in aula
            </div>
            <p className="mt-0.5 leading-relaxed text-slate-600">
              Proietta il codice QR alla LIM o scaricalo come immagine: gli studenti lo inquadrano con la fotocamera del tablet per aprire subito la verifica.
            </p>
          </div>
        </div>
      </div>

      {options.length > 1 && (
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-slate-700">
            Collegamento codificato nel QR
          </div>
          <div className="flex flex-wrap gap-1.5 rounded-lg bg-slate-100 p-1">
            {options.map((opt) => {
              const isSelected = activeOption?.id === opt.id;
              const disabledTooLong = opt.url.length > MAX_QR_URL_LENGTH;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={disabledTooLong}
                  title={
                    disabledTooLong
                      ? 'Troppo lungo per essere inquadrato facilmente in un QR Code'
                      : opt.description
                  }
                  onClick={() => onSelectOption(opt.id)}
                  className={`flex-1 min-w-[140px] rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    isSelected
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          {activeOption?.description && (
            <p className="text-[11px] text-slate-500">
              {activeOption.description}
            </p>
          )}
        </div>
      )}

      {isDevPreviewHost && activeOption?.id !== 'converted' && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
          Nota aula: stai usando l’anteprima <span className="font-mono">ais-dev</span>. Per far aprire il QR senza blocchi anche a tablet con account studenti &lt;18, pubblica prima l’app oppure genera un link nella scheda <strong>Trasforma link ais-dev</strong>.
        </p>
      )}

      <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-5 text-center">
        <div className="text-sm font-bold text-slate-900 max-w-md text-balance">
          {quizTitle}
        </div>
        {quizMeta && (
          <div className="mt-0.5 text-xs text-slate-500">{quizMeta}</div>
        )}

        <div className="mt-4 flex items-center justify-center rounded-xl border border-slate-200 bg-white p-3">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`Codice QR per aprire la verifica ${quizTitle}`}
              className="h-56 w-56 sm:h-64 sm:w-64 object-contain"
            />
          ) : (
            <div className="flex h-56 w-56 flex-col items-center justify-center gap-2 p-4 text-xs text-slate-500">
              <QrCode className="h-8 w-8 text-slate-400" />
              <span>{qrError || 'Generazione QR Code...'}</span>
            </div>
          )}
        </div>

        {activeUrl && (
          <div className="mt-3 w-full max-w-md">
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={activeUrl}
                onFocus={(e) => e.currentTarget.select()}
                aria-label="Indirizzo nel codice QR"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-700"
              />
              <button
                type="button"
                onClick={handleCopyUrl}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 shrink-0 cursor-pointer"
              >
                {copiedUrl ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-700" />
                    <span>Copiato!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copia</span>
                  </>
                )}
              </button>
            </div>
            {showManualUrl && (
              <p className="mt-1 text-[11px] font-medium text-amber-800">
                Seleziona l’indirizzo qui sopra e premi Ctrl+C (o Cmd+C).
              </p>
            )}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            disabled={!qrDataUrl}
            onClick={() => setIsFullscreen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span>Ingrandisci per la LIM</span>
          </button>
          <button
            type="button"
            disabled={!qrDataUrl}
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Scarica QR (.png)</span>
          </button>
        </div>
      </div>

      {isFullscreen && qrDataUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Codice QR a schermo intero per la classe"
          className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-white p-6 text-center"
        >
          <button
            type="button"
            onClick={() => setIsFullscreen(false)}
            className="absolute right-5 top-5 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
          >
            <Minimize2 className="h-4 w-4" />
            <span>Chiudi schermo intero</span>
          </button>

          <div className="max-w-xl space-y-2">
            <div className="text-xl sm:text-2xl font-bold text-slate-900 text-balance">
              {quizTitle}
            </div>
            <p className="text-sm text-slate-600">
              Inquadra il codice QR con la fotocamera del tablet per aprire la verifica
            </p>
          </div>

          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <img
              src={qrDataUrl}
              alt={`Codice QR a schermo intero per ${quizTitle}`}
              className="h-[min(68vw,420px)] w-[min(68vw,420px)] object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
};
