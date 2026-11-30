import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type {
  CustomTopicGroupsStore,
  QuizDocument,
  QuizPreset,
  QuizQuestion,
  SavedPresetEntry,
  TeacherAccount,
} from '../types.ts';
import { auth, db, handleFirestoreError, OperationType } from './firebase.ts';

const MAX_INLINE_IMAGE_LEN = 240_000;
const ensuredWorkspaceUids = new Set<string>();

export function toSafeFirestoreId(raw: string, fallbackPrefix = 'doc'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 110);
  if (cleaned) return cleaned;
  return `${fallbackPrefix}_${Date.now().toString(36)}`;
}

function isSafeFirestoreDocId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{1,128}$/.test(id);
}

function isPermissionDeniedError(err: unknown): boolean {
  const code = (err as { code?: string })?.code;
  const msg = err instanceof Error ? err.message : String(err);
  return (
    code === 'permission-denied' ||
    msg.includes('Missing or insufficient permissions') ||
    msg.includes('PERMISSION_DENIED')
  );
}

function clampString(val: unknown, maxLen: number): string {
  const s = typeof val === 'string' ? val : String(val ?? '');
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function sanitizeImageUrl(raw?: string): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('blob:')) return undefined;
  if (trimmed.startsWith('data:') && trimmed.length > MAX_INLINE_IMAGE_LEN) {
    return undefined;
  }
  return trimmed.length <= 250_000 ? trimmed : undefined;
}

function sanitizeQuestionForFirestore(q: QuizQuestion): Record<string, unknown> {
  const cleanImg = sanitizeImageUrl(q.imageUrl);
  const cleanVid = sanitizeImageUrl(q.videoUrl);
  const rawType = q.type as string;
  const safeType =
    rawType === 'column_calculation' ? 'open' : q.type || 'multiple_choice';
  const out: Record<string, unknown> = {
    id: clampString(q.id || `q_${Date.now()}`, 128),
    type: safeType,
    prompt: clampString(q.prompt || '', 3000),
    required: Boolean(q.required ?? true),
    points: typeof q.points === 'number' && Number.isFinite(q.points) ? q.points : 1,
    options: Array.isArray(q.options)
      ? q.options.slice(0, 12).map((o) => clampString(o, 1000))
      : [],
    correctAnswerIndex:
      typeof q.correctAnswerIndex === 'number' ? q.correctAnswerIndex : null,
    correctAnswerText: clampString(q.correctAnswerText || '', 3000),
    explanation: clampString(q.explanation || '', 3000),
    suggestedRubric: clampString(q.suggestedRubric || '', 3000),
  };
  if (cleanImg) out.imageUrl = cleanImg;
  if (q.imageCaption) out.imageCaption = clampString(q.imageCaption, 500);
  if (cleanVid) out.videoUrl = cleanVid;
  if (q.videoCaption) out.videoCaption = clampString(q.videoCaption, 500);
  return out;
}

function sanitizePresetForFirestore(
  preset: QuizPreset,
  safePresetId: string
): Record<string, unknown> {
  const cleanConfig: Record<string, unknown> = {};
  if (preset.config && typeof preset.config === 'object') {
    if (preset.config.subject !== undefined)
      cleanConfig.subject = clampString(preset.config.subject, 120);
    if (preset.config.topic !== undefined)
      cleanConfig.topic = clampString(preset.config.topic, 300);
    if (preset.config.numQuestions !== undefined)
      cleanConfig.numQuestions = Number(preset.config.numQuestions) || 5;
    if (preset.config.grade !== undefined)
      cleanConfig.grade = clampString(preset.config.grade, 120);
    if (preset.config.difficulty !== undefined)
      cleanConfig.difficulty = clampString(preset.config.difficulty, 40);
    if (preset.config.questionTypeMode !== undefined)
      cleanConfig.questionTypeMode = clampString(preset.config.questionTypeMode, 40);
    if (Array.isArray(preset.config.selectedQuestionTypes))
      cleanConfig.selectedQuestionTypes = preset.config.selectedQuestionTypes.slice(0, 6);
    if (preset.config.uppercaseMode !== undefined)
      cleanConfig.uppercaseMode = Boolean(preset.config.uppercaseMode);
    if (preset.config.customInstructions !== undefined)
      cleanConfig.customInstructions = clampString(
        preset.config.customInstructions,
        2000
      );
  }

  const out: Record<string, unknown> = {
    id: safePresetId,
    label: clampString(preset.label || 'Verifica', 500),
    category: clampString(preset.category || 'Scienze', 120),
    subject: clampString(preset.subject || 'Primaria', 120),
    description: clampString(preset.description || preset.label || 'Verifica', 2000),
    config: cleanConfig,
  };
  if (preset.topicGroup) {
    out.topicGroup = clampString(preset.topicGroup, 200);
  }
  return out;
}

