import type { QuizDocument, SavedPresetEntry, TeacherAccount } from '../types.ts';

export function applyQuizCase(text: string, uppercaseMode?: boolean): string {
  const safe = text ?? '';
  return uppercaseMode ? safe.toLocaleUpperCase('it-IT') : safe;
}

export function slugifyFilename(value: string, fallback = 'verifica'): string {
  const cleaned = (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below when Permissions Policy blocks Clipboard API inside iframe
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, ta.value.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function formatQuizAsTxt(quiz: QuizDocument, includeSolutions: boolean): string {
  const lines: string[] = [];
  const totalAutoPoints = quiz.questions.reduce(
    (acc, q) => acc + Math.max(0, Number(q.points) || 0),
    0
  );
  const c = (text: string) => applyQuizCase(text, quiz.uppercaseMode);
  const safeTitle = (quiz.title || 'Verifica Didattica').trim();
  const safeInstructions =
    (quiz.instructions || '').trim() ||
    'Leggi con attenzione ogni domanda. Tutte le domande (*) sono obbligatorie.';

  lines.push('====================================================================');
  lines.push(safeTitle.toLocaleUpperCase('it-IT'));
  lines.push('====================================================================');
  lines.push(
    c(
      `Grado: ${quiz.grade || 'Scuola'} | Difficoltà: ${quiz.difficulty || 'Medio'} | Quesiti: ${quiz.questions.length}`
    )
  );
  lines.push(c(`Punteggio massimo automatico: ${totalAutoPoints} pt`));
  lines.push('');

  if (!includeSolutions) {
    lines.push(
      c(
        'Nome e Cognome: ______________________________________   Data: ____/____/______'
      )
    );
    lines.push(
      c('Classe: ____________   Valutazione: __________________________________________')
    );
    lines.push('');
  } else {
    lines.push('VERSIONE DOCENTE CON SOLUZIONI, SPIEGAZIONI E RUBRICHE DI VALUTAZIONE');
    lines.push('');
  }

  lines.push(c(`Istruzioni: ${safeInstructions}`));
  lines.push('--------------------------------------------------------------------');
  lines.push('');

  quiz.questions.forEach((q, idx) => {
    const typeLabel =
      q.type === 'multiple_choice'
        ? 'Scelta multipla'
        : q.type === 'true_false'
          ? 'Vero/Falso'
          : 'Risposta aperta';
    const pts = Math.max(0, Number(q.points) || 0);
    const reqMark = q.required !== false ? ' (*)' : '';

    lines.push(c(`${idx + 1}. ${q.prompt}${reqMark} [${typeLabel} · ${pts} pt]`));
    if (q.imageUrl) {
      const imgNote = q.imageUrl.startsWith('data:image/')
        ? 'immagine locale allegata'
        : q.imageUrl;
      lines.push(
        c(
          `   [Immagine${q.imageCaption ? ` - ${q.imageCaption}` : ''}: ${imgNote}]`
        )
      );
    }
    if (q.videoUrl) {
      const vidNote = q.videoUrl.startsWith('data:video/')
        ? 'clip video locale allegata'
        : q.videoUrl;
      lines.push(
        c(
          `   [Video${q.videoCaption ? ` - ${q.videoCaption}` : ''}: ${vidNote}]`
        )
      );
    }

    if (q.type === 'open') {
      if (!includeSolutions) {
        lines.push('   ________________________________________________________________');
        lines.push('   ________________________________________________________________');
        lines.push('   ________________________________________________________________');
      }
    } else {
      const opts =
        q.type === 'true_false' && (!Array.isArray(q.options) || q.options.length === 0)
          ? ['Vero', 'Falso']
          : Array.isArray(q.options)
            ? q.options
            : [];
      let correctIdx =
        typeof q.correctAnswerIndex === 'number' &&
        q.correctAnswerIndex >= 0 &&
        q.correctAnswerIndex < opts.length
          ? q.correctAnswerIndex
          : -1;
      if (correctIdx === -1 && q.correctAnswerText) {
        const target = q.correctAnswerText.trim().toLocaleLowerCase('it-IT');
        correctIdx = opts.findIndex(
          (o) => (o || '').trim().toLocaleLowerCase('it-IT') === target
        );
      }

      opts.forEach((opt, optIdx) => {
        const isCorrect = includeSolutions && optIdx === correctIdx;
        const marker = isCorrect ? '[X]' : '[ ]';
        const letter = String.fromCharCode(65 + optIdx);
        const prefix = q.type === 'multiple_choice' ? `${letter}) ` : '';
        lines.push(
          `   ${marker} ${prefix}${c(opt)}${isCorrect ? '  <-- ESATTA' : ''}`
        );
      });
    }

    if (includeSolutions) {
      if (q.type === 'open' && q.correctAnswerText?.trim()) {
        lines.push(c(`   Risposta attesa: ${q.correctAnswerText.trim()}`));
      }
      if (q.explanation?.trim()) {
        lines.push(c(`   Spiegazione didattica: ${q.explanation.trim()}`));
      }
      if (q.suggestedRubric?.trim()) {
        lines.push(c(`   Rubrica di valutazione: ${q.suggestedRubric.trim()}`));
      }
    }
    lines.push('');
  });

  lines.push('--------------------------------------------------------------------');
  lines.push('Generato con Veri App (di Balduino Montoneri)');
  return lines.join('\n');
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType = 'text/plain;charset=utf-8'
): void {
  const needsBom =
    mimeType.startsWith('text/plain') &&
    filename.toLowerCase().endsWith('.txt') &&
    !content.startsWith('\uFEFF');
  const body = needsBom ? `\uFEFF${content}` : content;
  const blob = new Blob([body], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(encoded: string): string {
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((encoded.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function hasOversizedInlineMediaForShare(quiz: QuizDocument): boolean {
  const isHeavyInline = (url?: string) =>
    typeof url === 'string' && url.startsWith('data:') && url.length > 4096;
  if (isHeavyInline(quiz.coverImageUrl)) return true;
  return quiz.questions.some(
    (q) => isHeavyInline(q.imageUrl) || isHeavyInline(q.videoUrl)
  );
}

export function buildShareLink(quiz: QuizDocument): string {
  const keepShareUrl = (url?: string) => {
    const trimmed = (url || '').trim();
    if (!trimmed) return undefined;
    if (trimmed.startsWith('data:') && trimmed.length > 4096) return undefined;
    if (trimmed.startsWith('blob:')) return undefined;
    return trimmed;
  };
  const payload = {
    subject: quiz.subject,
    title: quiz.title,
    instructions: quiz.instructions,
    topic: quiz.topic,
    grade: quiz.grade,
    difficulty: quiz.difficulty,
    uppercaseMode: Boolean(quiz.uppercaseMode),
    coverImageUrl: keepShareUrl(quiz.coverImageUrl),
    questions: quiz.questions.map((q) => ({
      ...q,
      imageUrl: keepShareUrl(q.imageUrl),
      videoUrl: keepShareUrl(q.videoUrl),
    })),
  };
  const encoded = toBase64Url(JSON.stringify(payload));
  const baseUrl = `${window.location.origin}/`;
  return `${baseUrl}?share=${encoded}`;
}

export function buildDeterministicFormId(quiz: QuizDocument): string {
  const slug = slugifyFilename(quiz.id || quiz.title || 'verifica', 'verifica').slice(0, 16);
  const signature = `${quiz.id}|${quiz.title}|${quiz.uppercaseMode ? '1' : '0'}|${quiz.questions.length}|${quiz.questions
    .map(
      (q) =>
        `${q.type}:${q.prompt}:${q.correctAnswerText}:${q.correctAnswerIndex ?? ''}:${(q.options || []).join('~')}`
    )
    .join('|')}`;
  let hash = 2166136261;
  for (let i = 0; i < signature.length; i++) {
    hash ^= signature.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const code = (hash >>> 0).toString(36);
  return `gm_${slug}_${code}`;
}

export function buildShortHostedModuloLink(
  origin: string,
  formId: string
): string {
  const cleanOrigin = (
    origin || (typeof window !== 'undefined' ? window.location.origin : '')
  ).replace(/\/+$/, '');
  return `${cleanOrigin}/modulo/${encodeURIComponent(formId)}`;
}

export function buildFallbackLandingUrl(
  origin: string,
  formId: string
): string {
  const cleanOrigin = (
    origin || (typeof window !== 'undefined' ? window.location.origin : '')
  ).replace(/\/+$/, '');
  return `${cleanOrigin}/apri/${encodeURIComponent(formId)}`;
}

export function buildGoogleClassroomShareUrl(
  targetUrl: string,
  title: string
): string {
  const safeTitle = (title || 'Verifica didattica').trim();
  // Strip any large #m= hash or ?m= query so Google Classroom always gets a short, valid URL
  let cleanUrl = (targetUrl || '').split('#')[0];
  try {
    const parsed = new URL(cleanUrl);
    if (parsed.searchParams.has('m')) {
      parsed.searchParams.delete('m');
      cleanUrl = parsed.toString();
    }
  } catch {
    // keep cleanUrl as-is
  }
  return `https://classroom.google.com/share?url=${encodeURIComponent(cleanUrl)}&title=${encodeURIComponent(safeTitle)}`;
}

export function buildHostedModuloShareLink(
  origin: string,
  formId: string,
  quiz: QuizDocument,
  teacherEmail?: string
): string {
  const cleanOrigin = (
    origin || (typeof window !== 'undefined' ? window.location.origin : '')
  ).replace(/\/+$/, '');
  const keepUrl = (url?: string) => {
    const trimmed = (url || '').trim();
    if (!trimmed) return undefined;
    if (trimmed.startsWith('data:') && trimmed.length > 4096) return undefined;
    if (trimmed.startsWith('blob:')) return undefined;
    if (trimmed.includes('localhost:') || trimmed.includes('127.0.0.1:')) {
      const hostedIdx = trimmed.indexOf('/api/hosted-images/');
      return hostedIdx >= 0 ? trimmed.slice(hostedIdx) : undefined;
    }
    return trimmed;
  };

  try {
    const compactPayload = {
      subject: quiz.subject,
      title: quiz.title,
      instructions: quiz.instructions,
      topic: quiz.topic,
      grade: quiz.grade,
      difficulty: quiz.difficulty,
      uppercaseMode: Boolean(quiz.uppercaseMode),
      coverImageUrl: keepUrl(quiz.coverImageUrl),
      ...(teacherEmail ? { teacherEmail } : {}),
      questions: quiz.questions.map((q) => ({
        id: q.id,
        type: q.type,
        prompt: q.prompt,
        options: q.options,
        points: q.points,
        correctAnswerIndex: q.correctAnswerIndex,
        correctAnswerText: q.correctAnswerText,
        explanation: q.explanation,
        suggestedRubric: q.suggestedRubric,
        required: q.required,
        imageUrl: keepUrl(q.imageUrl),
        imageCaption: q.imageCaption,
        videoUrl: keepUrl(q.videoUrl),
        videoCaption: q.videoCaption,
      })),
    };
    const encoded = toBase64Url(JSON.stringify(compactPayload));
    return `${cleanOrigin}/modulo/${encodeURIComponent(formId)}#m=${encoded}`;
  } catch {
    return `${cleanOrigin}/modulo/${encodeURIComponent(formId)}`;
  }
}

export function parseSharedQuizWithMeta(
  param: string
): { quiz: QuizDocument; teacherEmail: string } | null {
  try {
    const raw = fromBase64Url(param);
    const data = JSON.parse(raw) as Partial<QuizDocument> & {
      teacherEmail?: string;
    };
    if (!data || !Array.isArray(data.questions) || data.questions.length === 0) {
      return null;
    }
    const now = new Date().toISOString();
    const stamp = Date.now();
    return {
      teacherEmail: typeof data.teacherEmail === 'string' ? data.teacherEmail : '',
      quiz: {
        id: `shared_${stamp}`,
        subject: data.subject,
        title: data.title || 'Verifica condivisa',
        instructions:
          data.instructions ||
          'Leggi con attenzione ogni domanda. Tutte le domande (*) sono obbligatorie.',
        topic: data.topic || 'Argomento condiviso',
        grade: data.grade || 'Scuola Primaria',
        difficulty: data.difficulty || 'Medio',
        uppercaseMode: Boolean(data.uppercaseMode),
        coverImageUrl: data.coverImageUrl,
        createdAt: now,
        updatedAt: now,
        source: 'gemini',
        questions: data.questions.map((q, idx) => {
          const rawType = (q as { type?: string } | undefined)?.type;
          const safeType =
            rawType === 'true_false' ||
            rawType === 'open' ||
            rawType === 'multiple_choice'
              ? rawType
              : rawType === 'column_calculation'
                ? 'open'
                : 'multiple_choice';
          return {
            ...q,
            id: `q_shared_${stamp}_${idx}`,
            type: safeType,
            prompt: q?.prompt || `Domanda ${idx + 1}`,
            options: Array.isArray(q?.options) ? q.options : [],
            points: Math.max(0, Number(q?.points) || 0),
            correctAnswerIndex:
              typeof q?.correctAnswerIndex === 'number' ? q.correctAnswerIndex : null,
            correctAnswerText: q?.correctAnswerText || '',
            explanation: q?.explanation || '',
            suggestedRubric: q?.suggestedRubric || '',
            required: q?.required !== false,
          };
        }),
      },
    };
  } catch {
    return null;
  }
}

export function parseSharedQuizParam(param: string): QuizDocument | null {
  return parseSharedQuizWithMeta(param)?.quiz ?? null;
}

export function getTeacherHistoryKey(email: string): string {
  const safe = email.trim().toLowerCase().replace(/[^a-z0-9@._-]/g, '_');
  return `vg_moduli_history_${safe || 'ospite'}`;
}

export function loadTeacherHistory(email: string): QuizDocument[] {
  try {
    const raw = localStorage.getItem(getTeacherHistoryKey(email));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function compactQuizForQuota(
  quiz: QuizDocument,
  dropLargeInlineMedia: boolean
): QuizDocument {
  const { sourceDocuments: _dropDocs, ...restQuiz } = quiz as QuizDocument & {
    sourceDocuments?: unknown;
  };
  const compactCover =
    dropLargeInlineMedia &&
    typeof restQuiz.coverImageUrl === 'string' &&
    restQuiz.coverImageUrl.startsWith('data:') &&
    restQuiz.coverImageUrl.length > 90_000
      ? undefined
      : restQuiz.coverImageUrl;
  const compactQuestions = restQuiz.questions.map((q) => {
    if (!dropLargeInlineMedia) return q;
    const nextImg =
      typeof q.imageUrl === 'string' &&
      q.imageUrl.startsWith('data:') &&
      q.imageUrl.length > 90_000
        ? undefined
        : q.imageUrl;
    const nextVid =
      typeof q.videoUrl === 'string' &&
      q.videoUrl.startsWith('data:') &&
      q.videoUrl.length > 90_000
        ? undefined
        : q.videoUrl;
    return nextImg === q.imageUrl && nextVid === q.videoUrl
      ? q
      : { ...q, imageUrl: nextImg, videoUrl: nextVid };
  });

  return {
    ...restQuiz,
    coverImageUrl: compactCover,
    questions: compactQuestions,
  };
}

function pruneStaleHostedFormBackups(): void {
  try {
    const formKeys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('vg_moduli_form_')) formKeys.push(k);
    }
    if (formKeys.length > 6) {
      for (const k of formKeys.slice(0, formKeys.length - 4)) {
        localStorage.removeItem(k);
      }
    }
  } catch {
    // ignore
  }
}

export function saveQuizToTeacherHistory(email: string, quiz: QuizDocument): QuizDocument[] {
  const list = loadTeacherHistory(email);
  const updatedQuiz: QuizDocument = {
    ...quiz,
    updatedAt: new Date().toISOString(),
  };
  const filtered = list.filter((item) => item.id !== quiz.id);
  const next = [updatedQuiz, ...filtered].slice(0, 60);
  saveTeacherHistoryList(email, next);
  return next;
}

export function removeQuizFromTeacherHistory(email: string, quizId: string): QuizDocument[] {
  const list = loadTeacherHistory(email).filter((item) => item.id !== quizId);
  saveTeacherHistoryList(email, list);
  return list;
}

const ACCOUNT_STORAGE_KEY = 'vg_moduli_teacher_account';

export function loadSavedTeacherAccount(): TeacherAccount {
  try {
    const raw = localStorage.getItem(ACCOUNT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as TeacherAccount;
      if (parsed && parsed.email) return parsed;
    }
  } catch {
    // fallback default
  }
  return {
    email: 'balduino.montoneri@icsmontale.edu.it',
    name: 'Balduino Montoneri',
    school: 'I.C.S. Montale',
    provider: 'google-institutional',
    signedInAt: new Date().toISOString(),
  };
}

export function saveTeacherAccount(account: TeacherAccount): void {
  try {
    localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(account));
  } catch {
    // ignore
  }
}

export function saveHostedFormBackup(formId: string, quiz: QuizDocument, teacherEmail: string): void {
  const key = `vg_moduli_form_${formId}`;
  const payload = { formId, quiz, teacherEmail, createdAt: new Date().toISOString() };
  try {
    localStorage.setItem(key, JSON.stringify(payload));
  } catch {
    pruneStaleHostedFormBackups();
    try {
      localStorage.setItem(
        key,
        JSON.stringify({
          ...payload,
          quiz: compactQuizForQuota(quiz, true),
        })
      );
    } catch {
      // ignore storage quota errors
    }
  }
}

export function loadHostedFormBackup(
  formId: string
): { formId: string; quiz: QuizDocument; teacherEmail: string; createdAt: string } | null {
  try {
    const raw = localStorage.getItem(`vg_moduli_form_${formId}`);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function getTeacherPresetsKey(email: string): string {
  const safe = email.trim().toLowerCase().replace(/[^a-z0-9@._-]/g, '_');
  return `vg_moduli_saved_presets_${safe || 'ospite'}`;
}

export function loadSavedPresets(email: string): Record<string, SavedPresetEntry> {
  try {
    const raw = localStorage.getItem(getTeacherPresetsKey(email));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveQuizToPresetStore(
  email: string,
  entry: SavedPresetEntry
): Record<string, SavedPresetEntry> {
  const existing = loadSavedPresets(email);
  const next: Record<string, SavedPresetEntry> = {
    ...existing,
    [entry.presetId]: entry,
  };
  saveAllPresetsMap(email, next);
  return next;
}

export function removeSavedPreset(
  email: string,
  presetId: string
): Record<string, SavedPresetEntry> {
  const existing = loadSavedPresets(email);
  const next = { ...existing };
  delete next[presetId];
  saveAllPresetsMap(email, next);
  return next;
}

export function saveAllPresetsMap(
  email: string,
  map: Record<string, SavedPresetEntry>
): boolean {
  const key = getTeacherPresetsKey(email);
  try {
    localStorage.setItem(key, JSON.stringify(map));
    return true;
  } catch {
    pruneStaleHostedFormBackups();
    const compactMap: Record<string, SavedPresetEntry> = {};
    for (const [k, entry] of Object.entries(map)) {
      compactMap[k] = {
        ...entry,
        quiz: compactQuizForQuota(entry.quiz, false),
      };
    }
    try {
      localStorage.setItem(key, JSON.stringify(compactMap));
      return true;
    } catch {
      const lighterMap: Record<string, SavedPresetEntry> = {};
      for (const [k, entry] of Object.entries(map)) {
        lighterMap[k] = {
          ...entry,
          quiz: compactQuizForQuota(entry.quiz, true),
        };
      }
      try {
        localStorage.setItem(key, JSON.stringify(lighterMap));
        return true;
      } catch {
        return false;
      }
    }
  }
}

export function saveTeacherHistoryList(
  email: string,
  list: QuizDocument[]
): void {
  const key = getTeacherHistoryKey(email);
  const trimmed = list.slice(0, 60);
  try {
    localStorage.setItem(key, JSON.stringify(trimmed));
  } catch {
    pruneStaleHostedFormBackups();
    const withoutDocs = trimmed.map((q) => compactQuizForQuota(q, false));
    try {
      localStorage.setItem(key, JSON.stringify(withoutDocs));
    } catch {
      const lighter = trimmed.map((q, idx) =>
        compactQuizForQuota(q, idx >= 5)
      );
      try {
        localStorage.setItem(key, JSON.stringify(lighter));
      } catch {
        const allLighter = trimmed
          .slice(0, 30)
          .map((q) => compactQuizForQuota(q, true));
        try {
          localStorage.setItem(key, JSON.stringify(allLighter));
        } catch {
          // ignore storage quota errors
        }
      }
    }
  }
}

export function getTeacherDeletedPresetsKey(email: string): string {
  const safe = email.trim().toLowerCase().replace(/[^a-z0-9@._-]/g, '_');
  return `vg_moduli_deleted_presets_${safe || 'ospite'}`;
}

export function loadDeletedPresetsArchive(
  email: string
): Record<string, SavedPresetEntry> {
  try {
    const raw = localStorage.getItem(getTeacherDeletedPresetsKey(email));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function archiveDeletedPreset(
  email: string,
  entry: SavedPresetEntry
): void {
  const existing = loadDeletedPresetsArchive(email);
  const next: Record<string, SavedPresetEntry> = {
    ...existing,
    [entry.presetId]: entry,
  };
  try {
    localStorage.setItem(getTeacherDeletedPresetsKey(email), JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function removeDeletedPresetFromArchives(presetId: string): void {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith('vg_moduli_deleted_presets_')) continue;
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as Record<string, SavedPresetEntry>;
      if (parsed && typeof parsed === 'object' && parsed[presetId]) {
        delete parsed[presetId];
        if (Object.keys(parsed).length === 0) {
          localStorage.removeItem(key);
        } else {
          localStorage.setItem(key, JSON.stringify(parsed));
        }
      }
    }
  } catch {
    // ignore
  }
}

export function permanentlyDeleteQuizFromLocalStorage(params: {
  presetId?: string;
  quizId?: string;
}): void {
  const { presetId, quizId } = params;
  if (!presetId && !quizId) return;

  const cleanQuizSuffix = quizId ? quizId.replace(/[^a-z0-9_-]/gi, '') : '';
  const candidatePresetIds = new Set<string>();
  if (presetId) candidatePresetIds.add(presetId);
  if (cleanQuizSuffix) {
    candidatePresetIds.add(`recovered_${cleanQuizSuffix}`);
    candidatePresetIds.add(`custom_${cleanQuizSuffix}`);
  }

  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;

      if (
        key.startsWith('vg_moduli_saved_presets_') ||
        key.startsWith('vg_moduli_deleted_presets_')
      ) {
        try {
          const raw = localStorage.getItem(key);
          if (!raw) continue;
          const parsed = JSON.parse(raw) as Record<string, SavedPresetEntry>;
          if (!parsed || typeof parsed !== 'object') continue;
          let changed = false;
          for (const [k, entry] of Object.entries(parsed)) {
            if (
              candidatePresetIds.has(k) ||
              (entry?.presetId && candidatePresetIds.has(entry.presetId)) ||
              (quizId && entry?.quiz?.id === quizId)
            ) {
              delete parsed[k];
              changed = true;
            }
          }
          if (changed) {
            if (Object.keys(parsed).length === 0) {
              keysToRemove.push(key);
            } else {
              localStorage.setItem(key, JSON.stringify(parsed));
            }
          }
        } catch {
          // ignore malformed key
        }
      } else if (key.startsWith('vg_moduli_history_')) {
        try {
          const raw = localStorage.getItem(key);
          if (!raw) continue;
          const parsed = JSON.parse(raw);
          if (!Array.isArray(parsed)) continue;
          const filtered = parsed.filter((item: Partial<QuizDocument>) => {
            if (!item) return false;
            if (quizId && item.id === quizId) return false;
            if (item.presetId && candidatePresetIds.has(item.presetId)) {
              return false;
            }
            if (item.id && candidatePresetIds.size > 0) {
              const itemClean = item.id.replace(/[^a-z0-9_-]/gi, '');
              if (
                candidatePresetIds.has(`recovered_${itemClean}`) ||
                candidatePresetIds.has(`custom_${itemClean}`)
              ) {
                return false;
              }
            }
            return true;
          });
          if (filtered.length !== parsed.length) {
            localStorage.setItem(key, JSON.stringify(filtered));
          }
        } catch {
          // ignore malformed key
        }
      } else if (key.startsWith('vg_moduli_form_')) {
        try {
          const raw = localStorage.getItem(key);
          if (!raw) continue;
          const parsed = JSON.parse(raw) as { quiz?: Partial<QuizDocument> };
          const formQuiz = parsed?.quiz;
          const formClean = formQuiz?.id
            ? formQuiz.id.replace(/[^a-z0-9_-]/gi, '')
            : '';
          if (
            (quizId && formQuiz?.id === quizId) ||
            (formQuiz?.presetId && candidatePresetIds.has(formQuiz.presetId)) ||
            (formClean &&
              (candidatePresetIds.has(`recovered_${formClean}`) ||
                candidatePresetIds.has(`custom_${formClean}`)))
          ) {
            keysToRemove.push(key);
          }
        } catch {
          // ignore malformed key
        }
      }
    }

    for (const key of keysToRemove) {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
}

export function clearDeletedPresetsArchives(): void {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('vg_moduli_deleted_presets_')) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore
  }
}

export function collectRecoverableLocalStorageQuizzes(): {
  presetEntries: SavedPresetEntry[];
  deletedPresetEntries: SavedPresetEntry[];
  historyQuizzes: QuizDocument[];
} {
  const presetEntries: SavedPresetEntry[] = [];
  const deletedPresetEntries: SavedPresetEntry[] = [];
  const historyQuizzes: QuizDocument[] = [];

  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;

      if (key.startsWith('vg_moduli_saved_presets_')) {
        try {
          const raw = localStorage.getItem(key);
          if (!raw) continue;
          const parsed = JSON.parse(raw) as Record<string, SavedPresetEntry>;
          if (parsed && typeof parsed === 'object') {
            for (const entry of Object.values(parsed)) {
              if (
                entry &&
                entry.presetId &&
                entry.preset &&
                entry.quiz &&
                Array.isArray(entry.quiz.questions)
              ) {
                presetEntries.push(entry);
              }
            }
          }
        } catch {
          // ignore malformed key
        }
      } else if (key.startsWith('vg_moduli_deleted_presets_')) {
        try {
          const raw = localStorage.getItem(key);
          if (!raw) continue;
          const parsed = JSON.parse(raw) as Record<string, SavedPresetEntry>;
          if (parsed && typeof parsed === 'object') {
            for (const entry of Object.values(parsed)) {
              if (
                entry &&
                entry.presetId &&
                entry.preset &&
                entry.quiz &&
                Array.isArray(entry.quiz.questions)
              ) {
                deletedPresetEntries.push(entry);
              }
            }
          }
        } catch {
          // ignore malformed key
        }
      } else if (key.startsWith('vg_moduli_history_')) {
        try {
          const raw = localStorage.getItem(key);
          if (!raw) continue;
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            for (const item of parsed) {
              if (item && item.id && Array.isArray(item.questions)) {
                historyQuizzes.push(item as QuizDocument);
              }
            }
          }
        } catch {
          // ignore malformed key
        }
      } else if (key.startsWith('vg_moduli_form_')) {
        try {
          const raw = localStorage.getItem(key);
          if (!raw) continue;
          const parsed = JSON.parse(raw) as { quiz?: QuizDocument };
          if (
            parsed?.quiz &&
            parsed.quiz.id &&
            Array.isArray(parsed.quiz.questions)
          ) {
            historyQuizzes.push(parsed.quiz);
          }
        } catch {
          // ignore malformed key
        }
      } else if (
        !key.startsWith('vg_moduli_topic_groups_') &&
        !key.startsWith('vg_moduli_auto_assign_') &&
        key !== 'vg_moduli_teacher_account'
      ) {
        // Fallback scan for any legacy or alternate localStorage keys containing quizzes
        try {
          const raw = localStorage.getItem(key);
          if (!raw || raw[0] !== '{' && raw[0] !== '[') continue;
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            for (const item of parsed) {
              if (item && item.id && Array.isArray(item.questions)) {
                historyQuizzes.push(item as QuizDocument);
              }
            }
          } else if (parsed && typeof parsed === 'object') {
            const obj = parsed as Record<string, unknown>;
            if (obj.id && Array.isArray(obj.questions)) {
              historyQuizzes.push(obj as unknown as QuizDocument);
            } else if (
              obj.quiz &&
              typeof obj.quiz === 'object' &&
              (obj.quiz as QuizDocument).id &&
              Array.isArray((obj.quiz as QuizDocument).questions)
            ) {
              historyQuizzes.push(obj.quiz as QuizDocument);
            } else {
              for (const val of Object.values(obj)) {
                const entry = val as SavedPresetEntry;
                if (
                  entry &&
                  typeof entry === 'object' &&
                  entry.presetId &&
                  entry.preset &&
                  entry.quiz &&
                  Array.isArray(entry.quiz.questions)
                ) {
                  presetEntries.push(entry);
                }
              }
            }
          }
        } catch {
          // ignore non-JSON or unrelated keys
        }
      }
    }
  } catch {
    // ignore storage errors
  }

  return { presetEntries, deletedPresetEntries, historyQuizzes };
}

export function getTeacherTopicGroupsKey(email: string): string {
  const safe = email.trim().toLowerCase().replace(/[^a-z0-9@._-]/g, '_');
  return `vg_moduli_topic_groups_${safe || 'ospite'}`;
}

export function createEmptyTopicGroupsStore(): import('../types.ts').CustomTopicGroupsStore {
  return {
    customGroupsByScope: {},
    renamedGroupsByScope: {},
    hiddenGroupsByScope: {},
    presetGroupOverrides: {},
    hiddenPresetIds: [],
    permanentlyDeletedPresetIds: [],
    customGrades: [],
    renamedGrades: {},
    hiddenGrades: [],
    gradeOrder: [],
    presetGradeOverrides: {},
    customSubjects: [],
    renamedSubjects: {},
    hiddenSubjects: [],
    subjectOrder: [],
    presetSubjectOverrides: {},
  };
}

export function loadCustomTopicGroups(
  email: string
): import('../types.ts').CustomTopicGroupsStore {
  try {
    const raw = localStorage.getItem(getTeacherTopicGroupsKey(email));
    if (!raw) return createEmptyTopicGroupsStore();
    const parsed = JSON.parse(raw) as Partial<import('../types.ts').CustomTopicGroupsStore>;
    return {
      customGroupsByScope:
        parsed.customGroupsByScope && typeof parsed.customGroupsByScope === 'object'
          ? parsed.customGroupsByScope
          : {},
      renamedGroupsByScope:
        parsed.renamedGroupsByScope && typeof parsed.renamedGroupsByScope === 'object'
          ? parsed.renamedGroupsByScope
          : {},
      hiddenGroupsByScope:
        parsed.hiddenGroupsByScope && typeof parsed.hiddenGroupsByScope === 'object'
          ? parsed.hiddenGroupsByScope
          : {},
      presetGroupOverrides:
        parsed.presetGroupOverrides && typeof parsed.presetGroupOverrides === 'object'
          ? parsed.presetGroupOverrides
          : {},
      hiddenPresetIds: Array.isArray(parsed.hiddenPresetIds)
        ? parsed.hiddenPresetIds.filter((id): id is string => typeof id === 'string')
        : [],
      permanentlyDeletedPresetIds: Array.isArray(parsed.permanentlyDeletedPresetIds)
        ? parsed.permanentlyDeletedPresetIds.filter(
            (id): id is string => typeof id === 'string'
          )
        : [],
      customGrades: Array.isArray(parsed.customGrades)
        ? parsed.customGrades.filter((g): g is string => typeof g === 'string')
        : [],
      renamedGrades:
        parsed.renamedGrades && typeof parsed.renamedGrades === 'object'
          ? parsed.renamedGrades
          : {},
      hiddenGrades: Array.isArray(parsed.hiddenGrades)
        ? parsed.hiddenGrades.filter((g): g is string => typeof g === 'string')
        : [],
      gradeOrder: Array.isArray(parsed.gradeOrder)
        ? parsed.gradeOrder.filter((g): g is string => typeof g === 'string')
        : [],
      presetGradeOverrides:
        parsed.presetGradeOverrides && typeof parsed.presetGradeOverrides === 'object'
          ? parsed.presetGradeOverrides
          : {},
      customSubjects: Array.isArray(parsed.customSubjects)
        ? parsed.customSubjects.filter((s): s is string => typeof s === 'string')
        : [],
      renamedSubjects:
        parsed.renamedSubjects && typeof parsed.renamedSubjects === 'object'
          ? parsed.renamedSubjects
          : {},
      hiddenSubjects: Array.isArray(parsed.hiddenSubjects)
        ? parsed.hiddenSubjects.filter((s): s is string => typeof s === 'string')
        : [],
      subjectOrder: Array.isArray(parsed.subjectOrder)
        ? parsed.subjectOrder.filter((s): s is string => typeof s === 'string')
        : [],
      presetSubjectOverrides:
        parsed.presetSubjectOverrides && typeof parsed.presetSubjectOverrides === 'object'
          ? parsed.presetSubjectOverrides
          : {},
    };
  } catch {
    return createEmptyTopicGroupsStore();
  }
}

export function saveCustomTopicGroups(
  email: string,
  store: import('../types.ts').CustomTopicGroupsStore
): void {
  try {
    localStorage.setItem(getTeacherTopicGroupsKey(email), JSON.stringify(store));
  } catch {
    // ignore storage quota errors
  }
}

export function wipeAllQuizLocalStorage(): void {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (
        key.startsWith('vg_moduli_saved_presets_') ||
        key.startsWith('vg_moduli_history_') ||
        key.startsWith('vg_moduli_deleted_presets_') ||
        key.startsWith('vg_moduli_form_') ||
        key.startsWith('vg_moduli_topic_groups_') ||
        key.startsWith('vg_moduli_auto_assign_') ||
        key.startsWith('vg_moduli_last_scope_')
      ) {
        keysToRemove.push(key);
        continue;
      }
      if (
        key !== 'vg_moduli_teacher_account' &&
        !key.startsWith('vg_moduli_fresh_start_')
      ) {
        try {
          const raw = localStorage.getItem(key);
          if (!raw || (raw[0] !== '{' && raw[0] !== '[')) continue;
          const parsed = JSON.parse(raw);
          if (
            Array.isArray(parsed) &&
            parsed.some((it) => it && typeof it === 'object' && 'questions' in it)
          ) {
            keysToRemove.push(key);
          } else if (
            parsed &&
            typeof parsed === 'object' &&
            ('questions' in parsed || 'quiz' in parsed)
          ) {
            keysToRemove.push(key);
          }
        } catch {
          // ignore non-JSON keys
        }
      }
    }
    for (const k of keysToRemove) {
      localStorage.removeItem(k);
    }
  } catch {
    // ignore storage errors
  }
}

export function getLastScopeStorageKey(email: string): string {
  const safe = email.trim().toLowerCase().replace(/[^a-z0-9@._-]/g, '_');
  return `vg_moduli_last_scope_${safe || 'ospite'}`;
}

export function loadLastSelectedScope(email: string): {
  grade?: string;
  subject?: string;
  topicGroup?: string | null;
} | null {
  try {
    const raw = localStorage.getItem(getLastScopeStorageKey(email));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function saveLastSelectedScope(
  email: string,
  scope: { grade: string; subject: string; topicGroup: string | null }
): void {
  try {
    localStorage.setItem(getLastScopeStorageKey(email), JSON.stringify(scope));
  } catch {
    // ignore
  }
}

const PUBLIC_ORIGIN_STORAGE_KEY = 'vg_moduli_public_origin';
export const PUBLIC_ORIGIN_CHANGED_EVENT = 'vg-public-origin-changed';

export function loadSavedPublicOrigin(): string {
  try {
    const raw = (localStorage.getItem(PUBLIC_ORIGIN_STORAGE_KEY) || '').trim();
    if (!raw.startsWith('https://')) return '';
    const parsed = new URL(raw);
    if (parsed.hostname.startsWith('ais-dev-')) return '';
    return parsed.origin;
  } catch {
    return '';
  }
}

export function savePublicOrigin(origin: string): string {
  const trimmed = origin.trim();
  if (!trimmed) {
    try {
      localStorage.removeItem(PUBLIC_ORIGIN_STORAGE_KEY);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(PUBLIC_ORIGIN_CHANGED_EVENT));
      }
    } catch {
      // ignore
    }
    return '';
  }
  try {
    const parsed = new URL(
      trimmed.startsWith('http://') || trimmed.startsWith('https://')
        ? trimmed
        : `https://${trimmed}`
    );
    if (parsed.protocol !== 'https:' || parsed.hostname.startsWith('ais-dev-')) {
      return '';
    }
    localStorage.setItem(PUBLIC_ORIGIN_STORAGE_KEY, parsed.origin);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(PUBLIC_ORIGIN_CHANGED_EVENT));
    }
    return parsed.origin;
  } catch {
    return '';
  }
}

export function isAisDevUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return (
      parsed.hostname.startsWith('ais-dev-') ||
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1'
    );
  } catch {
    return rawUrl.includes('ais-dev-');
  }
}

export function rewriteUrlOrigin(rawUrl: string, targetOrigin: string): string {
  const cleanTarget = targetOrigin.trim().replace(/\/+$/, '');
  if (!cleanTarget) return rawUrl.trim();
  try {
    const parsed = new URL(rawUrl.trim());
    const targetParsed = new URL(cleanTarget);
    return `${targetParsed.origin}${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return rawUrl.trim();
  }
}

export function extractSharedLinkInfo(rawUrl: string): {
  validUrl: boolean;
  isAisDev: boolean;
  formId: string;
  quiz: QuizDocument | null;
  teacherEmail: string;
  encodedParam: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {
      validUrl: false,
      isAisDev: false,
      formId: '',
      quiz: null,
      teacherEmail: '',
      encodedParam: '',
    };
  }

  let parsed: URL | null = null;
  try {
    parsed = new URL(trimmed);
  } catch {
    parsed = null;
  }

  let formId = '';
  let encodedParam = '';

  if (parsed) {
    const pathMatch = parsed.pathname.match(/\/(?:modulo|apri)\/([a-zA-Z0-9_-]{4,128})/);
    if (pathMatch?.[1]) {
      formId = pathMatch[1];
    }
    const hash = parsed.hash || '';
    if (hash.startsWith('#m=')) {
      encodedParam = hash.slice(3);
    } else if (hash.startsWith('#q=')) {
      encodedParam = hash.slice(3);
    } else {
      encodedParam =
        parsed.searchParams.get('m') || parsed.searchParams.get('q') || '';
    }
  } else {
    const mIdx = trimmed.indexOf('#m=');
    if (mIdx >= 0) {
      encodedParam = trimmed.slice(mIdx + 3);
    }
  }

  const decoded = encodedParam ? parseSharedQuizWithMeta(encodedParam) : null;
  return {
    validUrl: Boolean(parsed),
    isAisDev: parsed
      ? parsed.hostname.startsWith('ais-dev-') ||
        parsed.hostname === 'localhost' ||
        parsed.hostname === '127.0.0.1'
      : trimmed.includes('ais-dev-'),
    formId,
    quiz: decoded?.quiz ?? null,
    teacherEmail: decoded?.teacherEmail ?? '',
    encodedParam,
  };
}


