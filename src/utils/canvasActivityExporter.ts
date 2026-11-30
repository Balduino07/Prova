import type { QuizDocument, QuizQuestion } from '../types.ts';
import {
  CANVAS_ICON_CATALOG,
  type CanvasIconId,
} from './canvasIcons.ts';
import {
  buildFallbackTopicSceneSvg,
  resolveCanvasAgeProfile,
  selectIconsForTopicAndSubject,
} from './canvasAgeProfiles.ts';

export type CanvasActivityMode =
  | 'quiz_arcade'
  | 'matching_pairs'
  | 'wheel_challenge'
  | 'word_guess';

export type CanvasDownloadScope = 'all' | CanvasActivityMode;

const VALID_CANVAS_MODES: readonly CanvasActivityMode[] = [
  'quiz_arcade',
  'matching_pairs',
  'wheel_challenge',
  'word_guess',
];

export function normalizeCanvasActivityMode(
  mode?: string | null
): CanvasActivityMode {
  return VALID_CANVAS_MODES.includes(mode as CanvasActivityMode)
    ? (mode as CanvasActivityMode)
    : 'quiz_arcade';
}

export type CanvasThemeId =
  | 'classic_blue'
  | 'chalkboard'
  | 'warm_paper'
  | 'high_contrast';

export type CanvasFontId = 'standard' | 'pixa3d' | 'rounded' | 'readable';

export interface CanvasFontOption {
  id: CanvasFontId;
  label: string;
  description: string;
  displayFamily: string;
  bodyFamily: string;
  monoFamily: string;
  is3D?: boolean;
}

export const CANVAS_FONTS: Record<CanvasFontId, CanvasFontOption> = {
  standard: {
    id: 'standard',
    label: 'Standard',
    description: 'Stesso carattere dell’applicazione',
    displayFamily: '"Bricolage Grotesque", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif',
    bodyFamily: '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif',
    monoFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
  },
  pixa3d: {
    id: 'pixa3d',
    label: 'Pixa3D',
    description: 'Stile pixel 3D arcade ad alto impatto',
    displayFamily: '"Pixelify Sans", "Silkscreen", "Courier New", monospace',
    bodyFamily: '"Pixelify Sans", "Silkscreen", "Courier New", monospace',
    monoFamily: '"Pixelify Sans", "Courier New", monospace',
    is3D: true,
  },
  rounded: {
    id: 'rounded',
    label: 'Scolastico',
    description: 'Tratto morbido e arrotondato',
    displayFamily: '"Fredoka", "Bricolage Grotesque", system-ui, sans-serif',
    bodyFamily: '"Fredoka", "Plus Jakarta Sans", system-ui, sans-serif',
    monoFamily: '"JetBrains Mono", monospace',
  },
  readable: {
    id: 'readable',
    label: 'Alta Leggibilità',
    description: 'Ottimizzato per BES e DSA',
    displayFamily: 'Verdana, "Atkinson Hyperlegible", system-ui, sans-serif',
    bodyFamily: 'Verdana, "Atkinson Hyperlegible", system-ui, sans-serif',
    monoFamily: '"JetBrains Mono", monospace',
  },
};

export interface CanvasThemePalette {
  id: CanvasThemeId;
  label: string;
  isDark: boolean;
  bg: string;
  bgTop: string;
  bgBottom: string;
  glowColor: string;
  grid: string;
  dotColor: string;
  cardBg: string;
  cardBorder: string;
  innerHighlight: string;
  shadowColor: string;
  primary: string;
  primaryHover: string;
  bevelColor: string;
  accent: string;
  text: string;
  muted: string;
  badgeBg: string;
  badgeText: string;
  hudBg: string;
  successBg: string;
  successBorder: string;
  successText: string;
  successAccent: string;
  errorBg: string;
  errorBorder: string;
  errorText: string;
  errorAccent: string;
}

export const CANVAS_THEMES: Record<CanvasThemeId, CanvasThemePalette> = {
  classic_blue: {
    id: 'classic_blue',
    label: 'Blu Scolastico',
    isDark: false,
    bg: '#f4f7fb',
    bgTop: '#f8fafc',
    bgBottom: '#eaf1fb',
    glowColor: 'rgba(37, 99, 235, 0.12)',
    grid: '#dce5f2',
    dotColor: '#bfd0e6',
    cardBg: '#ffffff',
    cardBorder: '#cbd5e1',
    innerHighlight: 'rgba(255, 255, 255, 0.95)',
    shadowColor: 'rgba(15, 23, 42, 0.09)',
    primary: '#1d4ed8',
    primaryHover: '#1e40af',
    bevelColor: '#1e3a8a',
    accent: '#f59e0b',
    text: '#0f172a',
    muted: '#64748b',
    badgeBg: '#eff6ff',
    badgeText: '#1d4ed8',
    hudBg: '#ffffff',
    successBg: '#ecfdf5',
    successBorder: '#10b981',
    successText: '#065f46',
    successAccent: '#059669',
    errorBg: '#fff1f2',
    errorBorder: '#f43f5e',
    errorText: '#9f1239',
    errorAccent: '#e11d48',
  },
  chalkboard: {
    id: 'chalkboard',
    label: 'Lavagna Verde',
    isDark: true,
    bg: '#0d2920',
    bgTop: '#113529',
    bgBottom: '#081d16',
    glowColor: 'rgba(16, 185, 129, 0.16)',
    grid: '#184738',
    dotColor: '#256450',
    cardBg: '#143b2e',
    cardBorder: '#2d6a56',
    innerHighlight: 'rgba(167, 243, 208, 0.14)',
    shadowColor: 'rgba(2, 10, 7, 0.45)',
    primary: '#10b981',
    primaryHover: '#059669',
    bevelColor: '#047857',
    accent: '#fbbf24',
    text: '#f8fafc',
    muted: '#a7f3d0',
    badgeBg: '#0a4a37',
    badgeText: '#a7f3d0',
    hudBg: '#12362a',
    successBg: '#064e3b',
    successBorder: '#34d399',
    successText: '#ecfdf5',
    successAccent: '#10b981',
    errorBg: '#4c1121',
    errorBorder: '#fb7185',
    errorText: '#ffe4e6',
    errorAccent: '#e11d48',
  },
  warm_paper: {
    id: 'warm_paper',
    label: 'Quaderno Caldo',
    isDark: false,
    bg: '#fdf9f0',
    bgTop: '#fffdf8',
    bgBottom: '#f5ecda',
    glowColor: 'rgba(217, 119, 6, 0.10)',
    grid: '#e9dcc6',
    dotColor: '#d4c3a7',
    cardBg: '#ffffff',
    cardBorder: '#d8cbb4',
    innerHighlight: 'rgba(255, 255, 255, 0.95)',
    shadowColor: 'rgba(68, 44, 15, 0.08)',
    primary: '#b45309',
    primaryHover: '#92400e',
    bevelColor: '#78350f',
    accent: '#0284c7',
    text: '#1c1917',
    muted: '#78716c',
    badgeBg: '#fef3c7',
    badgeText: '#92400e',
    hudBg: '#ffffff',
    successBg: '#ecfdf5',
    successBorder: '#10b981',
    successText: '#065f46',
    successAccent: '#059669',
    errorBg: '#fff1f2',
    errorBorder: '#f43f5e',
    errorText: '#9f1239',
    errorAccent: '#e11d48',
  },
  high_contrast: {
    id: 'high_contrast',
    label: 'Alto Contrasto LIM',
    isDark: true,
    bg: '#0b1222',
    bgTop: '#131d33',
    bgBottom: '#070c17',
    glowColor: 'rgba(56, 189, 248, 0.15)',
    grid: '#1e293b',
    dotColor: '#334155',
    cardBg: '#182438',
    cardBorder: '#475569',
    innerHighlight: 'rgba(226, 232, 240, 0.13)',
    shadowColor: 'rgba(2, 6, 23, 0.5)',
    primary: '#0284c7',
    primaryHover: '#0369a1',
    bevelColor: '#075985',
    accent: '#fbbf24',
    text: '#ffffff',
    muted: '#cbd5e1',
    badgeBg: '#0c4a6e',
    badgeText: '#e0f2fe',
    hudBg: '#162033',
    successBg: '#064e3b',
    successBorder: '#34d399',
    successText: '#ecfdf5',
    successAccent: '#10b981',
    errorBg: '#4c1121',
    errorBorder: '#fb7185',
    errorText: '#ffe4e6',
    errorAccent: '#e11d48',
  },
};

export interface CanvasEditableQuestion extends QuizQuestion {
  enabled: boolean;
  iconId?: CanvasIconId;
}

export interface CanvasMatchingPair {
  id: string;
  left: string;
  right: string;
  leftIconId?: CanvasIconId;
  rightIconId?: CanvasIconId;
}

export interface CanvasWordPuzzle {
  id: string;
  word: string;
  hint: string;
  category?: string;
  iconId?: CanvasIconId;
}

export type CanvasActivitySourceMode = 'gemini' | 'quiz';

export interface CanvasActivityDraft {
  title: string;
  subtitle: string;
  sourceOrigin?: CanvasActivitySourceMode;
  grade?: string;
  subject?: string;
  topic?: string;
  ageRangeLabel?: string;
  missionHook?: string;
  sceneImageUrl?: string;
  sceneImageCaption?: string;
  cardRadius?: number;
  promptFontSize?: number;
  optionFontSize?: number;
  praiseMessages?: string[];
  retryMessages?: string[];
  completionHeadline?: string;
  headerIconId?: CanvasIconId;
  defaultMode: CanvasActivityMode;
  theme: CanvasThemeId;
  fontStyle: CanvasFontId;
  uppercaseMode: boolean;
  shuffleQuestions: boolean;
  enableParticles: boolean;
  questions: CanvasEditableQuestion[];
  matchingPairs: CanvasMatchingPair[];
  wordPuzzles?: CanvasWordPuzzle[];
}

export function buildDefaultMatchingPairs(
  questions: QuizQuestion[],
  subject?: string,
  topic?: string
): CanvasMatchingPair[] {
  const iconPool = selectIconsForTopicAndSubject(subject, topic);
  return questions.map((q, idx) => {
    const answer =
      q.type === 'open' || q.type === 'column_calculation'
        ? q.correctAnswerText?.trim() || q.explanation?.trim() || 'Risposta guidata'
        : q.options[q.correctAnswerIndex ?? 0] ||
          q.correctAnswerText ||
          q.explanation ||
          'Risposta';
    return {
      id: `pair_${q.id || idx}_${idx}`,
      left: q.prompt,
      right: answer,
      leftIconId: iconPool[idx % iconPool.length],
    };
  });
}

const WORD_PUZZLE_STOPWORDS = new Set([
  'ALLA',
  'ALLE',
  'ALLO',
  'ANCHE',
  'AVERE',
  'COME',
  'COSA',
  'DALLA',
  'DALLE',
  'DALLO',
  'DEGLI',
  'DELLA',
  'DELLE',
  'DELLO',
  'DOMANDA',
  'DOVE',
  'ERANO',
  'ESSERE',
  'FALSO',
  'INDICA',
  'MENTRE',
  'MOLTO',
  'NEGLI',
  'NELLA',
  'NELLE',
  'NELLO',
  'OGNI',
  'PERCHE',
  'POCO',
  'QUALE',
  'QUALI',
  'QUANDO',
  'QUANTA',
  'QUANTE',
  'QUANTI',
  'QUANTO',
  'QUELLA',
  'QUELLE',
  'QUELLI',
  'QUELLO',
  'QUESTA',
  'QUESTE',
  'QUESTI',
  'QUESTO',
  'RISPOSTA',
  'SCEGLI',
  'SEGUENTE',
  'SEGUENTI',
  'SIAMO',
  'SIETE',
  'SOLO',
  'SONO',
  'STATA',
  'STATE',
  'STATI',
  'STATO',
  'SUGLI',
  'SULLA',
  'SULLE',
  'SULLO',
  'TUTTE',
  'TUTTI',
  'VERO',
  'CORRETTA',
  'CORRETTO',
]);

function extractPuzzleWordCandidates(raw: string): string[] {
  const cleaned = String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z\s]/g, ' ')
    .trim();
  if (!cleaned) return [];

  const allTokens = cleaned.split(/\s+/).filter(Boolean);
  const scoreSort = (list: string[]) =>
    [...list].sort((a, b) => {
      const idealA = Math.abs(a.length - 7);
      const idealB = Math.abs(b.length - 7);
      return idealA !== idealB ? idealA - idealB : b.length - a.length;
    });

  const midTokens = scoreSort(
    allTokens.filter(
      (w) => w.length >= 4 && w.length <= 11 && !WORD_PUZZLE_STOPWORDS.has(w)
    )
  );
  const shortTokens = scoreSort(
    allTokens.filter(
      (w) => w.length === 3 && !WORD_PUZZLE_STOPWORDS.has(w)
    )
  );
  const longTokens = allTokens
    .filter((w) => w.length > 11 && !WORD_PUZZLE_STOPWORDS.has(w))
    .map((w) => w.slice(0, 11));

  const seenLocal = new Set<string>();
  const ordered: string[] = [];
  for (const w of [...midTokens, ...longTokens, ...shortTokens]) {
    if (!seenLocal.has(w)) {
      seenLocal.add(w);
      ordered.push(w);
    }
  }

  if (ordered.length === 0) {
    const compact = cleaned.replace(/\s+/g, '');
    if (compact.length >= 3) {
      ordered.push(compact.slice(0, 11));
    }
  }
  return ordered;
}