function sanitizeQuizForFirestore(
  quiz: QuizDocument,
  safePresetId: string
): Record<string, unknown> {
  const cleanCover = sanitizeImageUrl(quiz.coverImageUrl);
  const out: Record<string, unknown> = {
    id: clampString(quiz.id || safePresetId, 128),
    presetId: safePresetId,
    title: clampString(quiz.title || 'Verifica', 500),
    instructions: clampString(quiz.instructions || '', 5000),
    topic: clampString(quiz.topic || quiz.title || 'Argomento', 300),
    grade: clampString(quiz.grade || 'Scuola Primaria', 120),
    difficulty: clampString(quiz.difficulty || 'Medio', 40),
    uppercaseMode: Boolean(quiz.uppercaseMode),
    createdAt: clampString(quiz.createdAt || new Date().toISOString(), 64),
    updatedAt: clampString(quiz.updatedAt || new Date().toISOString(), 64),
    source: quiz.source === 'fallback' ? 'fallback' : 'gemini',
    questions: (Array.isArray(quiz.questions) ? quiz.questions : [])
      .slice(0, 50)
      .map(sanitizeQuestionForFirestore),
  };
  if (quiz.subject) out.subject = clampString(quiz.subject, 120);
  if (cleanCover) out.coverImageUrl = cleanCover;
  return out;
}

function cleanStringMap(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof k === 'string' && typeof v === 'string') {
      out[k] = clampString(v, 300);
    }
  }
  return out;
}

function cleanStringArrayMap(raw: unknown): Record<string, string[]> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof k === 'string' && Array.isArray(v)) {
      out[k] = v
        .filter((x): x is string => typeof x === 'string')
        .slice(0, 200)
        .map((x) => clampString(x, 200));
    }
  }
  return out;
}

function cleanNestedStringMap(
  raw: unknown
): Record<string, Record<string, string>> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, Record<string, string>> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof k === 'string' && v && typeof v === 'object' && !Array.isArray(v)) {
      out[k] = cleanStringMap(v);
    }
  }
  return out;
}

function sanitizeTopicGroupsStore(
  store: CustomTopicGroupsStore
): Record<string, unknown> {
  const cleanStrArr = (arr: unknown, maxItems: number): string[] =>
    Array.isArray(arr)
      ? arr
          .filter((x): x is string => typeof x === 'string')
          .slice(0, maxItems)
          .map((x) => clampString(x, 200))
      : [];

  return {
    customGroupsByScope: cleanStringArrayMap(store.customGroupsByScope),
    renamedGroupsByScope: cleanNestedStringMap(store.renamedGroupsByScope),
    hiddenGroupsByScope: cleanStringArrayMap(store.hiddenGroupsByScope),
    presetGroupOverrides: cleanStringMap(store.presetGroupOverrides),
    hiddenPresetIds: cleanStrArr(store.hiddenPresetIds, 500),
    permanentlyDeletedPresetIds: cleanStrArr(
      store.permanentlyDeletedPresetIds,
      500
    ),
    customGrades: cleanStrArr(store.customGrades, 100),
    renamedGrades: cleanStringMap(store.renamedGrades),
    hiddenGrades: cleanStrArr(store.hiddenGrades, 100),
    gradeOrder: cleanStrArr(store.gradeOrder, 100),
    presetGradeOverrides: cleanStringMap(store.presetGradeOverrides),
    customSubjects: cleanStrArr(store.customSubjects, 100),
    renamedSubjects: cleanStringMap(store.renamedSubjects),
    hiddenSubjects: cleanStrArr(store.hiddenSubjects, 100),
    subjectOrder: cleanStrArr(store.subjectOrder, 100),
    presetSubjectOverrides: cleanStringMap(store.presetSubjectOverrides),
  };
}

