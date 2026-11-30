import 'dotenv/config';
import express from 'express';
import mammoth from 'mammoth';
import { extractText as extractPdfText, getDocumentProxy } from 'unpdf';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  AiUsageBucket,
  AiUsageCategory,
  AiUsageEvent,
  AiUsageSummary,
  ChatModelId,
  ChatRoleId,
  ColumnCalculationSpec,
  ImageAspectRatio,
  ImageResolution,
  QuestionType,
  QuizConfig,
  QuizDocument,
  QuizQuestion,
  SavedPresetEntry,
  SourceDocumentPayload,
} from './src/types.ts';
import {
  computeColumnCalculation,
  generateColumnMathSeeds,
  normalizeColumnOperator,
  parseColumnCalculationFromPrompt,
} from './src/utils/columnMath.ts';
import {
  deriveQuestionTypeMode,
  getActiveQuestionTypes,
} from './src/data/presets.ts';
import { generateFallbackQuiz } from './src/lib/fallbackGenerator.ts';
import {
  buildGoogleAppsScript,
  buildGoogleFormsApiPayload,
} from './src/lib/googleFormsBuilder.ts';
import {
  buildAgeAndTopicImagePrompt,
  buildFallbackTopicSceneSvg,
  resolveCanvasAgeProfile,
  selectIconsForTopicAndSubject,
  svgToDataUrl,
} from './src/utils/canvasAgeProfiles.ts';
import {
  CANVAS_ICON_CATALOG,
  type CanvasIconId,
} from './src/utils/canvasIcons.ts';
import {
  buildDefaultMatchingPairs,
  buildDefaultWordPuzzles,
  normalizePuzzleWord,
  shuffleCanvasQuestionOptions,
  type CanvasActivityDraft,
  type CanvasActivityMode,
  type CanvasEditableQuestion,
  type CanvasFontId,
  type CanvasMatchingPair,
  type CanvasThemeId,
  type CanvasWordPuzzle,
} from './src/utils/canvasActivityExporter.ts';

import {
  buildStandaloneLandingHtml,
  buildStandaloneLandingShellHtml,
} from './src/utils/standaloneHtmlExporter.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const firebasePublicConfig = (() => {
  try {
    const raw = fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as {
      projectId?: string;
      firestoreDatabaseId?: string;
    };
    return {
      projectId: parsed.projectId || '',
      firestoreDatabaseId: parsed.firestoreDatabaseId || '(default)',
    };
  } catch {
    return { projectId: '', firestoreDatabaseId: '(default)' };
  }
})();

interface StoredFormEntry {
  formId: string;
  quiz: QuizDocument;
  teacherEmail: string;
  createdAt: string;
}

const hostedFormsStore = new Map<string, StoredFormEntry>();

interface HostedImageEntry {
  buffer: Buffer;
  mimeType: string;
  createdAt: number;
}

const HOSTED_IMAGES_DIR = '/tmp/vg_hosted_images';
const HOSTED_FORMS_FILE = '/tmp/vg_hosted_forms.json';
const TEACHER_BACKUPS_FILE = '/tmp/vg_teacher_backups.json';
const AI_USAGE_FILE = '/tmp/vg_ai_usage.json';
const hostedImagesStore = new Map<string, HostedImageEntry>();

function hydrateHostedFormsStore(): void {
  try {
    if (!fs.existsSync(HOSTED_FORMS_FILE)) return;
    const raw = fs.readFileSync(HOSTED_FORMS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, StoredFormEntry>;
    if (parsed && typeof parsed === 'object') {
      for (const [id, entry] of Object.entries(parsed)) {
        if (entry && entry.formId && entry.quiz) {
          hostedFormsStore.set(id, entry);
        }
      }
    }
  } catch {
    // ignore startup disk read error
  }
}

function persistHostedFormsStore(): void {
  try {
    const obj: Record<string, StoredFormEntry> = {};
    const entries = Array.from(hostedFormsStore.entries()).slice(-150);
    for (const [id, entry] of entries) {
      obj[id] = entry;
    }
    fs.writeFileSync(HOSTED_FORMS_FILE, JSON.stringify(obj), 'utf8');
  } catch {
    // ignore disk write error
  }
}

hydrateHostedFormsStore();

interface ServerTeacherBackupBucket {
  updatedAt: string;
  savedPresets: Record<string, SavedPresetEntry>;
  history: QuizDocument[];
}

function emptyAiUsageBucket(): AiUsageBucket {
  return {
    calls: 0,
    promptTokens: 0,
    candidatesTokens: 0,
    totalTokens: 0,
  };
}

function createEmptyAiUsageStore(budgetCredits: number | null = null): AiUsageSummary {
  return {
    totalCalls: 0,
    totalPromptTokens: 0,
    totalCandidatesTokens: 0,
    totalTokens: 0,
    budgetCredits,
    remainingCredits: budgetCredits,
    byCategory: {
      quiz: emptyAiUsageBucket(),
      extraction: emptyAiUsageBucket(),
      canvas: emptyAiUsageBucket(),
      chat: emptyAiUsageBucket(),
      image: emptyAiUsageBucket(),
    },
    recentEvents: [],
    updatedAt: new Date().toISOString(),
  };
}

function normalizeAiUsageStore(raw: unknown): AiUsageSummary {
  const base = createEmptyAiUsageStore(null);
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<AiUsageSummary>;
  const budgetCredits =
    typeof obj.budgetCredits === 'number' && Number.isFinite(obj.budgetCredits) && obj.budgetCredits >= 0
      ? Math.round(obj.budgetCredits)
      : null;
  const totalCalls =
    typeof obj.totalCalls === 'number' && Number.isFinite(obj.totalCalls) && obj.totalCalls >= 0
      ? Math.round(obj.totalCalls)
      : 0;
  const totalPromptTokens =
    typeof obj.totalPromptTokens === 'number' && Number.isFinite(obj.totalPromptTokens) && obj.totalPromptTokens >= 0
      ? Math.round(obj.totalPromptTokens)
      : 0;
  const totalCandidatesTokens =
    typeof obj.totalCandidatesTokens === 'number' && Number.isFinite(obj.totalCandidatesTokens) && obj.totalCandidatesTokens >= 0
      ? Math.round(obj.totalCandidatesTokens)
      : 0;
  const totalTokens =
    typeof obj.totalTokens === 'number' && Number.isFinite(obj.totalTokens) && obj.totalTokens >= 0
      ? Math.round(obj.totalTokens)
      : totalPromptTokens + totalCandidatesTokens;

  const categories: AiUsageCategory[] = ['quiz', 'extraction', 'canvas', 'chat', 'image'];
  for (const cat of categories) {
    const srcBucket = obj.byCategory?.[cat];
    if (srcBucket && typeof srcBucket === 'object') {
      const promptT = Math.max(0, Math.round(Number(srcBucket.promptTokens || 0)));
      const candT = Math.max(0, Math.round(Number(srcBucket.candidatesTokens || 0)));
      const totT = Math.max(promptT + candT, Math.round(Number(srcBucket.totalTokens || 0)));
      base.byCategory[cat] = {
        calls: Math.max(0, Math.round(Number(srcBucket.calls || 0))),
        promptTokens: promptT,
        candidatesTokens: candT,
        totalTokens: totT,
      };
    }
  }

  return {
    totalCalls,
    totalPromptTokens,
    totalCandidatesTokens,
    totalTokens,
    budgetCredits,
    remainingCredits:
      budgetCredits !== null ? Math.max(0, budgetCredits - totalCalls) : null,
    byCategory: base.byCategory,
    recentEvents: Array.isArray(obj.recentEvents) ? obj.recentEvents.slice(0, 25) : [],
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : base.updatedAt,
  };
}

function readAiUsageSummary(): AiUsageSummary {
  try {
    if (!fs.existsSync(AI_USAGE_FILE)) return createEmptyAiUsageStore(null);
    const raw = fs.readFileSync(AI_USAGE_FILE, 'utf-8');
    if (!raw.trim()) return createEmptyAiUsageStore(null);
    return normalizeAiUsageStore(JSON.parse(raw));
  } catch {
    return createEmptyAiUsageStore(null);
  }
}

function writeAiUsageSummary(summary: AiUsageSummary): void {
  try {
    fs.writeFileSync(AI_USAGE_FILE, JSON.stringify(summary), 'utf-8');
  } catch {
    // ignore tmp disk errors
  }
}

interface UsageMetadataLike {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  totalTokenCount?: number;
}

function recordAiUsage(
  category: AiUsageCategory,
  label: string,
  model: string,
  usageMetadata?: UsageMetadataLike | null
): AiUsageSummary {
  const store = readAiUsageSummary();
  const promptTokens = Math.max(
    0,
    Math.round(Number(usageMetadata?.promptTokenCount || 0))
  );
  const candidatesTokens = Math.max(
    0,
    Math.round(Number(usageMetadata?.candidatesTokenCount || 0))
  );
  const totalTokens = Math.max(
    promptTokens + candidatesTokens,
    Math.round(Number(usageMetadata?.totalTokenCount || 0))
  );

  store.totalCalls += 1;
  store.totalPromptTokens += promptTokens;
  store.totalCandidatesTokens += candidatesTokens;
  store.totalTokens += totalTokens;

  const bucket = store.byCategory[category] || emptyAiUsageBucket();
  bucket.calls += 1;
  bucket.promptTokens += promptTokens;
  bucket.candidatesTokens += candidatesTokens;
  bucket.totalTokens += totalTokens;
  store.byCategory[category] = bucket;

  const evt: AiUsageEvent = {
    id: `ai_evt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    category,
    label: label.slice(0, 90),
    model,
    promptTokens,
    candidatesTokens,
    totalTokens,
    createdAt: new Date().toISOString(),
  };

  store.recentEvents = [evt, ...store.recentEvents].slice(0, 25);
  store.remainingCredits =
    store.budgetCredits !== null
      ? Math.max(0, store.budgetCredits - store.totalCalls)
      : null;
  store.updatedAt = evt.createdAt;
  writeAiUsageSummary(store);
  return store;
}

function stripHeavySourceDocs(quiz: QuizDocument): QuizDocument {
  const { sourceDocuments: _dropDocs, ...rest } = quiz as QuizDocument & {
    sourceDocuments?: unknown;
  };
  return rest;
}

function readTeacherBackupsFile(): Record<string, ServerTeacherBackupBucket> {
  try {
    if (!fs.existsSync(TEACHER_BACKUPS_FILE)) return {};
    const raw = fs.readFileSync(TEACHER_BACKUPS_FILE, 'utf-8');
    if (!raw.trim()) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeTeacherBackupsFile(
  store: Record<string, ServerTeacherBackupBucket>
): void {
  try {
    fs.writeFileSync(TEACHER_BACKUPS_FILE, JSON.stringify(store), 'utf-8');
  } catch {
    // ignore tmp disk errors
  }
}

function ensureHostedImagesDir(): void {
  try {
    fs.mkdirSync(HOSTED_IMAGES_DIR, { recursive: true });
  } catch {
    // ignore tmp fs errors
  }
}

function resolveServerOrigin(req: express.Request): string {
  const configured = (process.env.APP_URL || '').trim();
  if (configured && configured !== 'MY_APP_URL') {
    const parsed = isPublicHttpUrl(configured);
    if (parsed) return parsed.origin;
  }
  const rawProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http');
  const protocol = rawProto.split(',')[0].trim();
  const rawHost = String(req.headers['x-forwarded-host'] || req.get('host') || '');
  const host = rawHost.split(',')[0].trim();
  return host ? `${protocol}://${host}` : `http://localhost:${PORT}`;
}

function registerHostedDataImage(dataUrl: string, origin: string): string | null {
  const trimmed = dataUrl.trim();
  const match = trimmed.match(
    /^data:(image\/(?:png|jpeg|jpg|gif|webp));base64,([a-z0-9+/=\s]+)$/i
  );
  if (!match) return null;

  const rawMime = match[1].toLowerCase();
  const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const ext =
    mimeType === 'image/jpeg'
      ? 'jpg'
      : mimeType === 'image/gif'
        ? 'gif'
        : mimeType === 'image/webp'
          ? 'webp'
          : 'png';
  const base64Clean = match[2].replace(/\s+/g, '');
  if (!base64Clean) return null;

  const hash = createHash('sha1').update(base64Clean).digest('hex').slice(0, 18);
  const fileName = `img_${hash}.${ext}`;

  if (!hostedImagesStore.has(fileName)) {
    const buffer = Buffer.from(base64Clean, 'base64');
    hostedImagesStore.set(fileName, {
      buffer,
      mimeType,
      createdAt: Date.now(),
    });
    ensureHostedImagesDir();
    try {
      fs.writeFileSync(path.join(HOSTED_IMAGES_DIR, fileName), buffer);
    } catch {
      // ignore disk write errors
    }
    if (hostedImagesStore.size > 400) {
      const oldestKey = hostedImagesStore.keys().next().value;
      if (oldestKey) hostedImagesStore.delete(oldestKey);
    }
  }

  return `${origin}/api/hosted-images/${fileName}`;
}

function prepareQuizWithHostedImages(
  quiz: QuizDocument,
  origin: string,
  useRelativePaths = false
): QuizDocument {
  const rewriteUrl = (raw?: string): string | undefined => {
    const trimmed = (raw || '').trim();
    if (!trimmed) return undefined;
    if (trimmed.startsWith('/api/hosted-images/')) {
      return useRelativePaths ? trimmed : `${origin}${trimmed}`;
    }
    if (trimmed.startsWith('data:image/')) {
      const fullUrl = registerHostedDataImage(trimmed, origin);
      if (!fullUrl) return trimmed;
      if (useRelativePaths) {
        const idx = fullUrl.indexOf('/api/hosted-images/');
        return idx >= 0 ? fullUrl.slice(idx) : fullUrl;
      }
      return fullUrl;
    }
    return trimmed;
  };

  return {
    ...quiz,
    ...(quiz.coverImageUrl
      ? { coverImageUrl: rewriteUrl(quiz.coverImageUrl) }
      : {}),
    questions: quiz.questions.map((q) => {
      const nextImg = q.imageUrl ? rewriteUrl(q.imageUrl) : undefined;
      const nextGridImg = q.columnGridImageUrl
        ? rewriteUrl(q.columnGridImageUrl)
        : undefined;
      if (!nextImg && !nextGridImg) return q;
      return {
        ...q,
        ...(nextImg ? { imageUrl: nextImg } : {}),
        ...(nextGridImg ? { columnGridImageUrl: nextGridImg } : {}),
      };
    }),
  };
}

function resolveHostedImageAsDataUrl(
  rawUrl: string | undefined,
  origin: string
): string | undefined {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return undefined;
  const hostedPrefix = '/api/hosted-images/';
  const markerIdx = trimmed.indexOf(hostedPrefix);
  if (markerIdx !== -1 && (trimmed.startsWith(hostedPrefix) || trimmed.startsWith(origin))) {
    const fileName = trimmed
      .slice(markerIdx + hostedPrefix.length)
      .split('?')[0]
      .replace(/[^a-zA-Z0-9._-]/g, '');
    if (fileName && fileName.startsWith('img_')) {
      let entry = hostedImagesStore.get(fileName);
      if (!entry) {
        const diskPath = path.join(HOSTED_IMAGES_DIR, fileName);
        if (fs.existsSync(diskPath)) {
          try {
            const buffer = fs.readFileSync(diskPath);
            const ext = path.extname(fileName).toLowerCase();
            const mimeType =
              ext === '.jpg' || ext === '.jpeg'
                ? 'image/jpeg'
                : ext === '.gif'
                  ? 'image/gif'
                  : ext === '.webp'
                    ? 'image/webp'
                    : 'image/png';
            entry = { buffer, mimeType, createdAt: Date.now() };
            hostedImagesStore.set(fileName, entry);
          } catch {
            // ignore disk read errors
          }
        }
      }
      if (entry && entry.mimeType !== 'image/webp' && entry.buffer.length <= 1_200_000) {
        return `data:${entry.mimeType};base64,${entry.buffer.toString('base64')}`;
      }
    }
    return trimmed.startsWith(hostedPrefix) ? `${origin}${trimmed}` : trimmed;
  }
  return trimmed;
}

function prepareQuizForAppsScript(
  quiz: QuizDocument,
  origin: string
): QuizDocument {
  return {
    ...quiz,
    ...(quiz.coverImageUrl
      ? { coverImageUrl: resolveHostedImageAsDataUrl(quiz.coverImageUrl, origin) }
      : {}),
    questions: quiz.questions.map((q) => {
      const nextImg = q.imageUrl
        ? resolveHostedImageAsDataUrl(q.imageUrl, origin)
        : undefined;
      const nextGridImg = q.columnGridImageUrl
        ? resolveHostedImageAsDataUrl(q.columnGridImageUrl, origin)
        : undefined;
      if (!nextImg && !nextGridImg) return q;
      return {
        ...q,
        ...(nextImg ? { imageUrl: nextImg } : {}),
        ...(nextGridImg ? { columnGridImageUrl: nextGridImg } : {}),
      };
    }),
  };
}

function isPublicHttpUrl(rawUrl: string): URL | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }
  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return null;
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    const parts = host.split('.').map(Number);
    if (
      parts[0] === 10 ||
      parts[0] === 127 ||
      parts[0] === 0 ||
      (parts[0] === 169 && parts[1] === 254) ||
      (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
      (parts[0] === 192 && parts[1] === 168)
    ) {
      return null;
    }
  }
  return parsed;
}

function decodeHtmlEntities(input: string): string {
  const named: Record<string, string> = {
    '&nbsp;': ' ',
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&#39;': "'",
    '&apos;': "'",
    '&agrave;': 'à',
    '&egrave;': 'è',
    '&eacute;': 'é',
    '&igrave;': 'ì',
    '&ograve;': 'ò',
    '&ugrave;': 'ù',
    '&Agrave;': 'À',
    '&Egrave;': 'È',
    '&Eacute;': 'É',
    '&Igrave;': 'Ì',
    '&Ograve;': 'Ò',
    '&Ugrave;': 'Ù',
    '&ndash;': '–',
    '&mdash;': '—',
    '&laquo;': '«',
    '&raquo;': '»',
  };
  return input
    .replace(
      /&(?:nbsp|amp|lt|gt|quot|apos|agrave|egrave|eacute|igrave|ograve|ugrave|Agrave|Egrave|Eacute|Igrave|Ograve|Ugrave|ndash|mdash|laquo|raquo|#39);/g,
      (m) => named[m] || m
    )
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    });
}

function extractReadableWebText(html: string): { title: string; text: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const rawTitle = titleMatch ? decodeHtmlEntities(titleMatch[1].replace(/<[^>]+>/g, '')) : '';
  const title = rawTitle.replace(/\s+/g, ' ').trim();

  const cleaned = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|iframe|nav|footer)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|div|section|article|li|tr|h[1-6]|blockquote)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

  const decoded = decodeHtmlEntities(cleaned);
  const text = decoded
    .replace(/[ \t\r\f\v]+/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { title, text };
}

function getPointsForQuestionType(type: QuestionType, config: QuizConfig): number {
  if (type === 'multiple_choice') return Number(config.scoringGrid.multipleChoicePoints ?? 1);
  if (type === 'true_false') return Number(config.scoringGrid.trueFalsePoints ?? 1);
  if (type === 'column_calculation') return Number(config.scoringGrid.columnCalculationPoints ?? 2);
  return Number(config.scoringGrid.openQuestionPoints ?? 0);
}