function maskWordInHint(text: string, targetWord: string): string {
  if (!text || !targetWord) return text;
  const parts = text.split(/([A-Za-zÀ-ÖØ-öø-ÿ]+)/);
  let replaced = false;
  const out = parts
    .map((part) => {
      if (!/[A-Za-zÀ-ÖØ-öø-ÿ]/.test(part)) return part;
      const norm = part
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .replace(/[^A-Z]/g, '');
      if (
        norm === targetWord ||
        (targetWord.length === 11 && norm.startsWith(targetWord))
      ) {
        replaced = true;
        return '_____';
      }
      return part;
    })
    .join('');
  return replaced ? out : text;
}

export function normalizePuzzleWord(raw: string): string {
  const candidates = extractPuzzleWordCandidates(raw);
  return candidates[0] || '';
}

export function buildDefaultWordPuzzles(
  questions: QuizQuestion[],
  pairs: CanvasMatchingPair[],
  subject?: string,
  topic?: string
): CanvasWordPuzzle[] {
  const iconPool = selectIconsForTopicAndSubject(subject, topic);
  const seen = new Set<string>();
  const puzzles: CanvasWordPuzzle[] = [];

  if (questions.length > 0) {
    const fallbackBank = [
      ...extractPuzzleWordCandidates(`${topic || ''} ${subject || ''}`),
      'SCUOLA',
      'STUDIO',
      'CLASSE',
      'SAPERE',
      'PROVA',
      'LEZIONE',
      'GIOCO',
      'TESTO',
      'LOGICA',
      'REGOLA',
      'VALORE',
      'MISURA',
    ];

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      const rawAns =
        q.type === 'open' || q.type === 'column_calculation'
          ? q.correctAnswerText
          : q.options[q.correctAnswerIndex ?? 0] || q.correctAnswerText;
      const pairRight = pairs[i]?.right || '';
      const isTrueFalse = q.type === 'true_false';

      const ansWords = isTrueFalse
        ? []
        : [
            ...extractPuzzleWordCandidates(rawAns || ''),
            ...extractPuzzleWordCandidates(pairRight),
          ];
      const explWords = extractPuzzleWordCandidates(q.explanation || '');
      const promptWords = extractPuzzleWordCandidates(q.prompt || '');
      const tfWords = isTrueFalse
        ? extractPuzzleWordCandidates(rawAns || '')
        : [];

      const orderedCandidates: Array<{
        word: string;
        source: 'answer' | 'explanation' | 'prompt' | 'fallback';
      }> = [
        ...ansWords.map((word) => ({ word, source: 'answer' as const })),
        ...explWords.map((word) => ({ word, source: 'explanation' as const })),
        ...promptWords.map((word) => ({ word, source: 'prompt' as const })),
        ...tfWords.map((word) => ({ word, source: 'answer' as const })),
        ...fallbackBank.map((word) => ({ word, source: 'fallback' as const })),
      ];

      const picked =
        orderedCandidates.find((c) => !seen.has(c.word)) ||
        orderedCandidates[0] || { word: 'SCUOLA', source: 'fallback' as const };

      seen.add(picked.word);

      let hint = q.prompt;
      if (picked.source === 'prompt') {
        hint = maskWordInHint(q.prompt, picked.word);
      } else if (picked.source === 'explanation') {
        hint =
          q.explanation && q.explanation.trim().length >= 8
            ? maskWordInHint(q.explanation, picked.word)
            : maskWordInHint(q.prompt, picked.word);
      } else if (picked.source === 'fallback') {
        hint = q.prompt || `Parola chiave dell’attività (${topic || subject || 'ripasso'}).`;
      }

      puzzles.push({
        id: `word_q_${q.id || i}_${i}`,
        word: picked.word,
        hint,
        category: topic || subject || 'Parola chiave',
        iconId: pairs[i]?.leftIconId || iconPool[i % iconPool.length],
      });
    }

    return puzzles;
  }

  for (let i = 0; i < pairs.length; i++) {
    const word = normalizePuzzleWord(pairs[i].right);
    if (word && !seen.has(word)) {
      seen.add(word);
      puzzles.push({
        id: `word_p_${i}`,
        word,
        hint: pairs[i].left,
        category: topic || subject || 'Parola chiave',
        iconId: pairs[i].leftIconId || iconPool[i % iconPool.length],
      });
    }
  }

  if (puzzles.length === 0) {
    const topicWord = normalizePuzzleWord(topic || subject || 'SCUOLA') || 'SCUOLA';
    puzzles.push({
      id: 'word_fallback',
      word: topicWord,
      hint: `Parola chiave dell’attività di ${subject || 'classe'} (${topic || 'ripasso'}).`,
      category: subject || 'Didattica',
      iconId: iconPool[0],
    });
  }

  return puzzles;
}

export function shuffleCanvasQuestionOptions<T extends QuizQuestion>(
  questions: T[]
): T[] {
  const slotCounts = new Map<number, number>();
  let lastCorrectSlot = -1;

  return questions.map((q) => {
    const clonedOptions = Array.isArray(q.options) ? [...q.options] : [];
    if (q.type !== 'multiple_choice' || clonedOptions.length < 2) {
      return {
        ...q,
        options: clonedOptions,
      };
    }

    let origCorrectIdx =
      typeof q.correctAnswerIndex === 'number' &&
      q.correctAnswerIndex >= 0 &&
      q.correctAnswerIndex < clonedOptions.length
        ? q.correctAnswerIndex
        : -1;

    if (origCorrectIdx === -1 && typeof q.correctAnswerText === 'string') {
      const target = q.correctAnswerText.trim().toLowerCase();
      origCorrectIdx = clonedOptions.findIndex(
        (opt) => opt.trim().toLowerCase() === target
      );
    }
    if (origCorrectIdx === -1) {
      origCorrectIdx = 0;
    }

    const tagged = clonedOptions.map((text, idx) => ({
      text,
      isCorrect: idx === origCorrectIdx,
    }));

    for (let i = tagged.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = tagged[i];
      tagged[i] = tagged[j];
      tagged[j] = tmp;
    }

    let currentCorrectIdx = tagged.findIndex((item) => item.isCorrect);
    const n = tagged.length;
    const candidateSlots = Array.from({ length: n }, (_, idx) => idx);
    const nonRepeatSlots = candidateSlots.filter((idx) => idx !== lastCorrectSlot);
    const pool = nonRepeatSlots.length > 0 ? nonRepeatSlots : candidateSlots;

    let minCount = Infinity;
    for (const slot of pool) {
      const count = slotCounts.get(slot) || 0;
      if (count < minCount) minCount = count;
    }
    const leastUsedSlots = pool.filter(
      (slot) => (slotCounts.get(slot) || 0) === minCount
    );

    if (
      currentCorrectIdx === lastCorrectSlot ||
      !leastUsedSlots.includes(currentCorrectIdx)
    ) {
      const targetSlot =
        leastUsedSlots[Math.floor(Math.random() * leastUsedSlots.length)];
      if (targetSlot !== undefined && targetSlot !== currentCorrectIdx) {
        const swapped = tagged[targetSlot];
        tagged[targetSlot] = tagged[currentCorrectIdx];
        tagged[currentCorrectIdx] = swapped;
        currentCorrectIdx = targetSlot;
      }
    }

    lastCorrectSlot = currentCorrectIdx;
    slotCounts.set(currentCorrectIdx, (slotCounts.get(currentCorrectIdx) || 0) + 1);
    const nextOptions = tagged.map((item) => item.text);

    return {
      ...q,
      options: nextOptions,
      correctAnswerIndex: currentCorrectIdx,
      correctAnswerText: nextOptions[currentCorrectIdx] ?? q.correctAnswerText,
    };
  });
}