export async function ensureTeacherWorkspace(
  user: User,
  account: TeacherAccount
): Promise<void> {
  if (!user.emailVerified) return;
  const uid = user.uid;
  const workspacePath = `users/${uid}`;
  const workspaceRef = doc(db, 'users', uid);

  try {
    const existingSnap = await getDoc(workspaceRef);
    const displayName = clampString(
      user.displayName || account.name || 'Docente',
      160
    );
    const school = clampString(account.school || 'I.C.S. Montale', 160);

    if (!existingSnap.exists()) {
      await setDoc(workspaceRef, {
        uid,
        ownerUid: uid,
        displayName,
        school,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingData = existingSnap.data();
      if (!existingData?.createdAt || existingData?.ownerUid !== uid) {
        await deleteDoc(workspaceRef);
        await setDoc(workspaceRef, {
          uid,
          ownerUid: uid,
          displayName,
          school,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(workspaceRef, {
          displayName,
          school,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, workspacePath);
  }

  const profilePath = `users/${uid}/private/profile`;
  const profileRef = doc(db, 'users', uid, 'private', 'profile');
  try {
    const existingProfile = await getDoc(profileRef);
    const email = clampString(user.email || account.email, 254);
    const name = clampString(user.displayName || account.name || 'Docente', 160);
    const school = clampString(account.school || 'I.C.S. Montale', 160);

    if (!existingProfile.exists()) {
      await setDoc(profileRef, {
        ownerUid: uid,
        email,
        name,
        school,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingData = existingProfile.data();
      if (!existingData?.createdAt || existingData?.ownerUid !== uid) {
        await deleteDoc(profileRef);
        await setDoc(profileRef, {
          ownerUid: uid,
          email,
          name,
          school,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(profileRef, {
          email,
          name,
          school,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }
  ensuredWorkspaceUids.add(uid);
}

async function ensureCurrentUserWorkspaceIfNeeded(
  uid: string,
  force = false
): Promise<void> {
  if (!force && ensuredWorkspaceUids.has(uid)) return;
  const currentUser = auth.currentUser;
  if (currentUser && currentUser.uid === uid && currentUser.emailVerified) {
    await ensureTeacherWorkspace(currentUser, {
      email: currentUser.email || 'docente@icsmontale.edu.it',
      name: currentUser.displayName || 'Docente',
      school: 'I.C.S. Montale',
      provider: 'google-institutional',
      signedInAt: new Date().toISOString(),
    });
  }
}

export async function loadCloudTeacherState(uid: string): Promise<{
  savedPresets: Record<string, SavedPresetEntry>;
  history: QuizDocument[];
  groupsStore: CustomTopicGroupsStore | null;
}> {
  const quizzesPath = `users/${uid}/quizzes`;
  const savedPresets: Record<string, SavedPresetEntry> = {};
  const historyList: QuizDocument[] = [];

  try {
    const q = query(
      collection(db, 'users', uid, 'quizzes'),
      where('ownerUid', '==', uid)
    );
    const snapshot = await getDocs(q);
    for (const docSnap of snapshot.docs) {
      const data = docSnap.data();
      if (!data || !data.quiz || !data.preset) continue;
      const preset = data.preset as QuizPreset;
      const quiz = data.quiz as QuizDocument;
      const presetId = String(data.presetId || preset.id || docSnap.id);
      const savedAt = String(data.savedAt || quiz.updatedAt || '');
      if (data.entryKind === 'preset') {
        savedPresets[presetId] = {
          presetId,
          preset,
          quiz,
          savedAt,
        };
      }
      if (quiz && quiz.id && Array.isArray(quiz.questions)) {
        historyList.push(quiz);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, quizzesPath);
  }

  let groupsStore: CustomTopicGroupsStore | null = null;
  const settingsPath = `users/${uid}/settings/topicGroups`;
  try {
    const settingsSnap = await getDoc(
      doc(db, 'users', uid, 'settings', 'topicGroups')
    );
    if (settingsSnap.exists()) {
      const d = settingsSnap.data();
      groupsStore = {
        customGroupsByScope: d.customGroupsByScope || {},
        renamedGroupsByScope: d.renamedGroupsByScope || {},
        hiddenGroupsByScope: d.hiddenGroupsByScope || {},
        presetGroupOverrides: d.presetGroupOverrides || {},
        hiddenPresetIds: Array.isArray(d.hiddenPresetIds) ? d.hiddenPresetIds : [],
        permanentlyDeletedPresetIds: Array.isArray(d.permanentlyDeletedPresetIds)
          ? d.permanentlyDeletedPresetIds
          : [],
        customGrades: Array.isArray(d.customGrades) ? d.customGrades : [],
        renamedGrades: d.renamedGrades || {},
        hiddenGrades: Array.isArray(d.hiddenGrades) ? d.hiddenGrades : [],
        gradeOrder: Array.isArray(d.gradeOrder) ? d.gradeOrder : [],
        presetGradeOverrides: d.presetGradeOverrides || {},
        customSubjects: Array.isArray(d.customSubjects) ? d.customSubjects : [],
        renamedSubjects: d.renamedSubjects || {},
        hiddenSubjects: Array.isArray(d.hiddenSubjects) ? d.hiddenSubjects : [],
        subjectOrder: Array.isArray(d.subjectOrder) ? d.subjectOrder : [],
        presetSubjectOverrides: d.presetSubjectOverrides || {},
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, settingsPath);
  }

  return {
    savedPresets,
    history: historyList,
    groupsStore,
  };
}

export async function syncCloudQuizRecords(
  uid: string,
  savedPresets: Record<string, SavedPresetEntry>,
  history: QuizDocument[],
  permanentlyDeletedPresetIds: string[] = []
): Promise<void> {
  const deletedSet = new Set(permanentlyDeletedPresetIds);
  const safeDeletedSet = new Set(
    permanentlyDeletedPresetIds.map((p) => toSafeFirestoreId(p))
  );

  const entriesToSync: {
    docId: string;
    presetId: string;
    entryKind: 'preset' | 'history';
    preset: QuizPreset;
    quiz: QuizDocument;
    savedAt: string;
  }[] = [];

  const seenQuizIds = new Set<string>();
  for (const entry of Object.values(savedPresets)) {
    if (!entry?.presetId || !entry.preset || !entry.quiz) continue;
    if (deletedSet.has(entry.presetId)) continue;
    const safeId = toSafeFirestoreId(entry.presetId, 'preset');
    seenQuizIds.add(entry.quiz.id);
    entriesToSync.push({
      docId: safeId,
      presetId: safeId,
      entryKind: 'preset',
      preset: entry.preset,
      quiz: entry.quiz,
      savedAt: entry.savedAt || entry.quiz.updatedAt || new Date().toISOString(),
    });
  }

  for (const q of history.slice(0, 40)) {
    if (!q?.id || !Array.isArray(q.questions) || seenQuizIds.has(q.id)) continue;
    const rawPid = q.presetId || `hist_${q.id}`;
    if (deletedSet.has(rawPid)) continue;
    const safeId = toSafeFirestoreId(rawPid, 'hist');
    if (safeDeletedSet.has(safeId)) continue;
    entriesToSync.push({
      docId: safeId,
      presetId: safeId,
      entryKind: 'history',
      preset: {
        id: safeId,
        label: q.title || q.topic || 'Verifica',
        category: q.subject || 'Scienze',
        subject: 'Primaria',
        topicGroup: q.topic || q.title || 'Le mie verifiche',
        description: q.title || 'Verifica salvata',
        config: {
          subject: q.subject || 'Scienze',
          topic: q.topic || q.title,
          grade: q.grade,
          difficulty: q.difficulty,
          numQuestions: q.questions.length,
        },
      },
      quiz: q,
      savedAt: q.updatedAt || q.createdAt || new Date().toISOString(),
    });
  }

  if (permanentlyDeletedPresetIds.length > 0 || entriesToSync.length > 0) {
    await ensureCurrentUserWorkspaceIfNeeded(uid);
  }

  if (permanentlyDeletedPresetIds.length > 0) {
    try {
      const q = query(
        collection(db, 'users', uid, 'quizzes'),
        where('ownerUid', '==', uid)
      );
      const snapshot = await getDocs(q);
      for (const docSnap of snapshot.docs) {
        const data = docSnap.data();
        const pid = String(data?.presetId || '');
        if (
          deletedSet.has(docSnap.id) ||
          safeDeletedSet.has(docSnap.id) ||
          deletedSet.has(pid) ||
          safeDeletedSet.has(pid)
        ) {
          if (!isSafeFirestoreDocId(docSnap.id)) {
            continue;
          }
          try {
            await deleteDoc(docSnap.ref);
          } catch (delErr) {
            if (isPermissionDeniedError(delErr)) {
              await ensureCurrentUserWorkspaceIfNeeded(uid, true);
              await deleteDoc(docSnap.ref);
            } else {
              throw delErr;
            }
          }
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${uid}/quizzes`);
    }
  }

  for (const item of entriesToSync) {
    const docPath = `users/${uid}/quizzes/${item.docId}`;
    const docRef = doc(db, 'users', uid, 'quizzes', item.docId);
    const presetPayload = sanitizePresetForFirestore(item.preset, item.presetId);
    const quizPayload = sanitizeQuizForFirestore(item.quiz, item.presetId);
    const savedAt = clampString(item.savedAt, 64);

    try {
      const snap = await getDoc(docRef);
      if (!snap.exists()) {
        await setDoc(docRef, {
          ownerUid: uid,
          presetId: item.presetId,
          entryKind: item.entryKind,
          preset: presetPayload,
          quiz: quizPayload,
          savedAt,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const existingData = snap.data();
        if (
          !existingData?.createdAt ||
          existingData?.ownerUid !== uid ||
          existingData?.presetId !== item.presetId
        ) {
          await deleteDoc(docRef);
          await setDoc(docRef, {
            ownerUid: uid,
            presetId: item.presetId,
            entryKind: item.entryKind,
            preset: presetPayload,
            quiz: quizPayload,
            savedAt,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(docRef, {
            entryKind: item.entryKind,
            preset: presetPayload,
            quiz: quizPayload,
            savedAt,
            updatedAt: serverTimestamp(),
          });
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, docPath);
    }
  }
}

export async function saveCloudTopicGroups(
  uid: string,
  store: CustomTopicGroupsStore
): Promise<void> {
  await ensureCurrentUserWorkspaceIfNeeded(uid);
  const settingsPath = `users/${uid}/settings/topicGroups`;
  const settingsRef = doc(db, 'users', uid, 'settings', 'topicGroups');
  const payload = sanitizeTopicGroupsStore(store);

  try {
    const snap = await getDoc(settingsRef);
    if (!snap.exists()) {
      await setDoc(settingsRef, {
        ownerUid: uid,
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingData = snap.data();
      if (!existingData?.createdAt || existingData?.ownerUid !== uid) {
        await deleteDoc(settingsRef);
        await setDoc(settingsRef, {
          ownerUid: uid,
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        try {
          await updateDoc(settingsRef, {
            ...payload,
            updatedAt: serverTimestamp(),
          });
        } catch {
          await deleteDoc(settingsRef);
          await setDoc(settingsRef, {
            ownerUid: uid,
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, settingsPath);
  }
}

export async function deleteCloudQuizRecords(
  uid: string,
  presetIds: string[],
  quizIds: string[]
): Promise<void> {
  const currentUser = auth.currentUser;
  if (currentUser && currentUser.uid === uid && currentUser.emailVerified) {
    await ensureTeacherWorkspace(currentUser, {
      email: currentUser.email || 'docente@icsmontale.edu.it',
      name: currentUser.displayName || 'Docente',
      school: 'I.C.S. Montale',
      provider: 'google-institutional',
      signedInAt: new Date().toISOString(),
    });
  }

  const delPresetSet = new Set<string>();
  for (const p of presetIds) {
    if (!p) continue;
    delPresetSet.add(p);
    delPresetSet.add(toSafeFirestoreId(p));
  }
  const delQuizSet = new Set<string>();
  for (const qid of quizIds) {
    if (!qid) continue;
    delQuizSet.add(qid);
    delPresetSet.add(toSafeFirestoreId(qid));
    delPresetSet.add(toSafeFirestoreId(`hist_${qid}`));
    delPresetSet.add(toSafeFirestoreId(`custom_${qid}`));
    delPresetSet.add(toSafeFirestoreId(`recovered_${qid}`));
  }

  const quizzesPath = `users/${uid}/quizzes`;
  try {
    const q = query(
      collection(db, 'users', uid, 'quizzes'),
      where('ownerUid', '==', uid)
    );
    const snapshot = await getDocs(q);
    for (const docSnap of snapshot.docs) {
      const data = docSnap.data();
      const pid = String(data?.presetId || '');
      const qid = String(data?.quiz?.id || '');
      if (
        isSafeFirestoreDocId(docSnap.id) &&
        (delPresetSet.has(docSnap.id) ||
          delQuizSet.has(docSnap.id) ||
          delPresetSet.has(pid) ||
          delQuizSet.has(qid))
      ) {
        await deleteDoc(docSnap.ref);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, quizzesPath);
  }
}

export async function wipeAllCloudQuizzes(
  uid: string,
  cleanStore: CustomTopicGroupsStore
): Promise<void> {
  const currentUser = auth.currentUser;
  if (currentUser && currentUser.uid === uid && currentUser.emailVerified) {
    await ensureTeacherWorkspace(currentUser, {
      email: currentUser.email || 'docente@icsmontale.edu.it',
      name: currentUser.displayName || 'Docente',
      school: 'I.C.S. Montale',
      provider: 'google-institutional',
      signedInAt: new Date().toISOString(),
    });
  }

  const quizzesPath = `users/${uid}/quizzes`;
  try {
    const q = query(
      collection(db, 'users', uid, 'quizzes'),
      where('ownerUid', '==', uid)
    );
    const snapshot = await getDocs(q);
    for (const docSnap of snapshot.docs) {
      if (isSafeFirestoreDocId(docSnap.id)) {
        await deleteDoc(docSnap.ref);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, quizzesPath);
  }

  const settingsRef = doc(db, 'users', uid, 'settings', 'topicGroups');
  const settingsPath = `users/${uid}/settings/topicGroups`;
  const payload = sanitizeTopicGroupsStore(cleanStore);
  try {
    const snap = await getDoc(settingsRef);
    if (snap.exists()) {
      await deleteDoc(settingsRef);
    }
    await setDoc(settingsRef, {
      ownerUid: uid,
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, settingsPath);
  }
}

export async function publishHostedFormToFirestore(
  formId: string,
  quiz: QuizDocument,
  teacherLabel = 'Docente'
): Promise<boolean> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return false;
  if (!isSafeFirestoreDocId(formId) || !isSafeFirestoreDocId(currentUser.uid)) {
    return false;
  }

  const safePresetId = toSafeFirestoreId(quiz.presetId || quiz.id || formId, 'quiz');
  const cleanQuiz = sanitizeQuizForFirestore(quiz, safePresetId);
  const safeTeacherLabel = clampString(
    currentUser.displayName || teacherLabel || 'Docente',
    160
  );
  const ref = doc(db, 'hostedForms', formId);
  const docPath = `hostedForms/${formId}`;

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      const existingOwner = existing.data()?.ownerUid;
      if (existingOwner !== currentUser.uid) {
        return false;
      }
      await updateDoc(ref, {
        teacherLabel: safeTeacherLabel,
        quiz: cleanQuiz,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        formId,
        ownerUid: currentUser.uid,
        teacherLabel: safeTeacherLabel,
        quiz: cleanQuiz,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return true;
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      return false;
    }
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function loadHostedFormFromFirestore(
  formId: string
): Promise<{ quiz: QuizDocument; teacherLabel: string } | null> {
  if (!isSafeFirestoreDocId(formId)) return null;
  const ref = doc(db, 'hostedForms', formId);
  const docPath = `hostedForms/${formId}`;
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const data = snap.data() as {
      quiz?: QuizDocument;
      teacherLabel?: string;
    };
    if (!data?.quiz || !Array.isArray(data.quiz.questions)) return null;
    return {
      quiz: data.quiz,
      teacherLabel: data.teacherLabel || 'Docente',
    };
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      return null;
    }
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