function containsForbiddenMetaQuestion(text: string): boolean {
  const lower = (text || '').toLowerCase();
  return (
    lower.includes('riferimento esclusivo al contenuto di') ||
    lower.includes('devono fare riferimento esclusivo') ||
    lower.includes('scopo principale nello studio dell') ||
    lower.includes('scopo principale dello studio dell') ||
    lower.includes('quale strumento aiuta maggiormente a organizzare') ||
    lower.includes('controllare la propria risposta rileggendo il quesito')
  );
}

function normalizeGeminiQuestions(
  rawQuestions: unknown[],
  config: QuizConfig
): QuizQuestion[] {
  const targetCount = Math.max(1, Math.min(30, Math.round(config.numQuestions || 10)));
  const activeTypes = getActiveQuestionTypes(config);
  const cleaned: QuizQuestion[] = [];
  const mathSeedPool = activeTypes.includes('column_calculation')
    ? generateColumnMathSeeds(
        config.grade,
        config.difficulty,
        config.topic || config.subject || 'Matematica',
        targetCount
      )
    : [];
  let mathSeedIdx = 0;

  for (let i = 0; i < rawQuestions.length && cleaned.length < targetCount; i++) {
    const item = rawQuestions[i] as Record<string, unknown>;
    if (!item || typeof item.prompt !== 'string' || !item.prompt.trim()) continue;
    if (containsForbiddenMetaQuestion(item.prompt)) continue;

    const rawType = String(item.type || 'multiple_choice').toLowerCase();
    let type: QuestionType = 'multiple_choice';
    if (rawType === 'true_false' || rawType === 'vero_falso') type = 'true_false';
    else if (rawType === 'open' || rawType === 'aperta') type = 'open';
    else if (
      rawType === 'column_calculation' ||
      rawType === 'calcoli_in_colonna' ||
      rawType === 'calcolo_in_colonna' ||
      rawType === 'colonna'
    ) {
      type = 'column_calculation';
    }

    if (activeTypes.length === 1) {
      type = activeTypes[0];
    } else if (!activeTypes.includes(type)) {
      continue;
    }

    let options: string[] = Array.isArray(item.options)
      ? item.options.map((o) => String(o).trim()).filter(Boolean)
      : [];

    let correctAnswerIndex: number | null =
      typeof item.correctAnswerIndex === 'number'
        ? Math.round(item.correctAnswerIndex)
        : null;

    let correctAnswerText =
      typeof item.correctAnswerText === 'string' ? item.correctAnswerText.trim() : '';

    let columnCalculation: ColumnCalculationSpec | undefined;
    let resolvedPrompt = item.prompt.trim();

    if (type === 'true_false') {
      options = ['Vero', 'Falso'];
      if (correctAnswerIndex !== 0 && correctAnswerIndex !== 1) {
        const lowerAns = correctAnswerText.toLowerCase();
        correctAnswerIndex = lowerAns.includes('fals') ? 1 : 0;
      }
      correctAnswerText = options[correctAnswerIndex];
    } else if (type === 'multiple_choice') {
      const uniqueOptions: string[] = [];
      for (const opt of options) {
        if (!uniqueOptions.some((u) => u.toLowerCase() === opt.toLowerCase())) {
          uniqueOptions.push(opt);
        }
      }
      while (uniqueOptions.length < 4) {
        uniqueOptions.push(`Alternativa ${uniqueOptions.length + 1}`);
      }
      options = uniqueOptions.slice(0, 4);
      if (
        correctAnswerIndex === null ||
        correctAnswerIndex < 0 ||
        correctAnswerIndex >= options.length
      ) {
        const matchIdx = options.findIndex(
          (o) => o.toLowerCase() === correctAnswerText.toLowerCase()
        );
        correctAnswerIndex = matchIdx >= 0 ? matchIdx : 0;
      }
      correctAnswerText = options[correctAnswerIndex];
    } else if (type === 'column_calculation') {
      options = [];
      correctAnswerIndex = null;
      const rawCol =
        item.columnCalculation && typeof item.columnCalculation === 'object'
          ? (item.columnCalculation as Record<string, unknown>)
          : null;
      const parsedFromPrompt = parseColumnCalculationFromPrompt(resolvedPrompt);
      const rawOperands = rawCol && Array.isArray(rawCol.operands)
        ? rawCol.operands.map((o) => String(o || '').trim()).filter(Boolean)
        : [];
      const isEmptyGrid = Boolean(rawCol?.emptyGrid);

      if (rawCol && (isEmptyGrid || rawOperands.length >= 2)) {
        const op = normalizeColumnOperator(rawCol.operator);
        const computed = !isEmptyGrid
          ? computeColumnCalculation(op, rawOperands)
          : { result: '', remainder: undefined, correctAnswerText: '' };
        columnCalculation = {
          operator: op,
          operands: isEmptyGrid ? ['', ''] : rawOperands,
          result: isEmptyGrid
            ? String(rawCol.result || correctAnswerText || '').trim()
            : computed.result || String(rawCol.result || '').trim(),
          remainder: isEmptyGrid ? undefined : computed.remainder,
          showPlaceHeaders: rawCol.showPlaceHeaders !== false,
          emptyGrid: isEmptyGrid,
        };
        if (!isEmptyGrid && computed.correctAnswerText) {
          correctAnswerText = computed.correctAnswerText;
        }
      } else if (parsedFromPrompt) {
        columnCalculation = parsedFromPrompt;
        const computed = computeColumnCalculation(
          parsedFromPrompt.operator,
          parsedFromPrompt.operands
        );
        if (computed.correctAnswerText) {
          correctAnswerText = computed.correctAnswerText;
        }
      } else if (mathSeedPool.length > 0) {
        const seed = mathSeedPool[mathSeedIdx % mathSeedPool.length];
        mathSeedIdx += 1;
        resolvedPrompt = seed.prompt;
        columnCalculation = seed.columnCalculation;
        correctAnswerText = seed.correctAnswerText;
      } else {
        columnCalculation = {
          operator: '+',
          operands: ['', ''],
          result: correctAnswerText,
          showPlaceHeaders: true,
          emptyGrid: true,
        };
      }
    } else {
      options = [];
      correctAnswerIndex = null;
      if (!correctAnswerText) {
        correctAnswerText = 'Risposta aperta attesa coerente con i contenuti della verifica.';
      }
    }

    const explanation =
      typeof item.explanation === 'string' && item.explanation.trim()
        ? item.explanation.trim()
        : 'Verifica questo passaggio rileggendo il concetto chiave studiato.';

    const suggestedRubric =
      typeof item.suggestedRubric === 'string' && item.suggestedRubric.trim()
        ? item.suggestedRubric.trim()
        : type === 'open'
          ? 'Valutare chiarezza della risposta, padronanza lessicale e pertinenza degli esempi.'
          : type === 'column_calculation'
            ? 'Valutare il corretto incolonnamento delle cifre, eventuali riporti/prestiti e il risultato finale.'
            : 'Verifica automatica tramite chiave di risposta integrata.';

    cleaned.push({
      id: `q_${Date.now()}_${cleaned.length + 1}`,
      type,
      prompt: resolvedPrompt,
      required: true,
      points: getPointsForQuestionType(type, config),
      options,
      correctAnswerIndex,
      correctAnswerText,
      explanation,
      suggestedRubric,
      ...(columnCalculation ? { columnCalculation } : {}),
    });
  }

  if (cleaned.length < targetCount) {
    const fallback = generateFallbackQuiz({
      ...config,
      numQuestions: targetCount - cleaned.length,
    });
    for (const fq of fallback.questions) {
      if (cleaned.length >= targetCount) break;
      cleaned.push({
        ...fq,
        id: `q_${Date.now()}_${cleaned.length + 1}`,
      });
    }
  }

  return shuffleCanvasQuestionOptions(cleaned);
}

interface ExtractedSourceFact {
  fact: string;
  questionPrompt: string;
  correctAnswer: string;
  distractors: string[];
  trueFalseStatement: string;
  isTrue: boolean;
  explanation: string;
  sourceName: string;
}

interface ExtractedSourceBundle {
  detectedTitle: string;
  detectedTopic: string;
  facts: ExtractedSourceFact[];
}

function parseGeminiJsonSafe<T>(rawText: string): T | null {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) return null;
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

const modelQuotaCooldownUntil = new Map<string, number>();
const QUOTA_COOLDOWN_MS = 10 * 60 * 1000;

function isQuotaExhaustedError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    lower.includes('quota exceeded') ||
    lower.includes('rate limit')
  );
}

function isModelFallbackEligibleError(err: unknown): boolean {
  if (isQuotaExhaustedError(err)) return true;
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('404') ||
    msg.includes('NOT_FOUND') ||
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('DEADLINE_EXCEEDED')
  );
}

async function extractTextFromPdfBuffer(buffer: Buffer): Promise<string> {
  const uint8 = new Uint8Array(buffer);
  const pdfTask = (async () => {
    const pdf = await getDocumentProxy(uint8, { maxImageSize: 16_777_216 });
    const result = await extractPdfText(pdf, { mergePages: true });
    const raw = Array.isArray(result.text) ? result.text.join('\n') : String(result.text || '');
    return raw.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  })();
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<string>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error('PDF_PARSE_TIMEOUT')), 7000);
  });
  try {
    return await Promise.race([pdfTask, timeoutPromise]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

async function prepareSourceDocuments(
  rawDocs: SourceDocumentPayload[]
): Promise<SourceDocumentPayload[]> {
  const preparedDocs: SourceDocumentPayload[] = [];
  for (const doc of rawDocs.slice(0, 5)) {
    let currentDoc = doc;
    const lowerName = currentDoc.fileName.toLowerCase();
    const isDocx =
      currentDoc.mimeType.includes('wordprocessingml') ||
      lowerName.endsWith('.docx');
    const isPdf =
      currentDoc.mimeType === 'application/pdf' || lowerName.endsWith('.pdf');

    if (currentDoc.base64Data && !currentDoc.textContent?.trim()) {
      if (isDocx) {
        try {
          const buffer = Buffer.from(currentDoc.base64Data, 'base64');
          const extracted = await mammoth.extractRawText({ buffer });
          const text = extracted.value.trim();
          currentDoc = {
            ...currentDoc,
            textContent: text ? text.slice(0, 80000) : undefined,
            base64Data: undefined,
          };
        } catch (docErr) {
          console.warn(
            `[prepareSourceDocuments] DOCX extraction failed for ${currentDoc.fileName}:`,
            docErr
          );
        }
      } else if (isPdf) {
        try {
          const buffer = Buffer.from(currentDoc.base64Data, 'base64');
          const extractedText = await extractTextFromPdfBuffer(buffer);
          if (extractedText.length >= 40) {
            currentDoc = {
              ...currentDoc,
              textContent: extractedText.slice(0, 80000),
              // Mantieni base64 solo se il testo estratto è molto scarso (PDF prevalentemente grafico/scansionato)
              base64Data: extractedText.length >= 160 ? undefined : currentDoc.base64Data,
            };
          }
        } catch (pdfErr) {
          console.warn(
            `[prepareSourceDocuments] PDF extraction failed for ${currentDoc.fileName}:`,
            pdfErr
          );
        }
      }
    }
    preparedDocs.push(currentDoc);
  }
  return preparedDocs;
}

async function generateWithResponsiveModel<T>(
  primaryCall: () => Promise<T>,
  liteCall: () => Promise<T>,
  primaryModelName = 'gemini-4-hydrogen',
  liteModelName = 'gemini-3.1-flash-lite',
  primaryTimeoutMs = 8000
): Promise<{ response: T; usedModel: string }> {
  const cooldownUntil = modelQuotaCooldownUntil.get(primaryModelName) ?? 0;
  if (Date.now() < cooldownUntil) {
    const liteRes = await liteCall();
    return { response: liteRes, usedModel: liteModelName };
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  const safePrimary = primaryCall().then(
    (res) => ({ kind: 'ok' as const, res }),
    (err: unknown) => ({ kind: 'err' as const, err })
  );
  const timeoutPromise = new Promise<{ kind: 'timeout' }>((resolve) => {
    timer = setTimeout(() => resolve({ kind: 'timeout' }), primaryTimeoutMs);
  });

  const outcome = await Promise.race([safePrimary, timeoutPromise]);
  if (timer) clearTimeout(timer);

  if (outcome.kind === 'ok') {
    return { response: outcome.res, usedModel: primaryModelName };
  }
  if (outcome.kind === 'timeout') {
    const liteRes = await liteCall();
    return { response: liteRes, usedModel: liteModelName };
  }

  if (isQuotaExhaustedError(outcome.err)) {
    modelQuotaCooldownUntil.set(primaryModelName, Date.now() + QUOTA_COOLDOWN_MS);
  }
  if (isModelFallbackEligibleError(outcome.err)) {
    const liteRes = await liteCall();
    return { response: liteRes, usedModel: liteModelName };
  }
  throw outcome.err;
}

async function extractFactsFromSourcesWithGemini(
  ai: GoogleGenAI,
  docs: SourceDocumentPayload[],
  desiredCount: number,
  config?: Pick<QuizConfig, 'grade' | 'subject' | 'difficulty' | 'customInstructions'>
): Promise<ExtractedSourceBundle | null> {
  const parts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [];

  const textBlocks: string[] = [];
  const perDocTextBudget = Math.max(12000, Math.floor(60000 / Math.max(1, docs.length)));
  docs.forEach((doc, idx) => {
    if (doc.textContent?.trim()) {
      const label = doc.sourceUrl
        ? `PAGINA WEB ${idx + 1} (${doc.fileName} - ${doc.sourceUrl})`
        : `DOCUMENTO ${idx + 1} (${doc.fileName})`;
      textBlocks.push(
        `--- INIZIO ${label} ---\n${doc.textContent.trim().slice(0, perDocTextBudget)}\n--- FINE ${label} ---`
      );
    }
    if (
      doc.base64Data &&
      (doc.mimeType === 'application/pdf' || doc.mimeType.startsWith('image/'))
    ) {
      parts.push({
        inlineData: {
          mimeType: doc.mimeType,
          data: doc.base64Data,
        },
      });
    }
  });

  const ageProfile = resolveCanvasAgeProfile(
    config?.grade || 'Scuola Primaria',
    config?.subject || '',
    docs[0]?.fileName || ''
  );

  const extractionInstruction = [
    'Sei un sistema di estrazione dati rigoroso e un redattore didattico esperto per la scuola italiana.',
    'Il tuo UNICO compito è leggere i documenti, le immagini, i PDF o i contenuti di pagine web allegati ed estrarre esclusivamente fatti, dati, concetti, definizioni, numeri e informazioni realmente presenti nelle fonti fornite.',
    'REGOLA ASSOLUTA 1: NON usare conoscenze enciclopediche esterne, NON aggiungere fatti, date o definizioni non presenti nelle fonti allegate, anche se conosci l’argomento.',
    `REGOLA ASSOLUTA 2 (CALIBRAZIONE ETÀ): Destinatari = ${ageProfile.audienceLabel} (difficoltà: ${config?.difficulty || 'Medio'}). ${ageProfile.pedagogyPrompt} Formula ogni "questionPrompt", "correctAnswer", "distractors", "trueFalseStatement" ed "explanation" con lessico chiaro, diretto e adatto esattamente a questa classe.`,
    'REGOLA ASSOLUTA 3 (ZERO DOMANDE META-TESTUALI): NON scrivere MAI frasi o quesiti come "Le informazioni della verifica devono fare riferimento esclusivo al contenuto di...", "Nell’ambito di ... qual è lo scopo principale nello studio dell’argomento...", "Secondo il documento o link allegato, questa informazione è corretta..." o domande sul metodo di studio. Ogni domanda deve interrogare direttamente i contenuti concreti estratti dalle fonti.',
    'REGOLA ASSOLUTA 4 (VERO/FALSO REALISTICI): Alterna affermazioni vere (isTrue: true) e affermazioni false plausibili (isTrue: false, modificando un numero, una condizione o un dettaglio del testo così lo studente debba ragionare).',
  ].join('\n');

  const extractTarget = Math.min(30, Math.max(desiredCount, 6));
  const extractionPrompt = [
    `Analizza esclusivamente le seguenti ${docs.length} fonti allegate ed estrai ${extractTarget} dati/concetti distinti e non ripetitivi presenti al loro interno, trasformando ciascuno in domande chiare e dirette adatte a ${ageProfile.audienceLabel}.`,
    config?.customInstructions?.trim()
      ? `Indicazioni di stile del docente: ${config.customInstructions.trim()}`
      : '',
    textBlocks.length > 0
      ? textBlocks.join('\n\n')
      : 'Leggi integralmente il contenuto dei file PDF o immagini allegati.',
  ]
    .filter(Boolean)
    .join('\n\n');

  parts.push({ text: extractionPrompt });

  const extractionSchema = {
    type: Type.OBJECT,
    properties: {
      detectedTitle: {
        type: Type.STRING,
        description: 'Titolo sintetico ricavato esclusivamente dal contenuto delle fonti.',
      },
      detectedTopic: {
        type: Type.STRING,
        description: 'Argomento principale effettivo trattato nelle fonti allegate.',
      },
      facts: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            fact: { type: Type.STRING },
            questionPrompt: { type: Type.STRING },
            correctAnswer: { type: Type.STRING },
            distractors: { type: Type.ARRAY, items: { type: Type.STRING } },
            trueFalseStatement: { type: Type.STRING },
            isTrue: { type: Type.BOOLEAN },
            explanation: { type: Type.STRING },
            sourceName: { type: Type.STRING },
          },
          required: [
            'fact',
            'questionPrompt',
            'correctAnswer',
            'distractors',
            'trueFalseStatement',
            'isTrue',
            'explanation',
          ],
        },
      },
    },
    required: ['detectedTitle', 'detectedTopic', 'facts'],
  };

  const runExtractPrimary = () =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: parts.length === 1 ? extractionPrompt : { parts },
      config: {
        systemInstruction: extractionInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: extractionSchema,
      },
    });

  const runExtractLite = () =>
    ai.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: parts.length === 1 ? extractionPrompt : { parts },
      config: {
        systemInstruction: extractionInstruction,
        responseMimeType: 'application/json',
        responseSchema: extractionSchema,
      },
    });

  let usedModel = 'gemini-4-hydrogen';
  let response;
  try {
    const res = await generateWithResponsiveModel(
      runExtractPrimary,
      runExtractLite,
      'gemini-4-hydrogen',
      'gemini-3.1-flash-lite',
      7000
    );
    response = res.response;
    usedModel = res.usedModel;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn('[extractFacts] Gemini error:', msg);
    return null;
  }

  recordAiUsage(
    'extraction',
    `Estrazione dati da ${docs.length} ${docs.length === 1 ? 'fonte' : 'fonti'}`,
    usedModel,
    response.usageMetadata
  );

  const rawText = (response.text ?? '').trim();
  const parsed = parseGeminiJsonSafe<Partial<ExtractedSourceBundle>>(rawText);
  if (!parsed) {
    console.warn('[extractFacts] Failed to parse JSON extraction:', rawText.slice(0, 200));
    return null;
  }
  const facts = Array.isArray(parsed.facts)
    ? parsed.facts.filter(
        (f): f is ExtractedSourceFact =>
          Boolean(
            f &&
              typeof f.fact === 'string' &&
              f.fact.trim() &&
              !containsForbiddenMetaQuestion(f.questionPrompt || '') &&
              !containsForbiddenMetaQuestion(f.trueFalseStatement || '')
          )
      )
    : [];
  if (facts.length === 0) {
    console.warn('[extractFacts] Extracted 0 facts');
    return null;
  }
  return {
    detectedTitle: String(parsed.detectedTitle || '').trim(),
    detectedTopic: String(parsed.detectedTopic || '').trim(),
    facts,
  };
}

