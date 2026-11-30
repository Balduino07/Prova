import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Download,
  FileText,
  Gamepad2,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Minimize2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Shapes,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import type { QuestionType, QuizDocument, QuizQuestion } from '../types.ts';
import {
  buildDefaultMatchingPairs,
  buildDefaultWordPuzzles,
  buildStandaloneCanvasHtml,
  CANVAS_FONTS,
  CANVAS_THEMES,
  createInitialCanvasDraft,
  normalizeCanvasActivityMode,
  shuffleCanvasQuestionOptions,
  type CanvasActivityDraft,
  type CanvasActivityMode,
  type CanvasActivitySourceMode,
  type CanvasDownloadScope,
  type CanvasEditableQuestion,
  type CanvasThemeId,
  type CanvasWordPuzzle,
} from '../utils/canvasActivityExporter.ts';
import {
  buildAgeAndTopicImagePrompt,
  resolveCanvasAgeProfile,
  selectIconsForTopicAndSubject,
} from '../utils/canvasAgeProfiles.ts';
import {
  CANVAS_ICON_MAP,
  drawCanvasIcon,
  type CanvasIconId,
} from '../utils/canvasIcons.ts';
import { CanvasIconGalleryModal, CanvasIconSvg } from './CanvasIconGallery.tsx';
import { downloadTextFile, slugifyFilename } from '../utils/exporters.ts';

interface CanvasActivityModalProps {
  isOpen: boolean;
  quiz?: QuizDocument | null;
  embedded?: boolean;
  initialDraft?: CanvasActivityDraft | null;
  selectedGrade?: string;
  selectedSubject?: string;
  selectedTopic?: string;
  sourceMode?: CanvasActivitySourceMode;
  onSelectSourceMode?: (mode: CanvasActivitySourceMode) => Promise<void> | void;
  isAdaptingWithAi?: boolean;
  onRegenerateForClass?: () => Promise<void> | void;
  onClose: () => void;
  onSyncQuiz?: (updatedQuiz: QuizDocument) => void;
}

interface HitBox {
  x: number;
  y: number;
  w: number;
  h: number;
  action:
    | 'pick_opt'
    | 'reveal_open'
    | 'next_q'
    | 'restart'
    | 'match_left'
    | 'match_right'
    | 'next_match_round'
    | 'spin_wheel'
    | 'toggle_zoom'
    | 'close_zoom'
    | 'word_letter'
    | 'word_hint'
    | 'word_next'
    | 'speak_text';
  value?: number;
  speakText?: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  r: number;
  angle: number;
  spin: number;
  shape: 'circle' | 'rect' | 'star';
}

interface ActiveMatchPair {
  pairId: number;
  left: string;
  right: string;
  leftIconId?: CanvasIconId;
  rightIconId?: CanvasIconId;
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const MAX_WORD_TRIES = 5;

const ACTIVITY_MODE_OPTIONS: Array<{ id: CanvasActivityMode; label: string }> = [
  { id: 'quiz_arcade', label: 'Sfida Quiz' },
  { id: 'matching_pairs', label: 'Abbina Coppie' },
  { id: 'wheel_challenge', label: 'Ruota LIM' },
  { id: 'word_guess', label: 'Parola Misteriosa' },
];

type IconPickerTarget =
  | { kind: 'header' }
  | { kind: 'question'; index: number }
  | { kind: 'pair_left'; index: number }
  | { kind: 'pair_right'; index: number }
  | null;

const LOGICAL_W = 900;
const LOGICAL_H = 540;

export const CanvasActivityModal: React.FC<CanvasActivityModalProps> = ({
  isOpen,
  quiz,
  embedded = false,
  initialDraft,
  selectedGrade,
  selectedSubject,
  selectedTopic,
  sourceMode,
  onSelectSourceMode,
  isAdaptingWithAi = false,
  onRegenerateForClass,
  onClose,
  onSyncQuiz,
}) => {
  const effectiveQuiz = useMemo<QuizDocument>(
    () =>
      quiz || {
        id: `__standalone_canvas_${selectedGrade || 'g'}_${selectedSubject || 's'}_${selectedTopic || 't'}`,
        title: selectedTopic || selectedSubject || 'Attività Interattiva',
        instructions: '',
        topic: selectedTopic || selectedSubject || 'Attività didattica',
        subject: selectedSubject || 'Scienze',
        grade: selectedGrade || 'Classe 3ª - Scuola Primaria',
        difficulty: 'Medio',
        uppercaseMode: false,
        questions: [],
        createdAt: '',
        updatedAt: '',
        source: 'fallback',
      },
    [quiz, selectedGrade, selectedSubject, selectedTopic]
  );

  const [isExpandedView, setIsExpandedView] = useState(false);
  const [view, setView] = useState<'play' | 'edit'>('play');
  const [editorTab, setEditorTab] = useState<'questions' | 'pairs' | 'settings'>('questions');
  const [draft, setDraft] = useState<CanvasActivityDraft>(
    () => initialDraft || createInitialCanvasDraft(effectiveQuiz)
  );
  const [mode, setMode] = useState<CanvasActivityMode>(() =>
    normalizeCanvasActivityMode(
      (initialDraft || createInitialCanvasDraft(effectiveQuiz)).defaultMode
    )
  );
  const [syncedNotice, setSyncedNotice] = useState(false);
  const [isRegeneratingImg, setIsRegeneratingImg] = useState(false);
  const [iconPickerTarget, setIconPickerTarget] =
    useState<IconPickerTarget>(null);

  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answered, setAnswered] = useState(false);
  const [selectedOpt, setSelectedOpt] = useState<number>(-1);
  const [openRevealed, setOpenRevealed] = useState(false);
  const [finished, setFinished] = useState(false);
  const [zoomImageOpen, setZoomImageOpen] = useState(false);
  const [sceneImgVersion, setSceneImgVersion] = useState(0);
  const [statusNote, setStatusNote] = useState(
    'Tocca o clicca una risposta direttamente sul Canvas.'
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isHoveringAction, setIsHoveringAction] = useState(false);
  const [downloadScope, setDownloadScope] = useState<CanvasDownloadScope>('all');
  const [playQuestions, setPlayQuestions] = useState<CanvasEditableQuestion[]>([]);

  // Matching pairs state
  const [matchRound, setMatchRound] = useState(0);
  const [matchTotalPairs, setMatchTotalPairs] = useState(0);
  const [matchAllDone, setMatchAllDone] = useState(false);
  const [matchLefts, setMatchLefts] = useState<ActiveMatchPair[]>([]);
  const [matchRights, setMatchRights] = useState<ActiveMatchPair[]>([]);
  const [selectedLeftIdx, setSelectedLeftIdx] = useState<number>(-1);
  const [matchedMap, setMatchedMap] = useState<Record<number, number>>({});

  // Wheel state
  const [wheelPickedIdx, setWheelPickedIdx] = useState<number>(-1);
  const [wheelUsed, setWheelUsed] = useState<Record<number, boolean>>({});
  const [isSpinning, setIsSpinning] = useState(false);

