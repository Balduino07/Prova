import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

interface VideoTutorialModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface TutorialStep {
  number: string;
  title: string;
  durationSec: number;
  narration: string;
  highlights: string[];
}

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    number: '01',
    title: 'Configura argomento, classe e griglia punteggio',
    durationSec: 9,
    narration:
      'Benvenuti in Veri App! Inizia scrivendo l’argomento didattico oppure clicca uno degli esempi pronti per la Scuola Primaria, come Il Sistema Solare o Le proprietà dell’addizione.',
    highlights: [
      'Scegli da 1 a 30 quesiti e il livello (Facile, Medio, Difficile).',
      'Seleziona tipologia Mista, Scelta multipla, Vero/Falso o Risposta Aperta.',
      'Personalizza i punti per ogni tipologia (0 pt per le risposte aperte).',
    ],
  },
  {
    number: '02',
    title: 'Generazione intelligente calibrata sulla didattica italiana',
    durationSec: 9,
    narration:
      'Con un clic sull’Intelligenza Artificiale ottieni domande chiare e obbligatorie, 4 opzioni ben distinte per i test a scelta multipla, spiegazioni didattiche e rubriche di valutazione.',
    highlights: [
      'Tutte le domande sono contrassegnate come obbligatorie (*).',
      'Ogni quesito include una spiegazione didattica per il feedback allo studente.',
      'Le domande aperte includono già la rubrica per il docente.',
    ],
  },
  {
    number: '03',
    title: 'Personalizza ogni domanda nell’Editor Docente',
    durationSec: 9,
    narration:
      'Nell’anteprima puoi modificare il punteggio direttamente dalla scheda, riordinare i quesiti con le frecce, duplicarli, modificarli nel dettaglio o aggiungere nuove domande manuali.',
    highlights: [
      'Controlli rapidi Sposta su / Sposta giù e Duplica.',
      'Modifica immediata del punteggio per singolo quesito.',
      'Stampa PDF pulita su formato A4 o scarica in formato testo (.txt).',
    ],
  },
  {
    number: '04',
    title: 'Prova tutto nella Simulazione Studente',
    durationSec: 9,
    narration:
      'Attiva lo switch Simulazione Studente per testare la verifica esattamente come la vedrà l’alunno, con timer attivo, nessuna soluzione anticipata e revisione guidata degli errori.',
    highlights: [
      'Interfaccia pulita senza spoiler sulle risposte esatte.',
      'Calcolo immediato del punteggio automatico alla consegna.',
      'Revisione guidata con le spiegazioni didattiche integrate.',
    ],
  },
  {
    number: '05',
    title: 'Esporta in Google Moduli o tramite Apps Script',
    durationSec: 10,
    narration:
      'Infine esporta il quiz autovalutante con un clic! Se lavori in un istituto scolastico con restrizioni di dominio, usa il codice Google Apps Script pronto da copiare nel tuo Drive.',
    highlights: [
      'Pulsante in evidenza "Apri in Google Moduli" per testare il modulo.',
      'Alternativa Google Apps Script per account istituzionali (@icsmontale.edu.it).',
      'Condividi il link con i colleghi in sessioni protette e personali.',
    ],
  },
];