async function generateQuizWithGemini(config: QuizConfig): Promise<QuizDocument> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY_NOT_CONFIGURED');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const numQuestions = Math.max(1, Math.min(30, Math.round(config.numQuestions || 10)));
  const activeTypes = getActiveQuestionTypes(config);
  const typeLabelMap: Record<QuestionType, string> = {
    multiple_choice: '"multiple_choice" (scelta multipla)',
    true_false: '"true_false" (vero/falso)',
    open: '"open" (risposta aperta con rubrica)',
    column_calculation:
      '"column_calculation" (operazione matematica in colonna su griglia uk/h/da/u)',
  };

  const isDefaultThreeMix =
    activeTypes.length === 3 &&
    activeTypes.includes('multiple_choice') &&
    activeTypes.includes('true_false') &&
    activeTypes.includes('open');

  const modeGuidance =
    activeTypes.length === 1
      ? `Tutte le domande devono essere rigorosamente di tipo ${typeLabelMap[activeTypes[0]]}.`
      : isDefaultThreeMix
        ? 'Distribuisci le domande in modo equilibrato e vario tra scelta multipla (circa 50%), vero/falso (circa 30%) e risposta aperta (circa 20%).'
        : `Genera ESCLUSIVAMENTE domande dei seguenti tipi selezionati dal docente: ${activeTypes
            .map((t) => typeLabelMap[t])
            .join(', ')}, distribuite in modo equilibrato tra tutti i tipi indicati. NON generare domande di altri tipi.`;

  const subjectName = config.subject?.trim() || 'Materia scolastica';
  const hasTopic = Boolean(config.topic?.trim());
  const docs: SourceDocumentPayload[] =
    config.sourceDocuments && config.sourceDocuments.length > 0
      ? config.sourceDocuments
      : config.sourceDocument
        ? [config.sourceDocument]
        : [];
  const hasDoc = docs.length > 0;
  const ageProfile = resolveCanvasAgeProfile(
    config.grade,
    subjectName,
    hasDoc ? docs[0]?.fileName || '' : config.topic
  );

  let extractedBundle: ExtractedSourceBundle | null = null;
  if (hasDoc) {
    extractedBundle = await extractFactsFromSourcesWithGemini(ai, docs, numQuestions, {
      grade: config.grade,
      subject: config.subject,
      difficulty: config.difficulty,
      customInstructions: config.customInstructions,
    });
    if (extractedBundle && extractedBundle.facts.length > 0) {
      const docNameFallback = docs
        .map((d) => d.fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim())
        .filter(Boolean)
        .slice(0, 2)
        .join(' e ');
      const resolvedTopic =
        extractedBundle.detectedTopic ||
        docNameFallback ||
        config.topic.trim() ||
        `${subjectName} (${config.grade})`;
      const resolvedTitle =
        extractedBundle.detectedTitle || `Verifica: ${resolvedTopic}`;

      const desiredSequence: QuestionType[] = [];
      for (let i = 0; i < numQuestions; i++) {
        if (activeTypes.length === 1) {
          desiredSequence.push(activeTypes[0]);
        } else if (isDefaultThreeMix) {
          const mod = i % 5;
          if (mod === 0 || mod === 2) desiredSequence.push('multiple_choice');
          else if (mod === 1 || mod === 3) desiredSequence.push('true_false');
          else desiredSequence.push('open');
        } else {
          desiredSequence.push(activeTypes[i % activeTypes.length]);
        }
      }

      const colMathSeeds = activeTypes.includes('column_calculation')
        ? generateColumnMathSeeds(config.grade, config.difficulty, resolvedTopic, numQuestions)
        : [];
      let colMathIdx = 0;

      const factsPool = extractedBundle.facts;
      const assembledQuestions: QuizQuestion[] = desiredSequence.map((qType, idx) => {
        if (qType === 'column_calculation' && colMathSeeds.length > 0) {
          const colSeed = colMathSeeds[colMathIdx % colMathSeeds.length];
          colMathIdx += 1;
          return {
            id: `q_${Date.now()}_${idx + 1}`,
            type: 'column_calculation',
            prompt: colSeed.prompt,
            required: true,
            points: getPointsForQuestionType('column_calculation', config),
            options: [],
            correctAnswerIndex: null,
            correctAnswerText: colSeed.correctAnswerText,
            explanation: colSeed.explanation,
            suggestedRubric: colSeed.suggestedRubric,
            columnCalculation: colSeed.columnCalculation,
          };
        }

        const item = factsPool[idx % factsPool.length];
        const explanation =
          item.explanation?.trim() || item.fact;

        if (qType === 'true_false') {
          const tfText = (item.trueFalseStatement || item.fact).trim();
          const isTrueAns = typeof item.isTrue === 'boolean' ? item.isTrue : true;
          return {
            id: `q_${Date.now()}_${idx + 1}`,
            type: 'true_false',
            prompt: tfText,
            required: true,
            points: getPointsForQuestionType('true_false', config),
            options: ['Vero', 'Falso'],
            correctAnswerIndex: isTrueAns ? 0 : 1,
            correctAnswerText: isTrueAns ? 'Vero' : 'Falso',
            explanation,
            suggestedRubric:
              'Verifica automatica in base ai dati estratti dalle fonti.',
          };
        }

        if (qType === 'open') {
          const basePrompt = item.questionPrompt?.trim()
            ? item.questionPrompt.trim()
            : `Spiega con parole tue e in modo chiaro: ${item.fact}`;
          return {
            id: `q_${Date.now()}_${idx + 1}`,
            type: 'open',
            prompt: basePrompt,
            required: true,
            points: getPointsForQuestionType('open', config),
            options: [],
            correctAnswerIndex: null,
            correctAnswerText: item.correctAnswer?.trim() || item.fact,
            explanation,
            suggestedRubric:
              'Valutare l’aderenza alle informazioni trattate, la precisione dei dati e la chiarezza espositiva.',
          };
        }

        const correctOpt = (item.correctAnswer || item.fact).trim();
        const rawDistractors = (item.distractors || [])
          .map((d) => String(d || '').trim())
          .filter((d) => d.length > 0 && d.toLowerCase() !== correctOpt.toLowerCase());
        const otherFactAnswers = factsPool
          .filter((_, fIdx) => fIdx !== idx % factsPool.length)
          .map((f) => (f.correctAnswer || '').trim())
          .filter((a) => a.length > 0 && a.toLowerCase() !== correctOpt.toLowerCase());
        const fallbackDistractors = [
          'Nessuna delle opzioni precedenti',
          'Un valore diverso rispetto a quanto indicato',
          'Un elemento non previsto nel testo',
        ];
        const distractors: string[] = [];
        for (const cand of [...rawDistractors, ...otherFactAnswers, ...fallbackDistractors]) {
          if (distractors.length >= 3) break;
          if (
            cand.toLowerCase() !== correctOpt.toLowerCase() &&
            !distractors.some((x) => x.toLowerCase() === cand.toLowerCase())
          ) {
            distractors.push(cand);
          }
        }
        const correctPos = idx % 4;
        const options = [...distractors];
        options.splice(correctPos, 0, correctOpt);

        return {
          id: `q_${Date.now()}_${idx + 1}`,
          type: 'multiple_choice',
          prompt: item.questionPrompt?.trim() || item.fact,
          required: true,
          points: getPointsForQuestionType('multiple_choice', config),
          options,
          correctAnswerIndex: correctPos,
          correctAnswerText: correctOpt,
          explanation,
          suggestedRubric:
            'Verifica automatica in base ai contenuti estratti dalle fonti.',
        };
      });

      const now = new Date().toISOString();
      return {
        id: `quiz_${Date.now()}`,
        subject: config.subject,
        title: resolvedTitle,
        instructions:
          'Leggi con attenzione ogni domanda prima di rispondere. Tutte le domande (*) sono obbligatorie.',
        topic: resolvedTopic,
        grade: config.grade,
        difficulty: config.difficulty,
        createdAt: now,
        updatedAt: now,
        source: 'gemini',
        uppercaseMode: Boolean(config.uppercaseMode),
        questions: assembledQuestions,
      };
    }
  }

  const systemInstruction = hasDoc
    ? [
        'Sei un redattore di verifiche scolastiche in MODALITÀ SOLO FONTI ALLEGATE.',
        'L’IA deve essere utilizzata ESCLUSIVAMENTE per riformulare e strutturare in quesiti i dati estratti dai documenti o link allegati dal docente.',
        'DIVIETO ASSOLUTO: NON inventare, NON dedurre e NON aggiungere alcuna nozione esterna, data, definizione o concetto proveniente dalla tua conoscenza generale che non sia esplicitamente contenuto nelle fonti allegate.',
        `CALIBRAZIONE ETÀ OBBLIGATORIA: Scrivi esclusivamente in italiano corretto, chiaro e perfettamente calibrato su ${ageProfile.audienceLabel}. ${ageProfile.pedagogyPrompt}`,
        'DIVIETO ASSOLUTO DI DOMANDE META-TESTUALI: NON scrivere MAI quesiti come "Le informazioni della verifica devono fare riferimento esclusivo al contenuto di...", "Nell’ambito di ... qual è lo scopo principale nello studio dell’argomento..." o frasi generiche sul metodo di studio. Formula solo domande dirette sui dati concreti presenti nelle fonti.',
        'Regole obbligatorie per ogni quesito:',
        '1. Ogni domanda, opzione, risposta esatta e spiegazione DEVE derivare al 100% dai dati estratti dai documenti/link allegati.',
        '2. Per "multiple_choice": fornisci ESATTAMENTE 4 opzioni plausibili basate sulle fonti con UNA SOLA risposta esatta; varia la posizione della risposta esatta tra 0, 1, 2 e 3 (evita di metterla sempre allo stesso indice) e indica correctAnswerIndex (0..3) e correctAnswerText identico all’opzione esatta.',
        '3. Per "true_false": alterna in modo equilibrato affermazioni vere (indice 0) e false (indice 1) basate sui dati; options deve essere esattamente ["Vero", "Falso"], correctAnswerIndex 0 (Vero) oppure 1 (Falso) e correctAnswerText "Vero" oppure "Falso".',
        '4. Per "open": options [] (array vuoto), correctAnswerIndex null, correctAnswerText una risposta modello basata solo sulle fonti, e suggestedRubric per valutare precisione e chiarezza.',
        '5. Per "column_calculation" (se richiesto): options [], correctAnswerIndex null, imposta "columnCalculation" con { operator ("+" | "-" | "×" | ":"), operands (array di stringhe numeriche in formato italiano, es. ["245", "138"]), result, remainder (solo se ":"), showPlaceHeaders: true, emptyGrid: false } e correctAnswerText uguale al risultato.',
        '6. Ogni domanda DEVE includere "explanation" chiara e diretta riferita al contenuto.',
        '7. Compila "topic" e "title" esclusivamente in base al contenuto reale delle fonti allegate.',
      ].join('\n')
    : [
        'Sei un docente esperto della scuola italiana e autore di verifiche didattiche calibrate sulle Indicazioni Nazionali del Ministero dell’Istruzione.',
        'Scrivi esclusivamente in italiano corretto, chiaro, inclusivo e perfettamente adeguato all’età degli alunni della classe richiesta.',
        `CALIBRAZIONE ETÀ E MATERIA: Materia "${subjectName}", Destinatari "${ageProfile.audienceLabel}". ${ageProfile.pedagogyPrompt}`,
        'DIVIETO ASSOLUTO DI DOMANDE META-TESTUALI: NON generare MAI domande generiche sullo "scopo dello studio dell’argomento", sul metodo di studio, su "mappe concettuali" o frasi del tipo "Nell’ambito di ..., qual è lo scopo principale nello studio dell’argomento...". Formula esclusivamente domande disciplinari concrete, specifiche e verificabili sull’argomento richiesto.',
        'Regole obbligatorie per ogni quesito:',
        '1. Tutte le domande devono essere chiare, concrete, prive di ambiguità e prive di errori fattuali.',
        '2. Per "multiple_choice": fornisci ESATTAMENTE 4 opzioni ben distinte, plausibili ma con UNA SOLA risposta esatta; distribuisci la risposta esatta tra gli indici 0, 1, 2 e 3 senza metterla sempre nella stessa posizione e indica correctAnswerIndex (0..3) e correctAnswerText identico all’opzione esatta.',
        '3. Per "true_false": alterna in modo equilibrato affermazioni vere e false (circa metà Vero e metà Falso); options deve essere esattamente ["Vero", "Falso"], correctAnswerIndex deve essere 0 (Vero) oppure 1 (Falso) e correctAnswerText "Vero" oppure "Falso".',
        '4. Per "open": options deve essere [] (array vuoto), correctAnswerIndex null, correctAnswerText una risposta modello sintetica, e suggestedRubric una rubrica di valutazione chiara con criteri e livelli per il docente.',
        '5. Per "column_calculation" (se richiesto): formula un calcolo in colonna calibrato su classe e argomento (addizioni, sottrazioni, moltiplicazioni o divisioni, con virgola italiana se previsti i decimali), options [], correctAnswerIndex null, compila "columnCalculation" con { operator ("+" | "-" | "×" | ":"), operands (es. ["348", "175"]), result, remainder (solo per ":"), showPlaceHeaders: true, emptyGrid: false } e correctAnswerText uguale al risultato.',
        '6. Ogni singola domanda (di qualsiasi tipo) DEVE includere "explanation": una spiegazione didattica chiara e incoraggiante che illustra allo studente perché la risposta è corretta.',
        '7. Restituisci esattamente il numero di quesiti richiesto nel JSON e compila "topic" associando un argomento didattico sintetico e coerente con materia, classe ed eventuali documenti forniti.',
      ].join('\n');

  const promptLines = hasDoc
    ? [
        `Genera la verifica ESCLUSIVAMENTE a partire dai dati estratti dai documenti o link allegati:`,
        `- Destinatari e registro linguistico: ${ageProfile.audienceLabel} (${config.grade})`,
        `- Livello di difficoltà: ${config.difficulty}`,
        `- Numero esatto di quesiti: ${numQuestions}`,
        `- Tipologia quesiti: ${modeGuidance}`,
        config.customInstructions?.trim()
          ? `- Istruzioni di forma del docente: ${config.customInstructions.trim()}`
          : '- Istruzioni di forma: frasi chiare, concrete e adatte all’età.',
      ]
    : [
        `Prepara una verifica didattica completa con le seguenti specifiche:`,
        `- Materia scolastica selezionata: ${subjectName}`,
        `- Classe / Età degli studenti: ${ageProfile.audienceLabel} (${config.grade})`,
        hasTopic
          ? `- Argomento didattico specifico: "${config.topic.trim()}"`
          : `- Argomento didattico: coerente con ${subjectName} (${config.grade}).`,
        `- Livello di difficoltà: ${config.difficulty}`,
        `- Numero esatto di quesiti: ${numQuestions}`,
        `- Tipologia quesiti: ${modeGuidance}`,
        config.customInstructions?.trim()
          ? `- Istruzioni personalizzate del docente: ${config.customInstructions.trim()}`
          : '- Istruzioni personalizzate: linguaggio chiaro e lineare, adeguato esattamente alla classe.',
      ];

  const parts: Array<
    | { text: string }
    | { inlineData: { mimeType: string; data: string } }
  > = [];

  if (hasDoc) {
    if (extractedBundle) {
      promptLines.push(
        `\n--- DATI ESTRATTI DALLE FONTI ALLEGATE (UNICA BASE CONSENTITA) ---\nTitolo rilevato: ${extractedBundle.detectedTitle}\nArgomento rilevato: ${extractedBundle.detectedTopic}\n${extractedBundle.facts
          .map(
            (f, idx) =>
              `${idx + 1}. Dato: ${f.fact}\n   Domanda suggerita: ${f.questionPrompt}\n   Risposta esatta: ${f.correctAnswer}\n   Distrattori: ${(f.distractors || []).join(' | ')}\n   Affermazione V/F (${f.isTrue ? 'Vero' : 'Falso'}): ${f.trueFalseStatement}\n   Spiegazione: ${f.explanation}`
          )
          .join('\n')}\n--- FINE DATI ESTRATTI ---`
      );
    }

    const perDocTextBudget = Math.max(12000, Math.floor(60000 / docs.length));
    docs.forEach((doc, idx) => {
      if (doc.textContent?.trim()) {
        const label = doc.sourceUrl
          ? `PAGINA WEB ${idx + 1} (${doc.fileName} - ${doc.sourceUrl})`
          : `DOCUMENTO ${idx + 1} (${doc.fileName})`;
        promptLines.push(
          `\n--- INIZIO ${label} ---\n${doc.textContent.trim().slice(0, perDocTextBudget)}\n--- FINE ${label} ---`
        );
      }
      if (
        !extractedBundle &&
        doc.base64Data &&
        (doc.mimeType === 'application/pdf' || doc.mimeType.startsWith('image/'))
      ) {
        parts.push({
          inlineData: {
            mimeType: doc.mimeType,
            data: doc.base64Data,
          },
        });
      }
    });
  }

  const promptText = promptLines.join('\n');
  parts.push({ text: promptText });

  const generationSchema = {
    type: Type.OBJECT,
    properties: {
      title: {
        type: Type.STRING,
        description: 'Titolo formale della verifica scolastica in italiano.',
      },
      topic: {
        type: Type.STRING,
        description:
          'Argomento didattico sintetico della verifica associato alla materia e alla classe.',
      },
      instructions: {
        type: Type.STRING,
        description: 'Istruzioni chiare per gli alunni prima di iniziare.',
      },
      questions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            type: {
              type: Type.STRING,
              description: 'Uno tra: multiple_choice, true_false, open, column_calculation',
            },
            prompt: {
              type: Type.STRING,
              description: 'Testo della domanda in italiano.',
            },
            options: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description:
                '4 opzioni per multiple_choice, ["Vero", "Falso"] per true_false, [] per open e column_calculation.',
            },
            correctAnswerIndex: {
              type: Type.INTEGER,
              nullable: true,
              description:
                'Indice della risposta corretta (0..3 o 0..1) oppure null per open e column_calculation.',
            },
            correctAnswerText: {
              type: Type.STRING,
              description: 'Testo della risposta esatta, risultato numerico o risposta modello per le aperte.',
            },
            explanation: {
              type: Type.STRING,
              description: 'Spiegazione didattica che illustra perché la risposta è corretta.',
            },
            suggestedRubric: {
              type: Type.STRING,
              description: 'Criterio o rubrica di valutazione per il docente.',
            },
            columnCalculation: {
              type: Type.OBJECT,
              nullable: true,
              description:
                'Obbligatorio quando type === "column_calculation". Specifica dell’operazione da svolgere in colonna.',
              properties: {
                operator: {
                  type: Type.STRING,
                  description: 'Operatore matematico tra "+", "-", "×", ":"',
                },
                operands: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Operandi numerici in formato italiano (es. ["348", "175"]).',
                },
                result: {
                  type: Type.STRING,
                  description: 'Risultato esatto dell’operazione.',
                },
                remainder: {
                  type: Type.STRING,
                  nullable: true,
                  description: 'Resto intero eventuale per la divisione ":"',
                },
                showPlaceHeaders: {
                  type: Type.BOOLEAN,
                  nullable: true,
                  description: 'Mostra intestazioni posizionali uk, h, da, u.',
                },
                emptyGrid: {
                  type: Type.BOOLEAN,
                  nullable: true,
                  description: 'false per griglia precompilata con i numeri.',
                },
              },
            },
          },
          required: [
            'type',
            'prompt',
            'options',
            'correctAnswerText',
            'explanation',
            'suggestedRubric',
          ],
        },
      },
    },
    required: ['title', 'topic', 'instructions', 'questions'],
  };

  const callPrimaryModel = () =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: parts.length === 1 ? promptText : { parts },
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: generationSchema,
      },
    });

  const callLiteModel = () =>
    ai.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: parts.length === 1 ? promptText : { parts },
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: generationSchema,
      },
    });

  const { response, usedModel } = await generateWithResponsiveModel(
    callPrimaryModel,
    callLiteModel,
    'gemini-4-hydrogen',
    'gemini-3.1-flash-lite',
    9000
  );

  recordAiUsage(
    'quiz',
    hasDoc
      ? `Verifica da fonti (${docs.length})`
      : `Verifica: ${config.topic.trim() || subjectName}`,
    usedModel,
    response.usageMetadata
  );

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('EMPTY_GEMINI_RESPONSE');
  }

  const parsed = parseGeminiJsonSafe<{
    title?: string;
    topic?: string;
    instructions?: string;
    questions?: unknown[];
  }>(rawText);
  if (!parsed) {
    throw new Error('INVALID_GEMINI_JSON');
  }

  if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) {
    throw new Error('INVALID_GEMINI_QUESTIONS');
  }

  const docNameFallback = docs
    .map((d) => d.fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, 2)
    .join(' e ');
  const resolvedTopic = hasDoc
    ? parsed.topic?.trim() ||
      extractedBundle?.detectedTopic ||
      docNameFallback ||
      config.topic.trim() ||
      `${subjectName} (${config.grade})`
    : config.topic.trim() ||
      parsed.topic?.trim() ||
      docNameFallback ||
      `${subjectName} (${config.grade})`;

  const now = new Date().toISOString();
  const normalizedQuestions = normalizeGeminiQuestions(parsed.questions, {
    ...config,
    topic: resolvedTopic,
  });

  return {
    id: `quiz_${Date.now()}`,
    subject: config.subject,
    title:
      parsed.title?.trim() ||
      extractedBundle?.detectedTitle ||
      `Verifica: ${resolvedTopic}`,
    instructions:
      parsed.instructions?.trim() ||
      'Leggi con attenzione ogni domanda prima di rispondere. Tutte le domande (*) sono obbligatorie.',
    topic: resolvedTopic,
    grade: config.grade,
    difficulty: config.difficulty,
    createdAt: now,
    updatedAt: now,
    source: 'gemini',
    uppercaseMode: Boolean(config.uppercaseMode),
    questions: normalizedQuestions,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '35mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.get('/api/ai-usage', (_req, res) => {
    res.json(readAiUsageSummary());
  });

  app.post('/api/ai-usage/budget', (req, res) => {
    const rawBudget = (req.body as { budgetCredits?: unknown })?.budgetCredits;
    const summary = readAiUsageSummary();
    if (rawBudget === null || rawBudget === '' || rawBudget === undefined) {
      summary.budgetCredits = null;
      summary.remainingCredits = null;
    } else {
      const parsed = Math.round(Number(rawBudget));
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1000000) {
        res.status(400).json({ error: 'Inserisci un valore numerico valido per i crediti.' });
        return;
      }
      summary.budgetCredits = parsed;
      summary.remainingCredits = Math.max(0, parsed - summary.totalCalls);
    }
    summary.updatedAt = new Date().toISOString();
    writeAiUsageSummary(summary);
    res.json(summary);
  });

  app.post('/api/ai-usage/reset', (req, res) => {
    const resetBudget = Boolean((req.body as { resetBudget?: boolean })?.resetBudget);
    const current = readAiUsageSummary();
    const next = createEmptyAiUsageStore(resetBudget ? null : current.budgetCredits);
    writeAiUsageSummary(next);
    res.json(next);
  });

  app.get('/api/hosted-images/:imageFile', (req, res) => {
    const safeName = String(req.params.imageFile || '').replace(/[^a-zA-Z0-9._-]/g, '');
    if (!safeName || !safeName.startsWith('img_')) {
      res.status(404).end();
      return;
    }

    let entry = hostedImagesStore.get(safeName);
    if (!entry) {
      const diskPath = path.join(HOSTED_IMAGES_DIR, safeName);
      if (fs.existsSync(diskPath)) {
        try {
          const buffer = fs.readFileSync(diskPath);
          const ext = path.extname(safeName).toLowerCase();
          const mimeType =
            ext === '.jpg' || ext === '.jpeg'
              ? 'image/jpeg'
              : ext === '.gif'
                ? 'image/gif'
                : ext === '.webp'
                  ? 'image/webp'
                  : 'image/png';
          entry = { buffer, mimeType, createdAt: Date.now() };
          hostedImagesStore.set(safeName, entry);
        } catch {
          // ignore read error
        }
      }
    }

    if (!entry) {
      res.status(404).end();
      return;
    }

    res.setHeader('Content-Type', entry.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.send(entry.buffer);
  });

  type LoginAuthType = 'basic' | 'form' | 'sso' | 'unknown';

  interface SourceUrlCredentials {
    username?: string;
    password?: string;
    cookieHeader?: string;
    bearerToken?: string;
  }

  function applySetCookiesToJar(
    headers: Headers,
    cookieJar: Map<string, string>
  ): void {
    const rawSetCookies: string[] =
      typeof (headers as unknown as { getSetCookie?: () => string[] }).getSetCookie ===
      'function'
        ? (headers as unknown as { getSetCookie: () => string[] }).getSetCookie()
        : headers.get('set-cookie')
          ? [headers.get('set-cookie') as string]
          : [];
    for (const entry of rawSetCookies) {
      const firstPart = entry.split(';')[0] || '';
      const eqIdx = firstPart.indexOf('=');
      if (eqIdx > 0) {
        const key = firstPart.slice(0, eqIdx).trim();
        const val = firstPart.slice(eqIdx + 1).trim();
        if (key) cookieJar.set(key, val);
      }
    }
  }

  function serializeCookieJar(cookieJar: Map<string, string>): string {
    return Array.from(cookieJar.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }

  async function fetchWithCookieJar(
    initialUrl: string,
    initHeaders: Record<string, string>,
    cookieJar: Map<string, string>,
    method: 'GET' | 'POST' = 'GET',
    body?: string,
    maxRedirects = 6
  ): Promise<{ response: Response; finalUrl: string }> {
    let currentUrl = initialUrl;
    let currentMethod = method;
    let currentBody = body;

    for (let step = 0; step <= maxRedirects; step++) {
      const reqHeaders: Record<string, string> = {
        'User-Agent': 'Mozilla/5.0 (compatible; VerificaScuolaPrimaria/1.0)',
        Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9',
        'Accept-Language': 'it-IT,it;q=0.9,en;q=0.8',
        ...initHeaders,
      };
      const jarString = serializeCookieJar(cookieJar);
      if (jarString) {
        reqHeaders.Cookie = initHeaders.Cookie
          ? `${initHeaders.Cookie}; ${jarString}`
          : jarString;
      }

      const response = await fetch(currentUrl, {
        method: currentMethod,
        headers: reqHeaders,
        body: currentMethod === 'POST' ? currentBody : undefined,
        redirect: 'manual',
        signal: AbortSignal.timeout(12000),
      });

      applySetCookiesToJar(response.headers, cookieJar);

      if (
        response.status >= 300 &&
        response.status < 400 &&
        response.headers.get('location')
      ) {
        const nextLocation = response.headers.get('location') as string;
        const resolvedNext = new URL(nextLocation, currentUrl).toString();
        if (!isPublicHttpUrl(resolvedNext)) {
          return { response, finalUrl: resolvedNext };
        }
        currentUrl = resolvedNext;
        if (
          response.status === 301 ||
          response.status === 302 ||
          response.status === 303
        ) {
          currentMethod = 'GET';
          currentBody = undefined;
        }
        continue;
      }

      return { response, finalUrl: currentUrl };
    }

    const finalRes = await fetch(currentUrl, {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; VerificaScuolaPrimaria/1.0)',
        ...initHeaders,
        ...(serializeCookieJar(cookieJar)
          ? { Cookie: serializeCookieJar(cookieJar) }
          : {}),
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(12000),
    });
    return { response: finalRes, finalUrl: finalRes.url || currentUrl };
  }

  function inspectLoginWall(params: {
    status: number;
    wwwAuthenticate: string;
    requestedUrl: string;
    finalUrl: string;
    htmlBody: string;
    extractedText: string;
    pageTitle: string;
  }): {
    requiresLogin: boolean;
    authType: LoginAuthType;
    loginUrl: string;
    reason: string;
  } {
    const {
      status,
      wwwAuthenticate,
      requestedUrl,
      finalUrl,
      htmlBody,
      extractedText,
      pageTitle,
    } = params;

    const finalParsed = (() => {
      try {
        return new URL(finalUrl);
      } catch {
        return null;
      }
    })();
    const requestedParsed = (() => {
      try {
        return new URL(requestedUrl);
      } catch {
        return null;
      }
    })();

    const finalLower = finalUrl.toLowerCase();
    const requestedLower = requestedUrl.toLowerCase();
    const isSsoHost =
      /accounts\.google\.com|login\.microsoftonline\.com|login\.live\.com|auth0\.com|okta\.com|spid|idp\.|sts\.|adfs|keycloak|shibboleth|onelogin\.com|appleid\.apple\.com|login\.yahoo\.com/i.test(
        finalLower
      ) ||
      /accounts\.google\.com|login\.microsoftonline\.com|login\.live\.com|auth0\.com|okta\.com|spid|idp\.|sts\.|adfs|keycloak|shibboleth|onelogin\.com|appleid\.apple\.com|login\.yahoo\.com/i.test(
        requestedLower
      );
    const hasLoginPath =
      /\/(login|log-in|signin|sign-in|accedi|accesso|entra|auth|autenticazione|sso|saml|cas\/login|oauth|authorize|session\/new|wp-login\.php|users\/sign_in|areariservata|area-riservata|riservata)(?:[/?#]|$)/i.test(
        finalLower
      ) ||
      /\/(login|log-in|signin|sign-in|accedi|accesso|entra|auth|autenticazione|sso|saml|cas\/login|oauth|authorize|session\/new|wp-login\.php|users\/sign_in|areariservata|area-riservata|riservata)(?:[/?#]|$)/i.test(
        requestedLower
      );
    const redirectedToDifferentLogin =
      Boolean(finalParsed && requestedParsed && finalParsed.pathname !== requestedParsed.pathname) &&
      (hasLoginPath || isSsoHost);

    const hasPasswordInput =
      /<input\b[^>]*type\s*=\s*["']?password["']?/i.test(htmlBody);
    const metaRefreshLogin =
      /<meta\b[^>]*http-equiv\s*=\s*["']?refresh["']?[^>]*content\s*=\s*["'][^"']*(?:login|signin|accedi|auth|sso|accounts\.google|login\.microsoftonline)/i.test(
        htmlBody
      );
    const jsLoginRedirect =
      /(?:window\.location|location\.href|location\.replace)\s*(?:=|\()\s*["'][^"']*(?:login|signin|sign-in|accedi|auth|sso|accounts\.google|login\.microsoftonline)/i.test(
        htmlBody
      );
    const hasLoginTitle =
      /\b(login|log in|sign in|signin|accedi|accesso|autenticazione|area riservata|richiedi l['’]accesso|you need access|access denied|unauthorized)\b/i.test(
        pageTitle
      );
    const hasLoginForm =
      /<form\b[^>]*(?:id|name|class|action)\s*=\s*["'][^"']*(?:login|signin|sign-in|auth|accedi)[^"']*["']/i.test(
        htmlBody
      ) && /<input\b/i.test(htmlBody);
    const textLower = `${pageTitle} ${extractedText}`.toLowerCase();
    const htmlHeadSnippet =
      extractedText.length < 250 ? htmlBody.slice(0, 14000).toLowerCase() : '';
    const hasLoginKeywords =
      /\b(accedi|effettua l['’]accesso|area riservata|sign in|log in|login|autenticazione|sessione scaduta|password dimenticata|inserisci (?:le tue )?credenziali|inserire le credenziali|devi accedere|accesso richiesto|richiedi l['’]accesso|you need access|request access|ask the owner|sign in to your account|accedi al tuo account|continua con google|continue with google|sign in with google|accedi con google|accedi con microsoft|entra con spid|entra con cie|restricted area|unauthorized|access denied|area personale|registro elettronico|nome utente e password|codice utente)\b/i.test(
        `${textLower} ${htmlHeadSnippet}`
      );

    if (status === 401 || status === 407) {
      const authType: LoginAuthType = wwwAuthenticate.toLowerCase().includes('basic')
        ? 'basic'
        : hasPasswordInput
          ? 'form'
          : 'unknown';
      return {
        requiresLogin: true,
        authType,
        loginUrl: finalUrl,
        reason: 'Questa pagina richiede credenziali di accesso (HTTP 401).',
      };
    }

    if (
      status === 403 &&
      (hasPasswordInput || hasLoginKeywords || hasLoginTitle || isSsoHost || hasLoginPath)
    ) {
      return {
        requiresLogin: true,
        authType: isSsoHost ? 'sso' : hasPasswordInput ? 'form' : 'unknown',
        loginUrl: finalUrl,
        reason: 'L’accesso a questa pagina è protetto: scegli un account o inserisci le credenziali per importarla.',
      };
    }

    if (isSsoHost || redirectedToDifferentLogin || metaRefreshLogin || jsLoginRedirect || hasLoginPath) {
      return {
        requiresLogin: true,
        authType: isSsoHost ? 'sso' : hasPasswordInput ? 'form' : 'unknown',
        loginUrl: finalUrl,
        reason: isSsoHost
          ? 'Questa risorsa richiede l’accesso (account Google, Microsoft, SPID o portale scolastico).'
          : 'Questo indirizzo punta a una pagina di accesso protetta.',
      };
    }

    if (hasPasswordInput && (extractedText.length < 2500 || hasLoginKeywords || hasLoginTitle)) {
      return {
        requiresLogin: true,
        authType: 'form',
        loginUrl: finalUrl,
        reason: 'La pagina contiene un modulo di accesso con username e password.',
      };
    }

    if ((hasLoginTitle || hasLoginForm) && extractedText.length < 2500) {
      return {
        requiresLogin: true,
        authType: hasPasswordInput ? 'form' : 'sso',
        loginUrl: finalUrl,
        reason: 'La pagina richiede di selezionare un account o inserire le credenziali di accesso.',
      };
    }

    if (extractedText.length < 900 && hasLoginKeywords) {
      return {
        requiresLogin: true,
        authType: hasPasswordInput ? 'form' : 'unknown',
        loginUrl: finalUrl,
        reason: 'La pagina richiede l’accesso per visualizzare i contenuti completi.',
      };
    }

    return {
      requiresLogin: false,
      authType: 'unknown',
      loginUrl: finalUrl,
      reason: '',
    };
  }

  function extractHtmlLoginForm(
    htmlBody: string,
    pageUrl: string
  ): {
    actionUrl: string;
    method: 'GET' | 'POST';
    fields: Record<string, string>;
    usernameField: string;
    passwordField: string;
  } | null {
    const formMatches = htmlBody.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/gi);
    for (const match of formMatches) {
      const attrs = match[1] || '';
      const inner = match[2] || '';
      if (!/<input\b[^>]*type\s*=\s*["']?password["']?/i.test(inner)) continue;

      const actionMatch = attrs.match(/\baction\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const rawAction = actionMatch
        ? (actionMatch[1] ?? actionMatch[2] ?? actionMatch[3] ?? '').trim()
        : '';
      const actionUrl = rawAction ? new URL(rawAction, pageUrl).toString() : pageUrl;

      const methodMatch = attrs.match(/\bmethod\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const methodRaw = (
        methodMatch ? methodMatch[1] ?? methodMatch[2] ?? methodMatch[3] ?? 'POST' : 'POST'
      )
        .trim()
        .toUpperCase();
      const method: 'GET' | 'POST' = methodRaw === 'GET' ? 'GET' : 'POST';

      const fields: Record<string, string> = {};
      let usernameField = 'username';
      let passwordField = 'password';

      const inputMatches = inner.matchAll(/<input\b([^>]*)\/?>/gi);
      for (const inp of inputMatches) {
        const inpAttrs = inp[1] || '';
        const nameMatch = inpAttrs.match(/\bname\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
        const name = nameMatch ? (nameMatch[1] ?? nameMatch[2] ?? nameMatch[3] ?? '').trim() : '';
        if (!name) continue;
        const typeMatch = inpAttrs.match(/\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
        const inpType = (typeMatch ? typeMatch[1] ?? typeMatch[2] ?? typeMatch[3] ?? 'text' : 'text')
          .trim()
          .toLowerCase();
        const valMatch = inpAttrs.match(/\bvalue\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
        const val = valMatch ? (valMatch[1] ?? valMatch[2] ?? valMatch[3] ?? '') : '';

        if (inpType === 'password') {
          passwordField = name;
        } else if (
          inpType === 'email' ||
          inpType === 'text' ||
          /user|mail|login|account|nome|codice|id/i.test(name)
        ) {
          if (inpType !== 'hidden') usernameField = name;
        } else if (inpType === 'hidden' || inpType === 'submit') {
          fields[name] = val;
        }
      }

      return { actionUrl, method, fields, usernameField, passwordField };
    }
    return null;
  }

  async function extractUrlWithGeminiUrlContext(
    targetUrl: string
  ): Promise<{ title: string; text: string; requiresLogin?: boolean } | null> {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const runUrlExtract = (modelName: string) =>
      ai.models.generateContent({
        model: modelName,
        contents: `Leggi il contenuto della pagina web a questo indirizzo e riporta fedelmente in italiano tutto il testo informativo, i titoli, gli elenchi e i dati presenti: ${targetUrl}. Se la pagina richiede login/autenticazione e non mostra contenuti pubblici, rispondi esattamente "LOGIN_REQUIRED".`,
        config: {
          tools: [{ urlContext: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'Sei un estrattore di contenuti web. Se la pagina è protetta da login o area riservata, scrivi esattamente "LOGIN_REQUIRED". Altrimenti riporta esclusivamente il titolo della pagina (prima riga "Titolo: ...") seguito dal testo informativo effettivamente presente nella pagina web indicata.',
        },
      });

    let usedModel = 'gemini-4-hydrogen';
    let response;
    try {
      const res = await generateWithResponsiveModel(
        () => runUrlExtract('gemini-4-hydrogen'),
        () => runUrlExtract('gemini-3.1-flash-lite'),
        'gemini-4-hydrogen',
        'gemini-3.1-flash-lite',
        9000
      );
      response = res.response;
      usedModel = res.usedModel;
    } catch {
      return null;
    }

    recordAiUsage(
      'extraction',
      `Lettura link web (${new URL(targetUrl).hostname})`,
      usedModel,
      response.usageMetadata
    );

    const rawText = (response.text ?? '').trim();
    if (!rawText) return null;
    if (
      /^LOGIN_REQUIRED/i.test(rawText) ||
      (rawText.length < 800 &&
        /\b(devi effettuare l['’]accesso|richiede (?:il )?login|login required|sign in to continue|sign in|log in|area riservata|non posso accedere|cannot access|accedere con (?:il tuo )?account|autenticazione richiesta|credenziali richieste|pagina protetta)\b/i.test(
          rawText
        ))
    ) {
      return { title: '', text: '', requiresLogin: true };
    }
    if (rawText.length < 40) return null;

    const lines = rawText.split('\n');
    let title = '';
    let bodyText = rawText;
    if (/^titolo\s*:/i.test(lines[0] || '')) {
      title = lines[0].replace(/^titolo\s*:/i, '').trim();
      bodyText = lines.slice(1).join('\n').trim();
    }
    return {
      title: title.slice(0, 120),
      text: bodyText.slice(0, 60000),
    };
  }

  app.post('/api/source-url', async (req, res) => {
    const body = req.body as {
      url?: string;
      credentials?: SourceUrlCredentials;
      manualContent?: { title?: string; text?: string };
    };
    const rawInput = typeof body?.url === 'string' ? body.url.trim() : '';
    if (!rawInput) {
      res.status(400).json({ error: 'Inserisci l’indirizzo URL della pagina web.' });
      return;
    }

    const normalizedInput = /^https?:\/\//i.test(rawInput)
      ? rawInput
      : `https://${rawInput}`;
    const parsedUrl = isPublicHttpUrl(normalizedInput);
    if (!parsedUrl) {
      res.status(400).json({
        error: 'Indirizzo URL non valido. Inserisci un link pubblico http:// o https://.',
      });
      return;
    }

    // Se l'utente ha effettuato l'accesso nel browser e incollato il testo estratto
    if (body?.manualContent && typeof body.manualContent.text === 'string') {
      const manualText = body.manualContent.text.trim();
      if (manualText.length < 40) {
        res.status(422).json({
          error:
            'Incolla almeno 40 caratteri di testo dalla pagina dopo aver effettuato l’accesso.',
        });
        return;
      }
      const clippedText = manualText.slice(0, 60000);
      const fallbackName = `${parsedUrl.hostname}${parsedUrl.pathname !== '/' ? parsedUrl.pathname : ''}`;
      const displayName = (body.manualContent.title?.trim() || fallbackName).slice(0, 120);
      const doc: SourceDocumentPayload = {
        id: `web_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        fileName: displayName,
        mimeType: 'text/html',
        sizeBytes: Buffer.byteLength(clippedText, 'utf8'),
        textContent: clippedText,
        sourceUrl: parsedUrl.toString(),
      };
      res.json({ document: doc });
      return;
    }

    const creds = body?.credentials;
    const hasCredentials = Boolean(
      creds &&
        ((creds.username && creds.password) ||
          creds.cookieHeader?.trim() ||
          creds.bearerToken?.trim())
    );

    const tryGeminiFallback = async () => {
      if (hasCredentials) return null;
      const geminiExtracted = await extractUrlWithGeminiUrlContext(parsedUrl.toString());
      if (!geminiExtracted) return null;
      if (geminiExtracted.requiresLogin) {
        return { requiresLogin: true as const };
      }
      if (geminiExtracted.text.length < 40) return null;
      const fallbackName = `${parsedUrl.hostname}${parsedUrl.pathname !== '/' ? parsedUrl.pathname : ''}`;
      const displayName = (geminiExtracted.title || fallbackName).slice(0, 120);
      const doc: SourceDocumentPayload = {
        id: `web_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        fileName: displayName,
        mimeType: 'text/html',
        sizeBytes: Buffer.byteLength(geminiExtracted.text, 'utf8'),
        textContent: geminiExtracted.text,
        sourceUrl: parsedUrl.toString(),
      };
      return { document: doc };
    };

    try {
      const cookieJar = new Map<string, string>();
      const baseHeaders: Record<string, string> = {};
      if (creds?.cookieHeader?.trim()) {
        baseHeaders.Cookie = creds.cookieHeader.trim();
      }
      if (creds?.bearerToken?.trim()) {
        baseHeaders.Authorization = `Bearer ${creds.bearerToken.trim()}`;
      }

      let { response, finalUrl } = await fetchWithCookieJar(
        parsedUrl.toString(),
        baseHeaders,
        cookieJar
      );

      let rawBody = '';
      let contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (
        response.ok &&
        (!contentType ||
          contentType.includes('text/html') ||
          contentType.includes('application/xhtml+xml') ||
          contentType.includes('text/plain') ||
          contentType.includes('text/markdown'))
      ) {
        rawBody = (await response.text()).slice(0, 2_000_000);
      } else if (!response.ok) {
        rawBody = (await response.text().catch(() => '')).slice(0, 500_000);
      }

      let parsedBody =
        contentType.includes('text/plain') || contentType.includes('text/markdown')
          ? { title: '', text: rawBody.trim() }
          : extractReadableWebText(rawBody);

      let wall = inspectLoginWall({
        status: response.status,
        wwwAuthenticate: response.headers.get('www-authenticate') || '',
        requestedUrl: parsedUrl.toString(),
        finalUrl,
        htmlBody: rawBody,
        extractedText: parsedBody.text,
        pageTitle: parsedBody.title,
      });

      // Se l'utente ha fornito username/password nella finestra di accesso, prova l'autenticazione reale (Basic o HTML Form)
      if (wall.requiresLogin && creds?.username && creds?.password) {
        if (wall.authType === 'basic') {
          const basicToken = Buffer.from(
            `${creds.username}:${creds.password}`,
            'utf8'
          ).toString('base64');
          const retry = await fetchWithCookieJar(
            parsedUrl.toString(),
            { ...baseHeaders, Authorization: `Basic ${basicToken}` },
            cookieJar
          );
          response = retry.response;
          finalUrl = retry.finalUrl;
        } else {
          const formSpec = extractHtmlLoginForm(rawBody, finalUrl);
          if (formSpec && isPublicHttpUrl(formSpec.actionUrl)) {
            const payload = new URLSearchParams();
            for (const [k, v] of Object.entries(formSpec.fields)) {
              payload.set(k, v);
            }
            payload.set(formSpec.usernameField, creds.username);
            payload.set(formSpec.passwordField, creds.password);

            const submitUrl =
              formSpec.method === 'GET'
                ? `${formSpec.actionUrl}${formSpec.actionUrl.includes('?') ? '&' : '?'}${payload.toString()}`
                : formSpec.actionUrl;
            const loginRes = await fetchWithCookieJar(
              submitUrl,
              {
                ...baseHeaders,
                Referer: finalUrl,
                ...(formSpec.method === 'POST'
                  ? { 'Content-Type': 'application/x-www-form-urlencoded' }
                  : {}),
              },
              cookieJar,
              formSpec.method,
              formSpec.method === 'POST' ? payload.toString() : undefined
            );

            // Se dopo il POST non siamo stati già portati alla destinazione finale, richiama targetUrl con la sessione acquisita
            if (
              loginRes.finalUrl.replace(/\/+$/, '') !==
              parsedUrl.toString().replace(/\/+$/, '')
            ) {
              const postAuthFetch = await fetchWithCookieJar(
                parsedUrl.toString(),
                baseHeaders,
                cookieJar
              );
              response = postAuthFetch.response;
              finalUrl = postAuthFetch.finalUrl;
            } else {
              response = loginRes.response;
              finalUrl = loginRes.finalUrl;
            }
          }
        }

        contentType = (response.headers.get('content-type') || '').toLowerCase();
        rawBody = response.ok
          ? (await response.text().catch(() => '')).slice(0, 2_000_000)
          : (await response.text().catch(() => '')).slice(0, 500_000);
        parsedBody =
          contentType.includes('text/plain') || contentType.includes('text/markdown')
            ? { title: '', text: rawBody.trim() }
            : extractReadableWebText(rawBody);
        wall = inspectLoginWall({
          status: response.status,
          wwwAuthenticate: response.headers.get('www-authenticate') || '',
          requestedUrl: parsedUrl.toString(),
          finalUrl,
          htmlBody: rawBody,
          extractedText: parsedBody.text,
          pageTitle: parsedBody.title,
        });
      }

      if (wall.requiresLogin) {
        const loginTargetUrl = isPublicHttpUrl(wall.loginUrl)
          ? wall.loginUrl
          : parsedUrl.toString();
        res.status(401).json({
          requiresLogin: true,
          loginUrl: loginTargetUrl,
          siteName: new URL(loginTargetUrl).hostname,
          authType: wall.authType,
          error: hasCredentials
            ? 'Accesso non riuscito con le credenziali inserite (controlla username/password oppure usa "Accesso dal browser" se il sito usa Google, SPID o 2FA).'
            : wall.reason,
        });
        return;
      }

      if (!response.ok) {
        const aiResult = await tryGeminiFallback();
        if (aiResult && 'requiresLogin' in aiResult && aiResult.requiresLogin) {
          res.status(401).json({
            requiresLogin: true,
            loginUrl: parsedUrl.toString(),
            siteName: parsedUrl.hostname,
            authType: 'unknown',
            error: 'Questa pagina richiede l’accesso prima di poter essere letta.',
          });
          return;
        }
        if (aiResult && 'document' in aiResult) {
          res.json({ document: aiResult.document });
          return;
        }
        if (response.status === 403 || response.status === 401 || response.status === 407) {
          res.status(401).json({
            requiresLogin: true,
            loginUrl: parsedUrl.toString(),
            siteName: parsedUrl.hostname,
            authType: /google|microsoft|live\.com|spid|auth/i.test(parsedUrl.hostname)
              ? 'sso'
              : 'unknown',
            error:
              'L’accesso a questa pagina è protetto: scegli un account o inserisci le credenziali.',
          });
          return;
        }
        res.status(422).json({
          error: `Impossibile leggere la pagina web (risposta HTTP ${response.status}).`,
        });
        return;
      }

      if (!isPublicHttpUrl(finalUrl)) {
        res.status(400).json({ error: 'Reindirizzamento verso un indirizzo non consentito.' });
        return;
      }

      if (
        contentType &&
        !contentType.includes('text/html') &&
        !contentType.includes('application/xhtml+xml') &&
        !contentType.includes('text/plain') &&
        !contentType.includes('text/markdown')
      ) {
        res.status(422).json({
          error:
            'Questo link non punta a una pagina web testuale. Per file PDF o immagini usa il caricamento file.',
        });
        return;
      }

      const pageTitle = parsedBody.title;
      const extractedText = parsedBody.text;

      if (extractedText.length < 200) {
        const aiResult = await tryGeminiFallback();
        if (aiResult && 'requiresLogin' in aiResult && aiResult.requiresLogin) {
          res.status(401).json({
            requiresLogin: true,
            loginUrl: finalUrl,
            siteName: new URL(finalUrl).hostname,
            authType: 'unknown',
            error: 'Questa pagina richiede l’autenticazione per visualizzare i contenuti.',
          });
          return;
        }
        if (
          aiResult &&
          'document' in aiResult &&
          aiResult.document.textContent &&
          aiResult.document.textContent.length > extractedText.length
        ) {
          res.json({ document: aiResult.document });
          return;
        }
      }

      if (extractedText.length < 40) {
        const looksLikeProtectedOrJsShell =
          /<(script|form|input|noscript)\b/i.test(rawBody) ||
          /\b(google|microsoft|login|signin|auth|spid|registro|classroom|drive|docs|office|onedrive|sharepoint)\b/i.test(
            finalUrl
          );
        if (looksLikeProtectedOrJsShell) {
          const finalHost = new URL(finalUrl).hostname;
          const isKnownSsoDomain =
            /google\.|microsoft\.|live\.com|office\.|sharepoint\.|spid|argo|spaggiari|nuvola|axios/i.test(
              finalHost
            );
          res.status(401).json({
            requiresLogin: true,
            loginUrl: finalUrl,
            siteName: finalHost,
            authType: isKnownSsoDomain ? 'sso' : 'unknown',
            error: hasCredentials
              ? 'Accesso non riuscito con le credenziali inserite: verifica i dati oppure usa "Accesso dal browser".'
              : 'Questa pagina richiede l’accesso (o carica i contenuti dopo il login): scegli un account o inserisci le credenziali.',
          });
          return;
        }
        res.status(422).json({
          error:
            'La pagina non contiene testo leggibile sufficiente (potrebbe richiedere accesso o JavaScript).',
        });
        return;
      }

      const clippedText = extractedText.slice(0, 60000);
      const finalParsed = new URL(finalUrl);
      const fallbackName = `${finalParsed.hostname}${finalParsed.pathname !== '/' ? finalParsed.pathname : ''}`;
      const displayName = (pageTitle || fallbackName).slice(0, 120);

      const documentPayload: SourceDocumentPayload = {
        id: `web_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        fileName: displayName,
        mimeType: 'text/html',
        sizeBytes: Buffer.byteLength(clippedText, 'utf8'),
        textContent: clippedText,
        sourceUrl: finalUrl,
      };

      res.json({ document: documentPayload });
    } catch (err) {
      const aiResult = await tryGeminiFallback();
      if (aiResult && 'requiresLogin' in aiResult && aiResult.requiresLogin) {
        res.status(401).json({
          requiresLogin: true,
          loginUrl: parsedUrl.toString(),
          siteName: parsedUrl.hostname,
          authType: 'unknown',
          error: 'Questa pagina web richiede l’accesso prima di poter essere letta.',
        });
        return;
      }
      if (aiResult && 'document' in aiResult) {
        res.json({ document: aiResult.document });
        return;
      }
      const msg = err instanceof Error ? err.message : String(err);
      res.status(422).json({
        error: msg.toLowerCase().includes('timeout')
          ? 'Tempo scaduto durante la lettura della pagina web. Verifica il link e riprova.'
          : 'Impossibile raggiungere o leggere la pagina web indicata.',
      });
    }
  });

  app.post('/api/quiz/generate', async (req, res) => {
    const body = req.body as Partial<QuizConfig>;
    const rawTopic = typeof body?.topic === 'string' ? body.topic.trim() : '';

    const rawDocsInput: SourceDocumentPayload[] = [];
    if (Array.isArray(body?.sourceDocuments)) {
      for (const d of body.sourceDocuments) {
        if (
          d &&
          typeof d.fileName === 'string' &&
          (d.textContent?.trim() || d.base64Data)
        ) {
          rawDocsInput.push(d);
        }
      }
    }
    if (
      rawDocsInput.length === 0 &&
      body?.sourceDocument &&
      typeof body.sourceDocument.fileName === 'string' &&
      (body.sourceDocument.textContent?.trim() || body.sourceDocument.base64Data)
    ) {
      rawDocsInput.push(body.sourceDocument);
    }

    if (!rawTopic && rawDocsInput.length === 0) {
      res.status(400).json({
        error: 'Inserisci un argomento didattico oppure allega almeno un documento da cui generare la verifica.',
      });
      return;
    }

    const preparedDocs = await prepareSourceDocuments(rawDocsInput);

    const activeTypes = getActiveQuestionTypes({
      questionTypeMode: body.questionTypeMode || 'mista',
      selectedQuestionTypes: body.selectedQuestionTypes,
    });

    const config: QuizConfig = {
      subject: body.subject,
      topic: rawTopic,
      numQuestions: Math.max(1, Math.min(30, Number(body.numQuestions || 10))),
      grade: body.grade || 'Scuola Primaria',
      difficulty: body.difficulty || 'Medio',
      questionTypeMode: deriveQuestionTypeMode(activeTypes),
      selectedQuestionTypes: activeTypes,
      uppercaseMode: Boolean(body.uppercaseMode),
      customInstructions: String(body.customInstructions || ''),
      scoringGrid: {
        multipleChoicePoints: Number(body.scoringGrid?.multipleChoicePoints ?? 1),
        trueFalsePoints: Number(body.scoringGrid?.trueFalsePoints ?? 1),
        openQuestionPoints: Number(body.scoringGrid?.openQuestionPoints ?? 0),
        columnCalculationPoints: Number(body.scoringGrid?.columnCalculationPoints ?? 2),
      },
      sourceDocuments: preparedDocs.length > 0 ? preparedDocs : undefined,
    };

    try {
      const quiz = await generateQuizWithGemini(config);
      res.json({ quiz, source: 'gemini' });
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'UNKNOWN_ERROR';
      console.warn('[quiz/generate] Fallback activated:', reason);
      const hasReadableDocText = preparedDocs.some(
        (d) => typeof d.textContent === 'string' && d.textContent.trim().length >= 40
      );
      if (preparedDocs.length > 0 && !hasReadableDocText) {
        const quotaHit = isQuotaExhaustedError(err);
        res.status(quotaHit ? 429 : 422).json({
          error: quotaHit
            ? 'Quota giornaliera gratuita dell’IA Gemini esaurita e il file allegato è un’immagine o un PDF scansionato senza testo selezionabile. Carica un PDF con testo, un file Word (.docx) o un file .txt, oppure riprova più tardi.'
            : 'Impossibile estrarre testo leggibile dal file immagine o PDF scansionato allegato. Prova con un PDF con testo selezionabile, un file Word (.docx) o un file di testo (.txt).',
        });
        return;
      }
      const fallbackQuiz = generateFallbackQuiz(config);
      res.json({
        quiz: fallbackQuiz,
        source: 'fallback',
        fallbackNotice:
          preparedDocs.length > 0
            ? 'Verifica generata direttamente dal testo estratto dal documento allegato.'
            : 'Generazione completata con il motore didattico integrato di continuità.',
      });
    }
  });

  app.post('/api/forms/script', (req, res) => {
    const { quiz, teacherEmail, includeInteractiveDigitGrid } = req.body as {
      quiz?: QuizDocument;
      teacherEmail?: string;
      includeInteractiveDigitGrid?: boolean;
    };
    if (!quiz || !Array.isArray(quiz.questions)) {
      res.status(400).json({ error: 'Dati della verifica mancanti.' });
      return;
    }
    const useDigitGrid = includeInteractiveDigitGrid !== false;
    const origin = resolveServerOrigin(req);
    const quizForApi = prepareQuizWithHostedImages(quiz, origin);
    const quizForScript = prepareQuizForAppsScript(quiz, origin);
    const appsScriptCode = buildGoogleAppsScript(quizForScript, teacherEmail, {
      includeInteractiveDigitGrid: useDigitGrid,
    });
    const apiPayload = buildGoogleFormsApiPayload(quizForApi, {
      includeInteractiveDigitGrid: useDigitGrid,
    });
    res.json({ appsScriptCode, apiPayload });
  });

  app.post('/api/forms/create', async (req, res) => {
    const {
      quiz,
      teacherEmail,
      googleAccessToken,
      mode,
      includeInteractiveDigitGrid,
      requestedFormId,
    } = req.body as {
      quiz?: QuizDocument;
      teacherEmail?: string;
      googleAccessToken?: string;
      mode?: 'google' | 'local';
      includeInteractiveDigitGrid?: boolean;
      requestedFormId?: string;
    };

    if (!quiz || !Array.isArray(quiz.questions) || quiz.questions.length === 0) {
      res.status(400).json({ error: 'La verifica deve contenere almeno un quesito.' });
      return;
    }

    const useDigitGrid = includeInteractiveDigitGrid !== false;
    const origin = resolveServerOrigin(req);
    const quizForApi = prepareQuizWithHostedImages(quiz, origin);
    const quizForScript = prepareQuizForAppsScript(quiz, origin);
    const appsScriptCode = buildGoogleAppsScript(quizForScript, teacherEmail, {
      includeInteractiveDigitGrid: useDigitGrid,
    });
    const apiPayload = buildGoogleFormsApiPayload(quizForApi, {
      includeInteractiveDigitGrid: useDigitGrid,
    });

    const authHeader = req.headers.authorization;
    const bearerToken =
      typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')
        ? authHeader.slice(7).trim()
        : typeof googleAccessToken === 'string'
          ? googleAccessToken.trim()
          : '';

    if (mode !== 'local') {
      if (!bearerToken || bearerToken.length <= 20) {
        res.status(401).json({
          requiresReauth: true,
          error:
            'Collega prima il tuo account Google per creare il modulo direttamente in Google Moduli.',
        });
        return;
      }

      try {
        const createRes = await fetch('https://forms.googleapis.com/v1/forms', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${bearerToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(apiPayload.createBody),
        });

        if (!createRes.ok) {
          const errPayload = (await createRes.json().catch(() => ({}))) as {
            error?: { message?: string; status?: string };
          };
          const googleMsg = errPayload?.error?.message || `HTTP ${createRes.status}`;
          if (createRes.status === 401) {
            res.status(401).json({
              requiresReauth: true,
              error:
                'La sessione Google è scaduta. Accedi nuovamente con Google per generare il modulo.',
            });
            return;
          }
          res.status(createRes.status >= 400 && createRes.status < 500 ? 400 : 502).json({
            error: `Google Moduli ha rifiutato la creazione del modulo: ${googleMsg}`,
          });
          return;
        }

        const createdForm = (await createRes.json()) as {
          formId: string;
          responderUri?: string;
        };
        const safeFormId = encodeURIComponent(createdForm.formId.trim());

        let batchRes = await fetch(
          `https://forms.googleapis.com/v1/forms/${safeFormId}:batchUpdate`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${bearerToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(apiPayload.batchUpdateBody),
          }
        );

        let warning: string | undefined;

        if (!batchRes.ok) {
          const firstErr = (await batchRes.clone().json().catch(() => ({}))) as {
            error?: { message?: string };
          };
          console.warn(
            '[forms/create] Initial batchUpdate failed:',
            batchRes.status,
            firstErr?.error?.message || ''
          );

          const fallbackPayload = buildGoogleFormsApiPayload(quizForApi, {
            includeImages: false,
            includeInteractiveDigitGrid: useDigitGrid,
          });
          const hasImagesInOriginal =
            Array.isArray(apiPayload.batchUpdateBody.requests) &&
            Array.isArray(fallbackPayload.batchUpdateBody.requests) &&
            apiPayload.batchUpdateBody.requests.length >
              fallbackPayload.batchUpdateBody.requests.length;

          if (hasImagesInOriginal) {
            const retryRes = await fetch(
              `https://forms.googleapis.com/v1/forms/${safeFormId}:batchUpdate`,
              {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${bearerToken}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify(fallbackPayload.batchUpdateBody),
              }
            );
            if (retryRes.ok) {
              batchRes = retryRes;
              const hasColGrids = quiz.questions.some(
                (q) => q.type === 'column_calculation'
              );
              warning = hasColGrids
                ? 'Il modulo è stato creato su Google Moduli con griglia posizionale interattiva (0–9) e risposta autovalutata, ma Google non è riuscito a scaricare le immagini a quadretti da questo ambiente di anteprima protetto. Per inserire automaticamente anche le immagini PNG delle griglie a quadretti al 100%, usa la scheda "Alternativa Apps Script (.edu.it)" qui sotto!'
                : 'Il modulo è stato creato su Google Moduli, ma Google non è riuscito a scaricare automaticamente alcune immagini da questo ambiente protetto o da URL esterni. Per includere tutte le foto al 100%, usa la scheda "Alternativa Apps Script (.edu.it)" qui sotto (incorpora le foto direttamente nel modulo).';
            } else {
              batchRes = retryRes;
            }
          }

          if (!batchRes.ok && useDigitGrid) {
            const gridlessPayload = buildGoogleFormsApiPayload(quizForApi, {
              includeImages: false,
              includeInteractiveDigitGrid: false,
            });
            const gridlessRes = await fetch(
              `https://forms.googleapis.com/v1/forms/${safeFormId}:batchUpdate`,
              {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${bearerToken}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify(gridlessPayload.batchUpdateBody),
              }
            );
            if (gridlessRes.ok) {
              batchRes = gridlessRes;
              warning =
                'Il modulo è stato creato su Google Moduli con lo schema testuale incolonnato e la risposta autovalutata. Per includere le griglie grafiche e posizionali complete, usa "Alternativa Apps Script (.edu.it)" oppure "Modulo Web".';
            } else {
              batchRes = gridlessRes;
            }
          }
        }

        if (!batchRes.ok) {
          const batchErr = (await batchRes.json().catch(() => ({}))) as {
            error?: { message?: string };
          };
          console.error(
            '[forms/create] Final batchUpdate failed:',
            batchRes.status,
            batchErr?.error?.message || ''
          );
          res.status(502).json({
            error: `Modulo creato su Google Drive (${createdForm.formId}), ma errore nell'inserimento dei quesiti: ${batchErr?.error?.message || `HTTP ${batchRes.status}`}`,
          });
          return;
        }

        res.json({
          formId: createdForm.formId,
          title: quiz.title,
          editUrl: `https://docs.google.com/forms/d/${safeFormId}/edit`,
          responderUrl:
            createdForm.responderUri ||
            `https://docs.google.com/forms/d/${safeFormId}/viewform`,
          isSimulatedLocal: false,
          createdAt: new Date().toISOString(),
          appsScriptCode,
          apiPayloadPreview: apiPayload,
          ...(warning ? { warning } : {}),
        });
        return;
      } catch (oauthErr) {
        console.error('[forms/create] Google Forms API error:', oauthErr);
        res.status(502).json({
          error:
            oauthErr instanceof Error
              ? `Errore di connessione con Google Moduli: ${oauthErr.message}`
              : 'Impossibile comunicare con Google Moduli al momento.',
        });
        return;
      }
    }

    const safeRequestedId =
      typeof requestedFormId === 'string' &&
      /^[a-zA-Z0-9_-]{4,80}$/.test(requestedFormId.trim())
        ? requestedFormId.trim()
        : '';
    const formId =
      safeRequestedId ||
      `gm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const now = new Date().toISOString();
    const quizForLocalHost = prepareQuizWithHostedImages(quiz, origin, true);
    hostedFormsStore.set(formId, {
      formId,
      quiz: quizForLocalHost,
      teacherEmail: teacherEmail || 'balduino.montoneri@icsmontale.edu.it',
      createdAt: now,
    });
    persistHostedFormsStore();

    try {
      const emailKey = (
        teacherEmail || 'balduino.montoneri@icsmontale.edu.it'
      )
        .trim()
        .toLowerCase();
      const backups = readTeacherBackupsFile();
      const bucket = backups[emailKey] || {
        updatedAt: now,
        savedPresets: {},
        history: [],
      };
      const cleanQuiz = stripHeavySourceDocs(quizForLocalHost);
      const nextHistory = [
        cleanQuiz,
        ...(bucket.history || []).filter((q) => q.id !== cleanQuiz.id),
      ].slice(0, 120);
      backups[emailKey] = {
        updatedAt: now,
        savedPresets: bucket.savedPresets || {},
        history: nextHistory,
      };
      writeTeacherBackupsFile(backups);
    } catch {
      // ignore backup sync errors
    }

    const reqOrigin = resolveServerOrigin(req);
    const modulePath = `/modulo/${formId}`;

    res.json({
      formId,
      title: quiz.title,
      editUrl: `${reqOrigin}${modulePath}`,
      responderUrl: `${reqOrigin}${modulePath}`,
      isSimulatedLocal: true,
      createdAt: now,
      appsScriptCode,
      apiPayloadPreview: apiPayload,
    });
  });

  app.get('/api/forms/:formId', (req, res) => {
    const entry = hostedFormsStore.get(req.params.formId);
    if (!entry) {
      res.status(404).json({ error: 'Modulo non trovato o sessione scaduta.' });
      return;
    }
    res.json(entry);
  });

  const handleStandaloneLandingRequest = (
    req: express.Request,
    res: express.Response
  ) => {
    const rawId = String(req.params.formId || '').trim();
    if (!/^[a-zA-Z0-9_-]{4,128}$/.test(rawId)) {
      res.status(400).type('text/plain; charset=utf-8').send('Identificativo modulo non valido.');
      return;
    }
    const origin = resolveServerOrigin(req);
    const fallbackModuleUrl = `${origin}/modulo/${encodeURIComponent(rawId)}`;
    const entry = hostedFormsStore.get(rawId);

    const html = entry
      ? buildStandaloneLandingHtml(entry.quiz, entry.teacherEmail, {
          formId: rawId,
          fallbackModuleUrl,
          firestoreProjectId: firebasePublicConfig.projectId,
          firestoreDatabaseId: firebasePublicConfig.firestoreDatabaseId,
        })
      : buildStandaloneLandingShellHtml(
          rawId,
          firebasePublicConfig.projectId,
          firebasePublicConfig.firestoreDatabaseId,
          fallbackModuleUrl
        );

    res.setHeader('Cache-Control', 'no-store');
    res.type('text/html; charset=utf-8').send(html);
  };

  app.get('/apri/:formId', handleStandaloneLandingRequest);
  app.get('/api/forms/:formId/landing', handleStandaloneLandingRequest);

  let publicOriginCache: {
    candidate: string;
    live: boolean;
    checkedAt: number;
  } | null = null;

  app.get('/api/public-share-origin', async (req, res) => {
    const customOriginRaw =
      typeof req.query.customOrigin === 'string'
        ? req.query.customOrigin.trim()
        : '';
    if (customOriginRaw) {
      let parsedCustom: URL;
      try {
        parsedCustom = new URL(
          customOriginRaw.startsWith('http://') ||
            customOriginRaw.startsWith('https://')
            ? customOriginRaw
            : `https://${customOriginRaw}`
        );
      } catch {
        res.status(400).json({
          ok: false,
          isPublicOriginLive: false,
          error: 'Inserisci un indirizzo HTTPS valido (es. https://mia-app.run.app).',
        });
        return;
      }

      const hostLower = parsedCustom.hostname.toLowerCase();
      const isPrivateOrInvalidHost =
        parsedCustom.protocol !== 'https:' ||
        !hostLower.includes('.') ||
        hostLower === 'localhost' ||
        hostLower.startsWith('127.') ||
        hostLower.startsWith('10.') ||
        hostLower.startsWith('192.168.') ||
        hostLower.startsWith('169.254.') ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(hostLower) ||
        hostLower.endsWith('.local') ||
        hostLower.endsWith('.internal') ||
        hostLower.startsWith('ais-dev-');

      if (isPrivateOrInvalidHost) {
        res.status(400).json({
          ok: false,
          isPublicOriginLive: false,
          error:
            'Usa un indirizzo HTTPS pubblico esterno (non ais-dev o indirizzi locali).',
        });
        return;
      }

      try {
        const probe = await fetch(parsedCustom.origin, {
          method: 'HEAD',
          redirect: 'manual',
          signal: AbortSignal.timeout(3000),
        });
        const loc = probe.headers.get('location') || '';
        const requiresGoogleLogin =
          probe.status >= 300 &&
          probe.status < 400 &&
          loc.includes('accounts.google.com');
        const isLive = probe.status === 200 && !requiresGoogleLogin;
        res.json({
          ok: true,
          publicOrigin: parsedCustom.origin,
          statusCode: probe.status,
          requiresGoogleLogin,
          isPublicOriginLive: isLive,
          error: isLive
            ? undefined
            : requiresGoogleLogin
              ? 'Questo indirizzo richiede ancora il login Google (potrebbe bloccare i minori di 18 anni).'
              : probe.status === 404
                ? 'Indirizzo non ancora pubblicato (HTTP 404). Pubblica prima l’app da AI Studio o Cloud Run.'
                : `Il server ha risposto HTTP ${probe.status}.`,
        });
      } catch {
        res.json({
          ok: true,
          publicOrigin: parsedCustom.origin,
          statusCode: 0,
          requiresGoogleLogin: false,
          isPublicOriginLive: false,
          error: 'Impossibile raggiungere questo indirizzo pubblico.',
        });
      }
      return;
    }

    const envPublicOrigin = (process.env.PUBLIC_SHARE_ORIGIN || '')
      .trim()
      .replace(/\/+$/, '');
    if (envPublicOrigin.startsWith('https://')) {
      try {
        const parsedEnv = new URL(envPublicOrigin);
        if (!parsedEnv.hostname.startsWith('ais-dev-')) {
          res.json({
            currentOrigin: resolveServerOrigin(req),
            publicOrigin: parsedEnv.origin,
            candidatePublicOrigin: parsedEnv.origin,
            isDevHost: false,
            isPublicOriginLive: true,
          });
          return;
        }
      } catch {
        // ignore invalid PUBLIC_SHARE_ORIGIN
      }
    }

    const currentOrigin = resolveServerOrigin(req);
    let hostname = '';
    try {
      hostname = new URL(currentOrigin).hostname;
    } catch {
      hostname = '';
    }
    const isDevHost =
      hostname.startsWith('ais-dev-') ||
      hostname === 'localhost' ||
      hostname === '127.0.0.1';

    if (!isDevHost && currentOrigin.startsWith('https://')) {
      res.json({
        currentOrigin,
        publicOrigin: currentOrigin,
        candidatePublicOrigin: currentOrigin,
        isDevHost: false,
        isPublicOriginLive: true,
      });
      return;
    }

    const candidate = hostname.startsWith('ais-dev-')
      ? currentOrigin.replace('://ais-dev-', '://ais-pre-')
      : currentOrigin;

    let isPublicOriginLive = false;
    if (hostname.startsWith('ais-dev-')) {
      const now = Date.now();
      if (
        publicOriginCache &&
        publicOriginCache.candidate === candidate &&
        now - publicOriginCache.checkedAt < 30_000
      ) {
        isPublicOriginLive = publicOriginCache.live;
      } else {
        try {
          const checkRes = await fetch(candidate, {
            method: 'HEAD',
            redirect: 'manual',
            signal: AbortSignal.timeout(2500),
          });
          const locationHeader = checkRes.headers.get('location') || '';
          isPublicOriginLive =
            checkRes.status === 200 &&
            !locationHeader.includes('accounts.google.com');
        } catch {
          isPublicOriginLive = false;
        }
        publicOriginCache = {
          candidate,
          live: isPublicOriginLive,
          checkedAt: now,
        };
      }
    }

    res.json({
      currentOrigin,
      publicOrigin: isPublicOriginLive ? candidate : currentOrigin,
      candidatePublicOrigin: candidate,
      isDevHost,
      isPublicOriginLive,
    });
  });

  app.post('/api/chat', async (req, res) => {
    const {
      message,
      history,
      roleId,
      modelId,
      quizContext,
    } = req.body as {
      message?: string;
      history?: Array<{ role: 'user' | 'model'; text: string }>;
      roleId?: ChatRoleId;
      modelId?: ChatModelId;
      quizContext?: string;
    };

    if (!message || !message.trim()) {
      res.status(400).json({ error: 'Inserisci un messaggio per l’assistente.' });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(400).json({
        error:
          'Chiave API Gemini non configurata. Controlla la chiave nel pannello Settings > Secrets.',
      });
      return;
    }

    const roleInstructions: Record<ChatRoleId, string> = {
      designer:
        'Sei un Progettista di Verifiche Didattiche per la Scuola Primaria italiana. Aiuti i docenti a formulare quesiti chiari, distrattori efficaci, rubriche di valutazione e obiettivi conformi alle Indicazioni Nazionali.',
      bes_dsa:
        'Sei un Esperto di Didattica Inclusiva (BES e DSA) per la Scuola Primaria italiana. Adatti verifiche, consegne e testi ad alta leggibilità, suggerisci mappe, semplificazioni sintattiche e strategie compensative.',
      tutor:
        'Sei un Tutor Pedagogico per la Scuola Primaria. Crei spiegazioni chiare, analogie concrete, esempi quotidiani e feedback incoraggianti adatti a bambini tra i 6 e gli 11 anni.',
    };

    const chosenRole: ChatRoleId =
      roleId && roleId in roleInstructions ? roleId : 'designer';

    const allowedModels: ChatModelId[] = [
      'gemini-4-hydrogen',
      'gemini-3.1-flash-lite',
      'gemini-4-argon',
      'gemini-4-carbon',
    ];
    const requestedModel: ChatModelId =
      modelId && allowedModels.includes(modelId)
        ? modelId
        : 'gemini-4-hydrogen';

    const systemInstruction = [
      roleInstructions[chosenRole],
      'Rispondi sempre in italiano chiaro, pratico e ben strutturato per un insegnante.',
      quizContext?.trim()
        ? `Contesto della verifica su cui sta lavorando il docente:\n${quizContext.trim()}`
        : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const formattedHistory = Array.isArray(history)
      ? history
          .filter(
            (m) =>
              m &&
              (m.role === 'user' || m.role === 'model') &&
              typeof m.text === 'string' &&
              m.text.trim().length > 0
          )
          .map((m) => ({
            role: m.role,
            parts: [{ text: m.text }],
          }))
      : [];

    const runChat = async (targetModel: string) => {
      const chat = ai.chats.create({
        model: targetModel,
        history: formattedHistory,
        config: {
          systemInstruction,
        },
      });
      const response = await chat.sendMessage({ message: message.trim() });
      return {
        reply: (response.text ?? '').trim(),
        usageMetadata: response.usageMetadata,
      };
    };

    try {
      const chatOut = await runChat(requestedModel);
      recordAiUsage(
        'chat',
        `Assistente chat (${chosenRole})`,
        requestedModel,
        chatOut.usageMetadata
      );
      res.json({
        reply: chatOut.reply || 'Non ho ricevuto testo dalla risposta. Riprova.',
        modelUsed: requestedModel,
      });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      const isPaidKeyIssue =
        errMsg.includes('403') ||
        errMsg.includes('PERMISSION_DENIED') ||
        errMsg.includes('429') ||
        errMsg.includes('RESOURCE_EXHAUSTED');
      const isModelNotFound =
        errMsg.includes('404') || errMsg.includes('NOT_FOUND');

      if (
        (requestedModel === 'gemini-4-carbon' ||
          requestedModel === 'gemini-4-argon') &&
        isPaidKeyIssue
      ) {
        res.status(402).json({
          paidKeyRequired: true,
          error: `Il modello ${requestedModel} richiede una chiave API a pagamento attiva in Settings > Secrets. Puoi selezionare "Generale (gemini-4-hydrogen)" o "Veloce (gemini-3.1-flash-lite)" per continuare subito.`,
        });
        return;
      }

      if ((isModelNotFound || isPaidKeyIssue) && requestedModel === 'gemini-4-hydrogen') {
        try {
          const fallbackOut = await runChat('gemini-3.1-flash-lite');
          recordAiUsage(
            'chat',
            `Assistente chat (${chosenRole})`,
            'gemini-3.1-flash-lite',
            fallbackOut.usageMetadata
          );
          res.json({
            reply: fallbackOut.reply,
            modelUsed: 'gemini-3.1-flash-lite',
          });
          return;
        } catch {
          // continue to standard error
        }
      }

      if (errMsg.includes('API_KEY_INVALID') || errMsg.includes('403')) {
        res.status(403).json({
          error:
            'Chiave API Gemini non valida o autorizzazione negata. Verifica la chiave in Settings > Secrets.',
        });
        return;
      }

      res.status(500).json({
        error: `Errore nella chat Gemini: ${errMsg}`,
      });
    }
  });

  function sanitizeDidacticSvg(
    rawInput: string,
    width: number,
    height: number
  ): string | null {
    const cleaned = rawInput
      .replace(/```(?:svg|xml|html)?/gi, '')
      .replace(/```/g, '')
      .trim();
    const match = cleaned.match(/<svg[\s\S]*?<\/svg>/i);
    if (!match) return null;

    let svg = match[0]
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
      .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
      .replace(/<object[\s\S]*?<\/object>/gi, '')
      .replace(/<embed[\s\S]*?\/?>/gi, '')
      .replace(/<link[^>]*\/?>/gi, '')
      .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(
        /\s(?:xlink:)?href\s*=\s*("(?:\s*javascript:|https?:)[^"]*"|'(?:\s*javascript:|https?:)[^']*')/gi,
        ''
      )
      .replace(/\ssrc\s*=\s*("(?:\s*javascript:|https?:)[^"]*"|'(?:\s*javascript:|https?:)[^']*')/gi, '');

    if (!/\bxmlns\s*=/.test(svg)) {
      svg = svg.replace(/^<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
    }
    if (!/\bviewBox\s*=/.test(svg)) {
      svg = svg.replace(/^<svg\b/i, `<svg viewBox="0 0 ${width} ${height}"`);
    }
    return svg;
  }

  app.post('/api/images/generate', async (req, res) => {
    const {
      prompt,
      aspectRatio,
      imageSize,
      sourceImageBase64,
      sourceImageMimeType,
      previousSvg,
      grade,
      subject,
      topic,
      questionHints,
    } = req.body as {
      prompt?: string;
      aspectRatio?: ImageAspectRatio;
      imageSize?: ImageResolution;
      sourceImageBase64?: string;
      sourceImageMimeType?: string;
      previousSvg?: string;
      grade?: string;
      subject?: string;
      topic?: string;
      questionHints?: string[];
    };

    const hasContextMeta = Boolean(grade?.trim() || subject?.trim() || topic?.trim());
    if ((!prompt || !prompt.trim()) && !hasContextMeta) {
      res.status(400).json({
        error: 'Inserisci una descrizione per creare o modificare l’immagine.',
      });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(400).json({
        error:
          'Chiave API Gemini non configurata nel pannello Settings > Secrets. Verifica la configurazione per utilizzare il laboratorio immagini.',
      });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const allowedRatios: ImageAspectRatio[] = ['1:1', '4:3', '16:9', '3:4'];
    const finalRatio: ImageAspectRatio =
      aspectRatio && allowedRatios.includes(aspectRatio) ? aspectRatio : '4:3';
    const finalSize: ImageResolution = imageSize === '2K' ? '2K' : '1K';

    const ratioDims: Record<ImageAspectRatio, { width: number; height: number }> = {
      '4:3': { width: 1200, height: 900 },
      '16:9': { width: 1280, height: 720 },
      '1:1': { width: 1000, height: 1000 },
      '3:4': { width: 900, height: 1200 },
    };
    const dims = ratioDims[finalRatio];

    const ageProfile = hasContextMeta
      ? resolveCanvasAgeProfile(grade, subject, topic || prompt)
      : null;

    const systemInstruction = [
      'Sei un illustratore grafico didattico esperto per la Scuola Italiana (Infanzia, Primaria e Secondaria di I grado).',
      'Generi illustrazioni vettoriali SVG di altissima qualità editoriale, ricche di profondità visiva, palette armonica e immediatamente riconoscibili sull’argomento richiesto.',
      ageProfile
        ? `TARGET ETÀ E STILE OBBLIGATORIO (${ageProfile.audienceLabel}): ${ageProfile.artDirectionPrompt}`
        : '',
      `Regole tecniche obbligatorie per l'SVG:`,
      `1. Usa rigorosamente <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dims.width} ${dims.height}" width="${dims.width}" height="${dims.height}">.`,
      '2. Costruisci una scena stratificata: (a) sfondo sfumato o ambiente tematico come primo <rect> / livello di fondo, (b) elementi di contesto coerenti col tema, (c) soggetto principale centrato e ben proporzionato con luci, ombre morbide (<defs><linearGradient>/<radialGradient>) e dettagli riconoscibili. Evita forme geometriche vuote o libri generici non attinenti al tema!',
      ageProfile && (ageProfile.bandId === 'infanzia' || ageProfile.bandId === 'primaria_1')
        ? '3. Età 3-7 anni: NON inserire frasi o scritte lunghe; prediligi narrazione puramente visiva, forme morbide e colori caldi (eventualmente al massimo 1 sola parola in stampatello grande ben distanziata).'
        : '3. Eventuali etichette testuali (<text>) devono essere pochissime, in italiano corretto, ben distanziate dagli elementi grafici, leggibili (dimensione >= 20px, font-family="Arial, Helvetica, sans-serif") e mai sovrapposte o tagliate fuori dal viewBox.',
      '4. NON inserire mai <script>, <foreignObject>, immagini esterne http/https o attributi evento onclick/onload.',
      '5. Restituisci esclusivamente JSON valido conforme allo schema con "svg" (il codice SVG completo) e "note" (breve descrizione in italiano di ciò che è stato disegnato).',
    ]
      .filter(Boolean)
      .join('\n');

    const isEditing = Boolean(
      (sourceImageBase64 && sourceImageMimeType) || previousSvg?.trim()
    );

    const effectivePromptText =
      prompt && prompt.trim()
        ? prompt.trim()
        : buildAgeAndTopicImagePrompt({
            grade,
            subject,
            topic,
            questionPrompts: questionHints,
          });

    const extraTopicContext =
      hasContextMeta && prompt && prompt.trim()
        ? buildAgeAndTopicImagePrompt({
            grade,
            subject,
            topic,
            questionPrompts: questionHints,
          })
        : '';

    const userPrompt = isEditing
      ? [
          `Richiesta di modifica del docente: "${effectivePromptText}"`,
          `Proporzioni richieste: ${finalRatio} (viewBox 0 0 ${dims.width} ${dims.height}).`,
          previousSvg?.trim()
            ? `Ecco il codice SVG attuale da modificare preservando la struttura coerente e applicando con precisione le modifiche richieste:\n${previousSvg.trim().slice(0, 28000)}`
            : 'Osserva con attenzione l’immagine di riferimento allegata e ricrea una versione vettoriale didattica pulita che applichi esattamente le modifiche richieste dal docente.',
        ].join('\n\n')
      : [
          `Crea un'illustrazione didattica completa, tematica e curata per questa richiesta:`,
          `"${effectivePromptText}"`,
          extraTopicContext,
          `Formato richiesto: ${finalRatio} (viewBox 0 0 ${dims.width} ${dims.height}).`,
          'Cura composizione, armonia cromatica, chiarezza scolastica e margini interni equilibrati (almeno 40px dai bordi).',
        ]
          .filter(Boolean)
          .join('\n\n');

    const parts: Array<
      { text: string } | { inlineData: { data: string; mimeType: string } }
    > = [];

    if (sourceImageBase64 && sourceImageMimeType) {
      parts.push({
        inlineData: {
          data: sourceImageBase64,
          mimeType: sourceImageMimeType,
        },
      });
    }
    parts.push({ text: userPrompt });

    const imageSvgSchema = {
      type: Type.OBJECT,
      properties: {
        svg: {
          type: Type.STRING,
          description: `Codice SVG completo e valido con viewBox="0 0 ${dims.width} ${dims.height}" pronto per essere mostrato in un tag img.`,
        },
        note: {
          type: Type.STRING,
          description: 'Breve nota descrittiva in italiano sull’illustrazione creata.',
        },
      },
      required: ['svg', 'note'],
    };

    const callSvgModel = (modelName: string) =>
      ai.models.generateContent({
        model: modelName,
        contents: parts.length === 1 ? userPrompt : { parts },
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          responseMimeType: 'application/json',
          responseSchema: imageSvgSchema,
        },
      });

    try {
      const { response, usedModel: modelUsed } = await generateWithResponsiveModel(
        () => callSvgModel('gemini-4-hydrogen'),
        () =>
          ai.models.generateContent({
            model: 'gemini-3.1-flash-lite',
            contents: parts.length === 1 ? userPrompt : { parts },
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: imageSvgSchema,
            },
          }),
        'gemini-4-hydrogen',
        'gemini-3.1-flash-lite',
        16000
      );

      recordAiUsage(
        'image',
        isEditing ? 'Modifica immagine didattica' : 'Nuova immagine didattica',
        modelUsed,
        response.usageMetadata
      );

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({
          error:
            'Il modello Gemini non ha restituito contenuti per questa descrizione. Prova a riformulare la richiesta.',
        });
        return;
      }

      let rawSvg = '';
      let assistantNote = '';
      try {
        const parsed = JSON.parse(rawText) as { svg?: string; note?: string };
        rawSvg = parsed.svg ?? '';
        assistantNote = parsed.note ?? '';
      } catch {
        rawSvg = rawText;
      }

      const sanitizedSvg = sanitizeDidacticSvg(rawSvg, dims.width, dims.height);
      if (!sanitizedSvg) {
        res.status(502).json({
          error:
            'Impossibile generare una grafica SVG valida per questo prompt. Prova con una descrizione più concreta.',
        });
        return;
      }

      const svgBase64 = Buffer.from(sanitizedSvg, 'utf-8').toString('base64');
      const svgDataUrl = `data:image/svg+xml;base64,${svgBase64}`;

      res.json({
        svg: sanitizedSvg,
        imageDataUrl: svgDataUrl,
        note: assistantNote.trim(),
        modelUsed,
        dimensions: {
          width: dims.width,
          height: dims.height,
          scale: finalSize === '2K' ? 2 : 1,
        },
      });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      if (errMsg.includes('429') || errMsg.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error:
            'Limite temporaneo di richieste raggiunto sul servizio gratuito Gemini. Attendi qualche secondo e riprova.',
        });
        return;
      }
      if (
        errMsg.includes('403') ||
        errMsg.includes('PERMISSION_DENIED') ||
        errMsg.includes('API_KEY_INVALID')
      ) {
        res.status(403).json({
          error:
            'Chiave API Gemini non valida o autorizzazione negata. Verifica la chiave nel pannello Settings > Secrets.',
        });
        return;
      }

      res.status(500).json({
        error: `Errore nella generazione dell’immagine: ${errMsg}`,
      });
    }
  });

  app.post('/api/canvas/generate', async (req, res) => {
    const body = req.body as {
      grade?: string;
      subject?: string;
      topic?: string;
      quizTitle?: string;
      difficulty?: QuizConfig['difficulty'];
      numQuestions?: number;
      uppercaseMode?: boolean;
      customInstructions?: string;
      existingQuestions?: QuizQuestion[];
      sourceDocuments?: SourceDocumentPayload[];
    };

    const grade = (body?.grade || 'Scuola Primaria').trim();
    const subject = (body?.subject || 'Scuola Primaria').trim();
    const rawTopic = (body?.topic || '').trim();
    const requestedQuizTitle = (body?.quizTitle || '').trim();
    const difficulty: QuizConfig['difficulty'] =
      body?.difficulty === 'Facile' || body?.difficulty === 'Difficile'
        ? body.difficulty
        : 'Medio';
    const requestedNumQuestions =
      Array.isArray(body?.existingQuestions) && body.existingQuestions.length > 0
        ? body.existingQuestions.length
        : Number(body?.numQuestions || 8);
    const targetNumQuestions = Math.max(
      1,
      Math.min(30, requestedNumQuestions)
    );
    const uppercaseMode = Boolean(body?.uppercaseMode);
    const rawCanvasDocs = Array.isArray(body?.sourceDocuments)
      ? body.sourceDocuments.filter(
          (d) => d && typeof d.fileName === 'string' && (d.textContent?.trim() || d.base64Data)
        )
      : [];
    const docs =
      rawCanvasDocs.length > 0 ? await prepareSourceDocuments(rawCanvasDocs) : [];

    const hasCanvasDocs = docs.length > 0;
    const docTopicLabel = docs
      .map((d) => d.fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim())
      .filter(Boolean)
      .slice(0, 2)
      .join(' e ');

    const effectiveTopic = hasCanvasDocs
      ? docTopicLabel || rawTopic || `${subject} (${grade})`
      : rawTopic || docTopicLabel || `${subject} (${grade})`;

    const ageProfile = resolveCanvasAgeProfile(grade, subject, effectiveTopic);
    const iconPool = selectIconsForTopicAndSubject(subject, effectiveTopic);
    const validIconIds = new Set<string>(CANVAS_ICON_CATALOG.map((i) => i.id));
    const safeIcon = (candidate: unknown, fallbackIdx = 0): CanvasIconId =>
      typeof candidate === 'string' && validIconIds.has(candidate)
        ? (candidate as CanvasIconId)
        : iconPool[fallbackIdx % iconPool.length];

    const buildFallbackCanvasDraft = (): CanvasActivityDraft => {
      const baseQs: QuizQuestion[] =
        !hasCanvasDocs &&
        Array.isArray(body?.existingQuestions) &&
        body.existingQuestions.length > 0
          ? body.existingQuestions.slice(0, targetNumQuestions)
          : generateFallbackQuiz({
              subject,
              topic: effectiveTopic,
              numQuestions: targetNumQuestions,
              grade,
              difficulty,
              questionTypeMode: 'mista',
              selectedQuestionTypes: ['multiple_choice', 'true_false'],
              uppercaseMode,
              customInstructions: body?.customInstructions || '',
              sourceDocuments: hasCanvasDocs ? docs : undefined,
              scoringGrid: {
                multipleChoicePoints: 1,
                trueFalsePoints: 1,
                openQuestionPoints: 0,
              },
            }).questions;

      const editableQs: CanvasEditableQuestion[] = baseQs.map((q, idx) => ({
        ...q,
        options: [...q.options],
        enabled: true,
        iconId: iconPool[idx % iconPool.length],
      }));

      const matchingPairs = buildDefaultMatchingPairs(
        baseQs,
        subject,
        effectiveTopic
      );
      const title = requestedQuizTitle || effectiveTopic || `${subject} — ${ageProfile.shortGradeLabel}`;
      return {
        title,
        subtitle: title,
        grade,
        subject,
        topic: effectiveTopic,
        ageRangeLabel: ageProfile.ageRangeLabel,
        missionHook: ageProfile.missionDefaultHook,
        sceneImageUrl: buildFallbackTopicSceneSvg({
          title,
          topic: effectiveTopic,
          subject,
          grade,
          profile: ageProfile,
        }),
        sceneImageCaption: effectiveTopic,
        cardRadius: ageProfile.cardRadius,
        promptFontSize: ageProfile.promptFontSize,
        optionFontSize: ageProfile.optionFontSize,
        praiseMessages: ageProfile.praiseMessages,
        retryMessages: ageProfile.retryMessages,
        completionHeadline: ageProfile.completionHeadline,
        headerIconId: iconPool[0],
        defaultMode: ageProfile.recommendedMode,
        theme: 'classic_blue',
        fontStyle: 'standard',
        uppercaseMode,
        shuffleQuestions: false,
        enableParticles: true,
        questions: editableQs,
        matchingPairs,
        wordPuzzles: buildDefaultWordPuzzles(
          baseQs,
          matchingPairs,
          subject,
          effectiveTopic
        ),
      };
    };

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.json({
        draft: buildFallbackCanvasDraft(),
        ageProfile,
        source: 'fallback',
        imageSource: 'fallback',
      });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const allowedThemes: CanvasThemeId[] = [
      'classic_blue',
      'chalkboard',
      'warm_paper',
      'high_contrast',
    ];
    const allowedModes: CanvasActivityMode[] = [
      'quiz_arcade',
      'matching_pairs',
      'wheel_challenge',
      'word_guess',
    ];

    const existingSummary =
      Array.isArray(body?.existingQuestions) && body.existingQuestions.length > 0
        ? body.existingQuestions
            .slice(0, 12)
            .map(
              (q, i) =>
                `${i + 1}. [${q.type}] ${q.prompt} -> ${q.correctAnswerText}`
            )
            .join('\n')
        : '';

    const docContext = docs
      .filter((d) => d.textContent?.trim())
      .map(
        (d, idx) =>
          `--- FONTE ${idx + 1} (${d.fileName}) ---\n${(d.textContent || '').trim().slice(0, 18000)}`
      )
      .join('\n\n');

    const canvasSystemInstruction = [
      'Sei un game designer didattico e illustratore pedagogico esperto per la scuola italiana.',
      `Devi creare un'attività interattiva HTML5 Canvas coinvolgente, su misura per: ${ageProfile.audienceLabel}.`,
      hasCanvasDocs
        ? 'MODALITÀ SOLO FONTI ALLEGATE: il docente ha caricato documenti o link. Usa l’IA SOLO per estrarre i dati da quelle fonti e genera tutti i quesiti, le coppie abbinate e Parola Misteriosa ESCLUSIVAMENTE da ciò che è contenuto nelle fonti allegate, senza aggiungere nozioni esterne (ignora eventuali temi non presenti nelle fonti).'
        : `Materia: "${subject}". Argomento: "${effectiveTopic}". Difficoltà: "${difficulty}".`,
      `Regole pedagogiche per questa età (${ageProfile.ageRangeLabel}): ${ageProfile.pedagogyPrompt}`,
      'DIVIETO ASSOLUTO DI DOMANDE META-TESTUALI: NON scrivere MAI frasi come "Le informazioni della verifica devono fare riferimento esclusivo al contenuto di...", "Nell’ambito di ... qual è lo scopo principale nello studio dell’argomento..." o domande generiche sul metodo di studio. Formula solo quesiti concreti e adatti all’età.',
      `Regole di stile visivo consigliato: ${ageProfile.visualStyleLabel}.`,
      `Icone disponibili (usa SOLO questi ID esatti): ${Array.from(validIconIds).join(', ')}.`,
      'Regole tecniche obbligatorie:',
      `1. Crea esattamente ${targetNumQuestions} quesiti interattivi (prevalentemente multiple_choice a 4 opzioni brevi e true_false, con eventuale max 1 open) con testi e opzioni concisi e perfetti per uno schermo LIM/tablet; varia sempre correctAnswerIndex (0..3) tra le domande e alterna affermazioni vere e false nei true_false.`,
      '2. Ogni quesito deve avere "explanation" breve e incoraggiante adatta all’età.',
      `3. Crea esattamente ${targetNumQuestions} "matchingPairs" (coppie da abbinare per Abbina Coppie, una per ciascun quesito) brevi e coinvolgenti: left (max 45 caratteri) e right (max 40 caratteri) così stanno comodi nelle card del Canvas!`,
      `4. Crea esattamente ${targetNumQuestions} "wordPuzzles" per Parola Misteriosa (uno per ciascun quesito): "word" è UNA SOLA PAROLA in MAIUSCOLO senza spazi né accenti (4-11 lettere A-Z), "hint" è un indizio chiaro adatto all’età e "iconId".`,
      '5. Scrivi "missionHook" (frase breve e accattivante di apertura adatta all’età), "completionHeadline", 3 brevi "praiseMessages" e 3 "retryMessages" calibrati all’età.',
      '6. Scegli "defaultMode" più coinvolgente e adatto all’età e all’argomento; imposta sempre "theme" su "classic_blue" e "fontStyle" su "standard".',
    ].join('\n');

    const canvasPromptParts: string[] = hasCanvasDocs
      ? [
          `Progetta l'attività interattiva Canvas per ${ageProfile.audienceLabel} ricavando titolo, parole chiave e tutti i contenuti ESCLUSIVAMENTE dai seguenti documenti o link allegati:`,
          body?.customInstructions?.trim()
            ? `Indicazioni di forma del docente: ${body.customInstructions.trim()}`
            : '',
          docContext
            ? `Fonti allegate:\n${docContext}`
            : 'Leggi integralmente i file PDF/immagini allegati.',
        ].filter(Boolean)
      : [
          `Progetta l'attività interattiva Canvas su "${effectiveTopic}" (${subject}) per ${ageProfile.audienceLabel}.`,
          body?.customInstructions?.trim()
            ? `Indicazioni extra docente: ${body.customInstructions.trim()}`
            : '',
          existingSummary
            ? `Quesiti della verifica di partenza (adattali nel registro linguistico, nella lunghezza e nel gioco per ${ageProfile.ageRangeLabel} mantenendone il valore didattico):\n${existingSummary}`
            : '',
        ].filter(Boolean);

    const canvasBinaryParts = docs
      .filter(
        (d) =>
          d.base64Data &&
          (d.mimeType === 'application/pdf' || d.mimeType.startsWith('image/'))
      )
      .map((d) => ({
        inlineData: {
          mimeType: d.mimeType,
          data: d.base64Data as string,
        },
      }));

    const canvasSchema = {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        missionHook: { type: Type.STRING },
        defaultMode: { type: Type.STRING },
        theme: { type: Type.STRING },
        fontStyle: { type: Type.STRING },
        headerIconId: { type: Type.STRING },
        completionHeadline: { type: Type.STRING },
        praiseMessages: { type: Type.ARRAY, items: { type: Type.STRING } },
        retryMessages: { type: Type.ARRAY, items: { type: Type.STRING } },
        sceneCaption: { type: Type.STRING },
        questions: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              type: { type: Type.STRING },
              prompt: { type: Type.STRING },
              options: { type: Type.ARRAY, items: { type: Type.STRING } },
              correctAnswerIndex: { type: Type.INTEGER, nullable: true },
              correctAnswerText: { type: Type.STRING },
              explanation: { type: Type.STRING },
              iconId: { type: Type.STRING },
            },
            required: ['type', 'prompt', 'options', 'correctAnswerText', 'explanation'],
          },
        },
        matchingPairs: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              left: { type: Type.STRING },
              right: { type: Type.STRING },
              leftIconId: { type: Type.STRING },
              rightIconId: { type: Type.STRING },
            },
            required: ['left', 'right'],
          },
        },
        wordPuzzles: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              word: { type: Type.STRING },
              hint: { type: Type.STRING },
              iconId: { type: Type.STRING },
            },
            required: ['word', 'hint'],
          },
        },
      },
      required: [
        'title',
        'missionHook',
        'defaultMode',
        'theme',
        'fontStyle',
        'questions',
        'matchingPairs',
        'wordPuzzles',
      ],
    };

    const svgDims = { width: 800, height: 600 };
    const svgSystemInstruction = [
      'Sei un illustratore grafico didattico esperto per la scuola italiana.',
      'Generi illustrazioni vettoriali SVG di qualità editoriale, ricche di dettagli tematici e calibrate ESATTAMENTE sullo stile visivo della fascia d’età.',
      `STILE OBBLIGATORIO PER ${ageProfile.audienceLabel} (${ageProfile.visualStyleLabel}): ${ageProfile.artDirectionPrompt}`,
      `Regole tecniche: usa <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgDims.width} ${svgDims.height}" width="${svgDims.width}" height="${svgDims.height}">.`,
      'Costruisci una scena stratificata con sfondo sfumato (<defs><linearGradient>/<radialGradient>), ambientazione e soggetto principale concreto e inerente all’argomento (evita libri generici o forme astratte scollegate), margini interni >= 36px.',
      ageProfile.bandId === 'infanzia' || ageProfile.bandId === 'primaria_1'
        ? 'Età 3-7 anni: NON inserire testo scritto lungo o didascalie complesse; comunica con immagini immediate, forme morbide e colori caldi.'
        : 'Eventuali etichette <text> devono essere pochissime, in italiano corretto, ben distanziate e MAI sovrapposte. Nessuno script o URL esterno.',
    ].join('\n');

    const questionFocusHints = Array.isArray(body?.existingQuestions)
      ? body.existingQuestions
          .slice(0, 4)
          .map((q) => q.prompt?.trim())
          .filter((p): p is string => Boolean(p))
      : [];

    const svgUserPrompt = [
      buildAgeAndTopicImagePrompt({
        grade,
        subject,
        topic: effectiveTopic,
        questionPrompts: questionFocusHints,
      }),
      docContext
        ? `Contenuto di riferimento dalle fonti:\n${docContext.slice(0, 1200)}`
        : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const svgSchema = {
      type: Type.OBJECT,
      properties: {
        svg: { type: Type.STRING },
        note: { type: Type.STRING },
      },
      required: ['svg', 'note'],
    };

    const generateActivityJson = async () => {
      const promptText = canvasPromptParts.join('\n\n');
      const contentsPayload =
        canvasBinaryParts.length > 0
          ? { parts: [...canvasBinaryParts, { text: promptText }] }
          : promptText;
      const runPrimaryCall = () =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: contentsPayload,
          config: {
            systemInstruction: canvasSystemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: canvasSchema,
          },
        });
      const runLiteCall = () =>
        ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: contentsPayload,
          config: {
            systemInstruction: canvasSystemInstruction,
            responseMimeType: 'application/json',
            responseSchema: canvasSchema,
          },
        });
      const { response: result, usedModel } = await generateWithResponsiveModel(
        runPrimaryCall,
        runLiteCall,
        'gemini-4-hydrogen',
        'gemini-3.1-flash-lite',
        9000
      );
      recordAiUsage(
        'canvas',
        `Attività Canvas: ${effectiveTopic}`,
        usedModel,
        result.usageMetadata
      );
      return result;
    };

    const generateSceneSvg = async () => {
      const runPrimarySvgCall = () =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: svgUserPrompt,
          config: {
            systemInstruction: svgSystemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
            responseMimeType: 'application/json',
            responseSchema: svgSchema,
          },
        });
      const runLiteSvgCall = () =>
        ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: svgUserPrompt,
          config: {
            systemInstruction: svgSystemInstruction,
            responseMimeType: 'application/json',
            responseSchema: svgSchema,
          },
        });
      const { response: result, usedModel } = await generateWithResponsiveModel(
        runPrimarySvgCall,
        runLiteSvgCall,
        'gemini-4-hydrogen',
        'gemini-3.1-flash-lite',
        15000
      );
      recordAiUsage(
        'canvas',
        `Scena Canvas: ${effectiveTopic}`,
        usedModel,
        result.usageMetadata
      );
      return result;
    };

    const [jsonSettled, svgSettled] = await Promise.allSettled([
      generateActivityJson(),
      generateSceneSvg(),
    ]);

    let draft: CanvasActivityDraft;
    let sourceUsed: 'gemini' | 'fallback' = 'fallback';

    if (jsonSettled.status === 'fulfilled' && jsonSettled.value.text?.trim()) {
      try {
        const parsed = parseGeminiJsonSafe<{
          title?: string;
          missionHook?: string;
          defaultMode?: string;
          theme?: string;
          fontStyle?: string;
          headerIconId?: string;
          completionHeadline?: string;
          praiseMessages?: string[];
          retryMessages?: string[];
          sceneCaption?: string;
          questions?: Array<Record<string, unknown>>;
          matchingPairs?: Array<Record<string, unknown>>;
          wordPuzzles?: Array<Record<string, unknown>>;
        }>(jsonSettled.value.text.trim());
        if (!parsed) {
          throw new Error('CANVAS_JSON_PARSE_FAILED');
        }

        const rawQs = Array.isArray(parsed.questions) ? parsed.questions : [];
        const normalizedQs = normalizeGeminiQuestions(rawQs, {
          subject,
          topic: parsed.title?.trim() || effectiveTopic,
          numQuestions: targetNumQuestions,
          grade,
          difficulty,
          questionTypeMode: 'mista',
          selectedQuestionTypes: ['multiple_choice', 'true_false'],
          uppercaseMode,
          customInstructions: body?.customInstructions || '',
          sourceDocuments: hasCanvasDocs ? docs : undefined,
          scoringGrid: {
            multipleChoicePoints: 1,
            trueFalsePoints: 1,
            openQuestionPoints: 0,
          },
        });

        const canvasQuestions: CanvasEditableQuestion[] = normalizedQs.map(
          (q, idx) => ({
            ...q,
            enabled: true,
            iconId: safeIcon(rawQs[idx]?.iconId, idx),
          })
        );

        const expectedItemCount = canvasQuestions.length;
        const rawPairs = Array.isArray(parsed.matchingPairs)
          ? parsed.matchingPairs
          : [];
        const cleanPairs: CanvasMatchingPair[] = rawPairs
          .filter(
            (p) =>
              p &&
              typeof p.left === 'string' &&
              p.left.trim() &&
              typeof p.right === 'string' &&
              p.right.trim()
          )
          .slice(0, expectedItemCount)
          .map((p, idx) => ({
            id: `pair_ai_${Date.now()}_${idx}`,
            left: String(p.left).trim(),
            right: String(p.right).trim(),
            leftIconId: safeIcon(p.leftIconId, idx),
            rightIconId: safeIcon(p.rightIconId, idx + 1),
          }));

        const fallbackPairs = buildDefaultMatchingPairs(
          normalizedQs,
          subject,
          effectiveTopic
        );
        const finalPairs: CanvasMatchingPair[] =
          cleanPairs.length >= expectedItemCount
            ? cleanPairs.slice(0, expectedItemCount)
            : [
                ...cleanPairs,
                ...fallbackPairs.slice(cleanPairs.length, expectedItemCount),
              ];

        const rawWords = Array.isArray(parsed.wordPuzzles)
          ? parsed.wordPuzzles
          : [];
        const seenWords = new Set<string>();
        const cleanWords: CanvasWordPuzzle[] = [];
        rawWords.forEach((wp, idx) => {
          if (cleanWords.length >= expectedItemCount) return;
          if (!wp || typeof wp.word !== 'string' || typeof wp.hint !== 'string')
            return;
          const cleanW = normalizePuzzleWord(wp.word);
          const cleanH = wp.hint.trim();
          if (!cleanW || !cleanH || seenWords.has(cleanW)) return;
          seenWords.add(cleanW);
          cleanWords.push({
            id: `word_ai_${Date.now()}_${idx}`,
            word: cleanW,
            hint: cleanH,
            category: effectiveTopic,
            iconId: safeIcon(wp.iconId, idx),
          });
        });

        const fallbackWords = buildDefaultWordPuzzles(
          normalizedQs,
          finalPairs,
          subject,
          effectiveTopic
        );
        const finalWordPuzzles: CanvasWordPuzzle[] = [...cleanWords];
        for (const fw of fallbackWords) {
          if (finalWordPuzzles.length >= expectedItemCount) break;
          if (!seenWords.has(fw.word)) {
            seenWords.add(fw.word);
            finalWordPuzzles.push(fw);
          }
        }
        for (let fi = 0; finalWordPuzzles.length < expectedItemCount && fi < fallbackWords.length; fi++) {
          finalWordPuzzles.push({
            ...fallbackWords[fi],
            id: `${fallbackWords[fi].id}_pad_${finalWordPuzzles.length}`,
          });
        }

        const chosenMode: CanvasActivityMode = allowedModes.includes(
          parsed.defaultMode as CanvasActivityMode
        )
          ? (parsed.defaultMode as CanvasActivityMode)
          : ageProfile.recommendedMode;
        const chosenTheme: CanvasThemeId = 'classic_blue';
        const chosenFont: CanvasFontId = 'standard';

        const resolvedServerTitle =
          requestedQuizTitle ||
          parsed.title?.trim() ||
          effectiveTopic ||
          `${subject} — ${ageProfile.shortGradeLabel}`;

        draft = {
          title: resolvedServerTitle,
          subtitle: resolvedServerTitle,
          grade,
          subject,
          topic: effectiveTopic,
          ageRangeLabel: ageProfile.ageRangeLabel,
          missionHook:
            parsed.missionHook?.trim() || ageProfile.missionDefaultHook,
          sceneImageCaption:
            parsed.sceneCaption?.trim() || effectiveTopic,
          cardRadius: ageProfile.cardRadius,
          promptFontSize: ageProfile.promptFontSize,
          optionFontSize: ageProfile.optionFontSize,
          praiseMessages:
            Array.isArray(parsed.praiseMessages) &&
            parsed.praiseMessages.length > 0
              ? parsed.praiseMessages.map((s) => String(s).trim()).filter(Boolean)
              : ageProfile.praiseMessages,
          retryMessages:
            Array.isArray(parsed.retryMessages) &&
            parsed.retryMessages.length > 0
              ? parsed.retryMessages.map((s) => String(s).trim()).filter(Boolean)
              : ageProfile.retryMessages,
          completionHeadline:
            parsed.completionHeadline?.trim() || ageProfile.completionHeadline,
          headerIconId: safeIcon(parsed.headerIconId, 0),
          defaultMode: chosenMode,
          theme: chosenTheme,
          fontStyle: chosenFont,
          uppercaseMode,
          shuffleQuestions: false,
          enableParticles: true,
          questions: canvasQuestions,
          matchingPairs: finalPairs,
          wordPuzzles: finalWordPuzzles.slice(0, expectedItemCount),
        };
        sourceUsed = 'gemini';
      } catch (parseErr) {
        console.warn('[canvas/generate] JSON parse fallback:', parseErr);
        draft = buildFallbackCanvasDraft();
      }
    } else {
      draft = buildFallbackCanvasDraft();
    }

    let imageSource: 'gemini' | 'fallback' = 'fallback';
    if (svgSettled.status === 'fulfilled' && svgSettled.value.text?.trim()) {
      const parsedSvg = parseGeminiJsonSafe<{
        svg?: string;
        note?: string;
      }>(svgSettled.value.text.trim());
      if (parsedSvg) {
        const sanitized = sanitizeDidacticSvg(
          parsedSvg.svg || '',
          svgDims.width,
          svgDims.height
        );
        if (sanitized) {
          draft.sceneImageUrl = svgToDataUrl(sanitized);
          if (parsedSvg.note?.trim()) {
            draft.sceneImageCaption = parsedSvg.note.trim();
          }
          imageSource = 'gemini';
        }
      }
    }

    if (!draft.sceneImageUrl) {
      draft.sceneImageUrl = buildFallbackTopicSceneSvg({
        title: draft.title,
        topic: effectiveTopic,
        subject,
        grade,
        profile: ageProfile,
      });
    }

    res.json({
      draft,
      ageProfile,
      source: sourceUsed,
      imageSource,
    });
  });

  app.get('/api/teacher-backup', (req, res) => {
    const requestedEmail = String(req.query.email || '')
      .trim()
      .toLowerCase();
    const backups = readTeacherBackupsFile();

    const mergedSavedPresets: Record<string, SavedPresetEntry> = {};
    const historyMap = new Map<string, QuizDocument>();

    // First collect requested email entries so they take priority, then other profiles
    const orderedKeys = Object.keys(backups).sort((a, b) => {
      if (a === requestedEmail) return -1;
      if (b === requestedEmail) return 1;
      return (backups[b]?.updatedAt || '').localeCompare(
        backups[a]?.updatedAt || ''
      );
    });

    for (const key of orderedKeys) {
      const bucket = backups[key];
      if (!bucket) continue;
      for (const [pid, entry] of Object.entries(bucket.savedPresets || {})) {
        if (
          entry &&
          entry.presetId &&
          entry.preset &&
          entry.quiz &&
          Array.isArray(entry.quiz.questions) &&
          !mergedSavedPresets[pid]
        ) {
          mergedSavedPresets[pid] = entry;
        }
      }
      for (const q of bucket.history || []) {
        if (q && q.id && Array.isArray(q.questions) && !historyMap.has(q.id)) {
          historyMap.set(q.id, q);
        }
      }
    }

    for (const formEntry of hostedFormsStore.values()) {
      if (
        formEntry?.quiz?.id &&
        Array.isArray(formEntry.quiz.questions) &&
        !historyMap.has(formEntry.quiz.id)
      ) {
        historyMap.set(formEntry.quiz.id, formEntry.quiz);
      }
    }

    res.json({
      savedPresets: mergedSavedPresets,
      history: Array.from(historyMap.values()),
    });
  });

  app.post('/api/teacher-backup', (req, res) => {
    const {
      email = 'balduino.montoneri@icsmontale.edu.it',
      savedPresets,
      history,
      deletePresetIds,
      deleteQuizIds,
      wipeAll,
    } = req.body as {
      email?: string;
      savedPresets?: Record<string, SavedPresetEntry>;
      history?: QuizDocument[];
      deletePresetIds?: string[];
      deleteQuizIds?: string[];
      wipeAll?: boolean;
    };

    if (wipeAll === true) {
      hostedFormsStore.clear();
      writeTeacherBackupsFile({});
      res.json({ ok: true, wiped: true });
      return;
    }

    const emailKey = String(email || 'ospite').trim().toLowerCase() || 'ospite';
    const backups = readTeacherBackupsFile();
    const now = new Date().toISOString();

    if (
      (Array.isArray(deletePresetIds) && deletePresetIds.length > 0) ||
      (Array.isArray(deleteQuizIds) && deleteQuizIds.length > 0)
    ) {
      const delPresetSet = new Set(deletePresetIds || []);
      const delQuizSet = new Set(deleteQuizIds || []);

      for (const key of Object.keys(backups)) {
        const bucket = backups[key];
        if (!bucket) continue;
        const nextSaved: Record<string, SavedPresetEntry> = {};
        for (const [pid, entry] of Object.entries(bucket.savedPresets || {})) {
          if (
            delPresetSet.has(pid) ||
            delPresetSet.has(entry.presetId) ||
            delQuizSet.has(entry.quiz.id)
          ) {
            continue;
          }
          nextSaved[pid] = entry;
        }
        bucket.savedPresets = nextSaved;
        bucket.history = (bucket.history || []).filter(
          (q) =>
            !delQuizSet.has(q.id) &&
            !(q.presetId && delPresetSet.has(q.presetId))
        );
        bucket.updatedAt = now;
      }

      for (const [formId, formEntry] of hostedFormsStore.entries()) {
        if (
          delQuizSet.has(formEntry.quiz.id) ||
          (formEntry.quiz.presetId && delPresetSet.has(formEntry.quiz.presetId))
        ) {
          hostedFormsStore.delete(formId);
        }
      }

      writeTeacherBackupsFile(backups);
      res.json({ ok: true });
      return;
    }

    const existing = backups[emailKey] || {
      updatedAt: now,
      savedPresets: {},
      history: [],
    };

    const nextSaved: Record<string, SavedPresetEntry> = {
      ...(existing.savedPresets || {}),
    };
    if (savedPresets && typeof savedPresets === 'object') {
      for (const [pid, entry] of Object.entries(savedPresets)) {
        if (
          entry &&
          entry.presetId &&
          entry.preset &&
          entry.quiz &&
          Array.isArray(entry.quiz.questions)
        ) {
          nextSaved[pid] = {
            ...entry,
            quiz: stripHeavySourceDocs(entry.quiz),
          };
        }
      }
    }

    const historyMap = new Map<string, QuizDocument>();
    if (Array.isArray(history)) {
      for (const q of history) {
        if (q && q.id && Array.isArray(q.questions)) {
          historyMap.set(q.id, stripHeavySourceDocs(q));
        }
      }
    }
    for (const q of existing.history || []) {
      if (q && q.id && Array.isArray(q.questions) && !historyMap.has(q.id)) {
        historyMap.set(q.id, q);
      }
    }

    backups[emailKey] = {
      updatedAt: now,
      savedPresets: nextSaved,
      history: Array.from(historyMap.values()).slice(0, 120),
    };

    writeTeacherBackupsFile(backups);
    res.json({
      ok: true,
      savedCount: Object.keys(nextSaved).length,
      historyCount: backups[emailKey].history.length,
    });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