  // Word guess state
  const [wordList, setWordList] = useState<CanvasWordPuzzle[]>([]);
  const [wordIdx, setWordIdx] = useState(0);
  const [wordGuessed, setWordGuessed] = useState<Record<string, boolean>>({});
  const [wordWrongCount, setWordWrongCount] = useState(0);
  const [wordRoundDone, setWordRoundDone] = useState(false);
  const [wordAllDone, setWordAllDone] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const hitBoxesRef = useRef<HitBox[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const wheelAngleRef = useRef(0);
  const wheelVelRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const hoverIdxRef = useRef<number>(-1);
  const lastQuizIdRef = useRef<string>(effectiveQuiz.id);
  const lastInitialDraftRef = useRef<CanvasActivityDraft | null | undefined>(
    initialDraft
  );
  const sceneImgRef = useRef<HTMLImageElement | null>(null);
  const sceneImgReadyRef = useRef<boolean>(false);
  const lastSpokenTextRef = useRef<string>('');

  const cancelCanvasSpeech = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    lastSpokenTextRef.current = '';
  }, []);

  const speakCanvasText = useCallback(
    (rawText: string) => {
      const cleaned = (rawText || '').replace(/\s+/g, ' ').trim();
      if (
        !cleaned ||
        typeof window === 'undefined' ||
        !('speechSynthesis' in window)
      ) {
        return;
      }
      const synth = window.speechSynthesis;
      if (synth.speaking && lastSpokenTextRef.current === cleaned) {
        cancelCanvasSpeech();
        return;
      }
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(cleaned);
      utterance.lang = 'it-IT';
      utterance.rate = 0.94;
      utterance.pitch = 1;
      const voices = synth.getVoices?.() || [];
      const italianVoice =
        voices.find((v) => v.lang.toLowerCase().startsWith('it')) || null;
      if (italianVoice) {
        utterance.voice = italianVoice;
      }
      utterance.onend = () => {
        if (lastSpokenTextRef.current === cleaned) {
          lastSpokenTextRef.current = '';
        }
      };
      utterance.onerror = () => {
        if (lastSpokenTextRef.current === cleaned) {
          lastSpokenTextRef.current = '';
        }
      };
      lastSpokenTextRef.current = cleaned;
      synth.speak(utterance);
    },
    [cancelCanvasSpeech]
  );

  useEffect(() => {
    if (!isOpen || !draft.uppercaseMode) {
      cancelCanvasSpeech();
    }
  }, [cancelCanvasSpeech, draft.uppercaseMode, isOpen]);

  useEffect(() => {
    return () => {
      cancelCanvasSpeech();
    };
  }, [cancelCanvasSpeech]);

  const activeAgeProfile = useMemo(
    () =>
      resolveCanvasAgeProfile(
        draft.grade || selectedGrade || effectiveQuiz.grade,
        draft.subject || selectedSubject || effectiveQuiz.subject,
        draft.topic || selectedTopic || effectiveQuiz.topic
      ),
    [
      draft.grade,
      draft.subject,
      draft.topic,
      effectiveQuiz.grade,
      effectiveQuiz.subject,
      effectiveQuiz.topic,
      selectedGrade,
      selectedSubject,
      selectedTopic,
    ]
  );

  const palette = useMemo(
    () => CANVAS_THEMES[draft.theme] || CANVAS_THEMES.classic_blue,
    [draft.theme]
  );

  const activeFont = useMemo(
    () => CANVAS_FONTS[draft.fontStyle || 'standard'] || CANVAS_FONTS.standard,
    [draft.fontStyle]
  );

  const fmt = useCallback(
    (text: string) => {
      const safe = text ?? '';
      return draft.uppercaseMode ? safe.toLocaleUpperCase('it-IT') : safe;
    },
    [draft.uppercaseMode]
  );

  const buildMatchRoundFromDraft = useCallback(
    (roundNum: number, currentDraft: CanvasActivityDraft) => {
      const validPairs = currentDraft.matchingPairs.filter(
        (p) => p.left.trim() && p.right.trim()
      );
      const fallbackPairs =
        validPairs.length > 0
          ? validPairs
          : buildDefaultMatchingPairs(
              currentDraft.questions.filter((q) => q.enabled),
              currentDraft.subject || effectiveQuiz.subject,
              currentDraft.topic || effectiveQuiz.topic
            );

      setMatchTotalPairs(fallbackPairs.length);
      const start = roundNum * 4;
      if (fallbackPairs.length === 0 || start >= fallbackPairs.length) {
        setMatchLefts([]);
        setMatchRights([]);
        setMatchAllDone(true);
        return;
      }

      setMatchAllDone(false);
      const end = Math.min(start + 4, fallbackPairs.length);
      const items: ActiveMatchPair[] = [];
      for (let i = start; i < end; i++) {
        const p = fallbackPairs[i];
        items.push({
          pairId: i - start,
          left: p.left,
          right: p.right,
          leftIconId: p.leftIconId,
          rightIconId: p.rightIconId,
        });
      }
      const shuffled = [...items].sort(() => Math.random() - 0.5);
      setMatchLefts(items);
      setMatchRights(shuffled);
      setSelectedLeftIdx(-1);
      setMatchedMap({});
      setStatusNote(
        'Seleziona una voce a sinistra e collegala all’abbinamento a destra.'
      );
    },
    [effectiveQuiz.subject, effectiveQuiz.topic]
  );

  const resetActivity = useCallback(
    (targetMode?: CanvasActivityMode, customDraft?: CanvasActivityDraft) => {
      cancelCanvasSpeech();
      const activeDraft = customDraft ?? draft;
      const nextMode = normalizeCanvasActivityMode(targetMode ?? mode);
      const enabledQs = activeDraft.questions.filter((q) => q.enabled);
      const preparedQs =
        activeDraft.sourceOrigin === 'quiz' && !activeDraft.shuffleQuestions
          ? enabledQs.map((q) => ({ ...q, options: [...q.options] }))
          : shuffleCanvasQuestionOptions(
              activeDraft.shuffleQuestions
                ? [...enabledQs].sort(() => Math.random() - 0.5)
                : enabledQs
            );

      setPlayQuestions(preparedQs);
      setScore(0);
      setStreak(0);
      setMaxStreak(0);
      setCorrectCount(0);
      setCurrentIdx(0);
      setAnswered(false);
      setSelectedOpt(-1);
      setOpenRevealed(false);
      setFinished(false);
      setZoomImageOpen(false);
      particlesRef.current = [];
      setMatchRound(0);
      setMatchAllDone(false);
      buildMatchRoundFromDraft(0, activeDraft);
      setWheelPickedIdx(-1);
      setWheelUsed({});
      setIsSpinning(false);
      wheelVelRef.current = 0;

      const basePairs =
        activeDraft.matchingPairs.filter((p) => p.left.trim() && p.right.trim())
          .length > 0
          ? activeDraft.matchingPairs.filter(
              (p) => p.left.trim() && p.right.trim()
            )
          : buildDefaultMatchingPairs(
              enabledQs,
              activeDraft.subject || effectiveQuiz.subject,
              activeDraft.topic || effectiveQuiz.topic
            );

      // Setup Word Guess
      const nextWords =
        activeDraft.wordPuzzles && activeDraft.wordPuzzles.length > 0
          ? activeDraft.wordPuzzles
          : buildDefaultWordPuzzles(
              enabledQs,
              basePairs,
              activeDraft.subject || effectiveQuiz.subject,
              activeDraft.topic || effectiveQuiz.topic
            );
      setWordList(nextWords);
      setWordIdx(0);
      setWordGuessed({});
      setWordWrongCount(0);
      setWordRoundDone(false);
      setWordAllDone(false);

      if (nextMode === 'quiz_arcade') {
        setStatusNote(
          preparedQs.length > 0
            ? activeDraft.missionHook ||
                'Tocca o clicca una risposta direttamente sul Canvas.'
            : 'Nessun quesito attivo: apri "Modifica Attività" per attivarne o aggiungerne uno.'
        );
      } else if (nextMode === 'matching_pairs') {
        setStatusNote(
          'Seleziona una voce a sinistra e poi la risposta corrispondente.'
        );
      } else if (nextMode === 'wheel_challenge') {
        setStatusNote(
          'Premi "Gira la Ruota" sul Canvas per estrarre una domanda.'
        );
      } else {
        setStatusNote(
          'Leggi l’indizio e clicca le lettere sulla tastiera per scoprire la parola misteriosa.'
        );
      }
    },
    [
      buildMatchRoundFromDraft,
      cancelCanvasSpeech,
      draft,
      effectiveQuiz.subject,
      effectiveQuiz.topic,
      mode,
    ]
  );

  useEffect(() => {
    const src = (draft.sceneImageUrl || '').trim();
    if (!src) {
      sceneImgRef.current = null;
      sceneImgReadyRef.current = false;
      setSceneImgVersion((v) => v + 1);
      return;
    }
    sceneImgReadyRef.current = false;
    const img = new Image();
    img.onload = () => {
      sceneImgRef.current = img;
      sceneImgReadyRef.current = true;
      setSceneImgVersion((v) => v + 1);
    };
    img.onerror = () => {
      sceneImgRef.current = null;
      sceneImgReadyRef.current = false;
    };
    img.src = src;
  }, [draft.sceneImageUrl]);

  useEffect(() => {
    if (!isOpen) return;
    if (initialDraft && initialDraft !== lastInitialDraftRef.current) {
      const prev = lastInitialDraftRef.current;
      const isImageOnlyPatch =
        Boolean(prev) &&
        lastQuizIdRef.current === effectiveQuiz.id &&
        prev!.title === initialDraft.title &&
        prev!.sourceOrigin === initialDraft.sourceOrigin &&
        prev!.grade === initialDraft.grade &&
        prev!.questions.length === initialDraft.questions.length;

      lastInitialDraftRef.current = initialDraft;
      if (isImageOnlyPatch) {
        setDraft((cur) => ({
          ...cur,
          sceneImageUrl: initialDraft.sceneImageUrl,
          sceneImageCaption: initialDraft.sceneImageCaption,
        }));
        return;
      }

      const safeMode = normalizeCanvasActivityMode(initialDraft.defaultMode);
      lastQuizIdRef.current = effectiveQuiz.id;
      setDraft(initialDraft);
      setMode(safeMode);
      setView('play');
      resetActivity(safeMode, initialDraft);
      return;
    }
    if (lastQuizIdRef.current !== effectiveQuiz.id) {
      const fresh = initialDraft || createInitialCanvasDraft(effectiveQuiz);
      const safeMode = normalizeCanvasActivityMode(fresh.defaultMode);
      lastInitialDraftRef.current = initialDraft;
      lastQuizIdRef.current = effectiveQuiz.id;
      setDraft(fresh);
      setMode(safeMode);
      setView('play');
      resetActivity(safeMode, fresh);
    } else if (playQuestions.length === 0) {
      resetActivity(mode, draft);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, effectiveQuiz.id, initialDraft]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const spawnParticles = useCallback(
    (cx: number, cy: number, ok: boolean) => {
      if (!draft.enableParticles) return;
      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (reduced) return;

      const colors = ok
        ? ['#059669', '#10b981', '#1d4ed8', '#f59e0b', '#fbbf24']
        : ['#e11d48', '#fb7185', '#f97316'];
      const shapes: Particle['shape'][] = ok
        ? ['rect', 'circle', 'star']
        : ['circle', 'rect'];
      const count = ok ? 28 : 16;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.25;
        const speed = 2.4 + Math.random() * 4.5;
        particlesRef.current.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.6,
          life: 1,
          color: colors[i % colors.length],
          r: 3.2 + Math.random() * 3.5,
          angle: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 0.24,
          shape: shapes[i % shapes.length],
        });
      }
    },
    [draft.enableParticles]
  );

  const drawFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== LOGICAL_W * dpr || canvas.height !== LOGICAL_H * dpr) {
      canvas.width = LOGICAL_W * dpr;
      canvas.height = LOGICAL_H * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const boxes: HitBox[] = [];

    const drawRect = (
      x: number,
      y: number,
      w: number,
      h: number,
      r: number,
      fill?: string | CanvasGradient,
      stroke?: string,
      lw = 1.5,
      shadow?: { blur?: number; offsetY?: number }
    ) => {
      ctx.save();
      if (shadow) {
        ctx.shadowColor = palette.shadowColor || 'rgba(15, 23, 42, 0.12)';
        ctx.shadowBlur = shadow.blur ?? 12;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = shadow.offsetY ?? 4;
      }
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      ctx.restore();
      if (stroke) {
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, r);
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lw;
        ctx.stroke();
      }
    };

    const drawTactileCard = (
      x: number,
      y: number,
      w: number,
      h: number,
      r: number,
      fill: string | CanvasGradient,
      stroke: string,
      lw = 1.5,
      highlight = true
    ) => {
      drawRect(x, y, w, h, r, fill, stroke, lw, { blur: 14, offsetY: 4 });
      if (highlight) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x + r, y + 1);
        ctx.lineTo(x + w - r, y + 1);
        ctx.strokeStyle = palette.innerHighlight || 'rgba(255,255,255,0.6)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }
    };

    const drawTactileButton = (
      x: number,
      y: number,
      w: number,
      h: number,
      r: number,
      topCol: string,
      bottomCol: string,
      lipCol: string,
      hovered: boolean
    ) => {
      const dy = hovered ? -1 : 0;
      ctx.save();
      ctx.shadowColor = palette.shadowColor || 'rgba(15, 23, 42, 0.2)';
      ctx.shadowBlur = hovered ? 14 : 9;
      ctx.shadowOffsetY = hovered ? 5 : 3;
      ctx.beginPath();
      ctx.roundRect(x, y + dy + 3, w, h, r);
      ctx.fillStyle = lipCol;
      ctx.fill();
      ctx.restore();

      const grad = ctx.createLinearGradient(x, y + dy, x, y + dy + h);
      grad.addColorStop(0, topCol);
      grad.addColorStop(1, bottomCol);
      drawRect(x, y + dy, w, h, r, grad);

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x + r, y + dy + 1.5);
      ctx.lineTo(x + w - r, y + dy + 1.5);
      ctx.strokeStyle = 'rgba(255,255,255,0.34)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    };

    const drawStarIcon = (
      cx: number,
      cy: number,
      outerR: number,
      innerR: number,
      color: string
    ) => {
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? outerR : innerR;
        const a = (Math.PI / 5) * i - Math.PI / 2;
        const px = cx + Math.cos(a) * rad;
        const py = cy + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.restore();
    };

    const drawStatusGlyph = (
      cx: number,
      cy: number,
      ok: boolean,
      color: string
    ) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      if (ok) {
        ctx.moveTo(cx - 5, cy);
        ctx.lineTo(cx - 1.5, cy + 4);
        ctx.lineTo(cx + 5.5, cy - 4);
      } else {
        ctx.moveTo(cx - 4, cy - 4);
        ctx.lineTo(cx + 4, cy + 4);
        ctx.moveTo(cx + 4, cy - 4);
        ctx.lineTo(cx - 4, cy + 4);
      }
      ctx.stroke();
      ctx.restore();
    };

    const drawSpeakerIcon = (
      cx: number,
      cy: number,
      size: number,
      color: string
    ) => {
      const s = size / 16;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = Math.max(1.5, 1.8 * s);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 5.5 * s, cy - 2.6 * s);
      ctx.lineTo(cx - 2.8 * s, cy - 2.6 * s);
      ctx.lineTo(cx + 0.6 * s, cy - 5.2 * s);
      ctx.lineTo(cx + 0.6 * s, cy + 5.2 * s);
      ctx.lineTo(cx - 2.8 * s, cy + 2.6 * s);
      ctx.lineTo(cx - 5.5 * s, cy + 2.6 * s);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx + 1.4 * s, cy, 3.2 * s, -Math.PI * 0.36, Math.PI * 0.36);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + 1.4 * s, cy, 5.8 * s, -Math.PI * 0.38, Math.PI * 0.38);
      ctx.stroke();
      ctx.restore();
    };

    const drawAudioButton = (
      x: number,
      y: number,
      w: number,
      h: number,
      speakText: string,
      label?: string
    ) => {
      const hovered = hoverIdxRef.current === boxes.length;
      const fill = hovered ? palette.primary : palette.badgeBg;
      const border = hovered ? palette.primary : palette.cardBorder;
      const fg = hovered ? '#ffffff' : palette.primary;
      drawRect(x, y, w, h, Math.min(9, h / 2), fill, border, 1.3);
      if (label) {
        drawSpeakerIcon(x + 14, y + h / 2, 13, fg);
        ctx.fillStyle = hovered ? '#ffffff' : palette.badgeText;
        ctx.font = getCanvasFont('bold', 10.5, 'body');
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        drawStyledText(fmt(label), x + 26, y + h / 2, { depth: 0 });
      } else {
        drawSpeakerIcon(x + w / 2, y + h / 2, 14, fg);
      }
      boxes.push({
        x,
        y,
        w,
        h,
        action: 'speak_text',
        speakText,
      });
    };

    const drawTrophyIllustration = (cx: number, cy: number) => {
      ctx.save();
      const halo = ctx.createRadialGradient(cx, cy - 6, 8, cx, cy - 6, 60);
      halo.addColorStop(0, 'rgba(245, 158, 11, 0.25)');
      halo.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy - 6, 60, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx - 22, cy - 14, 10, Math.PI * 0.5, Math.PI * 1.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + 22, cy - 14, 10, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.stroke();

      const cupGrad = ctx.createLinearGradient(cx - 22, cy - 28, cx + 22, cy + 8);
      cupGrad.addColorStop(0, '#fde047');
      cupGrad.addColorStop(0.55, '#f59e0b');
      cupGrad.addColorStop(1, '#d97706');
      ctx.beginPath();
      ctx.moveTo(cx - 22, cy - 28);
      ctx.lineTo(cx + 22, cy - 28);
      ctx.quadraticCurveTo(cx + 21, cy + 4, cx, cy + 8);
      ctx.quadraticCurveTo(cx - 21, cy + 4, cx - 22, cy - 28);
      ctx.closePath();
      ctx.fillStyle = cupGrad;
      ctx.fill();
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = '#d97706';
      ctx.fillRect(cx - 5, cy + 7, 10, 12);
      drawRect(cx - 18, cy + 18, 36, 9, 4, '#b45309', '#92400e', 1);

      drawStarIcon(cx, cy - 12, 8, 3.8, '#fffbeb');
      drawStarIcon(cx - 38, cy - 26, 5.5, 2.2, '#fbbf24');
      drawStarIcon(cx + 38, cy - 22, 4.5, 1.8, '#fbbf24');
      ctx.restore();
    };

    const getCanvasFont = (
      weight: string,
      size: number,
      kind: 'display' | 'body' | 'mono' = 'body'
    ) => {
      const fam =
        kind === 'display'
          ? activeFont.displayFamily
          : kind === 'mono'
            ? activeFont.monoFamily
            : activeFont.bodyFamily;
      return `${weight} ${size}px ${fam}`;
    };

    const drawStyledText = (
      text: string,
      x: number,
      y: number,
      options?: { depth?: number; extrudeColor?: string }
    ) => {
      if (activeFont.is3D) {
        const depth = options?.depth ?? 2;
        const isDarkSurface =
          palette.isDark || ctx.fillStyle === '#ffffff';
        const extrudeColor =
          options?.extrudeColor ||
          (isDarkSurface
            ? 'rgba(2, 6, 23, 0.72)'
            : draft.theme === 'warm_paper'
              ? 'rgba(180, 83, 9, 0.25)'
              : 'rgba(29, 78, 216, 0.24)');
        const prevFill = ctx.fillStyle;
        ctx.fillStyle = extrudeColor;
        for (let d = depth; d >= 1; d--) {
          ctx.fillText(text, x + d, y + d);
        }
        ctx.fillStyle = prevFill;
      }
      ctx.fillText(text, x, y);
    };

    const wrapText = (text: string, maxW: number, font: string): string[] => {
      ctx.font = font;
      const words = String(text || '').split(/\s+/);
      const lines: string[] = [];
      let current = '';
      for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (ctx.measureText(candidate).width > maxW && current) {
          lines.push(current);
          current = word;
        } else {
          current = candidate;
        }
      }
      if (current) lines.push(current);
      return lines;
    };

    // Atmospheric Canvas backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
    bgGrad.addColorStop(0, palette.bgTop || palette.bg);
    bgGrad.addColorStop(1, palette.bgBottom || palette.bg);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    const glow = ctx.createRadialGradient(
      LOGICAL_W * 0.82,
      LOGICAL_H * 0.14,
      15,
      LOGICAL_W * 0.82,
      LOGICAL_H * 0.14,
      340
    );
    glow.addColorStop(0, palette.glowColor || 'rgba(59, 130, 246, 0.1)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    if (palette.id === 'warm_paper') {
      ctx.strokeStyle = palette.grid;
      ctx.lineWidth = 0.8;
      for (let ry = 32; ry < LOGICAL_H; ry += 28) {
        ctx.beginPath();
        ctx.moveTo(0, ry);
        ctx.lineTo(LOGICAL_W, ry);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.16)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(54, 0);
      ctx.lineTo(54, LOGICAL_H);
      ctx.stroke();
    } else if (palette.id === 'chalkboard') {
      ctx.save();
      ctx.strokeStyle = palette.grid;
      ctx.lineWidth = 0.5;
      ctx.globalAlpha = 0.45;
      for (let cx = 48; cx < LOGICAL_W; cx += 48) {
        ctx.beginPath();
        ctx.moveTo(cx, 0);
        ctx.lineTo(cx, LOGICAL_H);
        ctx.stroke();
      }
      for (let cy = 48; cy < LOGICAL_H; cy += 48) {
        ctx.beginPath();
        ctx.moveTo(0, cy);
        ctx.lineTo(LOGICAL_W, cy);
        ctx.stroke();
      }
      ctx.restore();
      const woodGrad = ctx.createLinearGradient(0, LOGICAL_H - 8, 0, LOGICAL_H);
      woodGrad.addColorStop(0, '#78350f');
      woodGrad.addColorStop(1, '#451a03');
      ctx.fillStyle = woodGrad;
      ctx.fillRect(0, LOGICAL_H - 7, LOGICAL_W, 7);
    } else {
      ctx.strokeStyle = palette.grid;
      ctx.lineWidth = 0.55;
      for (let gx = 40; gx < LOGICAL_W; gx += 40) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, LOGICAL_H);
        ctx.stroke();
      }
      for (let gy = 40; gy < LOGICAL_H; gy += 40) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(LOGICAL_W, gy);
        ctx.stroke();
      }
      ctx.fillStyle = palette.dotColor || palette.grid;
      for (let dx = 40; dx < LOGICAL_W; dx += 40) {
        for (let dy = 40; dy < LOGICAL_H; dy += 40) {
          ctx.fillRect(dx - 0.8, dy - 0.8, 1.6, 1.6);
        }
      }
    }
    ctx.strokeStyle = palette.isDark
      ? 'rgba(255, 255, 255, 0.06)'
      : 'rgba(15, 23, 42, 0.06)';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, LOGICAL_W - 1, LOGICAL_H - 1);

    const cardR = draft.cardRadius ?? activeAgeProfile.cardRadius;
    const promptSize = draft.promptFontSize ?? activeAgeProfile.promptFontSize;
    const optSize = draft.optionFontSize ?? activeAgeProfile.optionFontSize;
    const praiseList =
      draft.praiseMessages && draft.praiseMessages.length > 0
        ? draft.praiseMessages
        : activeAgeProfile.praiseMessages;
    const retryList =
      draft.retryMessages && draft.retryMessages.length > 0
        ? draft.retryMessages
        : activeAgeProfile.retryMessages;

    const drawFramedSceneImage = (
      x: number,
      y: number,
      w: number,
      h: number,
      r: number
    ) => {
      const img = sceneImgRef.current;
      if (!img || !sceneImgReadyRef.current) return false;
      ctx.save();
      drawRect(x, y, w, h, r, '#ffffff', palette.cardBorder, 1.4, {
        blur: 8,
        offsetY: 2,
      });
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 2, w - 4, h - 4, Math.max(4, r - 2));
      ctx.clip();
      const iw = img.naturalWidth || 800;
      const ih = img.naturalHeight || 600;
      const scale = Math.max((w - 4) / iw, (h - 4) / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
      ctx.restore();
      return true;
    };

    // Top HUD bar
    drawTactileCard(
      20,
      14,
      LOGICAL_W - 40,
      48,
      Math.min(14, cardR),
      palette.hudBg,
      palette.cardBorder,
      1.2
    );
    let hudTextX = 36;
    if (draft.headerIconId) {
      drawRect(30, 22, 32, 32, 8, palette.badgeBg, palette.cardBorder, 1);
      drawCanvasIcon(ctx, draft.headerIconId, 37, 29, 18, palette.badgeText);
      hudTextX = 72;
    }
    const scoreLabel = fmt(`${score} pt`);
    ctx.font = getCanvasFont('bold', 13, 'mono');
    const scoreW = Math.max(76, ctx.measureText(scoreLabel).width + 36);
    const scoreX = LOGICAL_W - 30 - scoreW;
    drawRect(
      scoreX,
      23,
      scoreW,
      30,
      8,
      palette.badgeBg,
      palette.cardBorder,
      1
    );
    drawStarIcon(scoreX + 15, 38, 6.5, 3, palette.accent || '#f59e0b');
    ctx.fillStyle = palette.badgeText;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    drawStyledText(scoreLabel, scoreX + scoreW - 10, 38, { depth: 1 });

    const completedMatchPairs = matchAllDone
      ? matchTotalPairs
      : Math.min(
          matchTotalPairs,
          matchRound * 4 + Object.keys(matchedMap).length
        );
    const counterLabel = fmt(
      mode === 'quiz_arcade'
        ? `Domanda ${Math.min(currentIdx + 1, playQuestions.length)}/${playQuestions.length}`
        : mode === 'matching_pairs'
          ? `Abbinamenti ${completedMatchPairs}/${matchTotalPairs}`
          : mode === 'wheel_challenge'
            ? `Estratte ${Object.keys(wheelUsed).length}/${playQuestions.length}`
            : `Parola ${Math.min(wordIdx + 1, wordList.length)}/${wordList.length}`
    );
    ctx.font = getCanvasFont('bold', 12, 'mono');
    const counterW = ctx.measureText(counterLabel).width + 22;
    const counterX = scoreX - 8 - counterW;
    drawRect(
      counterX,
      23,
      counterW,
      30,
      8,
      palette.isDark ? 'rgba(255, 255, 255, 0.06)' : '#f1f5f9',
      palette.cardBorder,
      1
    );
    ctx.fillStyle = palette.muted;
    ctx.textAlign = 'center';
    drawStyledText(counterLabel, counterX + counterW / 2, 38, { depth: 1 });

    let leftChipEdge = counterX;
    if (streak >= 2) {
      const streakLabel = fmt(`Serie x${streak}`);
      ctx.font = getCanvasFont('bold', 12, 'mono');
      const streakW = ctx.measureText(streakLabel).width + 26;
      const streakX = counterX - 8 - streakW;
      leftChipEdge = streakX;
      drawRect(
        streakX,
        23,
        streakW,
        30,
        8,
        palette.successBg,
        palette.successBorder,
        1
      );
      drawStarIcon(streakX + 12, 38, 5.5, 2.6, palette.accent || '#f59e0b');
      ctx.fillStyle = palette.successText;
      ctx.textAlign = 'right';
      drawStyledText(streakLabel, streakX + streakW - 8, 38, { depth: 1 });
    }

    ctx.fillStyle = palette.text;
    ctx.font = getCanvasFont('bold', 13.5, 'display');
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const rawHudTitle = fmt(
      draft.subtitle.trim() || draft.title.trim() || effectiveQuiz.title
    );
    const maxHudTitleW = Math.max(120, leftChipEdge - hudTextX - 14);
    let hudTitle = rawHudTitle;
    if (ctx.measureText(hudTitle).width > maxHudTitleW) {
      while (
        hudTitle.length > 3 &&
        ctx.measureText(`${hudTitle}…`).width > maxHudTitleW
      ) {
        hudTitle = hudTitle.slice(0, -1);
      }
      hudTitle = `${hudTitle.trim()}…`;
    }
    drawStyledText(hudTitle, hudTextX, 38, { depth: 2 });
    ctx.textAlign = 'left';

    const drawQuestionStage = (
      q: CanvasEditableQuestion,
      nextLabel: string
    ) => {
      if (mode === 'quiz_arcade' && playQuestions.length > 0) {
        drawRect(20, 69, LOGICAL_W - 40, 7, 3.5, palette.grid);
        const pct =
          (currentIdx + (answered || openRevealed ? 1 : 0)) /
          playQuestions.length;
        const fillW = Math.max(14, (LOGICAL_W - 40) * pct);
        const pGrad = ctx.createLinearGradient(20, 69, 20 + fillW, 69);
        pGrad.addColorStop(0, palette.primary);
        pGrad.addColorStop(1, palette.accent || palette.primaryHover);
        drawRect(20, 69, fillW, 7, 3.5, pGrad);
      }

      const cardTop = 84;
      drawTactileCard(
        20,
        cardTop,
        LOGICAL_W - 40,
        122,
        cardR,
        palette.cardBg,
        palette.cardBorder,
        1.5
      );
      const hasThumb = Boolean(sceneImgRef.current && sceneImgReadyRef.current);
      const thumbW = 162;
      const thumbH = 104;
      const thumbX = LOGICAL_W - 32 - thumbW;
      const thumbY = cardTop + 9;

      let qTextX = 42;
      let qMaxW = hasThumb ? LOGICAL_W - 96 - thumbW - 14 : LOGICAL_W - 96;
      if (q.iconId) {
        drawRect(
          36,
          cardTop + 31,
          56,
          56,
          Math.min(14, cardR),
          palette.badgeBg,
          palette.cardBorder,
          1
        );
        drawCanvasIcon(ctx, q.iconId, 48, cardTop + 43, 32, palette.badgeText);
        qTextX = 106;
        qMaxW = hasThumb ? LOGICAL_W - 160 - thumbW - 14 : LOGICAL_W - 160;
      }

      ctx.fillStyle = palette.primary;
      ctx.beginPath();
      ctx.arc(qTextX + 4, cardTop + 18, 3.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = palette.muted;
      ctx.font = getCanvasFont('700', 11, 'body');
      ctx.textBaseline = 'top';
      const typeLabel =
        q.type === 'multiple_choice'
          ? 'SCELTA MULTIPLA'
          : q.type === 'true_false'
            ? 'VERO / FALSO'
            : q.type === 'column_calculation'
              ? 'CALCOLO IN COLONNA'
              : 'RISPOSTA APERTA';
      drawStyledText(fmt(`${typeLabel} · ${q.points} PT`), qTextX + 13, cardTop + 12, {
        depth: 1,
      });

      if (draft.uppercaseMode && q.prompt.trim()) {
        const audioBtnW = 96;
        const audioBtnX = hasThumb ? thumbX - audioBtnW - 10 : LOGICAL_W - 34 - audioBtnW;
        drawAudioButton(audioBtnX, cardTop + 7, audioBtnW, 22, q.prompt, 'Ascolta');
      }

      const qFont = getCanvasFont('bold', promptSize, 'display');
      const qLines = wrapText(fmt(q.prompt), qMaxW, qFont);
      ctx.fillStyle = palette.text;
      ctx.font = qFont;
      ctx.textBaseline = 'top';
      for (let i = 0; i < Math.min(3, qLines.length); i++) {
        drawStyledText(qLines[i], qTextX, cardTop + 32 + i * (promptSize + 6), {
          depth: 2,
        });
      }

      if (hasThumb) {
        const hoverThumb = hoverIdxRef.current === boxes.length;
        if (drawFramedSceneImage(thumbX, thumbY, thumbW, thumbH, 10)) {
          if (hoverThumb) {
            drawRect(thumbX, thumbY, thumbW, thumbH, 10, undefined, palette.primary, 2);
          }
          drawRect(
            thumbX + thumbW - 76,
            thumbY + thumbH - 22,
            70,
            17,
            6,
            'rgba(15, 23, 42, 0.78)'
          );
          ctx.fillStyle = '#ffffff';
          ctx.font = getCanvasFont('700', 9.5, 'body');
          ctx.textBaseline = 'middle';
          ctx.textAlign = 'center';
          drawStyledText(
            fmt('Ingrandisci'),
            thumbX + thumbW - 41,
            thumbY + thumbH - 13.5,
            { depth: 0 }
          );
          ctx.textAlign = 'left';
          boxes.push({
            x: thumbX,
            y: thumbY,
            w: thumbW,
            h: thumbH,
            action: 'toggle_zoom',
          });
        }
      }

      const optTop = cardTop + 134;

      if (q.type === 'open' || q.type === 'column_calculation') {
        drawTactileCard(
          20,
          optTop,
          LOGICAL_W - 40,
          134,
          cardR,
          palette.cardBg,
          palette.cardBorder,
          1.5
        );
        const openFont = getCanvasFont('600', optSize + 1, 'body');
        ctx.fillStyle = openRevealed ? palette.text : palette.muted;
        ctx.font = openFont;
        const openText = openRevealed
          ? fmt(
              q.type === 'column_calculation'
                ? `Risultato esatto: ${q.correctAnswerText}`
                : `Risposta modello: ${q.correctAnswerText}`
            )
          : fmt(
              q.type === 'column_calculation'
                ? 'Calcolo in colonna: esegui l’operazione incolonnando uk, h, da, u sul quaderno o alla LIM, poi verifica il risultato.'
                : 'Domanda aperta: invita gli alunni a formulare la risposta oralmente o sul quaderno, poi scopri la risposta guida.'
            );
        const oLines = wrapText(
          openText,
          draft.uppercaseMode ? LOGICAL_W - 150 : LOGICAL_W - 92,
          openFont
        );
        for (let i = 0; i < Math.min(4, oLines.length); i++) {
          drawStyledText(oLines[i], 42, optTop + 24 + i * 24, { depth: 1 });
        }
        if (draft.uppercaseMode) {
          drawAudioButton(
            LOGICAL_W - 134,
            optTop + 14,
            98,
            26,
            openRevealed
              ? `Risposta modello: ${q.correctAnswerText}`
              : 'Domanda aperta: invita gli alunni a formulare la risposta oralmente o sul quaderno, poi scopri la risposta guida.',
            'Ascolta'
          );
        }

        const btnY = optTop + 150;
        if (!openRevealed) {
          const hovered = hoverIdxRef.current === boxes.length;
          drawTactileButton(
            20,
            btnY,
            248,
            46,
            10,
            palette.primary,
            palette.primaryHover,
            palette.bevelColor,
            hovered
          );
          ctx.fillStyle = '#ffffff';
          ctx.font = getCanvasFont('bold', 14, 'display');
          ctx.textBaseline = 'middle';
          ctx.textAlign = 'center';
          drawStyledText(fmt('Mostra risposta guida'), 20 + 124, btnY + 22, {
            depth: 2,
            extrudeColor: 'rgba(2, 6, 23, 0.55)',
          });
          ctx.textAlign = 'left';
          boxes.push({ x: 20, y: btnY, w: 248, h: 46, action: 'reveal_open' });
        } else {
          drawTactileCard(
            20,
            btnY,
            LOGICAL_W - 245,
            58,
            12,
            palette.badgeBg,
            palette.cardBorder,
            1.2
          );
          ctx.fillStyle = palette.badgeText;
          const expFont = getCanvasFont('500', 13, 'body');
          const expText = q.explanation || q.suggestedRubric || '';
          const expLines = wrapText(
            fmt(expText),
            draft.uppercaseMode && expText.trim() ? LOGICAL_W - 320 : LOGICAL_W - 280,
            expFont
          );
          ctx.font = expFont;
          for (let i = 0; i < Math.min(2, expLines.length); i++) {
            drawStyledText(expLines[i], 36, btnY + 12 + i * 18, { depth: 1 });
          }
          if (draft.uppercaseMode && expText.trim()) {
            drawAudioButton(LOGICAL_W - 262, btnY + 15, 28, 28, expText);
          }

          const hoveredNext = hoverIdxRef.current === boxes.length;
          drawTactileButton(
            LOGICAL_W - 208,
            btnY + 5,
            188,
            46,
            10,
            '#10b981',
            '#059669',
            '#047857',
            hoveredNext
          );
          ctx.fillStyle = '#ffffff';
          ctx.font = getCanvasFont('bold', 14, 'display');
          ctx.textBaseline = 'middle';
          ctx.textAlign = 'center';
          drawStyledText(fmt(nextLabel), LOGICAL_W - 208 + 94, btnY + 27, {
            depth: 2,
            extrudeColor: 'rgba(2, 6, 23, 0.55)',
          });
          ctx.textAlign = 'left';
          boxes.push({
            x: LOGICAL_W - 208,
            y: btnY + 5,
            w: 188,
            h: 46,
            action: 'next_q',
          });
        }
      } else {
        const bw = (LOGICAL_W - 56) / 2;
        const bh = 84;
        q.options.forEach((opt, oi) => {
          const col = oi % 2;
          const row = Math.floor(oi / 2);
          const bx = 20 + col * (bw + 16);
          const by = optTop + row * (bh + 12);
          const hasAudioBtn = draft.uppercaseMode;
          const cardBoxIdx = boxes.length + (hasAudioBtn ? 1 : 0);
          const isHovered = !answered && hoverIdxRef.current === cardBoxIdx;

          let fill = palette.cardBg;
          let stroke = isHovered ? palette.primary : palette.cardBorder;
          let txtCol = palette.text;
          let badgeBg = palette.badgeBg;
          let badgeTxt = palette.badgeText;
          let lipCol = palette.isDark ? '#0f172a' : '#cbd5e1';
          let dimAlpha = 1;

          if (answered) {
            if (oi === q.correctAnswerIndex) {
              fill = palette.successBg;
              stroke = palette.successBorder;
              txtCol = palette.successText;
              badgeBg = palette.successAccent;
              badgeTxt = '#ffffff';
              lipCol = '#047857';
            } else if (oi === selectedOpt) {
              fill = palette.errorBg;
              stroke = palette.errorBorder;
              txtCol = palette.errorText;
              badgeBg = palette.errorAccent;
              badgeTxt = '#ffffff';
              lipCol = '#be123c';
            } else {
              dimAlpha = 0.62;
            }
          } else if (isHovered) {
            lipCol = palette.primary;
          }

          ctx.save();
          ctx.globalAlpha = dimAlpha;
          const cardOffsetY = isHovered ? -1.5 : 0;
          drawRect(bx, by + cardOffsetY + 2.5, bw, bh, cardR, lipCol);
          drawTactileCard(
            bx,
            by + cardOffsetY,
            bw,
            bh,
            cardR,
            fill,
            stroke,
            isHovered || answered ? 2 : 1.5
          );
          const badge =
            q.type === 'true_false'
              ? oi === 0
                ? 'V'
                : 'F'
              : String.fromCharCode(65 + oi);
          drawRect(
            bx + 14,
            by + cardOffsetY + 23,
            38,
            38,
            9,
            badgeBg,
            answered && (oi === q.correctAnswerIndex || oi === selectedOpt)
              ? undefined
              : palette.cardBorder,
            1
          );
          ctx.fillStyle = badgeTxt;
          ctx.font = getCanvasFont('bold', 14, 'display');
          ctx.textBaseline = 'middle';
          ctx.textAlign = 'center';
          drawStyledText(badge, bx + 33, by + cardOffsetY + 42, {
            depth: 2,
            extrudeColor:
              badgeTxt === '#ffffff' ? 'rgba(2, 6, 23, 0.55)' : undefined,
          });
          ctx.textAlign = 'left';

          const showStatusBadge =
            answered && (oi === q.correctAnswerIndex || oi === selectedOpt);
          const optWrapTrim =
            (showStatusBadge ? 106 : 80) + (hasAudioBtn ? 34 : 0);
          const optFont = getCanvasFont('600', optSize, 'body');
          const optLines = wrapText(fmt(opt), bw - optWrapTrim, optFont);
          ctx.fillStyle = txtCol;
          ctx.font = optFont;
          ctx.textBaseline = 'top';
          const startTextY =
            optLines.length > 1
              ? by + cardOffsetY + 21
              : by + cardOffsetY + 33;
          for (let li = 0; li < Math.min(2, optLines.length); li++) {
            drawStyledText(optLines[li], bx + 62, startTextY + li * 20, {
              depth: 1,
            });
          }

          if (showStatusBadge) {
            const isOkOpt = oi === q.correctAnswerIndex;
            drawRect(
              bx + bw - 38,
              by + cardOffsetY + 29,
              26,
              26,
              13,
              isOkOpt ? palette.successAccent : palette.errorAccent
            );
            drawStatusGlyph(
              bx + bw - 25,
              by + cardOffsetY + 42,
              isOkOpt,
              '#ffffff'
            );
          }
          ctx.restore();

          if (hasAudioBtn) {
            const spkX = showStatusBadge ? bx + bw - 72 : bx + bw - 40;
            const spkSpeakText =
              q.type === 'true_false'
                ? opt
                : `Risposta ${badge}: ${opt}`;
            drawAudioButton(spkX, by + cardOffsetY + 29, 28, 26, spkSpeakText);
          }

          if (!answered) {
            boxes.push({
              x: bx,
              y: by,
              w: bw,
              h: bh,
              action: 'pick_opt',
              value: oi,
            });
          }
        });

        if (answered) {
          const rows = Math.ceil(q.options.length / 2);
          const fy = optTop + rows * (bh + 12) + 6;
          const isRight = selectedOpt === q.correctAnswerIndex;
          drawTactileCard(
            20,
            fy,
            LOGICAL_W - 244,
            62,
            12,
            isRight ? palette.successBg : palette.errorBg,
            isRight ? palette.successBorder : palette.errorBorder,
            1.4
          );
          drawRect(
            32,
            fy + 18,
            26,
            26,
            13,
            isRight ? palette.successAccent : palette.errorAccent
          );
          drawStatusGlyph(45, fy + 31, isRight, '#ffffff');
          ctx.fillStyle = isRight ? palette.successText : palette.errorText;
          const prefixMsg = isRight
            ? praiseList[currentIdx % praiseList.length]
            : retryList[currentIdx % retryList.length];
          const msg = `${prefixMsg} ${q.explanation || ''}`;
          const expFont = getCanvasFont('600', 13, 'body');
          const fLines = wrapText(
            fmt(msg),
            draft.uppercaseMode ? LOGICAL_W - 344 : LOGICAL_W - 304,
            expFont
          );
          ctx.font = expFont;
          ctx.textBaseline = 'top';
          for (let fl = 0; fl < Math.min(2, fLines.length); fl++) {
            drawStyledText(fLines[fl], 68, fy + 14 + fl * 18, {
              depth: 1,
            });
          }
          if (draft.uppercaseMode) {
            drawAudioButton(LOGICAL_W - 262, fy + 17, 28, 28, msg);
          }

          const hoverNext = hoverIdxRef.current === boxes.length;
          drawTactileButton(
            LOGICAL_W - 208,
            fy + 7,
            188,
            46,
            10,
            palette.primary,
            palette.primaryHover,
            palette.bevelColor,
            hoverNext
          );
          ctx.fillStyle = '#ffffff';
          ctx.font = getCanvasFont('bold', 14, 'display');
          ctx.textBaseline = 'middle';
          ctx.textAlign = 'center';
          drawStyledText(fmt(nextLabel), LOGICAL_W - 208 + 94, fy + 29, {
            depth: 2,
            extrudeColor: 'rgba(2, 6, 23, 0.55)',
          });
          ctx.textAlign = 'left';
          boxes.push({
            x: LOGICAL_W - 208,
            y: fy + 7,
            w: 188,
            h: 46,
            action: 'next_q',
          });
        }
      }
    };

    if (mode === 'quiz_arcade') {
      if (finished || playQuestions.length === 0) {
        drawTactileCard(
          90,
          92,
          LOGICAL_W - 180,
          380,
          cardR,
          palette.cardBg,
          palette.cardBorder,
          1.5
        );
        const hasImgDone = Boolean(
          playQuestions.length > 0 &&
            sceneImgRef.current &&
            sceneImgReadyRef.current
        );
        if (playQuestions.length > 0) {
          if (hasImgDone) {
            drawFramedSceneImage(124, 126, 220, 165, 14);
            drawTrophyIllustration(585, 178);
          } else {
            drawTrophyIllustration(LOGICAL_W / 2, 166);
          }
        }
        const textCenterX = hasImgDone ? 585 : LOGICAL_W / 2;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle =
          playQuestions.length === 0 ? palette.muted : palette.successAccent;
        ctx.font = getCanvasFont('bold', 22, 'display');
        drawStyledText(
          fmt(
            playQuestions.length === 0
              ? 'Nessun quesito attivo'
              : draft.completionHeadline || activeAgeProfile.completionHeadline
          ),
          textCenterX,
          246,
          {
            depth: 2,
            extrudeColor:
              playQuestions.length === 0 ? undefined : 'rgba(6, 78, 59, 0.25)',
          }
        );

        if (playQuestions.length > 0) {
          const ratio = correctCount / Math.max(1, playQuestions.length);
          const starsEarned = ratio >= 0.8 ? 3 : ratio >= 0.45 ? 2 : 1;
          for (let st = 0; st < 3; st++) {
            drawStarIcon(
              textCenterX - 34 + st * 34,
              280,
              11,
              5,
              st < starsEarned ? palette.accent || '#f59e0b' : '#cbd5e1'
            );
          }
        }

        drawRect(
          LOGICAL_W / 2 - 260,
          304,
          164,
          62,
          12,
          palette.badgeBg,
          palette.cardBorder,
          1
        );
        drawRect(
          LOGICAL_W / 2 - 82,
          304,
          164,
          62,
          12,
          palette.badgeBg,
          palette.cardBorder,
          1
        );
        drawRect(
          LOGICAL_W / 2 + 96,
          304,
          164,
          62,
          12,
          palette.badgeBg,
          palette.cardBorder,
          1
        );
        ctx.fillStyle = palette.muted;
        ctx.font = getCanvasFont('700', 10.5, 'body');
        drawStyledText(fmt('PUNTEGGIO'), LOGICAL_W / 2 - 178, 322, {
          depth: 1,
        });
        drawStyledText(fmt('COMPLETATI'), LOGICAL_W / 2, 322, {
          depth: 1,
        });
        drawStyledText(fmt('SERIE MAX'), LOGICAL_W / 2 + 178, 322, {
          depth: 1,
        });

        ctx.fillStyle = palette.text;
        ctx.font = getCanvasFont('bold', 20, 'mono');
        drawStyledText(
          fmt(playQuestions.length === 0 ? '0 PT' : `${score} PT`),
          LOGICAL_W / 2 - 178,
          346,
          { depth: 2 }
        );
        drawStyledText(
          fmt(`${playQuestions.length}/${playQuestions.length}`),
          LOGICAL_W / 2,
          346,
          { depth: 2 }
        );
        drawStyledText(fmt(`x${maxStreak}`), LOGICAL_W / 2 + 178, 346, {
          depth: 2,
        });

        ctx.fillStyle = palette.muted;
        ctx.font = getCanvasFont('500', 13, 'body');
        drawStyledText(
          fmt(
            playQuestions.length === 0
              ? 'Attiva almeno un quesito in Modifica Attività'
              : draft.title
          ),
          LOGICAL_W / 2,
          384,
          { depth: 1 }
        );

        if (playQuestions.length > 0) {
          const hoverRestart = hoverIdxRef.current === boxes.length;
          drawTactileButton(
            LOGICAL_W / 2 - 115,
            404,
            230,
            46,
            11,
            palette.primary,
            palette.primaryHover,
            palette.bevelColor,
            hoverRestart
          );
          ctx.fillStyle = '#ffffff';
          ctx.font = getCanvasFont('bold', 15, 'display');
          drawStyledText(fmt('Gioca ancora'), LOGICAL_W / 2, 426, {
            depth: 2,
            extrudeColor: 'rgba(2, 6, 23, 0.55)',
          });
          boxes.push({
            x: LOGICAL_W / 2 - 115,
            y: 404,
            w: 230,
            h: 46,
            action: 'restart',
          });
        }
        ctx.textAlign = 'left';
      } else {
        drawQuestionStage(
          playQuestions[currentIdx],
          currentIdx + 1 >= playQuestions.length
            ? 'Vedi risultato'
            : 'Prossima →'
        );
      }
    } else if (mode === 'matching_pairs') {
      if (matchAllDone || matchTotalPairs === 0) {
        drawTactileCard(
          90,
          92,
          LOGICAL_W - 180,
          380,
          cardR,
          palette.cardBg,
          palette.cardBorder,
          1.5
        );
        if (matchTotalPairs > 0) {
          drawTrophyIllustration(LOGICAL_W / 2, 166);
        }
        ctx.fillStyle =
          matchTotalPairs === 0 ? palette.muted : palette.successAccent;
        ctx.font = getCanvasFont('bold', 22, 'display');
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        drawStyledText(
          fmt(
            matchTotalPairs === 0
              ? 'Nessuna coppia disponibile'
              : draft.completionHeadline || 'Tutti gli abbinamenti completati!'
          ),
          LOGICAL_W / 2,
          248,
          { depth: 2 }
        );
        if (matchTotalPairs > 0) {
          ctx.fillStyle = palette.muted;
          ctx.font = getCanvasFont('600', 14, 'body');
          drawStyledText(
            fmt(
              `Coppie completate: ${matchTotalPairs}/${matchTotalPairs} · Punteggio: ${score} pt · Serie max: x${maxStreak}`
            ),
            LOGICAL_W / 2,
            286,
            { depth: 1 }
          );
          const hovMatchRes = hoverIdxRef.current === boxes.length;
          drawTactileButton(
            LOGICAL_W / 2 - 115,
            360,
            230,
            46,
            11,
            palette.primary,
            palette.primaryHover,
            palette.bevelColor,
            hovMatchRes
          );
          ctx.fillStyle = '#ffffff';
          ctx.font = getCanvasFont('bold', 15, 'display');
          drawStyledText(fmt('Gioca ancora'), LOGICAL_W / 2, 383, {
            depth: 2,
            extrudeColor: 'rgba(2, 6, 23, 0.55)',
          });
          boxes.push({
            x: LOGICAL_W / 2 - 115,
            y: 360,
            w: 230,
            h: 46,
            action: 'restart',
          });
        }
        ctx.textAlign = 'left';
      } else {
      drawTactileCard(
        20,
        72,
        LOGICAL_W - 40,
        38,
        10,
        palette.badgeBg,
        palette.cardBorder,
        1
      );
      ctx.fillStyle = palette.badgeText;
      ctx.font = getCanvasFont('600', 13, 'body');
      ctx.textBaseline = 'middle';
      drawStyledText(fmt(statusNote), 36, 91, { depth: 1 });
      if (draft.uppercaseMode) {
        drawAudioButton(LOGICAL_W - 126, 79, 96, 24, statusNote, 'Ascolta');
      }

      const rowH = 86;
      const leftX = 24;
      const rightX = LOGICAL_W - 404;
      const cardW = 380;

      Object.entries(matchedMap).forEach(([leftIdxStr, rightSlot]) => {
        const li = Number(leftIdxStr);
        const y1 = 122 + li * (rowH + 10) + rowH / 2;
        const y2 = 122 + rightSlot * (rowH + 10) + rowH / 2;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(leftX + cardW, y1);
        ctx.bezierCurveTo(
          leftX + cardW + 48,
          y1,
          rightX - 48,
          y2,
          rightX,
          y2
        );
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.25)';
        ctx.lineWidth = 8;
        ctx.stroke();
        ctx.strokeStyle = palette.successAccent;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();

        const mx = (leftX + cardW + rightX) / 2;
        const my = (y1 + y2) / 2;
        drawRect(mx - 10, my - 10, 20, 20, 10, palette.successAccent, '#ffffff', 1.5);
        drawStatusGlyph(mx, my, true, '#ffffff');
      });

      matchLefts.forEach((pair, li) => {
        const y = 122 + li * (rowH + 10);
        const isMatched = li in matchedMap;
        const isSel = selectedLeftIdx === li;
        const cardBoxIdx = boxes.length + (draft.uppercaseMode ? 1 : 0);
        const isHovered = !isMatched && hoverIdxRef.current === cardBoxIdx;

        drawTactileCard(
          leftX,
          y,
          cardW,
          rowH,
          12,
          isMatched
            ? palette.successBg
            : isSel
              ? palette.badgeBg
              : palette.cardBg,
          isMatched
            ? palette.successBorder
            : isSel || isHovered
              ? palette.primary
              : palette.cardBorder,
          isSel ? 2.5 : 1.5
        );

        ctx.beginPath();
        ctx.arc(leftX + cardW, y + rowH / 2, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = isMatched
          ? palette.successAccent
          : isSel
            ? palette.primary
            : palette.cardBorder;
        ctx.fill();
        ctx.strokeStyle = palette.cardBg;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        let lTextX = leftX + 16;
        let lMaxW = cardW - (draft.uppercaseMode ? 70 : 36);
        if (pair.leftIconId) {
          drawRect(
            leftX + 12,
            y + 23,
            40,
            40,
            9,
            isMatched ? palette.successAccent : palette.badgeBg
          );
          drawCanvasIcon(
            ctx,
            pair.leftIconId,
            leftX + 20,
            y + 31,
            24,
            isMatched ? '#ffffff' : palette.badgeText
          );
          lTextX = leftX + 62;
          lMaxW = cardW - (draft.uppercaseMode ? 116 : 82);
        }
        const lFont = getCanvasFont('600', 13, 'body');
        const lines = wrapText(fmt(pair.left), lMaxW, lFont);
        ctx.fillStyle = isMatched ? palette.successText : palette.text;
        ctx.font = lFont;
        ctx.textBaseline = 'top';
        for (let i = 0; i < Math.min(3, lines.length); i++) {
          drawStyledText(lines[i], lTextX, y + 14 + i * 19, { depth: 1 });
        }
        if (draft.uppercaseMode) {
          drawAudioButton(leftX + cardW - 38, y + 30, 28, 26, pair.left);
        }
        if (!isMatched) {
          boxes.push({
            x: leftX,
            y,
            w: cardW,
            h: rowH,
            action: 'match_left',
            value: li,
          });
        }
      });

      matchRights.forEach((pair, ri) => {
        const y = 122 + ri * (rowH + 10);
        const isMatched = Object.values(matchedMap).includes(ri);
        const cardBoxIdx = boxes.length + (draft.uppercaseMode ? 1 : 0);
        const isHovered = !isMatched && hoverIdxRef.current === cardBoxIdx;

        drawTactileCard(
          rightX,
          y,
          cardW,
          rowH,
          12,
          isMatched ? palette.successBg : palette.cardBg,
          isMatched
            ? palette.successBorder
            : isHovered
              ? palette.primary
              : palette.cardBorder,
          1.5
        );

        ctx.beginPath();
        ctx.arc(rightX, y + rowH / 2, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = isMatched
          ? palette.successAccent
          : isHovered
            ? palette.primary
            : palette.cardBorder;
        ctx.fill();
        ctx.strokeStyle = palette.cardBg;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        let rTextX = rightX + 18;
        let rMaxW = cardW - (draft.uppercaseMode ? 72 : 38);
        if (pair.rightIconId) {
          drawRect(
            rightX + 14,
            y + 23,
            40,
            40,
            9,
            isMatched ? palette.successAccent : palette.badgeBg
          );
          drawCanvasIcon(
            ctx,
            pair.rightIconId,
            rightX + 22,
            y + 31,
            24,
            isMatched ? '#ffffff' : palette.badgeText
          );
          rTextX = rightX + 64;
          rMaxW = cardW - (draft.uppercaseMode ? 118 : 84);
        }
        const rFont = getCanvasFont('600', 13, 'body');
        const lines = wrapText(fmt(pair.right), rMaxW, rFont);
        ctx.fillStyle = isMatched ? palette.successText : palette.text;
        ctx.font = rFont;
        ctx.textBaseline = 'top';
        for (let i = 0; i < Math.min(3, lines.length); i++) {
          drawStyledText(lines[i], rTextX, y + 14 + i * 19, { depth: 1 });
        }
        if (draft.uppercaseMode) {
          drawAudioButton(rightX + cardW - 38, y + 30, 28, 26, pair.right);
        }
        if (!isMatched) {
          boxes.push({
            x: rightX,
            y,
            w: cardW,
            h: rowH,
            action: 'match_right',
            value: ri,
          });
        }
      });

      if (
        matchLefts.length > 0 &&
        Object.keys(matchedMap).length === matchLefts.length
      ) {
        const hasMoreMatchRounds = (matchRound + 1) * 4 < matchTotalPairs;
        const hoverNextRound = hoverIdxRef.current === boxes.length;
        drawTactileButton(
          LOGICAL_W / 2 - 130,
          LOGICAL_H - 48,
          260,
          38,
          10,
          '#10b981',
          '#059669',
          '#047857',
          hoverNextRound
        );
        ctx.fillStyle = '#ffffff';
        ctx.font = getCanvasFont('bold', 14, 'display');
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        drawStyledText(
          fmt(
            hasMoreMatchRounds
              ? 'Prossimo gruppo di coppie →'
              : 'Vedi risultato'
          ),
          LOGICAL_W / 2,
          LOGICAL_H - 30,
          { depth: 2, extrudeColor: 'rgba(2, 6, 23, 0.55)' }
        );
        ctx.textAlign = 'left';
        boxes.push({
          x: LOGICAL_W / 2 - 130,
          y: LOGICAL_H - 48,
          w: 260,
          h: 38,
          action: 'next_match_round',
        });
      }
      }
    } else if (mode === 'wheel_challenge') {
      if (wheelPickedIdx === -1 || !playQuestions[wheelPickedIdx]) {
        const cx = 278;
        const cy = 304;
        const rad = 186;
        const count = Math.max(1, playQuestions.length);
        const sliceColors = [
          '#1d4ed8',
          '#059669',
          '#d97706',
          '#0284c7',
          '#4f46e5',
          '#0d9488',
        ];
        const step = (Math.PI * 2) / count;

        ctx.save();
        ctx.shadowColor = palette.shadowColor || 'rgba(15, 23, 42, 0.25)';
        ctx.shadowBlur = 24;
        ctx.shadowOffsetY = 8;
        ctx.beginPath();
        ctx.arc(cx, cy, rad + 12, 0, Math.PI * 2);
        ctx.fillStyle = '#1e293b';
        ctx.fill();
        ctx.restore();

        ctx.beginPath();
        ctx.arc(cx, cy, rad + 12, 0, Math.PI * 2);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        for (let si = 0; si < count; si++) {
          const a0 = wheelAngleRef.current + si * step;
          const a1 = a0 + step;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.arc(cx, cy, rad, a0, a1);
          ctx.closePath();
          if (wheelUsed[si]) {
            ctx.fillStyle = '#cbd5e1';
          } else {
            const sGrad = ctx.createRadialGradient(cx, cy, 18, cx, cy, rad);
            sGrad.addColorStop(0, '#ffffff');
            sGrad.addColorStop(0.28, sliceColors[si % sliceColors.length]);
            sGrad.addColorStop(1, sliceColors[si % sliceColors.length]);
            ctx.fillStyle = sGrad;
          }
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(a0 + step / 2);
          ctx.fillStyle = wheelUsed[si] ? '#475569' : '#ffffff';
          ctx.font = getCanvasFont('bold', 14, 'display');
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          drawStyledText(`D${si + 1}`, rad - 18, 0, {
            depth: 2,
            extrudeColor: wheelUsed[si]
              ? 'rgba(15, 23, 42, 0.18)'
              : 'rgba(2, 6, 23, 0.55)',
          });
          ctx.restore();
        }

        const pegCount = Math.max(12, count * 2);
        for (let pg = 0; pg < pegCount; pg++) {
          const pa = wheelAngleRef.current + (Math.PI * 2 * pg) / pegCount;
          ctx.beginPath();
          ctx.arc(
            cx + Math.cos(pa) * (rad + 6),
            cy + Math.sin(pa) * (rad + 6),
            3.2,
            0,
            Math.PI * 2
          );
          ctx.fillStyle = pg % 2 === 0 ? '#fde047' : '#ffffff';
          ctx.fill();
        }

        ctx.save();
        ctx.shadowColor = 'rgba(15, 23, 42, 0.3)';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(cx, cy, 26, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.restore();
        ctx.beginPath();
        ctx.arc(cx, cy, 21, 0, Math.PI * 2);
        ctx.fillStyle = palette.primary;
        ctx.fill();
        drawStarIcon(cx, cy, 9, 4, '#fde047');

        ctx.save();
        ctx.shadowColor = 'rgba(15, 23, 42, 0.35)';
        ctx.shadowBlur = 6;
        ctx.beginPath();
        ctx.moveTo(cx + rad + 26, cy - 14);
        ctx.lineTo(cx + rad - 8, cy);
        ctx.lineTo(cx + rad + 26, cy + 14);
        ctx.closePath();
        ctx.fillStyle = '#e11d48';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();

        drawTactileCard(
          520,
          116,
          354,
          348,
          cardR,
          palette.cardBg,
          palette.cardBorder,
          1.5
        );
        const wheelImgShown = drawFramedSceneImage(548, 134, 298, 138, 10);
        const infoTopY = wheelImgShown ? 286 : 164;
        if (!wheelImgShown) {
          drawRect(
            548,
            144,
            42,
            42,
            11,
            palette.badgeBg,
            palette.cardBorder,
            1
          );
          drawStarIcon(569, 165, 10, 4.5, palette.primary);
        }

        ctx.fillStyle = palette.text;
        ctx.font = getCanvasFont('bold', 17, 'display');
        ctx.textBaseline = 'top';
        drawStyledText(
          fmt('Ruota delle Domande'),
          wheelImgShown ? 548 : 602,
          wheelImgShown ? infoTopY : 154,
          { depth: 2 }
        );

        const wDescFont = getCanvasFont('500', 13, 'body');
        const descLines = wrapText(
          fmt(
            draft.missionHook ||
              'Estrai a sorte un quesito dell’attività e risolvetelo insieme sullo schermo interattivo.'
          ),
          296,
          wDescFont
        );
        ctx.fillStyle = palette.muted;
        ctx.font = wDescFont;
        for (let i = 0; i < Math.min(2, descLines.length); i++) {
          drawStyledText(
            descLines[i],
            548,
            (wheelImgShown ? infoTopY + 24 : 202) + i * 19,
            { depth: 1 }
          );
        }

        const remCount = Math.max(
          0,
          playQuestions.length - Object.keys(wheelUsed).length
        );
        const remY = wheelImgShown ? 356 : 296;
        drawRect(
          548,
          remY,
          draft.uppercaseMode ? 190 : 296,
          28,
          8,
          palette.badgeBg,
          palette.cardBorder,
          1
        );
        ctx.fillStyle = palette.badgeText;
        ctx.font = getCanvasFont('bold', draft.uppercaseMode ? 11 : 12, 'mono');
        ctx.textBaseline = 'middle';
        drawStyledText(
          fmt(`Disponibili: ${remCount}/${playQuestions.length}`),
          560,
          remY + 14,
          { depth: 1 }
        );
        if (draft.uppercaseMode) {
          const wheelIntroText = `Ruota delle Domande. ${
            draft.missionHook ||
            'Estrai a sorte un quesito dell’attività e risolvetelo insieme sullo schermo interattivo.'
          }`;
          drawAudioButton(746, remY, 98, 28, wheelIntroText, 'Ascolta');
        }

        const spinY = wheelImgShown ? 396 : 340;
        const canSpin = !isSpinning && playQuestions.length > 0;
        const hoverSpin = canSpin && hoverIdxRef.current === boxes.length;
        if (!canSpin) {
          drawRect(548, spinY, 296, 48, 11, '#64748b');
        } else {
          drawTactileButton(
            548,
            spinY,
            296,
            48,
            11,
            palette.primary,
            palette.primaryHover,
            palette.bevelColor,
            hoverSpin
          );
        }
        ctx.fillStyle = '#ffffff';
        ctx.font = getCanvasFont('bold', 15, 'display');
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        drawStyledText(
          fmt(
            playQuestions.length === 0
              ? 'Nessun quesito attivo'
              : isSpinning
                ? 'Rotazione in corso...'
                : 'Gira la Ruota'
          ),
          548 + 148,
          spinY + 23,
          { depth: 2, extrudeColor: 'rgba(2, 6, 23, 0.55)' }
        );
        ctx.textAlign = 'left';
        if (canSpin) {
          boxes.push({
            x: 548,
            y: spinY,
            w: 296,
            h: 48,
            action: 'spin_wheel',
          });
        }
      } else {
        drawQuestionStage(playQuestions[wheelPickedIdx], 'Torna alla Ruota');
      }
    } else if (mode === 'word_guess') {
      if (wordAllDone || !wordList.length) {
        drawTactileCard(
          90,
          92,
          LOGICAL_W - 180,
          380,
          cardR,
          palette.cardBg,
          palette.cardBorder,
          1.5
        );
        drawTrophyIllustration(LOGICAL_W / 2, 166);
        ctx.fillStyle = palette.successAccent;
        ctx.font = getCanvasFont('bold', 22, 'display');
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        drawStyledText(
          fmt(draft.completionHeadline || 'Parole scoperte!'),
          LOGICAL_W / 2,
          248,
          { depth: 2 }
        );
        ctx.fillStyle = palette.muted;
        ctx.font = getCanvasFont('600', 14, 'body');
        drawStyledText(
          fmt(`Punteggio: ${score} pt · Serie max: x${maxStreak}`),
          LOGICAL_W / 2,
          286,
          { depth: 1 }
        );
        const hovWordRes = hoverIdxRef.current === boxes.length;
        drawTactileButton(
          LOGICAL_W / 2 - 115,
          360,
          230,
          46,
          11,
          palette.primary,
          palette.primaryHover,
          palette.bevelColor,
          hovWordRes
        );
        ctx.fillStyle = '#ffffff';
        ctx.font = getCanvasFont('bold', 15, 'display');
        drawStyledText(fmt('Gioca ancora'), LOGICAL_W / 2, 383, {
          depth: 2,
          extrudeColor: 'rgba(2, 6, 23, 0.55)',
        });
        ctx.textAlign = 'left';
        boxes.push({
          x: LOGICAL_W / 2 - 115,
          y: 360,
          w: 230,
          h: 46,
          action: 'restart',
        });
      } else {
        const wp = wordList[wordIdx];
        const targetW = wp.word;
        drawTactileCard(
          20,
          76,
          LOGICAL_W - 40,
          108,
          cardR,
          palette.cardBg,
          palette.cardBorder,
          1.5
        );
        if (wp.iconId) {
          drawRect(36, 102, 52, 52, 12, palette.badgeBg, palette.cardBorder, 1);
          drawCanvasIcon(ctx, wp.iconId, 47, 113, 30, palette.badgeText);
        }
        ctx.fillStyle = palette.muted;
        ctx.font = getCanvasFont('700', 11, 'body');
        ctx.textBaseline = 'top';
        const wHx = wp.iconId ? 104 : 38;
        drawStyledText(fmt('PAROLA MISTERIOSA · INDIZIO'), wHx, 90, {
          depth: 1,
        });
        const wHFont = getCanvasFont('bold', 16, 'display');
        const wHLines = wrapText(
          fmt(wp.hint),
          draft.uppercaseMode ? LOGICAL_W - 348 - wHx : LOGICAL_W - 260 - wHx,
          wHFont
        );
        ctx.fillStyle = palette.text;
        ctx.font = wHFont;
        for (let wh = 0; wh < Math.min(2, wHLines.length); wh++) {
          drawStyledText(wHLines[wh], wHx, 112 + wh * 22, { depth: 1 });
        }

        const triesLeft = Math.max(0, MAX_WORD_TRIES - wordWrongCount);
        for (let es = 0; es < MAX_WORD_TRIES; es++) {
          drawStarIcon(
            LOGICAL_W - 210 + es * 26,
            104,
            9,
            4,
            es < triesLeft ? palette.accent || '#f59e0b' : '#cbd5e1'
          );
        }
        if (draft.uppercaseMode) {
          const speakWordText = wordRoundDone
            ? `Parola: ${targetW}. Indizio: ${wp.hint}`
            : `Indizio: ${wp.hint}`;
          drawAudioButton(
            wordRoundDone ? LOGICAL_W - 144 : LOGICAL_W - 326,
            128,
            100,
            38,
            speakWordText,
            'Ascolta'
          );
        }
        if (!wordRoundDone) {
          const hovHint = hoverIdxRef.current === boxes.length;
          drawTactileButton(
            LOGICAL_W - 218,
            128,
            174,
            38,
            9,
            palette.accent || '#f59e0b',
            '#d97706',
            '#b45309',
            hovHint
          );
          ctx.fillStyle = '#ffffff';
          ctx.font = getCanvasFont('bold', 12.5, 'display');
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          drawStyledText(fmt('Aiuto lettera (-1★)'), LOGICAL_W - 131, 146, {
            depth: 1,
          });
          ctx.textAlign = 'left';
          boxes.push({
            x: LOGICAL_W - 218,
            y: 128,
            w: 174,
            h: 38,
            action: 'word_hint',
          });
        }

        const tileSize = Math.min(
          54,
          Math.floor(
            (LOGICAL_W - 80 - (targetW.length - 1) * 8) /
              Math.max(1, targetW.length)
          )
        );
        const rowStartX =
          (LOGICAL_W - (targetW.length * tileSize + (targetW.length - 1) * 8)) /
          2;
        for (let li = 0; li < targetW.length; li++) {
          const ch = targetW[li];
          const shown = wordRoundDone || Boolean(wordGuessed[ch]);
          const tx = rowStartX + li * (tileSize + 8);
          drawTactileCard(
            tx,
            198,
            tileSize,
            56,
            10,
            shown
              ? wordWrongCount >= MAX_WORD_TRIES && !wordGuessed[ch]
                ? palette.errorBg
                : palette.successBg
              : palette.cardBg,
            shown ? palette.successBorder : palette.primary,
            1.8
          );
          ctx.fillStyle = shown ? palette.text : palette.muted;
          ctx.font = getCanvasFont('bold', 24, 'mono');
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          drawStyledText(shown ? ch : '_', tx + tileSize / 2, 226, {
            depth: 1,
          });
        }
        ctx.textAlign = 'left';

        if (wordRoundDone) {
          const wWon = wordWrongCount < MAX_WORD_TRIES;
          drawTactileCard(
            90,
            290,
            LOGICAL_W - 180,
            110,
            cardR,
            wWon ? palette.successBg : palette.errorBg,
            wWon ? palette.successBorder : palette.errorBorder,
            1.5
          );
          ctx.fillStyle = wWon ? palette.successText : palette.errorText;
          ctx.font = getCanvasFont('bold', 18, 'display');
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          drawStyledText(
            fmt(
              wWon
                ? `Bravo! Hai scoperto: ${targetW}`
                : `La parola era: ${targetW}`
            ),
            LOGICAL_W / 2,
            330,
            { depth: 1 }
          );
          const hovWNext = hoverIdxRef.current === boxes.length;
          drawTactileButton(
            LOGICAL_W / 2 - 110,
            418,
            220,
            46,
            10,
            palette.primary,
            palette.primaryHover,
            palette.bevelColor,
            hovWNext
          );
          ctx.fillStyle = '#ffffff';
          ctx.font = getCanvasFont('bold', 14, 'display');
          drawStyledText(
            fmt(
              wordIdx + 1 >= wordList.length
                ? 'Vedi risultato'
                : 'Prossima parola →'
            ),
            LOGICAL_W / 2,
            440,
            { depth: 2 }
          );
          ctx.textAlign = 'left';
          boxes.push({
            x: LOGICAL_W / 2 - 110,
            y: 418,
            w: 220,
            h: 46,
            action: 'word_next',
          });
        } else {
          const kw = 58;
          const kh = 46;
          const kg = 8;
          ALPHABET.forEach((letter, ki) => {
            const kRow = ki < 9 ? 0 : ki < 18 ? 1 : 2;
            const kCol = ki < 9 ? ki : ki < 18 ? ki - 9 : ki - 18;
            const rowCount = kRow === 2 ? 8 : 9;
            const kRowX =
              (LOGICAL_W - (rowCount * kw + (rowCount - 1) * kg)) / 2;
            const kx = kRowX + kCol * (kw + kg);
            const ky = 278 + kRow * (kh + 10);
            const used = letter in wordGuessed;
            const inWord = used && targetW.includes(letter);
            const kHov = !used && hoverIdxRef.current === boxes.length;
            drawTactileCard(
              kx,
              ky,
              kw,
              kh,
              9,
              inWord
                ? palette.successBg
                : used
                  ? palette.errorBg
                  : palette.cardBg,
              inWord
                ? palette.successBorder
                : used
                  ? palette.errorBorder
                  : kHov
                    ? palette.primary
                    : palette.cardBorder,
              kHov ? 2 : 1.4
            );
            ctx.fillStyle = inWord
              ? palette.successText
              : used
                ? palette.errorText
                : palette.text;
            ctx.font = getCanvasFont('bold', 17, 'mono');
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            drawStyledText(letter, kx + kw / 2, ky + kh / 2, { depth: 1 });
            if (!used) {
              boxes.push({
                x: kx,
                y: ky,
                w: kw,
                h: kh,
                action: 'word_letter',
                value: ki,
              });
            }
          });
          ctx.textAlign = 'left';
        }
      }
    }

    if (zoomImageOpen && sceneImgRef.current && sceneImgReadyRef.current) {
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      drawTactileCard(
        140,
        44,
        LOGICAL_W - 280,
        LOGICAL_H - 88,
        16,
        palette.cardBg,
        palette.cardBorder,
        2
      );
      drawFramedSceneImage(164, 64, LOGICAL_W - 328, LOGICAL_H - 170, 12);
      ctx.fillStyle = palette.text;
      ctx.font = getCanvasFont('600', 13, 'body');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawStyledText(
        fmt(draft.sceneImageCaption || draft.title),
        LOGICAL_W / 2,
        LOGICAL_H - 82,
        { depth: 1 }
      );
      drawTactileButton(
        LOGICAL_W / 2 - 90,
        LOGICAL_H - 68,
        180,
        34,
        8,
        palette.primary,
        palette.primaryHover,
        palette.bevelColor,
        false
      );
      ctx.fillStyle = '#ffffff';
      ctx.font = getCanvasFont('bold', 13, 'display');
      drawStyledText(fmt('Chiudi immagine'), LOGICAL_W / 2, LOGICAL_H - 51, {
        depth: 1,
      });
      ctx.textAlign = 'left';
      ctx.restore();
      boxes.length = 0;
      boxes.push({
        x: 0,
        y: 0,
        w: LOGICAL_W,
        h: LOGICAL_H,
        action: 'close_zoom',
      });
    }

    // Particles overlay
    const parts = particlesRef.current;
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle || 0);
      ctx.fillStyle = p.color;
      if (p.shape === 'rect') {
        ctx.fillRect(-p.r, -p.r * 0.55, p.r * 2, p.r * 1.1);
      } else if (p.shape === 'star') {
        drawStarIcon(0, 0, p.r * 1.4, p.r * 0.6, p.color);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.14;
      p.angle = (p.angle || 0) + (p.spin || 0);
      p.life -= 0.024;
      if (p.life <= 0) {
        parts.splice(i, 1);
      }
    }

    hitBoxesRef.current = boxes;
  }, [
    activeAgeProfile,
    activeFont,
    answered,
    correctCount,
    currentIdx,
    draft.ageRangeLabel,
    draft.cardRadius,
    draft.completionHeadline,
    draft.headerIconId,
    draft.missionHook,
    draft.optionFontSize,
    draft.praiseMessages,
    draft.promptFontSize,
    draft.retryMessages,
    draft.sceneImageCaption,
    draft.subtitle,
    draft.theme,
    draft.title,
    draft.uppercaseMode,
    finished,
    fmt,
    isSpinning,
    matchAllDone,
    matchLefts,
    matchRights,
    matchRound,
    matchTotalPairs,
    matchedMap,
    maxStreak,
    mode,
    openRevealed,
    palette,
    playQuestions,
    effectiveQuiz.grade,
    sceneImgVersion,
    score,
    selectedLeftIdx,
    selectedOpt,
    statusNote,
    streak,
    wheelPickedIdx,
    wheelUsed,
    wordAllDone,
    wordGuessed,
    wordIdx,
    wordList,
    wordRoundDone,
    wordWrongCount,
    zoomImageOpen,
  ]);

  useEffect(() => {
    if (!isOpen || view !== 'play') return;
    drawFrame();
    if (typeof document !== 'undefined' && document.fonts) {
      let cancelled = false;
      document.fonts.ready.then(() => {
        if (!cancelled) drawFrame();
      });
      return () => {
        cancelled = true;
      };
    }
  }, [activeFont, drawFrame, isOpen, view]);

  useEffect(() => {
    if (!isOpen || view !== 'play') return;
    drawFrame();

    const tick = () => {
      let keepAnimating = particlesRef.current.length > 0;
      if (isSpinning) {
        wheelAngleRef.current += wheelVelRef.current;
        wheelVelRef.current *= 0.962;
        keepAnimating = true;
        if (wheelVelRef.current < 0.008) {
          wheelVelRef.current = 0;
          const count = Math.max(1, playQuestions.length);
          const step = (Math.PI * 2) / count;
          const norm =
            ((-wheelAngleRef.current % (Math.PI * 2)) + Math.PI * 2) %
            (Math.PI * 2);
          let idx = Math.floor(norm / step) % count;

          if (wheelUsed[idx] && Object.keys(wheelUsed).length < count) {
            for (let offset = 1; offset < count; offset++) {
              const cand = (idx + offset) % count;
              if (!wheelUsed[cand]) {
                idx = cand;
                break;
              }
            }
          }

          setIsSpinning(false);
          setWheelPickedIdx(idx);
          setWheelUsed((prev) => ({ ...prev, [idx]: true }));
          setAnswered(false);
          setSelectedOpt(-1);
          setOpenRevealed(false);
          setStatusNote(`Estratta la domanda ${idx + 1}. Rispondete insieme!`);
        }
      }

      drawFrame();
      if (keepAnimating) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };

    if (isSpinning || particlesRef.current.length > 0) {
      rafRef.current = window.requestAnimationFrame(tick);
    }

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [drawFrame, isOpen, isSpinning, playQuestions.length, view, wheelUsed]);

  const toLogicalCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: -1, y: -1 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) * LOGICAL_W) / rect.width,
      y: ((clientY - rect.top) * LOGICAL_H) / rect.height,
    };
  };

  const handleCanvasMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { x, y } = toLogicalCoords(e.clientX, e.clientY);
    const idx = hitBoxesRef.current.findIndex(
      (b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h
    );
    if (idx !== hoverIdxRef.current) {
      hoverIdxRef.current = idx;
      setIsHoveringAction(idx !== -1);
      drawFrame();
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { x, y } = toLogicalCoords(e.clientX, e.clientY);
    const box = hitBoxesRef.current.find(
      (b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h
    );
    if (!box) return;

    if (box.action === 'speak_text' && box.speakText) {
      speakCanvasText(box.speakText);
      return;
    } else if (box.action === 'toggle_zoom') {
      setZoomImageOpen(true);
    } else if (box.action === 'close_zoom') {
      setZoomImageOpen(false);
    } else if (box.action === 'pick_opt' && typeof box.value === 'number') {
      const activeQ =
        mode === 'wheel_challenge'
          ? playQuestions[wheelPickedIdx]
          : playQuestions[currentIdx];
      if (!activeQ) return;
      const ok = box.value === activeQ.correctAnswerIndex;
      setSelectedOpt(box.value);
      setAnswered(true);
      if (ok) {
        setScore((s) => s + Math.max(1, activeQ.points || 1));
        setStreak((st) => {
          const next = st + 1;
          setMaxStreak((m) => Math.max(m, next));
          return next;
        });
        setCorrectCount((c) => c + 1);
        setStatusNote(`Risposta esatta! ${activeQ.explanation || ''}`);
      } else {
        setStreak(0);
        setStatusNote(`Risposta errata. ${activeQ.explanation || ''}`);
      }
      spawnParticles(x, y, ok);
    } else if (box.action === 'reveal_open') {
      setOpenRevealed(true);
      setStatusNote(
        'Risposta guida mostrata: confrontate in classe i punti chiave.'
      );
    } else if (box.action === 'next_q') {
      cancelCanvasSpeech();
      setAnswered(false);
      setSelectedOpt(-1);
      setOpenRevealed(false);
      if (mode === 'wheel_challenge') {
        setWheelPickedIdx(-1);
        setStatusNote('Gira di nuovo la ruota per la prossima domanda.');
      } else if (currentIdx + 1 >= playQuestions.length) {
        setFinished(true);
        spawnParticles(LOGICAL_W / 2, 180, true);
        setStatusNote(
          'Attività completata! Puoi rigiocare o cambiare modalità.'
        );
      } else {
        const next = currentIdx + 1;
        setCurrentIdx(next);
        setStatusNote(`Domanda ${next + 1} di ${playQuestions.length}.`);
      }
    } else if (box.action === 'restart') {
      resetActivity();
    } else if (box.action === 'match_left' && typeof box.value === 'number') {
      setSelectedLeftIdx(box.value);
      setStatusNote(
        'Ora seleziona l’abbinamento corrispondente nella colonna di destra.'
      );
    } else if (box.action === 'match_right' && typeof box.value === 'number') {
      if (selectedLeftIdx === -1) {
        setStatusNote('Seleziona prima una voce nella colonna di sinistra.');
        return;
      }
      const leftPair = matchLefts[selectedLeftIdx];
      const rightPair = matchRights[box.value];
      if (leftPair && rightPair && leftPair.pairId === rightPair.pairId) {
        setMatchedMap((prev) => ({ ...prev, [selectedLeftIdx]: box.value! }));
        setSelectedLeftIdx(-1);
        setScore((s) => s + 1);
        setStreak((st) => {
          const next = st + 1;
          setMaxStreak((m) => Math.max(m, next));
          return next;
        });
        spawnParticles(x, y, true);
        setStatusNote('Abbinamento esatto! Ottimo lavoro.');
      } else {
        setStreak(0);
        spawnParticles(x, y, false);
        setStatusNote('Abbinamento non corretto: rileggi e riprova.');
      }
    } else if (box.action === 'next_match_round') {
      if ((matchRound + 1) * 4 >= matchTotalPairs) {
        setMatchAllDone(true);
        spawnParticles(LOGICAL_W / 2, 180, true);
        setStatusNote('Tutti gli abbinamenti sono stati completati!');
      } else {
        const nextRound = matchRound + 1;
        setMatchRound(nextRound);
        buildMatchRoundFromDraft(nextRound, draft);
      }
    } else if (box.action === 'spin_wheel') {
      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      wheelVelRef.current = reduced ? 0.18 : 0.34 + Math.random() * 0.22;
      setIsSpinning(true);
      setStatusNote('Estrazione della domanda in corso...');
    } else if (box.action === 'word_letter' && typeof box.value === 'number') {
      const wp = wordList[wordIdx];
      const letter = ALPHABET[box.value];
      if (!wp || !letter) return;
      const nextGuessed = { ...wordGuessed, [letter]: true };
      setWordGuessed(nextGuessed);
      if (wp.word.includes(letter)) {
        const allFound = wp.word
          .split('')
          .every((ch) => Boolean(nextGuessed[ch]));
        if (allFound) {
          setWordRoundDone(true);
          setScore((s) => s + 2);
          setStreak((st) => {
            const next = st + 1;
            setMaxStreak((m) => Math.max(m, next));
            return next;
          });
          spawnParticles(LOGICAL_W / 2, 220, true);
          setStatusNote(`Parola "${wp.word}" scoperta!`);
        }
      } else {
        const nextWrong = wordWrongCount + 1;
        setWordWrongCount(nextWrong);
        setStreak(0);
        spawnParticles(x, y, false);
        if (nextWrong >= MAX_WORD_TRIES) {
          setWordRoundDone(true);
          setStatusNote(`Tentativi esauriti: la parola era ${wp.word}.`);
        }
      }
    } else if (box.action === 'word_hint') {
      const wp = wordList[wordIdx];
      if (!wp || wordRoundDone) return;
      const hiddenChar = wp.word.split('').find((ch) => !wordGuessed[ch]);
      if (!hiddenChar) return;
      const nextGuessed = { ...wordGuessed, [hiddenChar]: true };
      setWordGuessed(nextGuessed);
      setWordWrongCount((w) => Math.min(MAX_WORD_TRIES - 1, w + 1));
      const allFound = wp.word.split('').every((ch) => Boolean(nextGuessed[ch]));
      if (allFound) {
        setWordRoundDone(true);
        setScore((s) => s + 1);
        spawnParticles(LOGICAL_W / 2, 220, true);
      }
    } else if (box.action === 'word_next') {
      cancelCanvasSpeech();
      setWordGuessed({});
      setWordWrongCount(0);
      setWordRoundDone(false);
      if (wordIdx + 1 >= wordList.length) {
        setWordAllDone(true);
        spawnParticles(LOGICAL_W / 2, 180, true);
        setStatusNote('Tutte le parole misteriose sono state completate!');
      } else {
        setWordIdx((i) => i + 1);
      }
    }
  };

  const handleToggleFullscreen = async () => {
    const el = stageContainerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial inside restricted iframe
    }
  };

  const handleDownloadHtml = () => {
    const html = buildStandaloneCanvasHtml(draft, mode, downloadScope);
    const slug = slugifyFilename(draft.title || draft.topic || '', 'attivita');
    const suffix =
      downloadScope === 'all'
        ? 'attivita_canvas'
        : downloadScope === 'quiz_arcade'
          ? 'sfida_quiz'
          : downloadScope === 'matching_pairs'
            ? 'abbina_coppie'
            : downloadScope === 'wheel_challenge'
              ? 'ruota_lim'
              : 'parola_misteriosa';
    downloadTextFile(
      `${slug}_${suffix}.html`,
      html,
      'text/html;charset=utf-8'
    );
  };

  // --- Editor helpers ---
  const updateQuestion = (
    idx: number,
    patch: Partial<CanvasEditableQuestion>
  ) => {
    setDraft((prev) => {
      const next = [...prev.questions];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, questions: next };
    });
  };

  const moveQuestion = (idx: number, dir: -1 | 1) => {
    setDraft((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.questions.length) return prev;
      const next = [...prev.questions];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return { ...prev, questions: next };
    });
  };

  const deleteQuestion = (idx: number) => {
    setDraft((prev) => ({
      ...prev,
      questions: prev.questions.filter((_, i) => i !== idx),
    }));
  };

  const addQuestionToActivity = (type: QuestionType) => {
    const iconPool = selectIconsForTopicAndSubject(
      draft.subject || effectiveQuiz.subject,
      draft.topic || effectiveQuiz.topic
    );
    const newQ: CanvasEditableQuestion = {
      id: `canvas_q_${Date.now()}`,
      type,
      prompt:
        type === 'multiple_choice'
          ? 'Nuova domanda a scelta multipla'
          : type === 'true_false'
            ? 'Nuova affermazione Vero o Falso'
            : type === 'column_calculation'
              ? 'Esegui in colonna: 245 + 138 ='
              : 'Nuova domanda aperta per la classe',
      required: true,
      points: type === 'open' ? 0 : type === 'column_calculation' ? 2 : 1,
      options:
        type === 'multiple_choice'
          ? ['Risposta corretta', 'Opzione B', 'Opzione C', 'Opzione D']
          : type === 'true_false'
            ? ['Vero', 'Falso']
            : [],
      correctAnswerIndex: type === 'open' || type === 'column_calculation' ? null : 0,
      correctAnswerText:
        type === 'multiple_choice'
          ? 'Risposta corretta'
          : type === 'true_false'
            ? 'Vero'
            : type === 'column_calculation'
              ? '383'
              : 'Risposta modello attesa.',
      explanation: 'Spiegazione didattica per gli alunni.',
      suggestedRubric: 'Verifica interattiva.',
      ...(type === 'column_calculation'
        ? {
            columnCalculation: {
              operator: '+' as const,
              operands: ['245', '138'],
              result: '383',
              showPlaceHeaders: true,
              emptyGrid: false,
            },
          }
        : {}),
      enabled: true,
      iconId: iconPool[draft.questions.length % iconPool.length],
    };
    setDraft((prev) => ({
      ...prev,
      questions: [...prev.questions, newQ],
    }));
  };

  const applySubjectIconsToAll = () => {
    const pool = selectIconsForTopicAndSubject(
      draft.subject || effectiveQuiz.subject,
      draft.topic || effectiveQuiz.topic
    );
    setDraft((prev) => ({
      ...prev,
      headerIconId: pool[0],
      questions: prev.questions.map((q, idx) => ({
        ...q,
        iconId: pool[idx % pool.length],
      })),
      matchingPairs: prev.matchingPairs.map((p, idx) => ({
        ...p,
        leftIconId: pool[idx % pool.length],
      })),
    }));
  };

  const handleRegenerateSceneImage = async () => {
    setIsRegeneratingImg(true);
    try {
      const targetGrade = draft.grade || selectedGrade || effectiveQuiz.grade;
      const targetSubject =
        draft.subject || selectedSubject || effectiveQuiz.subject || 'Didattica';
      const targetTopic =
        draft.topic || selectedTopic || effectiveQuiz.topic || draft.title;
      const questionHints = draft.questions
        .filter((q) => q.enabled)
        .slice(0, 4)
        .map((q) => q.prompt);

      const res = await fetch('/api/images/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: buildAgeAndTopicImagePrompt({
            grade: targetGrade,
            subject: targetSubject,
            topic: targetTopic,
            title: draft.title,
            questionPrompts: questionHints,
          }),
          grade: targetGrade,
          subject: targetSubject,
          topic: targetTopic,
          questionHints,
          aspectRatio: '4:3',
          imageSize: '1K',
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          imageDataUrl?: string;
          note?: string;
        };
        if (data.imageDataUrl) {
          setDraft((prev) => ({
            ...prev,
            sceneImageUrl: data.imageDataUrl,
            sceneImageCaption: data.note || prev.sceneImageCaption,
          }));
        }
      }
    } catch {
      // keep existing image on transient error
    } finally {
      setIsRegeneratingImg(false);
    }
  };

  const handleApplyEditAndPlay = () => {
    setView('play');
    resetActivity(mode, draft);
  };

  const handleSyncToQuiz = () => {
    if (!onSyncQuiz || !quiz) return;
    const syncedQuestions: QuizQuestion[] = draft.questions
      .filter((q) => q.enabled)
      .map(({ enabled: _ignored, iconId: _ignoredIcon, ...rest }) => rest);
    if (syncedQuestions.length === 0) return;

    onSyncQuiz({
      ...quiz,
      title: draft.title.trim() || quiz.title,
      uppercaseMode: draft.uppercaseMode,
      questions: syncedQuestions,
    });
    setSyncedNotice(true);
    window.setTimeout(() => setSyncedNotice(false), 2600);
  };

  if (!isOpen) return null;

  const enabledCount = draft.questions.filter((q) => q.enabled).length;
  const hasQuizSource = Boolean(quiz && quiz.questions.length > 0);
  const effectiveSourceMode: CanvasActivitySourceMode =
    sourceMode ?? draft.sourceOrigin ?? 'gemini';

  const handleSourceSwitch = (nextSource: CanvasActivitySourceMode) => {
    if (isAdaptingWithAi) return;
    if (nextSource === 'quiz' && !hasQuizSource) return;
    if (onSelectSourceMode) {
      void onSelectSourceMode(nextSource);
      return;
    }
    if (nextSource === 'quiz' && quiz) {
      const fresh = createInitialCanvasDraft({
        ...quiz,
        grade: selectedGrade || quiz.grade,
        subject: selectedSubject || quiz.subject,
        topic: selectedTopic || quiz.topic,
      });
      const safeMode = normalizeCanvasActivityMode(fresh.defaultMode);
      setDraft(fresh);
      setMode(safeMode);
      resetActivity(safeMode, fresh);
    }
  };

  const renderAsModal = !embedded || isExpandedView;

  const renderCustomizationFields = (wide = false) => (
    <div className={wide ? 'grid grid-cols-1 md:grid-cols-2 gap-4 items-start' : 'space-y-4'}>
      <div className="space-y-3.5">
      <div>
        <label className="block text-xs font-semibold text-slate-700">
          Titolo attività
        </label>
        <input
          type="text"
          value={draft.title}
          onChange={(e) =>
            setDraft((prev) => ({ ...prev, title: e.target.value }))
          }
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700">
          Intestazione su barra Canvas
        </label>
        <input
          type="text"
          value={draft.subtitle}
          onChange={(e) =>
            setDraft((prev) => ({
              ...prev,
              subtitle: e.target.value,
            }))
          }
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700">
          Frase di missione / invito per la classe ({activeAgeProfile.ageRangeLabel})
        </label>
        <input
          type="text"
          value={draft.missionHook || ''}
          onChange={(e) =>
            setDraft((prev) => ({
              ...prev,
              missionHook: e.target.value,
            }))
          }
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
        />
      </div>
      </div>

      <div className="space-y-3.5">
      {/* Illustrazione didattica adattata per età */}
      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
            <ImageIcon className="h-3.5 w-3.5 text-blue-700" />
            <span>Illustrazione su Canvas</span>
          </span>
          <button
            type="button"
            disabled={isRegeneratingImg}
            onClick={() => void handleRegenerateSceneImage()}
            className="inline-flex items-center gap-1 rounded-md border border-blue-700 bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-800 hover:bg-blue-50 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {isRegeneratingImg ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Wand2 className="h-3 w-3" />
            )}
            <span>Nuova immagine IA</span>
          </button>
        </div>
        {draft.sceneImageUrl && (
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <img
              src={draft.sceneImageUrl}
              alt={draft.sceneImageCaption || draft.title}
              className="h-28 w-full object-cover"
            />
          </div>
        )}
        <p className="text-[11px] text-slate-500 leading-snug">
          Calibrata per {activeAgeProfile.audienceLabel} · {activeAgeProfile.visualStyleLabel}
        </p>
      </div>

      {/* Galleria Icone Educative — Intestazione */}
      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-800">
            Icona intestazione Canvas
          </span>
          <button
            type="button"
            onClick={() => setIconPickerTarget({ kind: 'header' })}
            className="inline-flex items-center gap-1.5 rounded-md border border-blue-700 bg-white px-2.5 py-1 text-xs font-semibold text-blue-800 hover:bg-blue-50 transition-colors cursor-pointer"
          >
            <Shapes className="h-3.5 w-3.5" />
            <span>Galleria Icone</span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-blue-50 text-blue-700">
              {draft.headerIconId ? (
                <CanvasIconSvg
                  iconId={draft.headerIconId}
                  className="h-4 w-4"
                />
              ) : (
                <Shapes className="h-4 w-4 text-slate-400" />
              )}
            </div>
            <span className="text-xs font-medium text-slate-700 truncate">
              {draft.headerIconId
                ? CANVAS_ICON_MAP[draft.headerIconId]?.label
                : 'Nessuna icona selezionata'}
            </span>
          </div>
          {draft.headerIconId && (
            <button
              type="button"
              onClick={() =>
                setDraft((prev) => ({
                  ...prev,
                  headerIconId: undefined,
                }))
              }
              className="text-[11px] font-medium text-slate-500 hover:text-rose-600 cursor-pointer"
            >
              Rimuovi
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={applySubjectIconsToAll}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <Sparkles className="h-3.5 w-3.5 text-blue-700" />
          <span>Assegna icone della materia alle schede</span>
        </button>
      </div>
      </div>

      <div className={wide ? 'md:col-span-2 space-y-4' : 'space-y-4'}>
      <div>
        <div className="text-xs font-semibold text-slate-700 mb-2">
          Tema colori del Canvas
        </div>
        <div className={wide ? 'grid grid-cols-2 sm:grid-cols-4 gap-2' : 'grid grid-cols-2 gap-2'}>
          {(Object.keys(CANVAS_THEMES) as CanvasThemeId[]).map((themeId) => {
            const t = CANVAS_THEMES[themeId];
            const active = draft.theme === themeId;
            return (
              <button
                key={themeId}
                type="button"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    theme: themeId,
                  }))
                }
                className={`flex items-center gap-2 rounded-lg border p-2 text-left text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'border-blue-700 bg-blue-50 text-blue-950'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span
                  className="relative h-5 w-5 rounded-md border border-slate-300/90 shrink-0 overflow-hidden shadow-xs"
                  style={{ backgroundColor: t.bg }}
                >
                  <span
                    className="absolute inset-x-0 bottom-0 h-1.5"
                    style={{ backgroundColor: t.primary }}
                  />
                </span>
                <span className="truncate">{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div
        className={
          wide
            ? 'grid grid-cols-1 sm:grid-cols-3 gap-2.5 border-t border-slate-200 pt-3'
            : 'space-y-2 border-t border-slate-200 pt-3'
        }
      >
        <label className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs font-medium text-slate-800 cursor-pointer">
          <span>Stampato Maiuscolo + Audio (BES/DSA)</span>
          <input
            type="checkbox"
            checked={draft.uppercaseMode}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                uppercaseMode: e.target.checked,
              }))
            }
            className="h-4 w-4 accent-blue-700"
          />
        </label>

        <label className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs font-medium text-slate-800 cursor-pointer">
          <span>Ordine casuale delle domande</span>
          <input
            type="checkbox"
            checked={draft.shuffleQuestions}
            onChange={(e) => {
              const nextDraft: CanvasActivityDraft = {
                ...draft,
                shuffleQuestions: e.target.checked,
              };
              setDraft(nextDraft);
              if (view === 'play') {
                resetActivity(mode, nextDraft);
              }
            }}
            className="h-4 w-4 accent-blue-700"
          />
        </label>

        <label className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs font-medium text-slate-800 cursor-pointer">
          <span>Effetti visivi sulle risposte</span>
          <input
            type="checkbox"
            checked={draft.enableParticles}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                enableParticles: e.target.checked,
              }))
            }
            className="h-4 w-4 accent-blue-700"
          />
        </label>
      </div>
      </div>
    </div>
  );

  const renderQuestionsEditor = () => (
    <div className="space-y-3">
      {draft.questions.map((q, qIdx) => (
        <div
          key={q.id}
          className={`rounded-xl border bg-white p-4 space-y-3 transition-opacity ${
            q.enabled ? 'border-slate-200' : 'border-slate-200/70 opacity-60'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={q.enabled}
                  onChange={(e) =>
                    updateQuestion(qIdx, {
                      enabled: e.target.checked,
                    })
                  }
                  className="h-4 w-4 accent-blue-700"
                />
                <span>
                  Domanda {qIdx + 1} ·{' '}
                  {q.type === 'multiple_choice'
                    ? 'Scelta multipla'
                    : q.type === 'true_false'
                      ? 'Vero/Falso'
                      : q.type === 'column_calculation'
                        ? 'Calcoli in colonna'
                        : 'Risposta aperta'}
                </span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setIconPickerTarget({
                    kind: 'question',
                    index: qIdx,
                  })
                }
                title="Scegli icona dalla Galleria Icone Educative"
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-blue-600 hover:bg-blue-50 hover:text-blue-800 transition-colors cursor-pointer mr-1"
              >
                {q.iconId ? (
                  <>
                    <CanvasIconSvg
                      iconId={q.iconId}
                      className="h-3.5 w-3.5 text-blue-700"
                    />
                    <span>{CANVAS_ICON_MAP[q.iconId]?.label}</span>
                  </>
                ) : (
                  <>
                    <Shapes className="h-3.5 w-3.5 text-slate-500" />
                    <span>Icona scheda</span>
                  </>
                )}
              </button>
              <label className="inline-flex items-center gap-1 text-xs text-slate-600 mr-2">
                <span>Punti:</span>
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={q.points}
                  onChange={(e) =>
                    updateQuestion(qIdx, {
                      points: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-14 rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-900 tabular-nums"
                />
              </label>
              <button
                type="button"
                onClick={() => moveQuestion(qIdx, -1)}
                disabled={qIdx === 0}
                aria-label="Sposta su"
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => moveQuestion(qIdx, 1)}
                disabled={qIdx === draft.questions.length - 1}
                aria-label="Sposta giù"
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => deleteQuestion(qIdx)}
                aria-label="Elimina domanda"
                className="rounded-md p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <input
            type="text"
            value={q.prompt}
            onChange={(e) => updateQuestion(qIdx, { prompt: e.target.value })}
            placeholder="Testo della domanda..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-900 focus:border-blue-700 focus:outline-none"
          />

          {q.type !== 'open' && q.type !== 'column_calculation' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {q.options.map((opt, oIdx) => {
                const isCorrect = q.correctAnswerIndex === oIdx;
                return (
                  <div
                    key={oIdx}
                    className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 ${
                      isCorrect
                        ? 'border-emerald-600 bg-emerald-50/70'
                        : 'border-slate-200 bg-slate-50/60'
                    }`}
                  >
                    <input
                      type="radio"
                      name={`canvas-correct-${q.id}`}
                      checked={isCorrect}
                      onChange={() =>
                        updateQuestion(qIdx, {
                          correctAnswerIndex: oIdx,
                          correctAnswerText: opt,
                        })
                      }
                      aria-label={`Imposta opzione ${oIdx + 1} come corretta`}
                      className="h-4 w-4 accent-emerald-700 shrink-0 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={opt}
                      readOnly={q.type === 'true_false'}
                      onChange={(e) => {
                        const nextOpts = [...q.options];
                        nextOpts[oIdx] = e.target.value;
                        updateQuestion(qIdx, {
                          options: nextOpts,
                          ...(isCorrect ? { correctAnswerText: e.target.value } : {}),
                        });
                      }}
                      className="w-full bg-transparent text-xs font-medium text-slate-900 focus:outline-none"
                    />
                  </div>
                );
              })}
            </div>
          ) : (
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Risposta guida mostrata sul Canvas
              </label>
              <input
                type="text"
                value={q.correctAnswerText}
                onChange={(e) =>
                  updateQuestion(qIdx, {
                    correctAnswerText: e.target.value,
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Feedback didattico dopo la risposta
            </label>
            <input
              type="text"
              value={q.explanation}
              onChange={(e) =>
                updateQuestion(qIdx, {
                  explanation: e.target.value,
                })
              }
              className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-1.5 text-xs text-slate-800 focus:border-blue-700 focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      ))}
    </div>
  );

  const renderPairsEditor = () => (
    <div className="space-y-2.5">
      {draft.matchingPairs.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
          Nessuna coppia configurata. Aggiungi una coppia oppure rigenerale dai quesiti.
        </div>
      ) : (
        draft.matchingPairs.map((pair, pIdx) => (
          <div
            key={pair.id}
            className="grid grid-cols-1 sm:grid-cols-11 gap-2 items-start rounded-xl border border-slate-200 bg-white p-3"
          >
            <div className="sm:col-span-5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-semibold text-slate-500">
                  Sinistra #{pIdx + 1}
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setIconPickerTarget({
                      kind: 'pair_left',
                      index: pIdx,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:border-blue-600 hover:bg-blue-50 hover:text-blue-800 cursor-pointer"
                >
                  {pair.leftIconId ? (
                    <>
                      <CanvasIconSvg
                        iconId={pair.leftIconId}
                        className="h-3 w-3 text-blue-700"
                      />
                      <span>{CANVAS_ICON_MAP[pair.leftIconId]?.label}</span>
                    </>
                  ) : (
                    <>
                      <Shapes className="h-3 w-3 text-slate-400" />
                      <span>Icona</span>
                    </>
                  )}
                </button>
              </div>
              <input
                type="text"
                value={pair.left}
                onChange={(e) =>
                  setDraft((prev) => {
                    const next = [...prev.matchingPairs];
                    next[pIdx] = {
                      ...next[pIdx],
                      left: e.target.value,
                    };
                    return { ...prev, matchingPairs: next };
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-semibold text-slate-500">
                  Abbinamento a destra
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setIconPickerTarget({
                      kind: 'pair_right',
                      index: pIdx,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:border-blue-600 hover:bg-blue-50 hover:text-blue-800 cursor-pointer"
                >
                  {pair.rightIconId ? (
                    <>
                      <CanvasIconSvg
                        iconId={pair.rightIconId}
                        className="h-3 w-3 text-blue-700"
                      />
                      <span>{CANVAS_ICON_MAP[pair.rightIconId]?.label}</span>
                    </>
                  ) : (
                    <>
                      <Shapes className="h-3 w-3 text-slate-400" />
                      <span>Icona</span>
                    </>
                  )}
                </button>
              </div>
              <input
                type="text"
                value={pair.right}
                onChange={(e) =>
                  setDraft((prev) => {
                    const next = [...prev.matchingPairs];
                    next[pIdx] = {
                      ...next[pIdx],
                      right: e.target.value,
                    };
                    return { ...prev, matchingPairs: next };
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-1 flex justify-end pt-5 sm:pt-6">
              <button
                type="button"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    matchingPairs: prev.matchingPairs.filter((_, i) => i !== pIdx),
                  }))
                }
                aria-label="Elimina coppia"
                className="rounded-md p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))
      )}
    </div>
  );

  const gestioneAttivitaPanel = (
    <section
      aria-labelledby="canvas-gestione-heading"
      className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 pb-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <h3
            id="canvas-gestione-heading"
            className="text-xs sm:text-sm font-bold text-slate-900"
          >
            Gestione attività
          </h3>
          <span className="text-[11px] font-medium text-slate-500 tabular-nums">
            {activeAgeProfile.shortGradeLabel} · {activeAgeProfile.ageRangeLabel}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setView('play');
                resetActivity(mode, draft);
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'play'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <Play className="h-3.5 w-3.5" />
              <span>Attività</span>
            </button>
            <button
              type="button"
              onClick={() => {
                cancelCanvasSpeech();
                setView('edit');
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'edit'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Modifica attività</span>
            </button>
          </div>

          {embedded && !isExpandedView && (
            <button
              type="button"
              onClick={() => setIsExpandedView(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              title="Apri attività in finestra ampia"
            >
              <Maximize2 className="h-3.5 w-3.5 text-blue-700" />
              <span>Finestra ampia</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
        <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex flex-col justify-between gap-2">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">
                Origine attività
              </span>
              {effectiveSourceMode === 'quiz' && hasQuizSource ? (
                <button
                  type="button"
                  disabled={isAdaptingWithAi}
                  onClick={() => handleSourceSwitch('quiz')}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 hover:text-emerald-950 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Ricarica dalla verifica</span>
                </button>
              ) : (
                onRegenerateForClass && (
                  <button
                    type="button"
                    disabled={isAdaptingWithAi}
                    onClick={() => void onRegenerateForClass()}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-800 hover:text-blue-950 disabled:opacity-50 cursor-pointer"
                  >
                    {isAdaptingWithAi ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Wand2 className="h-3 w-3" />
                    )}
                    <span>
                      {isAdaptingWithAi ? 'Adattamento...' : 'Rigenera con Gemini'}
                    </span>
                  </button>
                )
              )}
            </div>

            <div
              role="radiogroup"
              aria-label="Origine delle domande dell’attività Canvas"
              className="grid grid-cols-2 gap-1 rounded-lg bg-slate-200/75 p-1"
            >
              <button
                type="button"
                role="radio"
                aria-checked={effectiveSourceMode === 'gemini'}
                disabled={isAdaptingWithAi}
                onClick={() => handleSourceSwitch('gemini')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer ${
                  effectiveSourceMode === 'gemini'
                    ? 'bg-white text-blue-800 shadow-xs'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                <span>Creata da Gemini</span>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={effectiveSourceMode === 'quiz'}
                disabled={isAdaptingWithAi || !hasQuizSource}
                title={
                  !hasQuizSource
                    ? 'Seleziona o genera prima una verifica con domande'
                    : 'Usa esattamente le domande e le risposte della verifica selezionata'
                }
                onClick={() => handleSourceSwitch('quiz')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer ${
                  effectiveSourceMode === 'quiz'
                    ? 'bg-white text-emerald-800 shadow-xs'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                <FileText className="h-3.5 w-3.5 shrink-0" />
                <span>Dalla verifica</span>
              </button>
            </div>
          </div>

          <p className="text-[11px] text-slate-500 truncate">
            {effectiveSourceMode === 'quiz' && quiz ? (
              <>
                Domande identiche a <strong className="text-slate-700">{quiz.title}</strong> ({quiz.questions.length} quesiti).
              </>
            ) : (
              draft.missionHook || activeAgeProfile.missionDefaultHook
            )}
          </p>
        </div>

        <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex flex-col justify-between gap-2">
          <div className="space-y-2">
            <span className="block text-xs font-bold text-slate-800">
              Accessibilità e ordine
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                aria-pressed={draft.uppercaseMode}
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    uppercaseMode: !prev.uppercaseMode,
                  }))
                }
                title="Attiva Stampato Maiuscolo e tasto Audio per ascoltare domande e risposte"
                className={`inline-flex w-full items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  draft.uppercaseMode
                    ? 'border-blue-700 bg-blue-50 text-blue-950'
                    : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                }`}
              >
                {draft.uppercaseMode ? (
                  <Check className="h-4 w-4 shrink-0 text-blue-700" />
                ) : (
                  <Volume2 className="h-4 w-4 shrink-0 text-slate-600" />
                )}
                <span className="whitespace-nowrap">BES/DSA</span>
              </button>

              <button
                type="button"
                aria-pressed={draft.shuffleQuestions}
                onClick={() => {
                  const nextDraft: CanvasActivityDraft = {
                    ...draft,
                    shuffleQuestions: !draft.shuffleQuestions,
                  };
                  setDraft(nextDraft);
                  if (view === 'play') {
                    resetActivity(mode, nextDraft);
                  }
                }}
                title="Mescola automaticamente l’ordine delle domande e delle risposte"
                className={`inline-flex w-full items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  draft.shuffleQuestions
                    ? 'border-blue-700 bg-blue-50 text-blue-950'
                    : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                }`}
              >
                {draft.shuffleQuestions ? (
                  <Check className="h-4 w-4 shrink-0 text-blue-700" />
                ) : (
                  <Shuffle className="h-4 w-4 shrink-0 text-slate-600" />
                )}
                <span className="whitespace-nowrap">Ordine casuale</span>
              </button>
            </div>
          </div>

          <p className="text-[11px] text-slate-500 leading-snug">
            BES/DSA attiva stampato maiuscolo e audio; Ordine casuale mescola le domande.
          </p>
        </div>
      </div>
    </section>
  );

  const selezioneAttivitaPanel = (
    <section
      aria-labelledby="canvas-selezione-heading"
      className="rounded-xl border border-slate-200 bg-white p-3 sm:p-3.5 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3
          id="canvas-selezione-heading"
          className="text-xs sm:text-sm font-bold text-slate-900"
        >
          Selezione attività
        </h3>
        <span className="text-[11px] font-medium text-slate-500 tabular-nums">
          {enabledCount} quesiti · {draft.matchingPairs.length} coppie
        </span>
      </div>

      <div
        role="tablist"
        aria-label="Selezione modalità di gioco Canvas"
        className="grid grid-cols-2 sm:grid-cols-4 gap-2"
      >
        {ACTIVITY_MODE_OPTIONS.map((item) => {
          const active = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setMode(item.id);
                setView('play');
                resetActivity(item.id);
              }}
              className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </section>
  );

  return (
    <div
      role={renderAsModal ? 'dialog' : undefined}
      aria-modal={renderAsModal ? 'true' : undefined}
      aria-labelledby={renderAsModal ? 'canvas-modal-title' : undefined}
      className={
        renderAsModal
          ? 'fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-5 backdrop-blur-xs'
          : 'space-y-4'
      }
    >
      <div
        className={
          renderAsModal
            ? 'flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl'
            : 'space-y-4'
        }
      >
        {renderAsModal && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/50 px-5 py-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-blue-200/80 bg-blue-50 text-blue-700 shadow-xs">
                <Gamepad2 className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2
                  id="canvas-modal-title"
                  className="font-display text-lg font-bold text-slate-900 truncate"
                >
                  Attività Interattiva Canvas
                </h2>
                <p className="text-xs text-slate-500 truncate">
                  {draft.title} · {enabledCount} quesiti attivi ·{' '}
                  {draft.matchingPairs.length} coppie
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                cancelCanvasSpeech();
                if (embedded && isExpandedView) {
                  setIsExpandedView(false);
                } else {
                  onClose();
                }
              }}
              aria-label={
                embedded && isExpandedView
                  ? 'Riduci nell’anteprima'
                  : 'Chiudi attività Canvas'
              }
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        )}

        {/* Ordine anteprima: 1) Gestione attività, 2) Selezione attività */}
        <div
          className={
            renderAsModal
              ? 'flex-1 overflow-y-auto p-4 sm:p-5 space-y-4'
              : 'space-y-4'
          }
        >
          {gestioneAttivitaPanel}
          {view === 'play' && selezioneAttivitaPanel}

          {/* Body */}
          {view === 'play' ? (
            <div className="space-y-4">
              {/* Stage Canvas */}
              <div className="space-y-2.5">
                <div
                  ref={stageContainerRef}
                  className="relative overflow-hidden rounded-xl border border-slate-300/80 bg-slate-50 shadow-md"
                >
                  <div className="aspect-[900/540] w-full">
                    <canvas
                      ref={canvasRef}
                      onMouseMove={handleCanvasMove}
                      onMouseLeave={() => {
                        if (hoverIdxRef.current !== -1) {
                          hoverIdxRef.current = -1;
                          setIsHoveringAction(false);
                          drawFrame();
                        }
                      }}
                      onClick={handleCanvasClick}
                      className={`h-full w-full block touch-manipulation ${
                        isHoveringAction ? 'cursor-pointer' : 'cursor-default'
                      }`}
                    />
                  </div>
                  {isAdaptingWithAi && (
                    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-white/85 backdrop-blur-xs px-6 text-center">
                      <Loader2 className="h-8 w-8 animate-spin text-blue-700" />
                      <div className="space-y-1 max-w-md">
                        <p className="font-display text-base font-bold text-slate-900">
                          Adattamento attività per {activeAgeProfile.audienceLabel}
                        </p>
                        <p className="text-xs text-slate-600">
                          Sto calibrando testo, stile visivo, meccaniche di gioco e illustrazione sull’argomento selezionato...
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-xs font-medium text-slate-700 truncate">
                      {statusNote}
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                      Tema: {palette.label} · Carattere: {activeFont.label} ·{' '}
                      <span className="font-semibold text-blue-700">{score} pt</span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => resetActivity()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Riavvia</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleFullscreen}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {isFullscreen ? (
                        <>
                          <Minimize2 className="h-3.5 w-3.5" />
                          <span>Riduci</span>
                        </>
                      ) : (
                        <>
                          <Maximize2 className="h-3.5 w-3.5" />
                          <span>Schermo LIM</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Finestra dedicata al tasto Scarica */}
              <section
                aria-labelledby="canvas-scarica-heading"
                className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <h3
                      id="canvas-scarica-heading"
                      className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-slate-900"
                    >
                      <Download className="h-4 w-4 text-blue-700" />
                      <span>Scarica attività (.html)</span>
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Scegli se esportare una sola attività specifica oppure tutte le attività insieme in un unico file offline per LIM o tablet.
                    </p>
                  </div>
                </div>

                <div
                  role="radiogroup"
                  aria-label="Seleziona quali attività includere nel file scaricato"
                  className="grid grid-cols-2 sm:grid-cols-5 gap-1.5"
                >
                  {(
                    [
                      { id: 'all', label: 'Tutte le attività' },
                      ...ACTIVITY_MODE_OPTIONS,
                    ] as Array<{ id: CanvasDownloadScope; label: string }>
                  ).map((opt) => {
                    const selected = downloadScope === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setDownloadScope(opt.id)}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          selected
                            ? 'border-blue-700 bg-blue-50 text-blue-950'
                            : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        {selected && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-blue-700" />
                        )}
                        <span className="truncate">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <span className="text-[11px] text-slate-500">
                    {downloadScope === 'all'
                      ? 'Include: Sfida Quiz, Abbina Coppie, Ruota LIM e Parola Misteriosa.'
                      : `Include solo: ${
                          ACTIVITY_MODE_OPTIONS.find((m) => m.id === downloadScope)
                            ?.label || ''
                        }.`}
                  </span>

                  <button
                    type="button"
                    onClick={handleDownloadHtml}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>
                      {downloadScope === 'all'
                        ? 'Scarica tutte le attività (.html)'
                        : `Scarica solo ${
                            ACTIVITY_MODE_OPTIONS.find(
                              (m) => m.id === downloadScope
                            )?.label || 'attività'
                          } (.html)`}
                    </span>
                  </button>
                </div>
              </section>
            </div>
          ) : (
            /* Edit View — Tutte le parti modificabili racchiuse qui */
            <div
              className={
                renderAsModal
                  ? 'rounded-xl border border-slate-200 bg-slate-50/60 p-4'
                  : 'space-y-4'
              }
            >
            {renderAsModal ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Left Settings Panel (Modal wide view) */}
                <div className="lg:col-span-4 space-y-4">
                  <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
                    <h3 className="text-sm font-bold text-slate-900">
                      Aspetto, Immagine e Opzioni
                    </h3>
                    {renderCustomizationFields()}
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
                    <button
                      type="button"
                      onClick={handleApplyEditAndPlay}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-800 transition-colors cursor-pointer"
                    >
                      <Play className="h-4 w-4" />
                      <span>Applica e Gioca sul Canvas</span>
                    </button>

                    {Boolean(quiz && onSyncQuiz) && (
                      <button
                        type="button"
                        onClick={handleSyncToQuiz}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-emerald-700 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 transition-colors cursor-pointer"
                      >
                        {syncedNotice ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-700" />
                            <span>Verifica principale aggiornata!</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                            <span>Salva quesiti anche nella verifica</span>
                          </>
                        )}
                      </button>
                    )}

                    {quiz && (
                      <button
                        type="button"
                        onClick={() => {
                          const fresh = createInitialCanvasDraft({
                            ...quiz,
                            grade: selectedGrade || quiz.grade,
                            subject: selectedSubject || quiz.subject,
                            topic: selectedTopic || quiz.topic,
                          });
                          setDraft(fresh);
                        }}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Ripristina contenuti dalla verifica</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Right Content Editor (Modal wide view) */}
                <div className="lg:col-span-8 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
                    <div className="inline-flex rounded-lg bg-slate-100 p-1">
                      <button
                        type="button"
                        onClick={() => setEditorTab('questions')}
                        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          editorTab !== 'pairs'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Quesiti Sfida & Ruota ({enabledCount}/{draft.questions.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditorTab('pairs')}
                        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          editorTab === 'pairs'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Coppie da Abbinare ({draft.matchingPairs.length})
                      </button>
                    </div>

                    {editorTab !== 'pairs' ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => addQuestionToActivity('multiple_choice')}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5 text-blue-700" />
                          <span>Scelta multipla</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => addQuestionToActivity('true_false')}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5 text-blue-700" />
                          <span>Vero/Falso</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => addQuestionToActivity('open')}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5 text-blue-700" />
                          <span>Aperta</span>
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              matchingPairs: [
                                ...prev.matchingPairs,
                                {
                                  id: `pair_custom_${Date.now()}`,
                                  left: 'Nuovo concetto',
                                  right: 'Definizione corrispondente',
                                },
                              ],
                            }))
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Aggiungi coppia</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((prev) => {
                              const activeQs = prev.questions.filter(
                                (q) => q.enabled
                              );
                              const nextPairs = buildDefaultMatchingPairs(
                                activeQs,
                                draft.subject || effectiveQuiz.subject,
                                draft.topic || effectiveQuiz.topic
                              );
                              return {
                                ...prev,
                                matchingPairs: nextPairs,
                                wordPuzzles: buildDefaultWordPuzzles(
                                  activeQs,
                                  nextPairs,
                                  draft.subject || effectiveQuiz.subject,
                                  draft.topic || effectiveQuiz.topic
                                ),
                              };
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Rigenera dai quesiti</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {editorTab !== 'pairs'
                    ? renderQuestionsEditor()
                    : renderPairsEditor()}
                </div>
              </div>
            ) : (
              /* Embedded Edit View: Clean 3-tab hub enclosing ALL editable parts */
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <div
                    role="tablist"
                    aria-label="Sezioni modificabili dell’attività"
                    className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/75 p-1"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={editorTab === 'questions'}
                      onClick={() => setEditorTab('questions')}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        editorTab === 'questions'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Quesiti ({enabledCount}/{draft.questions.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={editorTab === 'pairs'}
                      onClick={() => setEditorTab('pairs')}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        editorTab === 'pairs'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Coppie ({draft.matchingPairs.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={editorTab === 'settings'}
                      onClick={() => setEditorTab('settings')}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        editorTab === 'settings'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      <span>Aspetto, Immagine e Opzioni</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {Boolean(quiz && onSyncQuiz) && (
                      <button
                        type="button"
                        onClick={handleSyncToQuiz}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {syncedNotice ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-700" />
                            <span>Verifica aggiornata!</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                            <span>Salva nella verifica</span>
                          </>
                        )}
                      </button>
                    )}

                    {quiz && (
                      <button
                        type="button"
                        onClick={() => {
                          const fresh = createInitialCanvasDraft({
                            ...quiz,
                            grade: selectedGrade || quiz.grade,
                            subject: selectedSubject || quiz.subject,
                            topic: selectedTopic || quiz.topic,
                          });
                          setDraft(fresh);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Ripristina</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleApplyEditAndPlay}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>Applica e Gioca</span>
                    </button>
                  </div>
                </div>

                {editorTab === 'settings' ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                    {renderCustomizationFields(true)}
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                      <span className="text-xs font-semibold text-slate-700">
                        {editorTab === 'questions'
                          ? 'Aggiungi o modifica i quesiti per Sfida Quiz e Ruota LIM'
                          : 'Aggiungi o modifica le coppie per Abbina Coppie e Parola Misteriosa'}
                      </span>
                      {editorTab === 'questions' ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => addQuestionToActivity('multiple_choice')}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5 text-blue-700" />
                            <span>Scelta multipla</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => addQuestionToActivity('true_false')}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5 text-blue-700" />
                            <span>Vero/Falso</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => addQuestionToActivity('open')}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5 text-blue-700" />
                            <span>Aperta</span>
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setDraft((prev) => ({
                                ...prev,
                                matchingPairs: [
                                  ...prev.matchingPairs,
                                  {
                                    id: `pair_custom_${Date.now()}`,
                                    left: 'Nuovo concetto',
                                    right: 'Definizione corrispondente',
                                  },
                                ],
                              }))
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Aggiungi coppia</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDraft((prev) => {
                                const activeQs = prev.questions.filter(
                                  (q) => q.enabled
                                );
                                const nextPairs = buildDefaultMatchingPairs(
                                  activeQs,
                                  draft.subject || effectiveQuiz.subject,
                                  draft.topic || effectiveQuiz.topic
                                );
                                return {
                                  ...prev,
                                  matchingPairs: nextPairs,
                                  wordPuzzles: buildDefaultWordPuzzles(
                                    activeQs,
                                    nextPairs,
                                    draft.subject || effectiveQuiz.subject,
                                    draft.topic || effectiveQuiz.topic
                                  ),
                                };
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            <span>Rigenera dai quesiti</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {editorTab === 'questions'
                      ? renderQuestionsEditor()
                      : renderPairsEditor()}
                  </>
                )}
              </div>
            )}
          </div>
        )}
        </div>
      </div>

      <CanvasIconGalleryModal
        isOpen={iconPickerTarget !== null}
        selectedIconId={
          iconPickerTarget?.kind === 'header'
            ? draft.headerIconId
            : iconPickerTarget?.kind === 'question'
              ? draft.questions[iconPickerTarget.index]?.iconId
              : iconPickerTarget?.kind === 'pair_left'
                ? draft.matchingPairs[iconPickerTarget.index]?.leftIconId
                : iconPickerTarget?.kind === 'pair_right'
                  ? draft.matchingPairs[iconPickerTarget.index]?.rightIconId
                  : undefined
        }
        targetLabel={
          iconPickerTarget?.kind === 'header'
            ? 'Intestazione barra Canvas'
            : iconPickerTarget?.kind === 'question'
              ? `Domanda ${iconPickerTarget.index + 1}`
              : iconPickerTarget?.kind === 'pair_left'
                ? `Coppia #${iconPickerTarget.index + 1} (Sinistra)`
                : iconPickerTarget?.kind === 'pair_right'
                  ? `Coppia #${iconPickerTarget.index + 1} (Destra)`
                  : ''
        }
        onSelect={(iconId) => {
          if (!iconPickerTarget) return;
          if (iconPickerTarget.kind === 'header') {
            setDraft((prev) => ({ ...prev, headerIconId: iconId }));
          } else if (iconPickerTarget.kind === 'question') {
            updateQuestion(iconPickerTarget.index, { iconId });
          } else if (iconPickerTarget.kind === 'pair_left') {
            setDraft((prev) => {
              const next = [...prev.matchingPairs];
              if (next[iconPickerTarget.index]) {
                next[iconPickerTarget.index] = {
                  ...next[iconPickerTarget.index],
                  leftIconId: iconId,
                };
              }
              return { ...prev, matchingPairs: next };
            });
          } else if (iconPickerTarget.kind === 'pair_right') {
            setDraft((prev) => {
              const next = [...prev.matchingPairs];
              if (next[iconPickerTarget.index]) {
                next[iconPickerTarget.index] = {
                  ...next[iconPickerTarget.index],
                  rightIconId: iconId,
                };
              }
              return { ...prev, matchingPairs: next };
            });
          }
        }}
        onClose={() => setIconPickerTarget(null)}
      />
    </div>
  );
};