export const VideoTutorialModal: React.FC<VideoTutorialModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [progress, setProgress] = useState(0);

  const currentStep = TUTORIAL_STEPS[stepIdx];

  useEffect(() => {
    if (!isOpen) {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      return;
    }
    setStepIdx(0);
    setProgress(0);
    setIsPlaying(true);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !isPlaying) return;
    const stepMs = currentStep.durationSec * 1000;
    const tick = 100;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + (tick / stepMs) * 100;
        if (next >= 100) {
          if (stepIdx < TUTORIAL_STEPS.length - 1) {
            setStepIdx((i) => i + 1);
            return 0;
          } else {
            setIsPlaying(false);
            return 100;
          }
        }
        return next;
      });
    }, tick);
    return () => window.clearInterval(timer);
  }, [isOpen, isPlaying, stepIdx, currentStep.durationSec]);

  useEffect(() => {
    if (!isOpen || !voiceEnabled) {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      return;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(currentStep.narration);
      utter.lang = 'it-IT';
      utter.rate = 1.02;
      window.speechSynthesis.speak(utter);
    }
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [isOpen, voiceEnabled, stepIdx, currentStep.narration]);

  if (!isOpen) return null;

  const goToStep = (index: number) => {
    setStepIdx(index);
    setProgress(0);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="video-tutorial-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2
              id="video-tutorial-title"
              className="font-display text-lg font-bold text-slate-900"
            >
              Video Guida Tutorial · Prof.ssa Elena
            </h2>
            <p className="text-xs text-slate-600">
              Istruzioni interattive passo-passo per docenti
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi video guida"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Stage Video Simulato */}
        <div className="overflow-y-auto bg-slate-950 p-5 sm:p-6 text-white">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
            {/* Avatar Professoressa Virtuale */}
            <div className="md:col-span-4 flex flex-col items-center">
              <div className="relative h-44 w-44 overflow-hidden rounded-xl border border-slate-700 bg-slate-900">
                <div className="flex h-full w-full flex-col items-center justify-center bg-slate-800 text-slate-200 p-3 text-center">
                  <GraduationCap className="h-12 w-12 text-blue-400" />
                  <span className="mt-2 text-xs font-semibold">
                    Prof.ssa Elena
                  </span>
                </div>
              </div>
              <div className="mt-2.5 text-center">
                <div className="text-xs font-semibold text-white">
                  Prof.ssa Elena · Guida Virtuale
                </div>
                <div className="text-[11px] text-slate-400">
                  Passo {currentStep.number} di 0{TUTORIAL_STEPS.length}
                </div>
              </div>
            </div>

            {/* Lavagna didattica passo corrente */}
            <div className="md:col-span-8 space-y-4">
              <div>
                <div className="font-mono text-xs font-semibold text-blue-300 tabular-nums">
                  Capitolo {currentStep.number}
                </div>
                <h3 className="mt-1 font-display text-xl font-bold text-white leading-snug">
                  {currentStep.title}
                </h3>
              </div>

              {/* Sottotitolo / Voce della professoressa */}
              <div className="rounded-lg border border-slate-700/80 bg-slate-900 p-3.5 text-sm leading-relaxed text-slate-100">
                &ldquo;{currentStep.narration}&rdquo;
              </div>

              {/* Punti chiave del passo */}
              <ul className="space-y-1.5 text-xs text-slate-300">
                {currentStep.highlights.map((h, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="font-mono font-semibold text-emerald-400">
                      {i + 1}.
                    </span>
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Barra di avanzamento video */}
          <div className="mt-6 space-y-3">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-blue-500 transition-all duration-100"
                style={{ width: `${progress}%` }}
              />
            </div>

            {/* Controlli player */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="h-3.5 w-3.5" />
                      <span>Pausa</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" />
                      <span>Riproduci</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => goToStep(Math.max(0, stepIdx - 1))}
                  disabled={stepIdx === 0}
                  aria-label="Capitolo precedente"
                  className="rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-200 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    goToStep(Math.min(TUTORIAL_STEPS.length - 1, stepIdx + 1))
                  }
                  disabled={stepIdx === TUTORIAL_STEPS.length - 1}
                  aria-label="Capitolo successivo"
                  className="rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-200 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    goToStep(0);
                    setIsPlaying(true);
                  }}
                  title="Ricomincia guida"
                  className="rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setVoiceEnabled((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  voiceEnabled
                    ? 'border-emerald-500 bg-emerald-950/60 text-emerald-300'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {voiceEnabled ? (
                  <>
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>Voce guida attiva</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="h-3.5 w-3.5" />
                    <span>Attiva voce (IT)</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Indice capitoli */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 border-t border-slate-200 bg-slate-50 p-3">
          {TUTORIAL_STEPS.map((st, i) => {
            const active = i === stepIdx;
            return (
              <button
                key={st.number}
                type="button"
                onClick={() => goToStep(i)}
                className={`rounded-lg border p-2 text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-blue-700 bg-white text-blue-950 shadow-xs'
                    : 'border-slate-200 bg-slate-100/70 text-slate-700 hover:bg-white'
                }`}
              >
                <div className="font-mono text-[10px] font-semibold text-blue-700 tabular-nums">
                  Passo {st.number}
                </div>
                <div className="mt-0.5 text-[11px] font-semibold line-clamp-1">
                  {st.title}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