export function createInitialCanvasDraft(
  quiz: QuizDocument
): CanvasActivityDraft {
  const iconPool = selectIconsForTopicAndSubject(quiz.subject, quiz.topic);
  const ageProfile = resolveCanvasAgeProfile(quiz.grade, quiz.subject, quiz.topic);
  const fallbackScene = buildFallbackTopicSceneSvg({
    title: quiz.title,
    topic: quiz.topic,
    subject: quiz.subject,
    grade: quiz.grade,
    profile: ageProfile,
  });
  const matchingPairs = buildDefaultMatchingPairs(
    quiz.questions,
    quiz.subject,
    quiz.topic
  );

  const cleanTitle =
    (quiz.title || '').trim() ||
    (quiz.topic || '').trim() ||
    quiz.subject ||
    'Attività Interattiva';

  return {
    title: cleanTitle,
    subtitle: cleanTitle,
    sourceOrigin: 'quiz',
    grade: quiz.grade,
    subject: quiz.subject,
    topic: quiz.topic,
    ageRangeLabel: ageProfile.ageRangeLabel,
    missionHook: ageProfile.missionDefaultHook,
    sceneImageUrl: quiz.coverImageUrl || fallbackScene,
    sceneImageCaption: quiz.topic || quiz.title,
    cardRadius: ageProfile.cardRadius,
    promptFontSize: ageProfile.promptFontSize,
    optionFontSize: ageProfile.optionFontSize,
    praiseMessages: ageProfile.praiseMessages,
    retryMessages: ageProfile.retryMessages,
    completionHeadline: ageProfile.completionHeadline,
    headerIconId: iconPool[0],
    defaultMode: quiz.questions.length > 0 ? 'quiz_arcade' : ageProfile.recommendedMode,
    theme: ageProfile.recommendedTheme,
    fontStyle: ageProfile.recommendedFont,
    uppercaseMode: Boolean(quiz.uppercaseMode),
    shuffleQuestions: false,
    enableParticles: true,
    questions: quiz.questions.map((q, idx) => ({
      ...q,
      options: [...q.options],
      enabled: true,
      iconId: iconPool[idx % iconPool.length],
    })),
    matchingPairs,
    wordPuzzles: buildDefaultWordPuzzles(
      quiz.questions,
      matchingPairs,
      quiz.subject,
      quiz.topic
    ),
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildStandaloneCanvasHtml(
  draft: CanvasActivityDraft,
  activeMode?: CanvasActivityMode,
  exportScope: CanvasDownloadScope = 'all'
): string {
  const palette = CANVAS_THEMES[draft.theme] || CANVAS_THEMES.classic_blue;
  const fontOption = CANVAS_FONTS[draft.fontStyle || 'standard'] || CANVAS_FONTS.standard;
  const activeQuestions = draft.questions
    .filter((q) => q.enabled)
    .map((q) => ({
      id: q.id,
      type: q.type,
      prompt: q.prompt,
      points: q.points,
      options: q.options,
      correctAnswerIndex: q.correctAnswerIndex,
      correctAnswerText: q.correctAnswerText,
      explanation: q.explanation,
      iconId: q.iconId,
    }));

  const iconPathsMap: Record<string, string[]> = {};
  for (const item of CANVAS_ICON_CATALOG) {
    iconPathsMap[item.id] = item.paths;
  }

  const fallbackProfile = resolveCanvasAgeProfile(
    draft.grade || draft.subtitle,
    draft.subject,
    draft.topic || draft.title
  );

  const rawWordPuzzles =
    draft.wordPuzzles && draft.wordPuzzles.length > 0
      ? draft.wordPuzzles
      : buildDefaultWordPuzzles(
          draft.questions,
          draft.matchingPairs,
          draft.subject,
          draft.topic || draft.title
        );

  const normalizedWordPuzzles = rawWordPuzzles
    .map((wp) => {
      const cleaned = (wp.word || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .replace(/[^A-Z]/g, '');
      return {
        ...wp,
        word: cleaned,
      };
    })
    .filter((wp) => wp.word.length >= 2);

  const finalWordPuzzles =
    normalizedWordPuzzles.length > 0
      ? normalizedWordPuzzles
      : buildDefaultWordPuzzles(
          draft.questions,
          draft.matchingPairs,
          draft.subject,
          draft.topic || draft.title
        );

  const allowedModes: CanvasActivityMode[] =
    exportScope === 'all'
      ? ['quiz_arcade', 'matching_pairs', 'wheel_challenge', 'word_guess']
      : [normalizeCanvasActivityMode(exportScope)];
  const resolvedInitialMode =
    exportScope === 'all'
      ? normalizeCanvasActivityMode(activeMode || draft.defaultMode)
      : allowedModes[0];
  const activePairs = draft.matchingPairs.filter(
    (p) => p.left.trim() && p.right.trim()
  );
  const modeMetaLabel =
    exportScope === 'all'
      ? `Tutte le attività · ${activeQuestions.length} quesiti`
      : resolvedInitialMode === 'quiz_arcade'
        ? `Sfida Quiz · ${activeQuestions.length} quesiti`
        : resolvedInitialMode === 'matching_pairs'
          ? `Abbina Coppie · ${activePairs.length} coppie`
          : resolvedInitialMode === 'wheel_challenge'
            ? `Ruota LIM · ${activeQuestions.length} quesiti`
            : `Parola Misteriosa · ${finalWordPuzzles.length} parole`;

  const safeQuizJson = JSON.stringify({
    title: draft.title || 'Attività Interattiva',
    subtitle: draft.subtitle || '',
    grade: draft.grade || fallbackProfile.shortGradeLabel,
    ageRangeLabel: draft.ageRangeLabel || fallbackProfile.ageRangeLabel,
    missionHook: draft.missionHook || fallbackProfile.missionDefaultHook,
    sceneImageUrl: draft.sceneImageUrl || '',
    sceneImageCaption: draft.sceneImageCaption || draft.topic || draft.title,
    cardRadius: draft.cardRadius ?? fallbackProfile.cardRadius,
    promptFontSize: draft.promptFontSize ?? fallbackProfile.promptFontSize,
    optionFontSize: draft.optionFontSize ?? fallbackProfile.optionFontSize,
    praiseMessages:
      draft.praiseMessages && draft.praiseMessages.length > 0
        ? draft.praiseMessages
        : fallbackProfile.praiseMessages,
    retryMessages:
      draft.retryMessages && draft.retryMessages.length > 0
        ? draft.retryMessages
        : fallbackProfile.retryMessages,
    completionHeadline:
      draft.completionHeadline || fallbackProfile.completionHeadline,
    headerIconId: draft.headerIconId,
    uppercaseMode: draft.uppercaseMode,
    initialMode: resolvedInitialMode,
    allowedModes,
    shuffleQuestions: draft.shuffleQuestions,
    preserveExactOrder: draft.sourceOrigin === 'quiz' && !draft.shuffleQuestions,
    enableParticles: draft.enableParticles,
    palette,
    fontOption,
    iconPaths: iconPathsMap,
    questions: activeQuestions,
    matchingPairs: activePairs,
    wordPuzzles: finalWordPuzzles,
  })
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');

  return `<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(draft.title || 'Attività Interattiva')} — Attività Interattiva Canvas</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,600;12..96,700&family=Fredoka:wght@500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Pixelify+Sans:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: ${fontOption.bodyFamily};
      background: linear-gradient(180deg, #f1f5f9 0%, #e2e8f0 100%);
      color: #0f172a;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 18px;
    }
    .shell {
      width: 100%;
      max-width: 980px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 16px;
      padding: 16px;
      box-shadow: 0 12px 32px rgba(15, 23, 42, 0.08);
    }
    .topbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding-bottom: 12px;
      border-bottom: 1px solid #e2e8f0;
      margin-bottom: 14px;
    }
    h1 { font-size: 18px; margin: 0; color: #0f172a; font-weight: 700; }
    .meta { font-size: 12px; color: #64748b; margin-top: 2px; }
    .modes { display: flex; flex-wrap: wrap; gap: 6px; }
    button {
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #1e293b;
      padding: 7px 13px;
      border-radius: 8px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.15s ease, border-color 0.15s ease, transform 0.1s ease;
    }
    button:hover { background: #f8fafc; border-color: #94a3b8; }
    button:active { transform: translateY(1px); }
    button.active {
      background: #1d4ed8;
      border-color: #1e40af;
      color: #ffffff;
      box-shadow: 0 2px 6px rgba(29, 78, 216, 0.25);
    }
    .stage-wrap {
      width: 100%;
      aspect-ratio: 900 / 540;
      background: ${palette.bg};
      border: 1px solid #cbd5e1;
      border-radius: 12px;
      overflow: hidden;
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.4), 0 4px 16px rgba(15, 23, 42, 0.07);
    }
    canvas {
      width: 100%;
      height: 100%;
      display: block;
      touch-action: manipulation;
      cursor: default;
    }
    .footer-note {
      margin-top: 10px;
      font-size: 12px;
      color: #64748b;
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
    }
  </style>
</head>
<body>
  <div class="shell">
    <div class="topbar">
      <div>
        <h1>${escapeHtml(draft.title)}</h1>
        <div class="meta">${escapeHtml(
          draft.subtitle && draft.subtitle.trim() !== draft.title.trim()
            ? `${draft.subtitle} · ${modeMetaLabel}`
            : `${draft.grade ? `${draft.grade} · ` : ''}${modeMetaLabel}`
        )}</div>
      </div>
      <div class="modes">
        ${allowedModes.includes('quiz_arcade') ? '<button id="btn-quiz" type="button">Sfida Quiz</button>' : ''}
        ${allowedModes.includes('matching_pairs') ? '<button id="btn-match" type="button">Abbina Coppie</button>' : ''}
        ${allowedModes.includes('wheel_challenge') ? '<button id="btn-wheel" type="button">Ruota LIM</button>' : ''}
        ${allowedModes.includes('word_guess') ? '<button id="btn-word" type="button">Parola Misteriosa</button>' : ''}
        <button id="btn-bes" type="button" aria-pressed="${draft.uppercaseMode ? 'true' : 'false'}" title="Attiva o disattiva Stampato Maiuscolo e Audio (BES/DSA)">${draft.uppercaseMode ? '✓ BES/DSA (Audio)' : 'BES/DSA'}</button>
        <button id="btn-reset" type="button">Ricomincia</button>
      </div>
    </div>
    <div class="stage-wrap">
      <canvas id="stage" width="900" height="540"></canvas>
    </div>
    <div class="footer-note">
      <span id="status-text">Tocca o clicca direttamente sul Canvas per rispondere.</span>
      <span>Veri App · Attività HTML5 Canvas</span>
    </div>
  </div>
  <script id="quiz-data" type="application/json">${safeQuizJson}</script>
  <script>
  (function() {
    var payload = JSON.parse(document.getElementById('quiz-data').textContent);
    var P = payload.palette;
    var F = payload.fontOption || {
      id: 'standard',
      displayFamily: 'system-ui, sans-serif',
      bodyFamily: 'system-ui, sans-serif',
      monoFamily: 'monospace',
      is3D: false
    };
    var canvas = document.getElementById('stage');
    var ctx = canvas.getContext('2d');
    var W = 900, H = 540;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var mode = payload.initialMode || 'quiz_arcade';
    var upper = Boolean(payload.uppercaseMode);
    var baseQuestions = payload.questions || [];
    var questions = baseQuestions.slice();
    var allPairs = payload.matchingPairs || [];
    var score = 0;
    var streak = 0;
    var maxStreak = 0;
    var correctCount = 0;
    var qIndex = 0;
    var answered = false;
    var selectedOpt = -1;
    var openRevealed = false;
    var finished = false;
    var zoomImageOpen = false;
    var hitBoxes = [];
    var hoverIdx = -1;
    var particles = [];

    var cardR = Number(payload.cardRadius || 14);
    var promptSize = Number(payload.promptFontSize || 18);
    var optSize = Number(payload.optionFontSize || 14);
    var praiseList = Array.isArray(payload.praiseMessages) && payload.praiseMessages.length ? payload.praiseMessages : ['Esatto!'];
    var retryList = Array.isArray(payload.retryMessages) && payload.retryMessages.length ? payload.retryMessages : ['Riproviamo insieme:'];

    var sceneImg = null;
    var sceneImgReady = false;
    if (payload.sceneImageUrl) {
      sceneImg = new Image();
      sceneImg.onload = function() {
        sceneImgReady = true;
        render();
      };
      sceneImg.src = payload.sceneImageUrl;
    }

    var matchRound = 0;
    var matchTotalPairs = 0;
    var matchAllDone = false;
    var matchPairs = [];
    var shuffledRights = [];
    var selectedLeft = -1;
    var matchedMap = {};
    var matchFeedback = '';

    var wheelAngle = 0;
    var wheelVel = 0;
    var wheelSpinning = false;
    var wheelPickedIdx = -1;
    var wheelUsed = {};

    var wordList = payload.wordPuzzles || [];
    var wordIdx = 0;
    var wordGuessed = {};
    var wordWrongCount = 0;
    var wordRoundDone = false;
    var wordAllDone = false;
    var MAX_WORD_TRIES = 5;
    var ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

    var lastSpoken = '';

    function cancelSpeech() {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      lastSpoken = '';
    }

    function speakText(raw) {
      var cleaned = String(raw || '').replace(/\\s+/g, ' ').trim();
      if (!cleaned || !('speechSynthesis' in window)) return;
      var synth = window.speechSynthesis;
      if (synth.speaking && lastSpoken === cleaned) {
        cancelSpeech();
        return;
      }
      synth.cancel();
      var utt = new SpeechSynthesisUtterance(cleaned);
      utt.lang = 'it-IT';
      utt.rate = 0.94;
      utt.pitch = 1;
      var voices = synth.getVoices ? synth.getVoices() : [];
      for (var vi = 0; vi < voices.length; vi++) {
        if (voices[vi].lang && voices[vi].lang.toLowerCase().indexOf('it') === 0) {
          utt.voice = voices[vi];
          break;
        }
      }
      utt.onend = function() { if (lastSpoken === cleaned) lastSpoken = ''; };
      utt.onerror = function() { if (lastSpoken === cleaned) lastSpoken = ''; };
      lastSpoken = cleaned;
      synth.speak(utt);
    }

    function fmt(t) {
      var s = String(t || '');
      return upper ? s.toLocaleUpperCase('it-IT') : s;
    }

    function getFont(weight, size, kind) {
      var fam = kind === 'display' ? F.displayFamily : kind === 'mono' ? F.monoFamily : F.bodyFamily;
      return weight + ' ' + size + 'px ' + fam;
    }

    function drawText(text, x, y, depth, extrudeCol) {
      if (F.is3D) {
        var dMax = depth || 2;
        var isDark = P.isDark || ctx.fillStyle === '#ffffff';
        var col = extrudeCol || (isDark ? 'rgba(2, 6, 23, 0.72)' : P.id === 'warm_paper' ? 'rgba(180, 83, 9, 0.25)' : 'rgba(29, 78, 216, 0.24)');
        var prev = ctx.fillStyle;
        ctx.fillStyle = col;
        for (var d = dMax; d >= 1; d--) {
          ctx.fillText(text, x + d, y + d);
        }
        ctx.fillStyle = prev;
      }
      ctx.fillText(text, x, y);
    }

    function traceRoundRect(x, y, w, h, r) {
      var rad = Math.max(0, Math.min(r || 0, Math.min(w, h) / 2));
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(x, y, w, h, rad);
      } else {
        ctx.moveTo(x + rad, y);
        ctx.lineTo(x + w - rad, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
        ctx.lineTo(x + w, y + h - rad);
        ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
        ctx.lineTo(x + rad, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
        ctx.lineTo(x, y + rad);
        ctx.quadraticCurveTo(x, y, x + rad, y);
        ctx.closePath();
      }
    }

    function roundRect(x, y, w, h, r, fill, stroke, lw, shadow) {
      ctx.save();
      if (shadow) {
        ctx.shadowColor = P.shadowColor || 'rgba(15, 23, 42, 0.12)';
        ctx.shadowBlur = shadow.blur || 12;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = shadow.offsetY || 4;
      }
      traceRoundRect(x, y, w, h, r);
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      ctx.restore();
      if (stroke) {
        traceRoundRect(x, y, w, h, r);
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lw || 1.5;
        ctx.stroke();
      }
    }

    function drawTactileCard(x, y, w, h, r, fill, stroke, lw, highlight) {
      roundRect(x, y, w, h, r, fill, stroke, lw || 1.5, { blur: 14, offsetY: 4 });
      if (highlight !== false) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x + r, y + 1);
        ctx.lineTo(x + w - r, y + 1);
        ctx.strokeStyle = P.innerHighlight || 'rgba(255,255,255,0.6)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawTactileButton(x, y, w, h, r, topCol, bottomCol, lipCol, hovered) {
      var dy = hovered ? -1 : 0;
      ctx.save();
      ctx.shadowColor = P.shadowColor || 'rgba(15, 23, 42, 0.2)';
      ctx.shadowBlur = hovered ? 14 : 9;
      ctx.shadowOffsetY = hovered ? 5 : 3;
      traceRoundRect(x, y + dy + 3, w, h, r);
      ctx.fillStyle = lipCol;
      ctx.fill();
      ctx.restore();

      var grad = ctx.createLinearGradient(x, y + dy, x, y + dy + h);
      grad.addColorStop(0, topCol);
      grad.addColorStop(1, bottomCol);
      roundRect(x, y + dy, w, h, r, grad, null);

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x + r, y + dy + 1.5);
      ctx.lineTo(x + w - r, y + dy + 1.5);
      ctx.strokeStyle = 'rgba(255,255,255,0.34)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    }

    function drawStarIcon(cx, cy, outerR, innerR, color) {
      ctx.save();
      ctx.beginPath();
      for (var i = 0; i < 10; i++) {
        var r = i % 2 === 0 ? outerR : innerR;
        var a = (Math.PI / 5) * i - Math.PI / 2;
        var px = cx + Math.cos(a) * r;
        var py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.restore();
    }

    function drawStatusGlyph(cx, cy, ok, color) {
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
    }

    function drawTrophyIllustration(cx, cy) {
      ctx.save();
      var halo = ctx.createRadialGradient(cx, cy - 6, 8, cx, cy - 6, 60);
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

      var cupGrad = ctx.createLinearGradient(cx - 22, cy - 28, cx + 22, cy + 8);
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
      roundRect(cx - 18, cy + 18, 36, 9, 4, '#b45309', '#92400e', 1);

      drawStarIcon(cx, cy - 12, 8, 3.8, '#fffbeb');
      drawStarIcon(cx - 38, cy - 26, 5.5, 2.2, '#fbbf24');
      drawStarIcon(cx + 38, cy - 22, 4.5, 1.8, '#fbbf24');
      ctx.restore();
    }

    function wrapLines(text, maxW, font) {
      ctx.font = font;
      var paragraphs = String(text || '').split(/\\r?\\n/);
      var lines = [];
      for (var p = 0; p < paragraphs.length; p++) {
        var words = paragraphs[p].trim().split(/\\s+/);
        var line = '';
        for (var i = 0; i < words.length; i++) {
          var word = words[i];
          if (!word) continue;
          if (ctx.measureText(word).width > maxW) {
            if (line) { lines.push(line); line = ''; }
            var chunk = '';
            for (var ci = 0; ci < word.length; ci++) {
              var nextChunk = chunk + word[ci];
              if (ctx.measureText(nextChunk).width > maxW && chunk) {
                lines.push(chunk);
                chunk = word[ci];
              } else {
                chunk = nextChunk;
              }
            }
            line = chunk;
            continue;
          }
          var test = line ? line + ' ' + word : word;
          if (ctx.measureText(test).width > maxW && line) {
            lines.push(line);
            line = word;
          } else {
            line = test;
          }
        }
        if (line) lines.push(line);
      }
      return lines;
    }

    function spawnBurst(cx, cy, ok) {
      if (!payload.enableParticles) return;
      var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) return;
      var colors = ok ? ['#059669', '#10b981', '#0284c7', '#f59e0b', '#fbbf24'] : ['#e11d48', '#fb7185', '#f97316'];
      var shapes = ok ? ['rect', 'circle', 'star'] : ['circle', 'rect'];
      var count = ok ? 28 : 16;
      for (var i = 0; i < count; i++) {
        var a = (Math.PI * 2 * i) / count + Math.random() * 0.25;
        var sp = 2.4 + Math.random() * 4.5;
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 1.6,
          life: 1,
          color: colors[i % colors.length],
          r: 3.2 + Math.random() * 3.5,
          angle: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 0.24,
          shape: shapes[i % shapes.length]
        });
      }
    }

    function setupMatchRound() {
      var pool = allPairs.length ? allPairs : baseQuestions.map(function(q, i) {
        var ans = q.type === 'open' || q.type === 'column_calculation'
          ? (q.correctAnswerText || q.explanation || '')
          : ((q.options && q.options[q.correctAnswerIndex]) || q.correctAnswerText || '');
        return { id: String(i), left: q.prompt || '', right: ans, leftIconId: q.iconId };
      });
      matchTotalPairs = pool.length;
      if (!pool.length) { matchPairs = []; shuffledRights = []; matchAllDone = true; return; }
      var perRound = 4;
      var start = matchRound * perRound;
      if (start >= pool.length) {
        matchPairs = [];
        shuffledRights = [];
        matchAllDone = true;
        return;
      }
      matchAllDone = false;
      var end = Math.min(start + perRound, pool.length);
      matchPairs = [];
      for (var i = start; i < end; i++) {
        var item = pool[i];
        matchPairs.push({ left: item.left, right: item.right, leftIconId: item.leftIconId, rightIconId: item.rightIconId, pairId: i - start });
      }
      shuffledRights = matchPairs.slice().sort(function() { return Math.random() - 0.5; });
      selectedLeft = -1;
      matchedMap = {};
      matchFeedback = fmt('Seleziona una voce a sinistra e poi l\\'abbinamento a destra.');
    }

    function drawVecIcon(iconId, x, y, size, color) {
      if (!iconId || !payload.iconPaths || !payload.iconPaths[iconId]) return;
      var paths = payload.iconPaths[iconId];
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(size / 24, size / 24);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (var i = 0; i < paths.length; i++) {
        ctx.stroke(new Path2D(paths[i]));
      }
      ctx.restore();
    }

    function drawSpeakerIcon(cx, cy, size, color) {
      var s = size / 16;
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
    }

    function drawAudioButton(x, y, w, h, speakStr, label) {
      var hov = hoverIdx === hitBoxes.length;
      var fill = hov ? P.primary : P.badgeBg;
      var border = hov ? P.primary : P.cardBorder;
      var fg = hov ? '#ffffff' : P.primary;
      roundRect(x, y, w, h, Math.min(9, h / 2), fill, border, 1.3);
      if (label) {
        drawSpeakerIcon(x + 14, y + h / 2, 13, fg);
        ctx.fillStyle = hov ? '#ffffff' : P.badgeText;
        ctx.font = getFont('bold', 10.5, 'body');
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        drawText(fmt(label), x + 26, y + h / 2, 0);
      } else {
        drawSpeakerIcon(x + w / 2, y + h / 2, 14, fg);
      }
      hitBoxes.push({ x: x, y: y, w: w, h: h, action: 'speak_text', speakText: speakStr });
    }

    function shuffleMcOptions(list) {
      var slotCounts = {};
      var lastCorrect = -1;
      return list.map(function(orig) {
        var q = {};
        for (var k in orig) {
          if (Object.prototype.hasOwnProperty.call(orig, k)) {
            q[k] = orig[k];
          }
        }
        var opts = Array.isArray(orig.options) ? orig.options.slice() : [];
        if (q.type !== 'multiple_choice' || opts.length < 2) {
          q.options = opts;
          return q;
        }
        var origCorrectIdx = typeof q.correctAnswerIndex === 'number' && q.correctAnswerIndex >= 0 && q.correctAnswerIndex < opts.length
          ? q.correctAnswerIndex
          : -1;
        if (origCorrectIdx === -1 && typeof q.correctAnswerText === 'string') {
          var targetTxt = q.correctAnswerText.trim().toLowerCase();
          for (var ti = 0; ti < opts.length; ti++) {
            if (String(opts[ti]).trim().toLowerCase() === targetTxt) {
              origCorrectIdx = ti;
              break;
            }
          }
        }
        if (origCorrectIdx === -1) origCorrectIdx = 0;

        var tagged = opts.map(function(txt, idx) {
          return { text: txt, isCorrect: idx === origCorrectIdx };
        });
        for (var i = tagged.length - 1; i > 0; i--) {
          var j = Math.floor(Math.random() * (i + 1));
          var tmp = tagged[i];
          tagged[i] = tagged[j];
          tagged[j] = tmp;
        }
        var curCorrect = 0;
        for (var ci = 0; ci < tagged.length; ci++) {
          if (tagged[ci].isCorrect) { curCorrect = ci; break; }
        }
        var pool = [];
        for (var s = 0; s < tagged.length; s++) {
          if (s !== lastCorrect) pool.push(s);
        }
        if (!pool.length) {
          for (var s2 = 0; s2 < tagged.length; s2++) pool.push(s2);
        }
        var minCnt = Infinity;
        for (var p = 0; p < pool.length; p++) {
          var cnt = slotCounts[pool[p]] || 0;
          if (cnt < minCnt) minCnt = cnt;
        }
        var leastUsed = [];
        for (var p2 = 0; p2 < pool.length; p2++) {
          if ((slotCounts[pool[p2]] || 0) === minCnt) leastUsed.push(pool[p2]);
        }
        if (curCorrect === lastCorrect || leastUsed.indexOf(curCorrect) === -1) {
          var targetSlot = leastUsed[Math.floor(Math.random() * leastUsed.length)];
          if (typeof targetSlot === 'number' && targetSlot !== curCorrect) {
            var sw = tagged[targetSlot];
            tagged[targetSlot] = tagged[curCorrect];
            tagged[curCorrect] = sw;
            curCorrect = targetSlot;
          }
        }
        lastCorrect = curCorrect;
        slotCounts[curCorrect] = (slotCounts[curCorrect] || 0) + 1;
        q.options = tagged.map(function(item) { return item.text; });
        q.correctAnswerIndex = curCorrect;
        q.correctAnswerText = q.options[curCorrect];
        return q;
      });
    }

    function resetAll() {
      cancelSpeech();
      var ordered = payload.shuffleQuestions
        ? baseQuestions.slice().sort(function() { return Math.random() - 0.5; })
        : baseQuestions.slice();
      questions = payload.preserveExactOrder
        ? ordered.map(function(q) { return Object.assign({}, q, { options: (q.options || []).slice() }); })
        : shuffleMcOptions(ordered);
      score = 0;
      streak = 0;
      maxStreak = 0;
      correctCount = 0;
      qIndex = 0;
      answered = false;
      selectedOpt = -1;
      openRevealed = false;
      finished = false;
      zoomImageOpen = false;
      particles = [];
      matchRound = 0;
      matchAllDone = false;
      setupMatchRound();
      wheelPickedIdx = -1;
      wheelUsed = {};
      wheelVel = 0;
      wheelSpinning = false;
      wordIdx = 0; wordGuessed = {}; wordWrongCount = 0; wordRoundDone = false; wordAllDone = false;
      updateButtons();
      render();
    }

    function drawFramedSceneImage(x, y, w, h, r) {
      if (!sceneImg || !sceneImgReady) return false;
      ctx.save();
      roundRect(x, y, w, h, r, '#ffffff', P.cardBorder, 1.4, { blur: 8, offsetY: 2 });
      traceRoundRect(x + 2, y + 2, w - 4, h - 4, Math.max(4, r - 2));
      ctx.clip();
      var iw = sceneImg.naturalWidth || 800;
      var ih = sceneImg.naturalHeight || 600;
      var scale = Math.max((w - 4) / iw, (h - 4) / ih);
      var dw = iw * scale;
      var dh = ih * scale;
      ctx.drawImage(sceneImg, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
      ctx.restore();
      return true;
    }

    function updateButtons() {
      var bQuiz = document.getElementById('btn-quiz');
      if (bQuiz) bQuiz.className = mode === 'quiz_arcade' ? 'active' : '';
      var bMatch = document.getElementById('btn-match');
      if (bMatch) bMatch.className = mode === 'matching_pairs' ? 'active' : '';
      var bWheel = document.getElementById('btn-wheel');
      if (bWheel) bWheel.className = mode === 'wheel_challenge' ? 'active' : '';
      var bWord = document.getElementById('btn-word');
      if (bWord) bWord.className = mode === 'word_guess' ? 'active' : '';
      var besBtn = document.getElementById('btn-bes');
      if (besBtn) {
        besBtn.className = upper ? 'active' : '';
        besBtn.setAttribute('aria-pressed', upper ? 'true' : 'false');
        besBtn.textContent = upper ? '✓ BES/DSA (Audio)' : 'BES/DSA';
      }
    }

    function drawBackdrop() {
      var bgGrad = ctx.createLinearGradient(0, 0, 0, H);
      bgGrad.addColorStop(0, P.bgTop || P.bg);
      bgGrad.addColorStop(1, P.bgBottom || P.bg);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      var glow = ctx.createRadialGradient(W * 0.82, H * 0.14, 15, W * 0.82, H * 0.14, 340);
      glow.addColorStop(0, P.glowColor || 'rgba(59, 130, 246, 0.1)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);

      if (P.id === 'warm_paper') {
        ctx.strokeStyle = P.grid;
        ctx.lineWidth = 0.8;
        for (var ry = 32; ry < H; ry += 28) {
          ctx.beginPath(); ctx.moveTo(0, ry); ctx.lineTo(W, ry); ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.16)';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(54, 0); ctx.lineTo(54, H); ctx.stroke();
      } else if (P.id === 'chalkboard') {
        ctx.strokeStyle = P.grid;
        ctx.lineWidth = 0.5;
        ctx.globalAlpha = 0.45;
        for (var cx = 48; cx < W; cx += 48) { ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, H); ctx.stroke(); }
        for (var cy = 48; cy < H; cy += 48) { ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(W, cy); ctx.stroke(); }
        ctx.globalAlpha = 1;
        var woodGrad = ctx.createLinearGradient(0, H - 8, 0, H);
        woodGrad.addColorStop(0, '#78350f');
        woodGrad.addColorStop(1, '#451a03');
        ctx.fillStyle = woodGrad;
        ctx.fillRect(0, H - 7, W, 7);
      } else {
        ctx.strokeStyle = P.grid;
        ctx.lineWidth = 0.55;
        for (var gx = 40; gx < W; gx += 40) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
        for (var gy = 40; gy < H; gy += 40) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }
        ctx.fillStyle = P.dotColor || P.grid;
        for (var dx = 40; dx < W; dx += 40) {
          for (var dy = 40; dy < H; dy += 40) {
            ctx.fillRect(dx - 0.8, dy - 0.8, 1.6, 1.6);
          }
        }
      }
      ctx.strokeStyle = P.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)';
      ctx.lineWidth = 1;
      ctx.strokeRect(0.5, 0.5, W - 1, H - 1);
    }

    function drawHeader(counterLabel) {
      drawTactileCard(20, 14, W - 40, 48, Math.min(14, cardR), P.hudBg, P.cardBorder, 1.2);
      var textX = 36;
      if (payload.headerIconId) {
        roundRect(30, 22, 32, 32, 8, P.badgeBg, P.cardBorder, 1);
        drawVecIcon(payload.headerIconId, 37, 29, 18, P.badgeText);
        textX = 72;
      }

      // Right structured chips: Score chip + Counter chip + optional Streak chip
      var scoreText = fmt(score + ' pt');
      ctx.font = getFont('bold', 13, 'mono');
      var scoreW = Math.max(76, ctx.measureText(scoreText).width + 36);
      var scoreX = W - 30 - scoreW;
      roundRect(scoreX, 23, scoreW, 30, 8, P.badgeBg, P.cardBorder, 1);
      drawStarIcon(scoreX + 15, 38, 6.5, 3, P.accent || '#f59e0b');
      ctx.fillStyle = P.badgeText;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'right';
      drawText(scoreText, scoreX + scoreW - 10, 38, 1);

      ctx.font = getFont('bold', 12, 'mono');
      var counterW = ctx.measureText(counterLabel).width + 22;
      var counterX = scoreX - 8 - counterW;
      roundRect(counterX, 23, counterW, 30, 8, P.isDark ? 'rgba(255,255,255,0.06)' : '#f1f5f9', P.cardBorder, 1);
      ctx.fillStyle = P.muted;
      ctx.textAlign = 'center';
      drawText(counterLabel, counterX + counterW / 2, 38, 1);

      var leftChipEdge = counterX;
      if (streak >= 2) {
        var streakTxt = fmt('Serie x' + streak);
        ctx.font = getFont('bold', 12, 'mono');
        var streakW = ctx.measureText(streakTxt).width + 26;
        var streakX = counterX - 8 - streakW;
        leftChipEdge = streakX;
        roundRect(streakX, 23, streakW, 30, 8, P.successBg, P.successBorder, 1);
        drawStarIcon(streakX + 12, 38, 5.5, 2.6, P.accent || '#f59e0b');
        ctx.fillStyle = P.successText;
        ctx.textAlign = 'right';
        drawText(streakTxt, streakX + streakW - 8, 38, 1);
      }

      ctx.fillStyle = P.text;
      ctx.font = getFont('bold', 13.5, 'display');
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      var rawBarTitle = fmt(payload.subtitle || payload.title || '');
      var maxBarW = Math.max(120, leftChipEdge - textX - 14);
      var barTitle = rawBarTitle;
      if (ctx.measureText(barTitle).width > maxBarW) {
        while (barTitle.length > 3 && ctx.measureText(barTitle + '…').width > maxBarW) {
          barTitle = barTitle.slice(0, -1);
        }
        barTitle = barTitle.trim() + '…';
      }
      drawText(barTitle, textX, 38, 2);
      ctx.textAlign = 'left';
    }

    function drawQuestionCard(q, yTop, showNextBtn, onNextLabel) {
      if (mode === 'quiz_arcade' && questions.length > 0) {
        roundRect(20, 69, W - 40, 7, 3.5, P.grid, null);
        var pct = (qIndex + (answered || openRevealed ? 1 : 0)) / questions.length;
        var fillW = Math.max(14, (W - 40) * pct);
        var pGrad = ctx.createLinearGradient(20, 69, 20 + fillW, 69);
        pGrad.addColorStop(0, P.primary);
        pGrad.addColorStop(1, P.accent || P.primaryHover);
        roundRect(20, 69, fillW, 7, 3.5, pGrad, null);
      }

      drawTactileCard(20, yTop, W - 40, 122, cardR, P.cardBg, P.cardBorder, 1.5);
      var hasThumb = Boolean(sceneImg && sceneImgReady);
      var thumbW = 162;
      var thumbH = 104;
      var thumbX = W - 32 - thumbW;
      var thumbY = yTop + 9;

      var qTextX = 42;
      var qMaxW = hasThumb ? W - 96 - thumbW - 14 : W - 96;
      if (q.iconId) {
        roundRect(36, cardTopIconY(yTop), 56, 56, Math.min(14, cardR), P.badgeBg, P.cardBorder, 1);
        drawVecIcon(q.iconId, 48, cardTopIconY(yTop) + 12, 32, P.badgeText);
        qTextX = 106;
        qMaxW = hasThumb ? W - 160 - thumbW - 14 : W - 160;
      }

      ctx.fillStyle = P.primary;
      ctx.beginPath();
      ctx.arc(qTextX + 4, yTop + 18, 3.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = P.muted;
      ctx.font = getFont('700', 11, 'body');
      ctx.textBaseline = 'top';
      var tLabel = q.type === 'multiple_choice' ? 'SCELTA MULTIPLA' : q.type === 'true_false' ? 'VERO / FALSO' : q.type === 'column_calculation' ? 'CALCOLO IN COLONNA' : 'RISPOSTA APERTA';
      drawText(fmt(tLabel + ' · ' + q.points + ' PT'), qTextX + 13, yTop + 12, 1);

      if (upper && q.prompt && q.prompt.trim()) {
        var audioBtnW = 96;
        var audioBtnX = hasThumb ? thumbX - audioBtnW - 10 : W - 34 - audioBtnW;
        drawAudioButton(audioBtnX, yTop + 7, audioBtnW, 22, q.prompt, 'Ascolta');
      }

      var qFont = getFont('bold', promptSize, 'display');
      var qLines = wrapLines(fmt(q.prompt), qMaxW, qFont);
      ctx.fillStyle = P.text;
      ctx.font = qFont;
      ctx.textBaseline = 'top';
      for (var i = 0; i < Math.min(3, qLines.length); i++) {
        drawText(qLines[i], qTextX, yTop + 32 + i * (promptSize + 6), 2);
      }

      if (hasThumb) {
        var hovImg = hoverIdx === hitBoxes.length;
        if (drawFramedSceneImage(thumbX, thumbY, thumbW, thumbH, 10)) {
          if (hovImg) {
            roundRect(thumbX, thumbY, thumbW, thumbH, 10, null, P.primary, 2);
          }
          roundRect(thumbX + thumbW - 76, thumbY + thumbH - 22, 70, 17, 6, 'rgba(15, 23, 42, 0.78)', null);
          ctx.fillStyle = '#ffffff';
          ctx.font = getFont('700', 9.5, 'body');
          ctx.textBaseline = 'middle';
          ctx.textAlign = 'center';
          drawText(fmt('Ingrandisci'), thumbX + thumbW - 41, thumbY + thumbH - 13.5, 0);
          ctx.textAlign = 'left';
          hitBoxes.push({ x: thumbX, y: thumbY, w: thumbW, h: thumbH, action: 'toggle_zoom' });
        }
      }

      var optY = yTop + 134;
      if (q.type === 'open' || q.type === 'column_calculation') {
        drawTactileCard(20, optY, W - 40, 134, cardR, P.cardBg, P.cardBorder, 1.5);
        ctx.fillStyle = openRevealed ? P.text : P.muted;
        var mFont = getFont('600', optSize + 1, 'body');
        ctx.font = mFont;
        var expectedOpen = q.correctAnswerText || q.explanation || 'Confronta la tua risposta con la guida in classe.';
        var modelTxt = openRevealed
          ? fmt((q.type === 'column_calculation' ? 'Risultato esatto: ' : 'Risposta attesa: ') + expectedOpen)
          : fmt(q.type === 'column_calculation'
              ? 'Calcolo in colonna — Incolonna uk, h, da, u sul quaderno o alla LIM, poi verifica il risultato.'
              : 'Domanda aperta — Rifletti e confrontati in classe, poi scopri la risposta guida.');
        var mLines = wrapLines(modelTxt, upper ? W - 150 : W - 92, mFont);
        for (var m = 0; m < Math.min(4, mLines.length); m++) {
          drawText(mLines[m], 42, optY + 24 + m * 24, 1);
        }
        if (upper) {
          drawAudioButton(W - 134, optY + 14, 98, 26, openRevealed ? ('Risposta attesa: ' + expectedOpen) : 'Domanda aperta: rifletti e confrontati in classe, poi scopri la risposta guida.', 'Ascolta');
        }
        if (!openRevealed) {
          var hovOpen = hoverIdx === hitBoxes.length;
          drawTactileButton(20, optY + 150, 248, 46, 10, P.primary, P.primaryHover, P.bevelColor, hovOpen);
          ctx.fillStyle = '#ffffff';
          ctx.font = getFont('bold', 14, 'display');
          ctx.textBaseline = 'middle';
          ctx.textAlign = 'center';
          drawText(fmt('Mostra risposta guida'), 20 + 124, optY + 172, 2, 'rgba(2, 6, 23, 0.55)');
          ctx.textAlign = 'left';
          hitBoxes.push({ x: 20, y: optY + 150, w: 248, h: 46, action: 'reveal_open' });
        } else {
          drawTactileCard(20, optY + 150, W - 245, 58, 12, P.badgeBg, P.cardBorder, 1.2);
          ctx.fillStyle = P.badgeText;
          var eFont = getFont('500', 13, 'body');
          var eText = q.explanation || '';
          var eLines = wrapLines(fmt(eText), upper && eText.trim() ? W - 320 : W - 280, eFont);
          ctx.font = eFont;
          for (var el = 0; el < Math.min(2, eLines.length); el++) {
            drawText(eLines[el], 36, optY + 162 + el * 18, 1);
          }
          if (upper && eText.trim()) {
            drawAudioButton(W - 262, optY + 165, 28, 28, eText);
          }
          if (showNextBtn) {
            var hovNextO = hoverIdx === hitBoxes.length;
            drawTactileButton(W - 208, optY + 155, 188, 46, 10, '#10b981', '#059669', '#047857', hovNextO);
            ctx.fillStyle = '#ffffff';
            ctx.font = getFont('bold', 14, 'display');
            ctx.textBaseline = 'middle';
            ctx.textAlign = 'center';
            drawText(fmt(onNextLabel || 'Avanti'), W - 208 + 94, optY + 177, 2, 'rgba(2, 6, 23, 0.55)');
            ctx.textAlign = 'left';
            hitBoxes.push({ x: W - 208, y: optY + 155, w: 188, h: 46, action: 'next_q' });
          }
        }
      } else {
        var bw = (W - 56) / 2;
        var bh = 84;
        for (var oi = 0; oi < q.options.length; oi++) {
          var col = oi % 2;
          var row = Math.floor(oi / 2);
          var bx = 20 + col * (bw + 16);
          var by = optY + row * (bh + 12);
          var cardBoxIdx = hitBoxes.length + (upper ? 1 : 0);
          var isHov = !answered && hoverIdx === cardBoxIdx;
          var fill = P.cardBg;
          var stroke = isHov ? P.primary : P.cardBorder;
          var txtCol = P.text;
          var badgeBg = P.badgeBg;
          var badgeTxt = P.badgeText;
          var lipCol = P.isDark ? '#0f172a' : '#cbd5e1';
          var dimAlpha = 1;

          if (answered) {
            if (oi === q.correctAnswerIndex) {
              fill = P.successBg; stroke = P.successBorder; txtCol = P.successText;
              badgeBg = P.successAccent; badgeTxt = '#ffffff'; lipCol = '#047857';
            } else if (oi === selectedOpt) {
              fill = P.errorBg; stroke = P.errorBorder; txtCol = P.errorText;
              badgeBg = P.errorAccent; badgeTxt = '#ffffff'; lipCol = '#be123c';
            } else {
              dimAlpha = 0.62;
            }
          } else if (isHov) {
            lipCol = P.primary;
          }

          ctx.save();
          ctx.globalAlpha = dimAlpha;
          var cardOffsetY = isHov ? -1.5 : 0;
          roundRect(bx, by + cardOffsetY + 2.5, bw, bh, cardR, lipCol, null);
          drawTactileCard(bx, by + cardOffsetY, bw, bh, cardR, fill, stroke, isHov || answered ? 2 : 1.5);

          var badge = q.type === 'true_false' ? (oi === 0 ? 'V' : 'F') : String.fromCharCode(65 + oi);
          roundRect(bx + 14, by + cardOffsetY + 23, 38, 38, 9, badgeBg, answered && (oi === q.correctAnswerIndex || oi === selectedOpt) ? null : P.cardBorder, 1);
          ctx.fillStyle = badgeTxt;
          ctx.font = getFont('bold', 14, 'display');
          ctx.textBaseline = 'middle';
          ctx.textAlign = 'center';
          drawText(badge, bx + 33, by + cardOffsetY + 42, 2, badgeTxt === '#ffffff' ? 'rgba(2, 6, 23, 0.55)' : undefined);
          ctx.textAlign = 'left';

          var showStatusBadge = answered && (oi === q.correctAnswerIndex || oi === selectedOpt);
          var optTrim = (showStatusBadge ? 106 : 80) + (upper ? 34 : 0);
          var optFont = getFont('600', optSize, 'body');
          var oLines = wrapLines(fmt(q.options[oi]), bw - optTrim, optFont);
          ctx.fillStyle = txtCol;
          ctx.font = optFont;
          ctx.textBaseline = 'top';
          var stY = oLines.length > 1 ? by + cardOffsetY + 21 : by + cardOffsetY + 33;
          for (var li = 0; li < Math.min(2, oLines.length); li++) {
            drawText(oLines[li], bx + 62, stY + li * 20, 1);
          }

          if (showStatusBadge) {
            var isOkOpt = oi === q.correctAnswerIndex;
            roundRect(bx + bw - 38, by + cardOffsetY + 29, 26, 26, 13, isOkOpt ? P.successAccent : P.errorAccent, null);
            drawStatusGlyph(bx + bw - 25, by + cardOffsetY + 42, isOkOpt, '#ffffff');
          }
          ctx.restore();

          if (upper) {
            var spkX = showStatusBadge ? bx + bw - 72 : bx + bw - 40;
            var spkTxt = q.type === 'true_false' ? q.options[oi] : ('Risposta ' + badge + ': ' + q.options[oi]);
            drawAudioButton(spkX, by + cardOffsetY + 29, 28, 26, spkTxt);
          }

          if (!answered) {
            hitBoxes.push({ x: bx, y: by, w: bw, h: bh, action: 'pick_opt', value: oi });
          }
        }
        if (answered) {
          var fy = optY + Math.ceil(q.options.length / 2) * (bh + 12) + 6;
          var isRight = selectedOpt === q.correctAnswerIndex;
          drawTactileCard(20, fy, W - 244, 62, 12, isRight ? P.successBg : P.errorBg, isRight ? P.successBorder : P.errorBorder, 1.4);
          roundRect(32, fy + 18, 26, 26, 13, isRight ? P.successAccent : P.errorAccent, null);
          drawStatusGlyph(45, fy + 31, isRight, '#ffffff');
          ctx.fillStyle = isRight ? P.successText : P.errorText;
          var feedbackSlotIdx = mode === 'wheel_challenge' ? Math.max(0, wheelPickedIdx) : qIndex;
          var prefixMsg = isRight ? praiseList[feedbackSlotIdx % praiseList.length] : retryList[feedbackSlotIdx % retryList.length];
          var fbMsg = prefixMsg + ' ' + (q.explanation || '');
          var expFont = getFont('600', 13, 'body');
          var fLines = wrapLines(fmt(fbMsg), upper ? W - 344 : W - 304, expFont);
          ctx.font = expFont;
          ctx.textBaseline = 'top';
          for (var fl = 0; fl < Math.min(2, fLines.length); fl++) {
            drawText(fLines[fl], 68, fy + 14 + fl * 18, 1);
          }
          if (upper) {
            drawAudioButton(W - 262, fy + 17, 28, 28, fbMsg);
          }
          if (showNextBtn) {
            var hovNext = hoverIdx === hitBoxes.length;
            drawTactileButton(W - 208, fy + 7, 188, 46, 10, P.primary, P.primaryHover, P.bevelColor, hovNext);
            ctx.fillStyle = '#ffffff';
            ctx.font = getFont('bold', 14, 'display');
            ctx.textBaseline = 'middle';
            ctx.textAlign = 'center';
            drawText(fmt(onNextLabel || 'Prossima →'), W - 208 + 94, fy + 29, 2, 'rgba(2, 6, 23, 0.55)');
            ctx.textAlign = 'left';
            hitBoxes.push({ x: W - 208, y: fy + 7, w: 188, h: 46, action: 'next_q' });
          }
        }
      }
    }

    function cardTopIconY(yTop) {
      return yTop + 31;
    }

    function render() {
      hitBoxes = [];
      ctx.clearRect(0, 0, W, H);
      drawBackdrop();

      if (mode === 'quiz_arcade') {
        drawHeader(fmt('Domanda ' + Math.min(qIndex + 1, questions.length) + '/' + questions.length));
        if (finished || !questions.length) {
          drawTactileCard(90, 92, W - 180, 380, cardR, P.cardBg, P.cardBorder, 1.5);
          if (questions.length > 0) {
            if (sceneImg && sceneImgReady) {
              drawFramedSceneImage(124, 126, 220, 165, 14);
              drawTrophyIllustration(585, 178);
            } else {
              drawTrophyIllustration(W / 2, 166);
            }
          }
          var textCenterX = questions.length > 0 && sceneImg && sceneImgReady ? 585 : W / 2;
          ctx.fillStyle = questions.length === 0 ? P.muted : P.successAccent;
          ctx.font = getFont('bold', 22, 'display');
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          drawText(fmt(questions.length === 0 ? 'Nessun quesito attivo' : (payload.completionHeadline || 'Ottimo lavoro! Attività completata')), textCenterX, 246, 2, 'rgba(6, 78, 59, 0.25)');

          if (questions.length > 0) {
            var ratio = correctCount / Math.max(1, questions.length);
            var starsEarned = ratio >= 0.8 ? 3 : ratio >= 0.45 ? 2 : 1;
            for (var st = 0; st < 3; st++) {
              drawStarIcon(textCenterX - 34 + st * 34, 280, 11, 5, st < starsEarned ? (P.accent || '#f59e0b') : '#cbd5e1');
            }
          }

          roundRect(W / 2 - 260, 304, 164, 62, 12, P.badgeBg, P.cardBorder, 1);
          roundRect(W / 2 - 82, 304, 164, 62, 12, P.badgeBg, P.cardBorder, 1);
          roundRect(W / 2 + 96, 304, 164, 62, 12, P.badgeBg, P.cardBorder, 1);
          ctx.fillStyle = P.muted;
          ctx.font = getFont('700', 10.5, 'body');
          drawText(fmt('PUNTEGGIO'), W / 2 - 178, 322, 1);
          drawText(fmt('COMPLETATI'), W / 2, 322, 1);
          drawText(fmt('SERIE MAX'), W / 2 + 178, 322, 1);
          ctx.fillStyle = P.text;
          ctx.font = getFont('bold', 20, 'mono');
          drawText(fmt(score + ' PT'), W / 2 - 178, 346, 2);
          drawText(fmt(questions.length + '/' + questions.length), W / 2, 346, 2);
          drawText(fmt('x' + maxStreak), W / 2 + 178, 346, 2);

          ctx.fillStyle = P.muted;
          ctx.font = getFont('500', 13, 'body');
          drawText(fmt(payload.title), W / 2, 384, 1);

          if (questions.length > 0) {
            var hovRestart = hoverIdx === hitBoxes.length;
            drawTactileButton(W / 2 - 115, 404, 230, 46, 11, P.primary, P.primaryHover, P.bevelColor, hovRestart);
            ctx.fillStyle = '#ffffff';
            ctx.font = getFont('bold', 15, 'display');
            drawText(fmt('Gioca ancora'), W / 2, 426, 2, 'rgba(2, 6, 23, 0.55)');
            hitBoxes.push({ x: W / 2 - 115, y: 404, w: 230, h: 46, action: 'restart' });
          }
          ctx.textAlign = 'left';
        } else {
          drawQuestionStage();
        }
      } else if (mode === 'matching_pairs') {
        var totalMatchedPairs = matchAllDone
          ? matchTotalPairs
          : Math.min(matchTotalPairs, matchRound * 4 + Object.keys(matchedMap).length);
        drawHeader(fmt('Abbinamenti ' + totalMatchedPairs + '/' + matchTotalPairs));
        if (matchAllDone || !matchTotalPairs) {
          drawTactileCard(90, 92, W - 180, 380, cardR, P.cardBg, P.cardBorder, 1.5);
          if (matchTotalPairs > 0) {
            drawTrophyIllustration(W / 2, 166);
          }
          ctx.fillStyle = matchTotalPairs === 0 ? P.muted : P.successAccent;
          ctx.font = getFont('bold', 22, 'display');
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          drawText(fmt(matchTotalPairs === 0 ? 'Nessuna coppia disponibile' : (payload.completionHeadline || 'Tutti gli abbinamenti completati!')), W / 2, 248, 2);
          if (matchTotalPairs > 0) {
            ctx.fillStyle = P.muted;
            ctx.font = getFont('600', 14, 'body');
            drawText(fmt('Coppie completate: ' + matchTotalPairs + '/' + matchTotalPairs + ' · Punteggio: ' + score + ' pt · Serie max: x' + maxStreak), W / 2, 286, 1);
            var hovMatchRes = hoverIdx === hitBoxes.length;
            drawTactileButton(W / 2 - 115, 360, 230, 46, 11, P.primary, P.primaryHover, P.bevelColor, hovMatchRes);
            ctx.fillStyle = '#ffffff';
            ctx.font = getFont('bold', 15, 'display');
            drawText(fmt('Gioca ancora'), W / 2, 383, 2, 'rgba(2, 6, 23, 0.55)');
            hitBoxes.push({ x: W / 2 - 115, y: 360, w: 230, h: 46, action: 'restart' });
          }
          ctx.textAlign = 'left';
        } else {
        drawTactileCard(20, 72, W - 40, 38, 10, P.badgeBg, P.cardBorder, 1);
        ctx.fillStyle = P.badgeText;
        ctx.font = getFont('600', 13, 'body');
        ctx.textBaseline = 'middle';
        drawText(matchFeedback, 36, 91, 1);
        if (upper) {
          drawAudioButton(W - 126, 79, 96, 24, matchFeedback, 'Ascolta');
        }

        var rowH = 86;
        var leftX = 24, rightX = W - 404, cardW = 380;
        Object.keys(matchedMap).forEach(function(k) {
          var li = Number(k);
          var ri = matchedMap[k];
          var y1 = 122 + li * (rowH + 10) + rowH / 2;
          var y2 = 122 + ri * (rowH + 10) + rowH / 2;
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(leftX + cardW, y1);
          ctx.bezierCurveTo(leftX + cardW + 48, y1, rightX - 48, y2, rightX, y2);
          ctx.strokeStyle = 'rgba(16, 185, 129, 0.25)';
          ctx.lineWidth = 8;
          ctx.stroke();
          ctx.strokeStyle = P.successAccent;
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.restore();
          var mx = (leftX + cardW + rightX) / 2;
          var my = (y1 + y2) / 2;
          roundRect(mx - 10, my - 10, 20, 20, 10, P.successAccent, '#ffffff', 1.5);
          drawStatusGlyph(mx, my, true, '#ffffff');
        });

        for (var i = 0; i < matchPairs.length; i++) {
          var y = 122 + i * (rowH + 10);
          var isMatchedL = i in matchedMap;
          var isSelL = selectedLeft === i;
          var cardBoxIdxL = hitBoxes.length + (upper ? 1 : 0);
          var isHovL = !isMatchedL && hoverIdx === cardBoxIdxL;
          var lFill = isMatchedL ? P.successBg : isSelL ? P.badgeBg : P.cardBg;
          var lStroke = isMatchedL ? P.successBorder : (isSelL || isHovL) ? P.primary : P.cardBorder;
          drawTactileCard(leftX, y, cardW, rowH, 12, lFill, lStroke, isSelL ? 2.5 : 1.5);

          ctx.beginPath();
          ctx.arc(leftX + cardW, y + rowH / 2, 5.5, 0, Math.PI * 2);
          ctx.fillStyle = isMatchedL ? P.successAccent : isSelL ? P.primary : P.cardBorder;
          ctx.fill();
          ctx.strokeStyle = P.cardBg;
          ctx.lineWidth = 1.5;
          ctx.stroke();

          var lTextX = leftX + 16;
          var lMaxW = cardW - (upper ? 70 : 36);
          if (matchPairs[i].leftIconId) {
            roundRect(leftX + 12, y + 23, 40, 40, 9, isMatchedL ? P.successAccent : P.badgeBg, null);
            drawVecIcon(matchPairs[i].leftIconId, leftX + 20, y + 31, 24, isMatchedL ? '#ffffff' : P.badgeText);
            lTextX = leftX + 62;
            lMaxW = cardW - (upper ? 116 : 82);
          }
          var pFont = getFont('600', 13, 'body');
          var pLines = wrapLines(fmt(matchPairs[i].left), lMaxW, pFont);
          ctx.fillStyle = isMatchedL ? P.successText : P.text;
          ctx.font = pFont;
          ctx.textBaseline = 'top';
          for (var pl = 0; pl < Math.min(3, pLines.length); pl++) {
            drawText(pLines[pl], lTextX, y + 14 + pl * 19, 1);
          }
          if (upper) {
            drawAudioButton(leftX + cardW - 38, y + 30, 28, 26, matchPairs[i].left);
          }
          if (!isMatchedL) {
            hitBoxes.push({ x: leftX, y: y, w: cardW, h: rowH, action: 'match_left', value: i });
          }

          var rObj = shuffledRights[i];
          var isMatchedR = Object.values(matchedMap).indexOf(i) !== -1;
          var cardBoxIdxR = hitBoxes.length + (upper ? 1 : 0);
          var isHovR = !isMatchedR && hoverIdx === cardBoxIdxR;
          drawTactileCard(rightX, y, cardW, rowH, 12, isMatchedR ? P.successBg : P.cardBg, isMatchedR ? P.successBorder : isHovR ? P.primary : P.cardBorder, 1.5);

          ctx.beginPath();
          ctx.arc(rightX, y + rowH / 2, 5.5, 0, Math.PI * 2);
          ctx.fillStyle = isMatchedR ? P.successAccent : isHovR ? P.primary : P.cardBorder;
          ctx.fill();
          ctx.strokeStyle = P.cardBg;
          ctx.lineWidth = 1.5;
          ctx.stroke();

          var rTextX = rightX + 18;
          var rMaxW = cardW - (upper ? 72 : 38);
          if (rObj.rightIconId) {
            roundRect(rightX + 14, y + 23, 40, 40, 9, isMatchedR ? P.successAccent : P.badgeBg, null);
            drawVecIcon(rObj.rightIconId, rightX + 22, y + 31, 24, isMatchedR ? '#ffffff' : P.badgeText);
            rTextX = rightX + 64;
            rMaxW = cardW - (upper ? 118 : 84);
          }
          var rFont = getFont('600', 13, 'body');
          var rLines = wrapLines(fmt(rObj.right), rMaxW, rFont);
          ctx.fillStyle = isMatchedR ? P.successText : P.text;
          ctx.font = rFont;
          for (var rl = 0; rl < Math.min(3, rLines.length); rl++) {
            drawText(rLines[rl], rTextX, y + 14 + rl * 19, 1);
          }
          if (upper) {
            drawAudioButton(rightX + cardW - 38, y + 30, 28, 26, rObj.right);
          }
          if (!isMatchedR) {
            hitBoxes.push({ x: rightX, y: y, w: cardW, h: rowH, action: 'match_right', value: i });
          }
        }
        if (Object.keys(matchedMap).length === matchPairs.length && matchPairs.length > 0) {
          var hasMoreMatchRounds = (matchRound + 1) * 4 < matchTotalPairs;
          var hovRound = hoverIdx === hitBoxes.length;
          drawTactileButton(W / 2 - 130, H - 48, 260, 38, 10, '#10b981', '#059669', '#047857', hovRound);
          ctx.fillStyle = '#ffffff';
          ctx.font = getFont('bold', 14, 'display');
          ctx.textBaseline = 'middle';
          ctx.textAlign = 'center';
          drawText(fmt(hasMoreMatchRounds ? 'Prossimo gruppo di coppie →' : 'Vedi risultato'), W / 2, H - 30, 2, 'rgba(2, 6, 23, 0.55)');
          ctx.textAlign = 'left';
          hitBoxes.push({ x: W / 2 - 130, y: H - 48, w: 260, h: 38, action: 'next_match_round' });
        }
        }
      } else if (mode === 'wheel_challenge') {
        drawHeader(fmt('Estratte ' + Object.keys(wheelUsed).length + '/' + questions.length));
        if (wheelPickedIdx === -1) {
          var cx = 278, cy = 304, rad = 186;
          var n = Math.max(1, questions.length);
          var sliceColors = ['#1d4ed8', '#059669', '#d97706', '#0284c7', '#4f46e5', '#0d9488'];
          var step = (Math.PI * 2) / n;

          ctx.save();
          ctx.shadowColor = P.shadowColor || 'rgba(15, 23, 42, 0.25)';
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

          for (var si = 0; si < n; si++) {
            var a0 = wheelAngle + si * step;
            var a1 = a0 + step;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.arc(cx, cy, rad, a0, a1);
            ctx.closePath();
            if (wheelUsed[si]) {
              ctx.fillStyle = '#cbd5e1';
            } else {
              var sGrad = ctx.createRadialGradient(cx, cy, 18, cx, cy, rad);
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
            ctx.font = getFont('bold', 14, 'display');
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';
            drawText('D' + (si + 1), rad - 18, 0, 2, wheelUsed[si] ? 'rgba(15, 23, 42, 0.18)' : 'rgba(2, 6, 23, 0.55)');
            ctx.restore();
          }

          var pegCount = Math.max(12, n * 2);
          for (var pg = 0; pg < pegCount; pg++) {
            var pa = wheelAngle + (Math.PI * 2 * pg) / pegCount;
            ctx.beginPath();
            ctx.arc(cx + Math.cos(pa) * (rad + 6), cy + Math.sin(pa) * (rad + 6), 3.2, 0, Math.PI * 2);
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
          ctx.fillStyle = P.primary;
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

          drawTactileCard(520, 116, 354, 348, cardR, P.cardBg, P.cardBorder, 1.5);
          var wheelImgShown = drawFramedSceneImage(548, 134, 298, 138, 10);
          var infoTopY = wheelImgShown ? 286 : 164;
          if (!wheelImgShown) {
            roundRect(548, 144, 42, 42, 11, P.badgeBg, P.cardBorder, 1);
            drawStarIcon(569, 165, 10, 4.5, P.primary);
          }

          ctx.fillStyle = P.text;
          ctx.font = getFont('bold', 17, 'display');
          ctx.textBaseline = 'top';
          drawText(fmt('Ruota delle Domande'), wheelImgShown ? 548 : 602, wheelImgShown ? infoTopY : 154, 2);
          ctx.fillStyle = P.muted;
          var wFont = getFont('500', 13, 'body');
          ctx.font = wFont;
          var wLines = wrapLines(fmt(payload.missionHook || 'Premi il pulsante per estrarre a sorte una domanda da risolvere alla LIM.'), 296, wFont);
          for (var wl = 0; wl < Math.min(2, wLines.length); wl++) {
            drawText(wLines[wl], 548, (wheelImgShown ? infoTopY + 24 : 202) + wl * 19, 1);
          }

          var remCount = Math.max(0, questions.length - Object.keys(wheelUsed).length);
          var remY = wheelImgShown ? 356 : 296;
          roundRect(548, remY, upper ? 190 : 296, 28, 8, P.badgeBg, P.cardBorder, 1);
          ctx.fillStyle = P.badgeText;
          ctx.font = getFont('bold', upper ? 11 : 12, 'mono');
          ctx.textBaseline = 'middle';
          drawText(fmt('Disponibili: ' + remCount + '/' + questions.length), 560, remY + 14, 1);
          if (upper) {
            var wheelIntroStr = 'Ruota delle Domande. ' + (payload.missionHook || 'Premi il pulsante per estrarre a sorte una domanda da risolvere alla LIM.');
            drawAudioButton(746, remY, 98, 28, wheelIntroStr, 'Ascolta');
          }

          var spinY = wheelImgShown ? 396 : 340;
          var hovSpin = !wheelSpinning && hoverIdx === hitBoxes.length;
          if (wheelSpinning) {
            roundRect(548, spinY, 296, 48, 11, '#64748b', null);
          } else {
            drawTactileButton(548, spinY, 296, 48, 11, P.primary, P.primaryHover, P.bevelColor, hovSpin);
          }
          ctx.fillStyle = '#ffffff';
          ctx.font = getFont('bold', 15, 'display');
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          var spinLabel = wheelSpinning
            ? 'Estrazione in corso...'
            : remCount === 0
              ? 'Nuovo giro ruota'
              : 'Gira la Ruota';
          drawText(fmt(spinLabel), 548 + 148, spinY + 23, 2, 'rgba(2, 6, 23, 0.55)');
          ctx.textAlign = 'left';
          if (!wheelSpinning) {
            hitBoxes.push({ x: 548, y: spinY, w: 296, h: 48, action: 'spin_wheel' });
          }
        } else {
          drawQuestionCard(questions[wheelPickedIdx], 84, true, 'Torna alla Ruota');
        }
      } else if (mode === 'word_guess') {
        drawHeader(fmt('Parola ' + Math.min(wordIdx + 1, wordList.length) + '/' + wordList.length));
        if (wordAllDone || !wordList.length) {
          drawTactileCard(90, 92, W - 180, 380, cardR, P.cardBg, P.cardBorder, 1.5);
          drawTrophyIllustration(W / 2, 166);
          ctx.fillStyle = P.successAccent;
          ctx.font = getFont('bold', 22, 'display');
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          drawText(fmt(payload.completionHeadline || 'Parole scoperte!'), W / 2, 248, 2);
          ctx.fillStyle = P.muted;
          ctx.font = getFont('600', 14, 'body');
          drawText(fmt('Punteggio: ' + score + ' pt · Serie max: x' + maxStreak), W / 2, 286, 1);
          var hovWordRes = hoverIdx === hitBoxes.length;
          drawTactileButton(W / 2 - 115, 360, 230, 46, 11, P.primary, P.primaryHover, P.bevelColor, hovWordRes);
          ctx.fillStyle = '#ffffff';
          ctx.font = getFont('bold', 15, 'display');
          drawText(fmt('Gioca ancora'), W / 2, 383, 2, 'rgba(2, 6, 23, 0.55)');
          ctx.textAlign = 'left';
          hitBoxes.push({ x: W / 2 - 115, y: 360, w: 230, h: 46, action: 'restart' });
        } else {
          var wp = wordList[wordIdx];
          var targetW = wp.word;
          drawTactileCard(20, 76, W - 40, 108, cardR, P.cardBg, P.cardBorder, 1.5);
          if (wp.iconId) {
            roundRect(36, 102, 52, 52, 12, P.badgeBg, P.cardBorder, 1);
            drawVecIcon(wp.iconId, 47, 113, 30, P.badgeText);
          }
          ctx.fillStyle = P.muted;
          ctx.font = getFont('700', 11, 'body');
          ctx.textBaseline = 'top';
          var wHx = wp.iconId ? 104 : 38;
          drawText(fmt('PAROLA MISTERIOSA · INDIZIO'), wHx, 90, 1);
          var wHFont = getFont('bold', 16, 'display');
          var wHLines = wrapLines(fmt(wp.hint), upper ? W - 348 - wHx : W - 260 - wHx, wHFont);
          ctx.fillStyle = P.text;
          ctx.font = wHFont;
          for (var wh = 0; wh < Math.min(2, wHLines.length); wh++) {
            drawText(wHLines[wh], wHx, 112 + wh * 22, 1);
          }
          var triesLeft = Math.max(0, MAX_WORD_TRIES - wordWrongCount);
          for (var es = 0; es < MAX_WORD_TRIES; es++) {
            drawStarIcon(W - 210 + es * 26, 104, 9, 4, es < triesLeft ? (P.accent || '#f59e0b') : '#cbd5e1');
          }
          if (upper) {
            var speakWordStr = wordRoundDone ? ('Parola: ' + targetW + '. Indizio: ' + wp.hint) : ('Indizio: ' + wp.hint);
            drawAudioButton(wordRoundDone ? W - 144 : W - 326, 128, 100, 38, speakWordStr, 'Ascolta');
          }
          if (!wordRoundDone) {
            var hovHint = hoverIdx === hitBoxes.length;
            drawTactileButton(W - 218, 128, 174, 38, 9, P.accent || '#f59e0b', '#d97706', '#b45309', hovHint);
            ctx.fillStyle = '#ffffff';
            ctx.font = getFont('bold', 12.5, 'display');
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            drawText(fmt('Aiuto lettera (-1★)'), W - 131, 146, 1);
            ctx.textAlign = 'left';
            hitBoxes.push({ x: W - 218, y: 128, w: 174, h: 38, action: 'word_hint' });
          }

          var tileSize = Math.min(54, Math.floor((W - 80 - (targetW.length - 1) * 8) / Math.max(1, targetW.length)));
          var rowStartX = (W - (targetW.length * tileSize + (targetW.length - 1) * 8)) / 2;
          for (var li = 0; li < targetW.length; li++) {
            var ch = targetW[li];
            var shown = wordRoundDone || Boolean(wordGuessed[ch]);
            var tx = rowStartX + li * (tileSize + 8);
            drawTactileCard(tx, 198, tileSize, 56, 10, shown ? (wordWrongCount >= MAX_WORD_TRIES && !wordGuessed[ch] ? P.errorBg : P.successBg) : P.cardBg, shown ? P.successBorder : P.primary, 1.8);
            ctx.fillStyle = shown ? P.text : P.muted;
            ctx.font = getFont('bold', 24, 'mono');
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            drawText(shown ? ch : '_', tx + tileSize / 2, 226, 1);
          }
          ctx.textAlign = 'left';

          if (wordRoundDone) {
            var wWon = wordWrongCount < MAX_WORD_TRIES;
            drawTactileCard(90, 290, W - 180, 110, cardR, wWon ? P.successBg : P.errorBg, wWon ? P.successBorder : P.errorBorder, 1.5);
            ctx.fillStyle = wWon ? P.successText : P.errorText;
            ctx.font = getFont('bold', 18, 'display');
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            drawText(fmt(wWon ? 'Bravo! Hai scoperto: ' + targetW : 'La parola era: ' + targetW), W / 2, 330, 1);
            var hovWNext = hoverIdx === hitBoxes.length;
            drawTactileButton(W / 2 - 110, 418, 220, 46, 10, P.primary, P.primaryHover, P.bevelColor, hovWNext);
            ctx.fillStyle = '#ffffff';
            ctx.font = getFont('bold', 14, 'display');
            drawText(fmt(wordIdx + 1 >= wordList.length ? 'Vedi risultato' : 'Prossima parola →'), W / 2, 440, 2);
            ctx.textAlign = 'left';
            hitBoxes.push({ x: W / 2 - 110, y: 418, w: 220, h: 46, action: 'word_next' });
          } else {
            var kw = 58, kh = 46, kg = 8;
            for (var ki = 0; ki < ALPHABET.length; ki++) {
              var kRow = ki < 9 ? 0 : ki < 18 ? 1 : 2;
              var kCol = ki < 9 ? ki : ki < 18 ? ki - 9 : ki - 18;
              var rowCount = kRow === 2 ? 8 : 9;
              var kRowX = (W - (rowCount * kw + (rowCount - 1) * kg)) / 2;
              var kx = kRowX + kCol * (kw + kg);
              var ky = 278 + kRow * (kh + 10);
              var letter = ALPHABET[ki];
              var used = letter in wordGuessed;
              var inWord = used && targetW.indexOf(letter) !== -1;
              var kHov = !used && hoverIdx === hitBoxes.length;
              drawTactileCard(kx, ky, kw, kh, 9, inWord ? P.successBg : used ? P.errorBg : P.cardBg, inWord ? P.successBorder : used ? P.errorBorder : kHov ? P.primary : P.cardBorder, kHov ? 2 : 1.4);
              ctx.fillStyle = inWord ? P.successText : used ? P.errorText : P.text;
              ctx.font = getFont('bold', 17, 'mono');
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              drawText(letter, kx + kw / 2, ky + kh / 2, 1);
              if (!used) hitBoxes.push({ x: kx, y: ky, w: kw, h: kh, action: 'word_letter', value: ki });
            }
            ctx.textAlign = 'left';
          }
        }
      }

      if (zoomImageOpen && sceneImg && sceneImgReady) {
        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.fillRect(0, 0, W, H);
        drawTactileCard(140, 44, W - 280, H - 88, 16, P.cardBg, P.cardBorder, 2);
        drawFramedSceneImage(164, 64, W - 328, H - 170, 12);
        ctx.fillStyle = P.text;
        ctx.font = getFont('600', 13, 'body');
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        drawText(fmt(payload.sceneImageCaption || payload.title), W / 2, H - 82, 1);
        drawTactileButton(W / 2 - 90, H - 68, 180, 34, 8, P.primary, P.primaryHover, P.bevelColor, false);
        ctx.fillStyle = '#ffffff';
        ctx.font = getFont('bold', 13, 'display');
        drawText(fmt('Chiudi immagine'), W / 2, H - 51, 1);
        ctx.textAlign = 'left';
        ctx.restore();
        hitBoxes = [{ x: 0, y: 0, w: W, h: H, action: 'close_zoom' }];
      }

      for (var pi = particles.length - 1; pi >= 0; pi--) {
        var p = particles[pi];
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
        p.x += p.vx; p.y += p.vy; p.vy += 0.14; p.angle = (p.angle || 0) + (p.spin || 0); p.life -= 0.024;
        if (p.life <= 0) particles.splice(pi, 1);
      }

      if (particles.length > 0 || wheelSpinning) {
        if (wheelSpinning) {
          wheelAngle += wheelVel;
          wheelVel *= 0.962;
          if (wheelVel < 0.008) {
            wheelSpinning = false;
            var nSlices = Math.max(1, questions.length);
            var sliceStep = (Math.PI * 2) / nSlices;
            var norm = ((-wheelAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
            var idx = Math.floor(norm / sliceStep) % nSlices;
            if (wheelUsed[idx] && Object.keys(wheelUsed).length < nSlices) {
              for (var off = 1; off < nSlices; off++) {
                var cand = (idx + off) % nSlices;
                if (!wheelUsed[cand]) { idx = cand; break; }
              }
            }
            wheelPickedIdx = idx;
            wheelUsed[idx] = true;
            answered = false;
            selectedOpt = -1;
            openRevealed = false;
          }
        }
        requestAnimationFrame(render);
      }
    }

    function drawQuestionStage() {
      drawQuestionCard(questions[qIndex], 84, true, qIndex + 1 >= questions.length ? 'Vedi risultato' : 'Prossima →');
    }

    canvas.addEventListener('mousemove', function(ev) {
      var rect = canvas.getBoundingClientRect();
      var x = (ev.clientX - rect.left) * (W / rect.width);
      var y = (ev.clientY - rect.top) * (H / rect.height);
      var nextHover = -1;
      for (var i = 0; i < hitBoxes.length; i++) {
        var b = hitBoxes[i];
        if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { nextHover = i; break; }
      }
      if (nextHover !== hoverIdx) {
        hoverIdx = nextHover;
        canvas.style.cursor = hoverIdx !== -1 ? 'pointer' : 'default';
        render();
      }
    });

    canvas.addEventListener('mouseleave', function() {
      if (hoverIdx !== -1) {
        hoverIdx = -1;
        canvas.style.cursor = 'default';
        render();
      }
    });

    canvas.addEventListener('click', function(ev) {
      var rect = canvas.getBoundingClientRect();
      var x = (ev.clientX - rect.left) * (W / rect.width);
      var y = (ev.clientY - rect.top) * (H / rect.height);
      for (var i = 0; i < hitBoxes.length; i++) {
        var b = hitBoxes[i];
        if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
          if (b.action === 'speak_text' && b.speakText) {
            speakText(b.speakText);
            return;
          } else if (b.action === 'toggle_zoom') {
            zoomImageOpen = true;
          } else if (b.action === 'close_zoom') {
            zoomImageOpen = false;
          } else if (b.action === 'pick_opt') {
            var activeQ = mode === 'wheel_challenge' ? questions[wheelPickedIdx] : questions[qIndex];
            selectedOpt = b.value;
            answered = true;
            var ok = selectedOpt === activeQ.correctAnswerIndex;
            if (ok) {
              score += Math.max(1, activeQ.points || 1);
              streak += 1;
              if (streak > maxStreak) maxStreak = streak;
              correctCount += 1;
            } else {
              streak = 0;
            }
            spawnBurst(x, y, ok);
          } else if (b.action === 'reveal_open') {
            openRevealed = true;
          } else if (b.action === 'next_q') {
            cancelSpeech();
            answered = false; selectedOpt = -1; openRevealed = false;
            if (mode === 'wheel_challenge') { wheelPickedIdx = -1; }
            else if (qIndex + 1 >= questions.length) {
              finished = true;
              spawnBurst(W / 2, 180, true);
            }
            else { qIndex++; }
          } else if (b.action === 'restart') {
            resetAll(); return;
          } else if (b.action === 'match_left') {
            selectedLeft = b.value;
            matchFeedback = fmt('Ora clicca l\\'abbinamento corrispondente a destra.');
          } else if (b.action === 'match_right') {
            if (selectedLeft === -1) {
              matchFeedback = fmt('Prima seleziona un elemento a sinistra!');
            } else if (matchPairs[selectedLeft].pairId === shuffledRights[b.value].pairId) {
              matchedMap[selectedLeft] = b.value;
              selectedLeft = -1;
              score += 1;
              streak += 1;
              if (streak > maxStreak) maxStreak = streak;
              spawnBurst(x, y, true);
              matchFeedback = fmt('Abbinamento esatto! Continua con la prossima coppia.');
            } else {
              streak = 0;
              spawnBurst(x, y, false);
              matchFeedback = fmt('Non corrisponde: rileggi con attenzione e riprova.');
            }
          } else if (b.action === 'next_match_round') {
            if ((matchRound + 1) * 4 >= matchTotalPairs) {
              matchAllDone = true;
              spawnBurst(W / 2, 180, true);
            } else {
              matchRound++;
              setupMatchRound();
            }
          } else if (b.action === 'spin_wheel') {
            if (questions.length > 0 && Object.keys(wheelUsed).length >= questions.length) {
              wheelUsed = {};
            }
            wheelSpinning = true;
            wheelVel = 0.35 + Math.random() * 0.25;
          } else if (b.action === 'word_letter') {
            var letter = ALPHABET[b.value];
            var curW = wordList[wordIdx].word;
            wordGuessed[letter] = true;
            if (curW.indexOf(letter) !== -1) {
              var allFound = curW.split('').every(function(c) { return Boolean(wordGuessed[c]); });
              if (allFound) {
                wordRoundDone = true;
                score += 2; streak += 1; if (streak > maxStreak) maxStreak = streak;
                spawnBurst(W / 2, 220, true);
              }
            } else {
              wordWrongCount += 1;
              streak = 0;
              spawnBurst(x, y, false);
              if (wordWrongCount >= MAX_WORD_TRIES) { wordRoundDone = true; }
            }
          } else if (b.action === 'word_hint') {
            var hw = wordList[wordIdx].word;
            for (var hi = 0; hi < hw.length; hi++) {
              if (!wordGuessed[hw[hi]]) {
                wordGuessed[hw[hi]] = true;
                wordWrongCount = Math.min(MAX_WORD_TRIES - 1, wordWrongCount + 1);
                var solvedH = hw.split('').every(function(c) { return Boolean(wordGuessed[c]); });
                if (solvedH) { wordRoundDone = true; score += 1; spawnBurst(W / 2, 220, true); }
                break;
              }
            }
          } else if (b.action === 'word_next') {
            cancelSpeech();
            wordGuessed = {}; wordWrongCount = 0; wordRoundDone = false;
            if (wordIdx + 1 >= wordList.length) { wordAllDone = true; spawnBurst(W / 2, 180, true); }
            else { wordIdx += 1; }
          }
          render();
          return;
        }
      }
    });

    var elQuiz = document.getElementById('btn-quiz');
    if (elQuiz) elQuiz.onclick = function() { mode = 'quiz_arcade'; resetAll(); };
    var elMatch = document.getElementById('btn-match');
    if (elMatch) elMatch.onclick = function() { mode = 'matching_pairs'; resetAll(); };
    var elWheel = document.getElementById('btn-wheel');
    if (elWheel) elWheel.onclick = function() { mode = 'wheel_challenge'; resetAll(); };
    var elWord = document.getElementById('btn-word');
    if (elWord) elWord.onclick = function() { mode = 'word_guess'; resetAll(); };
    var elBes = document.getElementById('btn-bes');
    if (elBes) {
      elBes.onclick = function() {
        upper = !upper;
        if (!upper) cancelSpeech();
        updateButtons();
        render();
      };
    }
    var elReset = document.getElementById('btn-reset');
    if (elReset) elReset.onclick = resetAll;

    resetAll();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function() { render(); });
    }
  })();
  </script>
</body>
</html>`;
}
