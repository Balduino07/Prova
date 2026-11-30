import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Check,
  ChevronDown,
  Download,
  Eye,
  FileText,
  Gamepad2,
  Loader2,
  PenTool,
  Printer,
  RotateCcw,
  Share2,
  Type,
  X,
} from 'lucide-react';
import { AiCreditsModal } from './components/AiCreditsModal.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { CanvasActivityModal } from './components/CanvasActivityModal.tsx';
import { ChatbotDrawer } from './components/ChatbotDrawer.tsx';
import { ConfigPanel } from './components/ConfigPanel.tsx';
import { GoogleFormsExporter } from './components/GoogleFormsExporter.tsx';
import { Header } from './components/Header.tsx';
import { HostedGoogleFormPage } from './components/HostedGoogleFormPage.tsx';
import { ImageStudioModal } from './components/ImageStudioModal.tsx';
import { PrintPreviewSheet } from './components/PrintPreviewSheet.tsx';
import { RecentQuizzesDrawer } from './components/RecentQuizzesDrawer.tsx';
import {
  RecoverQuizzesModal,
  type RestoreQuizDestinationRequest,
} from './components/RecoverQuizzesModal.tsx';
import { ShareModal } from './components/ShareModal.tsx';
import { StudentSimulation } from './components/StudentSimulation.tsx';
import { SubjectGradePanel } from './components/SubjectGradePanel.tsx';
import { TeacherEditor } from './components/TeacherEditor.tsx';
import {
  DEFAULT_CLASS_GRADE,
  DEFAULT_QUIZ_CONFIG,
  DIDACTIC_PRESETS,
  PRESET_CLASS_GRADES,
  PRESET_SUBJECTS,
} from './data/presets.ts';
import { auth } from './lib/firebase.ts';
import {
  deleteCloudQuizRecords,
  ensureTeacherWorkspace,
  loadCloudTeacherState,
  saveCloudTopicGroups,
  syncCloudQuizRecords,
  wipeAllCloudQuizzes,
} from './lib/firestoreQuizzes.ts';
import {
  googleAccountSignIn,
  googleFormsLogout,
  onFirebaseAuthChange,
} from './lib/googleAuth.ts';
import type {
  AiUsageSummary,
  CustomTopicGroupsStore,
  PresetSubject,
  QuizConfig,
  QuizDocument,
  QuizPreset,
  SavePresetDestination,
  SavedPresetEntry,
  SchoolGrade,
  TeacherAccount,
} from './types.ts';
import {
  createInitialCanvasDraft,
  type CanvasActivityDraft,
  type CanvasActivitySourceMode,
} from './utils/canvasActivityExporter.ts';
import { buildAgeAndTopicImagePrompt } from './utils/canvasAgeProfiles.ts';
import {
  archiveDeletedPreset,
  clearDeletedPresetsArchives,
  collectRecoverableLocalStorageQuizzes,
  createEmptyTopicGroupsStore,
  downloadTextFile,
  formatQuizAsTxt,
  loadCustomTopicGroups,
  loadLastSelectedScope,
  loadSavedPresets,
  loadSavedTeacherAccount,
  loadTeacherHistory,
  parseSharedQuizParam,
  permanentlyDeleteQuizFromLocalStorage,
  removeDeletedPresetFromArchives,
  removeQuizFromTeacherHistory,
  removeSavedPreset,
  saveAllPresetsMap,
  saveCustomTopicGroups,
  saveLastSelectedScope,
  saveQuizToPresetStore,
  saveQuizToTeacherHistory,
  saveTeacherAccount,
  saveTeacherHistoryList,
  slugifyFilename,
  wipeAllQuizLocalStorage,
} from './utils/exporters.ts';
import { selectQuestionsFromIndividualQuizzes } from './utils/combinedQuiz.ts';
import {
  deleteQuizFromAllIdbBuckets,
  loadAllIdbQuizzes,
  saveIdbTeacherBucket,
  wipeAllIdbQuizzes,
} from './utils/idbStorage.ts';
import {
  addCustomTopicGroup,
  addGradeToStore,
  addSubjectToStore,
  autoOrganizePresetsInScope,
  collectRecoverableQuizItems,
  deleteGradeFromStore,
  deleteSubjectFromStore,
  deleteTopicGroupFromStore,
  formatGradeShortLabel,
  GENERIC_FALLBACK_GROUPS,
  getGroupScopeKey,
  getPresetOverrideKey,
  type GradeOptionItem,
  hidePresetInStore,
  moveGradeOrderInStore,
  movePresetToGradeInStore,
  movePresetToSubjectInStore,
  movePresetToTopicGroup,
  moveSubjectOrderInStore,
  type RecoverableQuizItem,
  renameGradeInStore,
  renameSubjectInStore,
  renameTopicGroupInStore,
  resetGradesInStore,
  resetSubjectsInStore,
  resetTopicGroupsForScope,
  restoreCreatedQuizzesToStores,
  resolveBelongingClassification,
  resolveGradesList,
  resolvePresetGrade,
  resolvePresetSubject,
  resolveSubjectsList,
  sortGradesInStore,
  sortSubjectsAlphabeticallyInStore,
} from './utils/topicGroups.ts';

export default function App() {
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
  if (pathname.startsWith('/modulo/')) {
    const formId = pathname.replace('/modulo/', '').split('/')[0];
    return <HostedGoogleFormPage formId={formId} />;
  }

  return <TeacherWorkspace />;
}

const FRESH_START_KEY = 'vg_moduli_fresh_start_2026_11_18_v3';
const PENDING_CLOUD_WIPE_KEY = 'vg_moduli_pending_cloud_wipe_2026_11_18_v3';

function createCleanZeroGroupsStore(): CustomTopicGroupsStore {
  return {
    ...createEmptyTopicGroupsStore(),
    permanentlyDeletedPresetIds: DIDACTIC_PRESETS.map((p) => p.id),
  };
}

let didPerformFreshStartOnBoot = false;

function ensureOneTimeFreshStart(email: string): boolean {
  if (typeof window === 'undefined') return false;
  if (didPerformFreshStartOnBoot) return true;
  try {
    if (window.localStorage.getItem(FRESH_START_KEY) !== 'done') {
      wipeAllQuizLocalStorage();
      saveCustomTopicGroups(email, createCleanZeroGroupsStore());
      window.localStorage.setItem(FRESH_START_KEY, 'done');
      window.localStorage.setItem(PENDING_CLOUD_WIPE_KEY, '1');
      didPerformFreshStartOnBoot = true;
      return true;
    }
  } catch {
    // ignore storage errors
  }
  return false;
}

function mergeTopicGroupStores(
  cloudStore: CustomTopicGroupsStore,
  localStore: CustomTopicGroupsStore,
  preferCloudDeletedList: boolean
): CustomTopicGroupsStore {
  return {
    customGroupsByScope: {
      ...cloudStore.customGroupsByScope,
      ...localStore.customGroupsByScope,
    },
    renamedGroupsByScope: {
      ...cloudStore.renamedGroupsByScope,
      ...localStore.renamedGroupsByScope,
    },
    hiddenGroupsByScope: {
      ...cloudStore.hiddenGroupsByScope,
      ...localStore.hiddenGroupsByScope,
    },
    presetGroupOverrides: {
      ...cloudStore.presetGroupOverrides,
      ...localStore.presetGroupOverrides,
    },
    hiddenPresetIds: preferCloudDeletedList
      ? [...(cloudStore.hiddenPresetIds || [])]
      : Array.from(
          new Set([
            ...(cloudStore.hiddenPresetIds || []),
            ...(localStore.hiddenPresetIds || []),
          ])
        ),
    permanentlyDeletedPresetIds: preferCloudDeletedList
      ? [...(cloudStore.permanentlyDeletedPresetIds || [])]
      : Array.from(
          new Set([
            ...(cloudStore.permanentlyDeletedPresetIds || []),
            ...(localStore.permanentlyDeletedPresetIds || []),
          ])
        ),
    customGrades: Array.from(
      new Set([
        ...(cloudStore.customGrades || []),
        ...(localStore.customGrades || []),
      ])
    ),
    renamedGrades: {
      ...cloudStore.renamedGrades,
      ...localStore.renamedGrades,
    },
    hiddenGrades: Array.from(
      new Set([
        ...(cloudStore.hiddenGrades || []),
        ...(localStore.hiddenGrades || []),
      ])
    ),
    gradeOrder:
      (localStore.gradeOrder?.length || 0) > 0
        ? localStore.gradeOrder
        : cloudStore.gradeOrder || [],
    presetGradeOverrides: {
      ...cloudStore.presetGradeOverrides,
      ...localStore.presetGradeOverrides,
    },
    customSubjects: Array.from(
      new Set([
        ...(cloudStore.customSubjects || []),
        ...(localStore.customSubjects || []),
      ])
    ),
    renamedSubjects: {
      ...cloudStore.renamedSubjects,
      ...localStore.renamedSubjects,
    },
    hiddenSubjects: Array.from(
      new Set([
        ...(cloudStore.hiddenSubjects || []),
        ...(localStore.hiddenSubjects || []),
      ])
    ),
    subjectOrder:
      (localStore.subjectOrder?.length || 0) > 0
        ? localStore.subjectOrder
        : cloudStore.subjectOrder || [],
    presetSubjectOverrides: {
      ...cloudStore.presetSubjectOverrides,
      ...localStore.presetSubjectOverrides,
    },
  };
}

function TeacherWorkspace() {
  const [account, setAccount] = useState<TeacherAccount>(() => {
    const acc = loadSavedTeacherAccount();
    ensureOneTimeFreshStart(acc.email);
    return acc;
  });
  const freshStartTriggeredRef = useRef(didPerformFreshStartOnBoot);
  const initialScopeRef = useRef(loadLastSelectedScope(account.email));
  const [firebaseUser, setFirebaseUser] = useState<User | null>(
    () => auth.currentUser
  );
  const [config, setConfig] = useState<QuizConfig>(() => ({
    ...DEFAULT_QUIZ_CONFIG,
    subject: initialScopeRef.current?.subject || 'Scienze',
    grade: initialScopeRef.current?.grade || DEFAULT_CLASS_GRADE,
  }));
  const [currentQuiz, setCurrentQuiz] = useState<QuizDocument | null>(null);
  const [history, setHistory] = useState<QuizDocument[]>(() =>
    loadTeacherHistory(account.email)
  );
  const [savedPresets, setSavedPresets] = useState<
    Record<string, SavedPresetEntry>
  >(() => loadSavedPresets(account.email));
  const [groupsStore, setGroupsStore] = useState<CustomTopicGroupsStore>(() => {
    ensureOneTimeFreshStart(account.email);
    return loadCustomTopicGroups(account.email);
  });
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [selectedGrade, setSelectedGrade] = useState<SchoolGrade>(
    () => initialScopeRef.current?.grade || DEFAULT_CLASS_GRADE
  );
  const [selectedSubject, setSelectedSubject] = useState<PresetSubject>(
    () => initialScopeRef.current?.subject || 'Scienze'
  );
  const [selectedTopicGroup, setSelectedTopicGroup] = useState<string | null>(
    () => initialScopeRef.current?.topicGroup ?? null
  );
  const [justSavedPreset, setJustSavedPreset] = useState(false);

  const [viewMode, setViewMode] = useState<'teacher' | 'student'>('teacher');
  const [isGenerating, setIsGenerating] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [isRecentOpen, setIsRecentOpen] = useState(false);
  const [isRecoverModalOpen, setIsRecoverModalOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isImageStudioOpen, setIsImageStudioOpen] = useState(false);
  const [isCreditsOpen, setIsCreditsOpen] = useState(false);
  const [aiUsage, setAiUsage] = useState<AiUsageSummary | null>(null);
  const [isCanvasPreviewActive, setIsCanvasPreviewActive] = useState(false);
  const [previewTab, setPreviewTab] = useState<'quiz' | 'canvas'>('quiz');
  const [canvasSourceMode, setCanvasSourceMode] =
    useState<CanvasActivitySourceMode>('gemini');
  const [isGeneratingCanvas, setIsGeneratingCanvas] = useState(false);
  const [aiCanvasDraft, setAiCanvasDraft] =
    useState<CanvasActivityDraft | null>(null);
  const canvasDraftCacheRef = useRef<Record<string, CanvasActivityDraft>>({});
  const canvasSceneImageCacheRef = useRef<
    Record<string, { url: string; caption?: string }>
  >({});
  const activeCanvasImageKeyRef = useRef<string>('');

  const [txtMenuOpen, setTxtMenuOpen] = useState(false);
  const [printMenuOpen, setPrintMenuOpen] = useState(false);
  const [printWithSolutions, setPrintWithSolutions] = useState(false);

  const refreshAiUsage = async () => {
    try {
      const response = await fetch('/api/ai-usage');
      if (!response.ok) return;
      const data = (await response.json()) as AiUsageSummary;
      if (data && typeof data.totalCalls === 'number') {
        setAiUsage(data);
      }
    } catch {
      // ignore transient fetch errors
    }
  };

  useEffect(() => {
    void refreshAiUsage();
  }, []);

  const txtMenuRef = useRef<HTMLDivElement>(null);
  const printMenuRef = useRef<HTMLDivElement>(null);
  const savedFeedbackTimerRef = useRef<number | null>(null);

  const savedPresetsRef = useRef(savedPresets);
  savedPresetsRef.current = savedPresets;
  const groupsStoreRef = useRef(groupsStore);
  groupsStoreRef.current = groupsStore;
  const historyRef = useRef(history);
  historyRef.current = history;
  const hasSyncedInitialServerRef = useRef(false);
  const hasSyncedInitialCloudUidRef = useRef<string | null>(null);

  const persistCreatedQuizDirectly = (
    quizToSave: QuizDocument,
    explicitSubject?: PresetSubject,
    explicitGrade?: SchoolGrade
  ): QuizDocument => {
    const targetGrade = (
      explicitGrade ||
      quizToSave.grade ||
      DEFAULT_CLASS_GRADE
    ).trim() as SchoolGrade;
    const targetSubject = (
      explicitSubject ||
      quizToSave.subject ||
      effectiveSelectedSubject ||
      PRESET_SUBJECTS[0]
    ).trim() as PresetSubject;
    const rawTopic = quizToSave.topic?.trim() || quizToSave.title?.trim() || '';
    const targetGroup =
      rawTopic && !GENERIC_FALLBACK_GROUPS.has(rawTopic)
        ? rawTopic
        : 'Le mie verifiche';
    const shortGrade = formatGradeShortLabel(targetGrade);

    const baseSlug =
      (quizToSave.topic || quizToSave.title || 'verifica')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'verifica';
    const targetPresetId =
      quizToSave.presetId &&
      !DIDACTIC_PRESETS.some((d) => d.id === quizToSave.presetId)
        ? quizToSave.presetId
        : `custom_${baseSlug}_${Date.now().toString(36)}`;

    const now = new Date().toISOString();
    const updatedQuiz: QuizDocument = {
      ...quizToSave,
      subject: targetSubject,
      grade: targetGrade,
      presetId: targetPresetId,
      updatedAt: now,
    };

    const existingLabel = savedPresetsRef.current[targetPresetId]?.preset.label;
    const uniqueLabel =
      existingLabel ||
      buildUniqueCustomLabel(
        quizToSave.title.trim() || quizToSave.topic.trim(),
        targetSubject,
        targetGrade
      );

    const updatedPreset: QuizPreset = {
      id: targetPresetId,
      label: uniqueLabel,
      category: targetSubject,
      subject: shortGrade,
      topicGroup: targetGroup,
      description: quizToSave.title.trim() || uniqueLabel,
      config: {
        subject: targetSubject,
        topic: quizToSave.topic.trim() || uniqueLabel,
        numQuestions: quizToSave.questions.length,
        grade: targetGrade,
        difficulty: quizToSave.difficulty,
        questionTypeMode: config.questionTypeMode,
        selectedQuestionTypes: config.selectedQuestionTypes,
        uppercaseMode: Boolean(quizToSave.uppercaseMode),
        customInstructions: config.customInstructions,
      },
    };

    const nextSaved = saveQuizToPresetStore(account.email, {
      presetId: targetPresetId,
      preset: updatedPreset,
      quiz: updatedQuiz,
      savedAt: now,
    });
    savedPresetsRef.current = nextSaved;
    setSavedPresets(nextSaved);

    const nextHistory = saveQuizToTeacherHistory(account.email, updatedQuiz);
    historyRef.current = nextHistory;
    setHistory(nextHistory);

    const scopeKey = getGroupScopeKey(targetGrade, targetSubject);
    let nextStore = addSubjectToStore(groupsStoreRef.current, targetSubject);
    const isBuiltInGroup = DIDACTIC_PRESETS.some(
      (p) =>
        resolvePresetSubject(p, nextStore) === targetSubject &&
        resolvePresetGrade(p, nextStore) === targetGrade &&
        p.topicGroup === targetGroup
    );
    if (!isBuiltInGroup) {
      nextStore = addCustomTopicGroup(nextStore, scopeKey, targetGroup);
    }
    nextStore = {
      ...nextStore,
      hiddenPresetIds: (nextStore.hiddenPresetIds || []).filter(
        (id) => id !== targetPresetId
      ),
      permanentlyDeletedPresetIds: (
        nextStore.permanentlyDeletedPresetIds || []
      ).filter((id) => id !== targetPresetId),
    };
    updateGroupsStore(nextStore);

    setActivePresetId(targetPresetId);
    setSelectedGrade(targetGrade);
    setSelectedSubject(targetSubject);
    setSelectedTopicGroup(targetGroup);
    setJustSavedPreset(true);

    return updatedQuiz;
  };

  // Restore created quizzes from localStorage, IndexedDB & server backup without resurrecting deleted quizzes
  useEffect(() => {
    let cancelled = false;
    hasSyncedInitialServerRef.current = false;

    const runInitialRestore = async () => {
      if (freshStartTriggeredRef.current) {
        freshStartTriggeredRef.current = false;
        try {
          await wipeAllIdbQuizzes();
          await fetch('/api/teacher-backup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ wipeAll: true }),
          });
        } catch {
          // ignore transient offline/wipe errors
        }
        if (!cancelled) {
          hasSyncedInitialServerRef.current = true;
          setBannerMessage(
            'Tutte le verifiche precedenti sono state cancellate in modo permanente. Puoi cominciare da zero.'
          );
        }
        return;
      }

      const [idbData, serverData] = await Promise.all([
        loadAllIdbQuizzes().catch(() => ({ savedPresets: {}, history: [] })),
        fetch(`/api/teacher-backup?email=${encodeURIComponent(account.email)}`)
          .then((res) => (res.ok ? res.json() : null))
          .catch(() => null),
      ]);

      if (cancelled) return;

      const localData = collectRecoverableLocalStorageQuizzes();
      const result = restoreCreatedQuizzesToStores({
        savedPresets: savedPresetsRef.current,
        history: historyRef.current,
        groupsStore: groupsStoreRef.current,
        localStorageData: {
          presetEntries: localData.presetEntries,
          deletedPresetEntries: [],
          historyQuizzes: localData.historyQuizzes,
        },
        serverBackup: {
          savedPresets: {
            ...(idbData.savedPresets || {}),
            ...(serverData?.savedPresets || {}),
          },
          history: [
            ...(idbData.history || []),
            ...(serverData?.history || []),
          ],
        },
        options: {
          includeBuiltInHidden: false,
          includePermanentlyDeletedBuiltIns: false,
          includePermanentlyDeletedCustom: false,
          defaultGrade: DEFAULT_CLASS_GRADE,
          defaultSubject: effectiveSelectedSubject,
        },
      });

      hasSyncedInitialServerRef.current = true;

      if (result.changed) {
        savedPresetsRef.current = result.nextSavedPresets;
        setSavedPresets(result.nextSavedPresets);
        saveAllPresetsMap(account.email, result.nextSavedPresets);

        historyRef.current = result.nextHistory;
        setHistory(result.nextHistory);
        saveTeacherHistoryList(account.email, result.nextHistory);

        groupsStoreRef.current = result.nextGroupsStore;
        setGroupsStore(result.nextGroupsStore);
        saveCustomTopicGroups(account.email, result.nextGroupsStore);

        if (result.restoredCustomCount > 0) {
          setBannerMessage(
            `Recuperate ${result.restoredCustomCount} ${
              result.restoredCustomCount === 1
                ? 'verifica creata da te'
                : 'verifiche create da te'
            } nei rispettivi argomenti.`
          );
        }
      }
    };

    void runInitialRestore();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account.email]);

  // Listen to Firebase Auth state and sync teacher workspace with Cloud Firestore
  useEffect(() => {
    let unsubscribed = false;
    let activeSyncToken = 0;

    const unsub = onFirebaseAuthChange((user) => {
      setFirebaseUser(user);
      activeSyncToken += 1;
      const syncToken = activeSyncToken;

      if (!user) {
        hasSyncedInitialCloudUidRef.current = null;
        return;
      }
      if (!user.emailVerified) {
        return;
      }

      const syncUserCloud = async () => {
        try {
          await ensureTeacherWorkspace(user, account);

          let hasPendingCloudWipe = false;
          try {
            hasPendingCloudWipe =
              window.localStorage.getItem(PENDING_CLOUD_WIPE_KEY) === '1';
          } catch {
            hasPendingCloudWipe = false;
          }

          if (hasPendingCloudWipe) {
            await wipeAllCloudQuizzes(user.uid, groupsStoreRef.current);
            try {
              window.localStorage.removeItem(PENDING_CLOUD_WIPE_KEY);
            } catch {
              // ignore
            }
            if (
              Object.keys(savedPresetsRef.current).length > 0 ||
              historyRef.current.length > 0
            ) {
              await syncCloudQuizRecords(
                user.uid,
                savedPresetsRef.current,
                historyRef.current,
                groupsStoreRef.current.permanentlyDeletedPresetIds || []
              );
            }
            if (!unsubscribed && syncToken === activeSyncToken) {
              hasSyncedInitialCloudUidRef.current = user.uid;
            }
            return;
          }

          const cloudState = await loadCloudTeacherState(user.uid);
          if (unsubscribed || syncToken !== activeSyncToken) return;

          const hasNoLocalQuizzes =
            Object.keys(savedPresetsRef.current).length === 0 &&
            historyRef.current.length === 0;
          const mergedStore = cloudState.groupsStore
            ? mergeTopicGroupStores(
                cloudState.groupsStore,
                groupsStoreRef.current,
                hasNoLocalQuizzes
              )
            : groupsStoreRef.current;

          const localData = collectRecoverableLocalStorageQuizzes();
          const result = restoreCreatedQuizzesToStores({
            savedPresets: savedPresetsRef.current,
            history: historyRef.current,
            groupsStore: mergedStore,
            localStorageData: {
              presetEntries: localData.presetEntries,
              deletedPresetEntries: [],
              historyQuizzes: localData.historyQuizzes,
            },
            serverBackup: {
              savedPresets: cloudState.savedPresets,
              history: cloudState.history,
            },
            options: {
              includeBuiltInHidden: false,
              includePermanentlyDeletedBuiltIns: false,
              includePermanentlyDeletedCustom: false,
              defaultGrade: DEFAULT_CLASS_GRADE,
              defaultSubject: effectiveSelectedSubject,
            },
          });

          if (result.changed) {
            savedPresetsRef.current = result.nextSavedPresets;
            setSavedPresets(result.nextSavedPresets);
            saveAllPresetsMap(account.email, result.nextSavedPresets);

            historyRef.current = result.nextHistory;
            setHistory(result.nextHistory);
            saveTeacherHistoryList(account.email, result.nextHistory);

            groupsStoreRef.current = result.nextGroupsStore;
            setGroupsStore(result.nextGroupsStore);
            saveCustomTopicGroups(account.email, result.nextGroupsStore);

            if (result.restoredCustomCount > 0) {
              setBannerMessage(
                `Sincronizzate dal cloud ${result.restoredCustomCount} ${
                  result.restoredCustomCount === 1
                    ? 'verifica creata da te'
                    : 'verifiche create da te'
                }.`
              );
            }
          } else if (cloudState.groupsStore) {
            groupsStoreRef.current = mergedStore;
            setGroupsStore(mergedStore);
            saveCustomTopicGroups(account.email, mergedStore);
          }

          const finalSaved = result.changed
            ? result.nextSavedPresets
            : savedPresetsRef.current;
          const finalHistory = result.changed
            ? result.nextHistory
            : historyRef.current;
          const finalStore = result.changed
            ? result.nextGroupsStore
            : mergedStore;

          await syncCloudQuizRecords(
            user.uid,
            finalSaved,
            finalHistory,
            finalStore.permanentlyDeletedPresetIds || []
          );
          await saveCloudTopicGroups(user.uid, finalStore);

          if (!unsubscribed && syncToken === activeSyncToken) {
            hasSyncedInitialCloudUidRef.current = user.uid;
          }
        } catch (err) {
          console.error('Errore sincronizzazione Cloud Firestore:', err);
          if (!unsubscribed && syncToken === activeSyncToken) {
            const msg = err instanceof Error ? err.message : String(err);
            setErrorMessage(
              msg.includes('Quota exceeded')
                ? 'Quota giornaliera gratuita di Cloud Firestore raggiunta (si ripristina domani). Le verifiche restano comunque salvate nel browser.'
                : 'Sincronizzazione cloud non riuscita. Le verifiche restano comunque al sicuro nel browser.'
            );
          }
        }
      };

      void syncUserCloud();
    });

    return () => {
      unsubscribed = true;
      unsub();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account.email]);

  // Continuously mirror quizzes & topic settings to IndexedDB, server backup & Firestore
  useEffect(() => {
    if (!hasSyncedInitialServerRef.current) return;

    const timer = window.setTimeout(() => {
      void saveIdbTeacherBucket(account.email, {
        savedPresets,
        history,
        groupsStore,
      });

      if (Object.keys(savedPresets).length > 0 || history.length > 0) {
        fetch('/api/teacher-backup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: account.email,
            savedPresets,
            history,
          }),
        }).catch(() => {
          // ignore offline/transient backup sync errors
        });
      }

      if (
        firebaseUser?.emailVerified &&
        hasSyncedInitialCloudUidRef.current === firebaseUser.uid
      ) {
        void (async () => {
          try {
            await syncCloudQuizRecords(
              firebaseUser.uid,
              savedPresets,
              history,
              groupsStore.permanentlyDeletedPresetIds || []
            );
            await saveCloudTopicGroups(firebaseUser.uid, groupsStore);
          } catch (err) {
            console.error('Errore salvataggio Cloud Firestore:', err);
          }
        })();
      }
    }, 500);

    return () => window.clearTimeout(timer);
  }, [account.email, savedPresets, history, groupsStore, firebaseUser]);

  // Persist last selected class, subject and topic group across reloads
  useEffect(() => {
    saveLastSelectedScope(account.email, {
      grade: selectedGrade,
      subject: selectedSubject,
      topicGroup: selectedTopicGroup,
    });
  }, [account.email, selectedGrade, selectedSubject, selectedTopicGroup]);

  // Import shared quiz if ?share=... is in URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sharedParam = params.get('share');
    if (sharedParam) {
      const decoded = parseSharedQuizParam(sharedParam);
      if (decoded) {
        const savedDecoded = persistCreatedQuizDirectly(
          decoded,
          decoded.subject,
          decoded.grade
        );
        setCurrentQuiz(savedDecoded);
        setViewMode('teacher');
        setConfig((prev) => ({
          ...prev,
          subject: savedDecoded.subject || prev.subject,
          topic: savedDecoded.topic,
          numQuestions: savedDecoded.questions.length,
          grade: savedDecoded.grade,
          difficulty: savedDecoded.difficulty,
          uppercaseMode: Boolean(savedDecoded.uppercaseMode),
        }));
        setBannerMessage(
          `Verifica condivisa "${savedDecoded.title}" importata nei tuoi argomenti.`
        );
      }
      window.history.replaceState({}, document.title, window.location.pathname);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account.email]);

  // Close dropdown menus when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        txtMenuRef.current &&
        !txtMenuRef.current.contains(e.target as Node)
      ) {
        setTxtMenuOpen(false);
      }
      if (
        printMenuRef.current &&
        !printMenuRef.current.contains(e.target as Node)
      ) {
        setPrintMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    return () => {
      if (savedFeedbackTimerRef.current !== null) {
        window.clearTimeout(savedFeedbackTimerRef.current);
      }
    };
  }, []);

  const permanentlyDeletedSet = new Set(
    groupsStore.permanentlyDeletedPresetIds || []
  );

  const allCandidatePresets: QuizPreset[] = [
    ...DIDACTIC_PRESETS.filter((p) => !permanentlyDeletedSet.has(p.id)),
    ...Object.values(savedPresets)
      .filter(
        (entry) =>
          !DIDACTIC_PRESETS.some((d) => d.id === entry.presetId) &&
          !permanentlyDeletedSet.has(entry.presetId)
      )
      .map((entry) => entry.preset),
  ];

  const { grades: availableGrades } = resolveGradesList({
    allPresets: allCandidatePresets,
    savedPresets,
    groupsStore,
  });

  const effectiveSelectedGrade = availableGrades.some(
    (g) => g.value === selectedGrade
  )
    ? selectedGrade
    : availableGrades[0]?.value || DEFAULT_CLASS_GRADE;

  const { subjects: availableSubjects } = resolveSubjectsList({
    allPresets: allCandidatePresets,
    savedPresets,
    groupsStore,
  });

  const effectiveSelectedSubject = availableSubjects.includes(selectedSubject)
    ? selectedSubject
    : availableSubjects[0] || PRESET_SUBJECTS[0];

  const normalizeText = (value: string) =>
    value.trim().toLowerCase().replace(/\s+/g, ' ');

  const findSavedCustomEntryForQuiz = (quiz: QuizDocument) => {
    if (!quiz.presetId) return undefined;
    if (DIDACTIC_PRESETS.some((p) => p.id === quiz.presetId)) return undefined;
    return savedPresets[quiz.presetId];
  };

  const buildUniqueCustomLabel = (
    rawTitle: string,
    category: PresetSubject,
    grade: SchoolGrade
  ): string => {
    const baseLabel = rawTitle.trim() || 'Nuova verifica';
    const existingLabels = new Set(
      allCandidatePresets
        .filter((p) => p.category === category && p.config.grade === grade)
        .map((p) => normalizeText(p.label))
    );
    if (!existingLabels.has(normalizeText(baseLabel))) {
      return baseLabel;
    }
    let counter = 2;
    while (existingLabels.has(normalizeText(`${baseLabel} (${counter})`))) {
      counter += 1;
    }
    return `${baseLabel} (${counter})`;
  };

  const handleSwitchAccount = (nextAccount: TeacherAccount) => {
    saveTeacherAccount(nextAccount);
    setAccount(nextAccount);
    setHistory(loadTeacherHistory(nextAccount.email));
    setSavedPresets(loadSavedPresets(nextAccount.email));
    setGroupsStore(loadCustomTopicGroups(nextAccount.email));
    setSelectedTopicGroup(null);
    setJustSavedPreset(false);
    setBannerMessage(
      `Sessione personale attiva per ${nextAccount.name} (${nextAccount.email}).`
    );
  };

  const handleGoogleCloudSignIn = async () => {
    const user = await googleAccountSignIn();
    setFirebaseUser(user);
    if (user.email) {
      const cleanEmail = user.email.toLowerCase();
      const isInstitutional =
        cleanEmail.endsWith('.edu.it') || cleanEmail.includes('icsmontale');
      const nextAcc: TeacherAccount = {
        email: cleanEmail,
        name: user.displayName || account.name || cleanEmail.split('@')[0],
        school: isInstitutional
          ? 'I.C.S. Montale'
          : account.school || 'Account Google',
        provider: isInstitutional ? 'google-institutional' : 'google-personal',
        signedInAt: new Date().toISOString(),
      };
      if (cleanEmail !== account.email.toLowerCase()) {
        const curSaved = savedPresetsRef.current;
        const curHist = historyRef.current;
        const curStore = groupsStoreRef.current;
        saveTeacherAccount(nextAcc);
        saveAllPresetsMap(cleanEmail, curSaved);
        saveTeacherHistoryList(cleanEmail, curHist);
        saveCustomTopicGroups(cleanEmail, curStore);
        setAccount(nextAcc);
      } else {
        saveTeacherAccount(nextAcc);
        setAccount(nextAcc);
      }
    }
    setBannerMessage(
      `Accesso Google attivo per ${user.email || 'il tuo account'}: tutte le verifiche vengono salvate automaticamente su Cloud Firestore.`
    );
  };

  const handleGoogleCloudSignOut = async () => {
    await googleFormsLogout();
    setFirebaseUser(null);
    hasSyncedInitialCloudUidRef.current = null;
    setBannerMessage(
      'Account Google disconnesso dal salvataggio Cloud. Le verifiche restano salvate nel browser.'
    );
  };

  const handlePickGoogleAccountForWeb = async (): Promise<{
    email: string;
    displayName: string | null;
  } | null> => {
    const user = await googleAccountSignIn();
    setFirebaseUser(user);
    if (!user.email) return null;
    return {
      email: user.email,
      displayName: user.displayName || null,
    };
  };

  const autoFileQuizToBelongingGroup = (
    quizToFile: QuizDocument,
    destination?: SavePresetDestination
  ): {
    updatedQuiz: QuizDocument;
    updatedPreset: QuizPreset;
    grade: SchoolGrade;
    subject: PresetSubject;
    topicGroup: string;
    isUpdatingExisting: boolean;
  } => {
    const currentSaved = savedPresetsRef.current;
    const currentStore = groupsStoreRef.current;

    const existingByPresetId =
      quizToFile.presetId &&
      !DIDACTIC_PRESETS.some((p) => p.id === quizToFile.presetId)
        ? currentSaved[quizToFile.presetId]
        : undefined;
    const existingByQuizId = Object.values(currentSaved).find(
      (entry) =>
        !DIDACTIC_PRESETS.some((p) => p.id === entry.presetId) &&
        entry.quiz.id === quizToFile.id
    );
    const existingCustomEntry = existingByPresetId || existingByQuizId;

    const hasExplicitDestGroup = Boolean(
      destination?.topicGroup?.trim() &&
        !GENERIC_FALLBACK_GROUPS.has(destination.topicGroup.trim())
    );

    const classification = resolveBelongingClassification({
      preset: existingCustomEntry?.preset || null,
      quiz: quizToFile,
      preferredGrade:
        destination?.grade ||
        quizToFile.grade ||
        effectiveSelectedGrade,
      preferredSubject:
        destination?.subject ||
        quizToFile.subject ||
        effectiveSelectedSubject,
      groupsStore: currentStore,
      mode: hasExplicitDestGroup ? 'respect_scope' : 'smart_auto',
      defaultGrade: DEFAULT_CLASS_GRADE,
      ignoreCustomGroupName: existingCustomEntry?.preset.topicGroup,
    });

    const targetGrade = destination?.grade || classification.grade;
    const targetCategory = (
      destination?.subject || classification.subject
    ).trim() || effectiveSelectedSubject;
    const targetGroup = hasExplicitDestGroup
      ? destination!.topicGroup!.trim()
      : classification.topicGroup;
    const shortGrade = formatGradeShortLabel(targetGrade);

    let targetPresetId: string;
    let updatedPreset: QuizPreset;
    const isUpdatingExisting = Boolean(existingCustomEntry);

    if (existingCustomEntry) {
      targetPresetId = existingCustomEntry.presetId;
      const nextLabel =
        quizToFile.title.trim() ||
        quizToFile.topic.trim() ||
        existingCustomEntry.preset.label;
      updatedPreset = {
        ...existingCustomEntry.preset,
        label: nextLabel,
        category: targetCategory,
        subject: shortGrade,
        topicGroup: targetGroup,
        description:
          quizToFile.title.trim() || existingCustomEntry.preset.description,
        config: {
          ...existingCustomEntry.preset.config,
          subject: targetCategory,
          topic:
            quizToFile.topic.trim() ||
            existingCustomEntry.preset.config.topic ||
            nextLabel,
          numQuestions: quizToFile.questions.length,
          grade: targetGrade,
          difficulty: quizToFile.difficulty,
          questionTypeMode: config.questionTypeMode,
          selectedQuestionTypes: config.selectedQuestionTypes,
          uppercaseMode: Boolean(quizToFile.uppercaseMode),
          customInstructions: config.customInstructions,
        },
      };
    } else {
      const baseSlug =
        (quizToFile.topic || quizToFile.title)
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'verifica';
      targetPresetId = `custom_${baseSlug}_${Date.now().toString(36)}`;
      const uniqueLabel = buildUniqueCustomLabel(
        quizToFile.title.trim() || quizToFile.topic.trim(),
        targetCategory,
        targetGrade
      );
      updatedPreset = {
        id: targetPresetId,
        label: uniqueLabel,
        category: targetCategory,
        subject: shortGrade,
        topicGroup: targetGroup,
        description: quizToFile.title.trim() || uniqueLabel,
        config: {
          subject: targetCategory,
          topic: quizToFile.topic.trim() || uniqueLabel,
          numQuestions: quizToFile.questions.length,
          grade: targetGrade,
          difficulty: quizToFile.difficulty,
          questionTypeMode: config.questionTypeMode,
          selectedQuestionTypes: config.selectedQuestionTypes,
          uppercaseMode: Boolean(quizToFile.uppercaseMode),
          customInstructions: config.customInstructions,
        },
      };
    }

    const now = new Date().toISOString();
    const updatedQuiz: QuizDocument = {
      ...quizToFile,
      subject: targetCategory,
      grade: targetGrade,
      presetId: targetPresetId,
      updatedAt: now,
    };

    const nextSaved = saveQuizToPresetStore(account.email, {
      presetId: targetPresetId,
      preset: updatedPreset,
      quiz: updatedQuiz,
      savedAt: now,
    });
    savedPresetsRef.current = nextSaved;
    setSavedPresets(nextSaved);

    const scopeKey = getGroupScopeKey(targetGrade, targetCategory);
    const isCanonicalGroup = DIDACTIC_PRESETS.some(
      (p) =>
        resolvePresetSubject(p, currentStore) === targetCategory &&
        resolvePresetGrade(p, currentStore) === targetGrade &&
        (p.topicGroup === targetGroup ||
          (currentStore.renamedGroupsByScope[scopeKey] || {})[
            p.topicGroup || ''
          ] === targetGroup)
    );

    let nextStore = addSubjectToStore(currentStore, targetCategory);
    nextStore = {
      ...nextStore,
      hiddenPresetIds: (nextStore.hiddenPresetIds || []).filter(
        (id) => id !== targetPresetId
      ),
      permanentlyDeletedPresetIds: (
        nextStore.permanentlyDeletedPresetIds || []
      ).filter((id) => id !== targetPresetId),
    };
    if (!isCanonicalGroup) {
      nextStore = addCustomTopicGroup(nextStore, scopeKey, targetGroup);
    }
    if (hasExplicitDestGroup) {
      nextStore = movePresetToTopicGroup(
        nextStore,
        scopeKey,
        targetPresetId,
        targetGroup
      );
    } else {
      // Clear stale group overrides for this preset so it naturally belongs to targetGroup
      const cleanedOverrides: Record<string, string> = {};
      const suffix = `::${targetPresetId}`;
      for (const [k, v] of Object.entries(nextStore.presetGroupOverrides)) {
        if (!k.endsWith(suffix)) cleanedOverrides[k] = v;
      }
      nextStore = { ...nextStore, presetGroupOverrides: cleanedOverrides };
    }
    groupsStoreRef.current = nextStore;
    updateGroupsStore(nextStore);

    setActivePresetId(targetPresetId);
    setCurrentQuiz(updatedQuiz);
    const nextHistory = saveQuizToTeacherHistory(account.email, updatedQuiz);
    historyRef.current = nextHistory;
    setHistory(nextHistory);

    setSelectedGrade(targetGrade);
    setSelectedSubject(targetCategory);
    setSelectedTopicGroup(targetGroup);
    setConfig((prev) => ({
      ...prev,
      subject: targetCategory,
      grade: targetGrade,
      topic: updatedQuiz.topic || prev.topic,
    }));

    setJustSavedPreset(true);
    if (savedFeedbackTimerRef.current !== null) {
      window.clearTimeout(savedFeedbackTimerRef.current);
    }
    savedFeedbackTimerRef.current = window.setTimeout(() => {
      setJustSavedPreset(false);
    }, 3500);

    return {
      updatedQuiz,
      updatedPreset,
      grade: targetGrade,
      subject: targetCategory,
      topicGroup: targetGroup,
      isUpdatingExisting,
    };
  };

  const generateWithConfig = async (targetConfig: QuizConfig): Promise<boolean> => {
    const hasAttachedDocs = Boolean(
      (targetConfig.sourceDocuments && targetConfig.sourceDocuments.length > 0) ||
        targetConfig.sourceDocument
    );
    if (!targetConfig.topic.trim() && !hasAttachedDocs) return false;
    setIsGenerating(true);
    setErrorMessage(null);
    setBannerMessage(null);

    const effectiveConfig: QuizConfig = {
      ...targetConfig,
      subject: targetConfig.subject || effectiveSelectedSubject,
      grade: targetConfig.grade || effectiveSelectedGrade,
    };

    try {
      const response = await fetch('/api/quiz/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(effectiveConfig),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(
          err.error || 'Errore durante la generazione della verifica.'
        );
      }

      const data = (await response.json()) as {
        quiz: QuizDocument;
        source: 'gemini' | 'fallback';
        fallbackNotice?: string;
      };

      const rawGeneratedQuiz: QuizDocument = {
        ...data.quiz,
        subject:
          data.quiz.subject ||
          effectiveConfig.subject ||
          effectiveSelectedSubject,
        grade:
          data.quiz.grade || effectiveConfig.grade || effectiveSelectedGrade,
        presetId: undefined,
      };

      const savedGeneratedQuiz = persistCreatedQuizDirectly(
        rawGeneratedQuiz,
        rawGeneratedQuiz.subject,
        rawGeneratedQuiz.grade
      );

      if (!targetConfig.topic.trim() && savedGeneratedQuiz.topic.trim()) {
        setConfig((prev) => ({
          ...prev,
          topic: savedGeneratedQuiz.topic,
        }));
      }

      setViewMode('teacher');
      setPreviewTab('quiz');
      setIsCanvasPreviewActive(false);
      setAiCanvasDraft(null);
      setCurrentQuiz(savedGeneratedQuiz);

      if (data.source === 'fallback' && data.fallbackNotice) {
        setBannerMessage(data.fallbackNotice);
      }

      window.setTimeout(() => {
        document
          .getElementById('anteprima-verifica')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
      return true;
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Si è verificato un problema imprevisto.'
      );
      return false;
    } finally {
      setIsGenerating(false);
      void refreshAiUsage();
    }
  };

  const resolveGeneratedQuizForPreset = (preset: QuizPreset): QuizDocument | null => {
    const saved = savedPresets[preset.id];
    if (saved?.quiz && Array.isArray(saved.quiz.questions) && saved.quiz.questions.length > 0) {
      return saved.quiz;
    }
    if (
      currentQuiz &&
      currentQuiz.presetId === preset.id &&
      Array.isArray(currentQuiz.questions) &&
      currentQuiz.questions.length > 0
    ) {
      return currentQuiz;
    }
    const fromHistory = history.find(
      (q) =>
        q.presetId === preset.id &&
        Array.isArray(q.questions) &&
        q.questions.length > 0
    );
    return fromHistory || null;
  };

  const buildUnifiedQuizFromSelected = (
    selectedItems: { preset: QuizPreset; grade: SchoolGrade; subject: PresetSubject }[],
    options: { requestedNumQuestions?: number; includeAll?: boolean }
  ): boolean => {
    if (selectedItems.length < 2) return false;

    const resolvedList = selectedItems.map((item) => ({
      item,
      quiz: resolveGeneratedQuizForPreset(item.preset),
    }));

    const missingItems = resolvedList.filter((entry) => !entry.quiz);
    if (missingItems.length > 0) {
      const missingNames = missingItems
        .map((m) => `"${m.item.preset.label}"`)
        .slice(0, 4)
        .join(', ');
      const extraCount =
        missingItems.length > 4 ? ` (+${missingItems.length - 4})` : '';
      setErrorMessage(
        `La verifica unica utilizza solo le domande generate nelle singole verifiche. Genera prima le verifiche mancanti: ${missingNames}${extraCount}.`
      );
      return false;
    }

    const validSources = resolvedList
      .filter((r): r is { item: typeof r.item; quiz: QuizDocument } => Boolean(r.quiz))
      .map((r) => ({
        item: r.item,
        label: r.item.preset.label.trim() || r.quiz.title.trim(),
        quiz: r.quiz,
      }));

    if (validSources.length < 2) return false;

    const labels = validSources.map((s) => s.label).filter(Boolean);
    const uniqueSubjects = Array.from(
      new Set(
        validSources.map(
          (s) =>
            s.item.subject ||
            s.quiz.subject ||
            resolvePresetSubject(
              s.item.preset,
              groupsStore,
              savedPresets[s.item.preset.id]
            ) ||
            effectiveSelectedSubject
        )
      )
    );
    const uniqueGrades = Array.from(
      new Set(
        validSources.map(
          (s) =>
            s.item.grade ||
            s.quiz.grade ||
            s.item.preset.config.grade ||
            effectiveSelectedGrade
        )
      )
    );

    const targetSubject =
      uniqueSubjects.length === 1
        ? uniqueSubjects[0]
        : uniqueSubjects.includes(effectiveSelectedSubject)
          ? effectiveSelectedSubject
          : uniqueSubjects[0] || effectiveSelectedSubject;
    const targetGrade =
      uniqueGrades.length === 1
        ? uniqueGrades[0]
        : config.grade || effectiveSelectedGrade;

    const stamp = Date.now();
    const combinedQuestions = selectQuestionsFromIndividualQuizzes({
      sources: validSources.map((s) => ({ label: s.label, quiz: s.quiz })),
      requestedCount: options.requestedNumQuestions,
      includeAll: options.includeAll,
      stamp,
    });

    if (combinedQuestions.length === 0) {
      setErrorMessage(
        'Nessuna domanda trovata nelle verifiche selezionate.'
      );
      return false;
    }

    const combinedTitle =
      labels.length <= 3
        ? `Verifica unica: ${labels.join(' + ')}`
        : `Verifica unica: ${labels.slice(0, 3).join(' + ')} (+${labels.length - 3})`;
    const combinedTopic = labels.join(' + ').slice(0, 180);
    const now = new Date().toISOString();

    const mergedQuiz: QuizDocument = {
      id: `quiz_merged_${stamp}`,
      subject: targetSubject,
      title: combinedTitle,
      instructions:
        'Verifica unica composta esclusivamente dai quesiti generati nelle singole verifiche selezionate. Leggi con attenzione e rispondi a tutte le domande obbligatorie.',
      topic: combinedTopic,
      grade: targetGrade,
      difficulty: config.difficulty,
      createdAt: now,
      updatedAt: now,
      source: 'gemini',
      uppercaseMode: Boolean(config.uppercaseMode),
      questions: combinedQuestions,
    };

    const savedMerged = persistCreatedQuizDirectly(
      mergedQuiz,
      targetSubject,
      targetGrade
    );
    setErrorMessage(null);
    setViewMode('teacher');
    setPreviewTab('quiz');
    setIsCanvasPreviewActive(false);
    setAiCanvasDraft(null);
    setCurrentQuiz(savedMerged);
    setConfig((prev) => ({
      ...prev,
      subject: targetSubject,
      grade: targetGrade,
      topic: combinedTopic,
      numQuestions: Math.max(1, Math.min(30, combinedQuestions.length)),
    }));
    setBannerMessage(
      `Verifica unica creata con ${combinedQuestions.length} quesiti presi esclusivamente dalle ${validSources.length} verifiche selezionate.`
    );

    window.setTimeout(() => {
      document
        .getElementById('anteprima-verifica')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);

    return true;
  };

  const handleGenerateCombinedQuiz = async (
    selectedItems: { preset: QuizPreset; grade: SchoolGrade; subject: PresetSubject }[],
    requestedNumQuestions: number
  ): Promise<boolean> => {
    return buildUnifiedQuizFromSelected(selectedItems, {
      requestedNumQuestions: Math.max(2, requestedNumQuestions),
      includeAll: false,
    });
  };

  const handleMergeSavedPresetsIntoQuiz = (
    selectedItems: { preset: QuizPreset; grade: SchoolGrade; subject: PresetSubject }[]
  ) => {
    const savedOnly = selectedItems.filter((item) =>
      Boolean(resolveGeneratedQuizForPreset(item.preset))
    );
    buildUnifiedQuizFromSelected(savedOnly, { includeAll: true });
  };

  const generateAiCanvasActivity = async (opts?: {
    grade?: string;
    subject?: string;
    topic?: string;
    force?: boolean;
    baseQuiz?: QuizDocument | null;
    overrideConfig?: QuizConfig;
    sourceMode?: CanvasActivitySourceMode;
  }) => {
    const baseQuiz = opts?.baseQuiz ?? null;
    const activeCfg = opts?.overrideConfig ?? config;
    const requestedSource = opts?.sourceMode ?? canvasSourceMode;
    const effectiveSource: CanvasActivitySourceMode =
      requestedSource === 'quiz' && baseQuiz && baseQuiz.questions.length > 0
        ? 'quiz'
        : 'gemini';

    const targetGrade = (
      opts?.grade ||
      activeCfg.grade ||
      effectiveSelectedGrade ||
      baseQuiz?.grade ||
      ''
    ).trim();
    const targetSubject = (
      opts?.subject ||
      activeCfg.subject ||
      effectiveSelectedSubject ||
      baseQuiz?.subject ||
      ''
    ).trim();
    const targetTopic = (
      opts?.topic ||
      activeCfg.topic.trim() ||
      selectedTopicGroup ||
      baseQuiz?.topic ||
      targetSubject
    ).trim();

    setErrorMessage(null);
    setBannerMessage(null);
    setIsCanvasPreviewActive(true);
    setPreviewTab('canvas');

    window.setTimeout(() => {
      document
        .getElementById('anteprima-verifica')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);

    if (effectiveSource === 'quiz' && baseQuiz) {
      setIsGeneratingCanvas(false);
      const resolvedGrade = (targetGrade || baseQuiz.grade || '').trim();
      const resolvedSubject = (targetSubject || baseQuiz.subject || '').trim();
      const resolvedTopic = (targetTopic || baseQuiz.topic || '').trim();
      const quizDraft = createInitialCanvasDraft({
        ...baseQuiz,
        grade: resolvedGrade,
        subject: resolvedSubject,
        topic: resolvedTopic,
        uppercaseMode: Boolean(activeCfg.uppercaseMode ?? baseQuiz.uppercaseMode),
      });

      const imgCacheKey = `${baseQuiz.id}|${normalizeText(resolvedGrade)}|${normalizeText(resolvedSubject)}|${normalizeText(resolvedTopic)}`;
      activeCanvasImageKeyRef.current = imgCacheKey;
      const cachedScene =
        !baseQuiz.coverImageUrl && !opts?.force
          ? canvasSceneImageCacheRef.current[imgCacheKey]
          : undefined;

      setAiCanvasDraft({
        ...quizDraft,
        sceneImageUrl: cachedScene?.url || quizDraft.sceneImageUrl,
        sceneImageCaption: cachedScene?.caption || quizDraft.sceneImageCaption,
        sourceOrigin: 'quiz',
      });

      if (!baseQuiz.coverImageUrl && !cachedScene) {
        const questionHints = baseQuiz.questions
          .slice(0, 4)
          .map((q) => q.prompt);
        void fetch('/api/images/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: buildAgeAndTopicImagePrompt({
              grade: resolvedGrade,
              subject: resolvedSubject,
              topic: resolvedTopic,
              title: baseQuiz.title,
              questionPrompts: questionHints,
            }),
            grade: resolvedGrade,
            subject: resolvedSubject,
            topic: resolvedTopic,
            questionHints,
            aspectRatio: '4:3',
            imageSize: '1K',
          }),
        })
          .then(async (res) => {
            if (!res.ok) return null;
            return (await res.json()) as {
              imageDataUrl?: string;
              note?: string;
            };
          })
          .then((data) => {
            const generatedUrl = data?.imageDataUrl;
            if (!generatedUrl) return;
            canvasSceneImageCacheRef.current[imgCacheKey] = {
              url: generatedUrl,
              caption: data?.note || resolvedTopic,
            };
            if (activeCanvasImageKeyRef.current !== imgCacheKey) return;
            setAiCanvasDraft((prev) => {
              if (!prev || prev.sourceOrigin !== 'quiz') return prev;
              return {
                ...prev,
                sceneImageUrl: generatedUrl,
                sceneImageCaption: data?.note || prev.sceneImageCaption,
              };
            });
            void refreshAiUsage();
          })
          .catch(() => {
            // Keep fallback topic scene SVG if image request fails
          });
      }
      return;
    }

    const activeSourceDocs =
      activeCfg.sourceDocuments && activeCfg.sourceDocuments.length > 0
        ? activeCfg.sourceDocuments
        : activeCfg.sourceDocument
          ? [activeCfg.sourceDocument]
          : [];
    const hasActiveSourceDocs = activeSourceDocs.length > 0;
    const docsSignature = activeSourceDocs
      .map((d) => `${d.fileName}:${d.sizeBytes}:${d.sourceUrl || ''}`)
      .join(';');

    const targetCanvasCount =
      baseQuiz && baseQuiz.questions.length > 0
        ? baseQuiz.questions.length
        : Math.min(12, Math.max(4, activeCfg.numQuestions || 6));

    const cacheKey = `gemini|${baseQuiz?.id || 'standalone'}|${normalizeText(baseQuiz?.title || '')}|${targetCanvasCount}|${normalizeText(targetGrade)}|${normalizeText(targetSubject)}|${normalizeText(targetTopic)}|${docsSignature}`;
    if (!opts?.force && canvasDraftCacheRef.current[cacheKey]) {
      const cached = canvasDraftCacheRef.current[cacheKey];
      const preservedTitle = baseQuiz?.title?.trim() || cached.title;
      setAiCanvasDraft({
        ...cached,
        title: preservedTitle,
        subtitle: preservedTitle,
        sourceOrigin: 'gemini',
      });
      return;
    }

    setIsGeneratingCanvas(true);

    const sameGrade =
      Boolean(baseQuiz) &&
      normalizeText(baseQuiz?.grade || '') === normalizeText(targetGrade);
    const sameSubject =
      Boolean(baseQuiz) &&
      normalizeText(baseQuiz?.subject || '') === normalizeText(targetSubject);
    const normQuizTopic = normalizeText(baseQuiz?.topic || '');
    const normTargetTopic = normalizeText(targetTopic);
    const sameTopic =
      Boolean(baseQuiz) &&
      (!normTargetTopic ||
        normQuizTopic === normTargetTopic ||
        normQuizTopic.includes(normTargetTopic) ||
        normTargetTopic.includes(normQuizTopic));

    const shouldReuseQuestions =
      !hasActiveSourceDocs &&
      Boolean(baseQuiz) &&
      sameGrade &&
      sameSubject &&
      sameTopic;

    try {
      const response = await fetch('/api/canvas/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          grade: targetGrade,
          subject: targetSubject,
          topic: targetTopic,
          quizTitle: baseQuiz?.title?.trim() || undefined,
          difficulty: activeCfg.difficulty,
          numQuestions: targetCanvasCount,
          uppercaseMode: Boolean(activeCfg.uppercaseMode),
          customInstructions: activeCfg.customInstructions,
          sourceDocuments: hasActiveSourceDocs ? activeSourceDocs : undefined,
          existingQuestions: shouldReuseQuestions
            ? baseQuiz?.questions
            : undefined,
        }),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(
          err.error || 'Errore durante la creazione dell’attività Canvas.'
        );
      }

      const data = (await response.json()) as {
        draft: CanvasActivityDraft;
        source?: 'gemini' | 'fallback';
      };

      if (data?.draft) {
        const resolvedTitle =
          baseQuiz?.title?.trim() ||
          data.draft.title ||
          targetTopic ||
          targetSubject;
        const taggedDraft: CanvasActivityDraft = {
          ...data.draft,
          title: resolvedTitle,
          subtitle: resolvedTitle,
          sourceOrigin: 'gemini',
        };
        canvasDraftCacheRef.current[cacheKey] = taggedDraft;
        setAiCanvasDraft({ ...taggedDraft });
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Impossibile completare l’adattamento Canvas per la classe selezionata.'
      );
    } finally {
      setIsGeneratingCanvas(false);
      void refreshAiUsage();
    }
  };

  const handleSelectCanvasSourceMode = async (
    nextSource: CanvasActivitySourceMode
  ) => {
    if (
      nextSource === 'quiz' &&
      (!currentQuiz || currentQuiz.questions.length === 0)
    ) {
      return;
    }
    setCanvasSourceMode(nextSource);
    if (isCanvasPreviewActive) {
      await generateAiCanvasActivity({
        grade: config.grade || effectiveSelectedGrade,
        subject: config.subject || effectiveSelectedSubject,
        topic:
          config.topic.trim() ||
          selectedTopicGroup ||
          currentQuiz?.topic ||
          config.subject ||
          effectiveSelectedSubject,
        baseQuiz: currentQuiz,
        sourceMode: nextSource,
        force: nextSource === 'quiz',
      });
    }
  };

  const handleUpdateQuiz = (updated: QuizDocument) => {
    setCurrentQuiz(updated);
    if (isCanvasPreviewActive && canvasSourceMode === 'quiz') {
      setAiCanvasDraft((prev) => ({
        ...createInitialCanvasDraft(updated),
        ...(prev?.sceneImageUrl
          ? {
              sceneImageUrl: prev.sceneImageUrl,
              sceneImageCaption: prev.sceneImageCaption,
            }
          : {}),
        sourceOrigin: 'quiz',
      }));
    }
    const nextHistory = saveQuizToTeacherHistory(account.email, updated);
    historyRef.current = nextHistory;
    setHistory(nextHistory);

    const existingCustomEntry = findSavedCustomEntryForQuiz(updated);
    if (existingCustomEntry) {
      const nextLabel =
        updated.title.trim() ||
        updated.topic.trim() ||
        existingCustomEntry.preset.label;
      const syncedSaved = saveQuizToPresetStore(account.email, {
        ...existingCustomEntry,
        preset: {
          ...existingCustomEntry.preset,
          label: nextLabel,
          description:
            updated.title.trim() || existingCustomEntry.preset.description,
          config: {
            ...existingCustomEntry.preset.config,
            topic:
              updated.topic.trim() || existingCustomEntry.preset.config.topic,
            numQuestions: updated.questions.length,
            difficulty: updated.difficulty,
            uppercaseMode: Boolean(updated.uppercaseMode),
          },
        },
        quiz: updated,
        savedAt: new Date().toISOString(),
      });
      savedPresetsRef.current = syncedSaved;
      setSavedPresets(syncedSaved);
    } else {
      setJustSavedPreset(false);
    }
  };

  const updateGroupsStore = (nextStore: CustomTopicGroupsStore) => {
    groupsStoreRef.current = nextStore;
    setGroupsStore(nextStore);
    saveCustomTopicGroups(account.email, nextStore);
  };

  const handleSaveQuizToPresets = (destination?: SavePresetDestination) => {
    if (!currentQuiz) return;

    const cleanDestGroup = destination?.topicGroup?.trim() || '';
    const useSmartDest =
      !cleanDestGroup || GENERIC_FALLBACK_GROUPS.has(cleanDestGroup);

    const result = autoFileQuizToBelongingGroup(
      currentQuiz,
      useSmartDest
        ? destination?.grade || destination?.subject
          ? {
              grade: destination?.grade,
              subject: destination?.subject,
            }
          : undefined
        : destination
    );

    const shortGrade = formatGradeShortLabel(result.grade);
    setBannerMessage(
      result.isUpdatingExisting
        ? `Verifica "${result.updatedPreset.label}" aggiornata nel gruppo "${result.topicGroup}" (${shortGrade} · ${result.subject}).`
        : `Nuova verifica "${result.updatedPreset.label}" inserita nel gruppo "${result.topicGroup}" (${shortGrade} · ${result.subject}).`
    );
  };

  const handleSelectGrade = (grade: SchoolGrade) => {
    setSelectedGrade(grade);
    setSelectedTopicGroup(null);
    setConfig((prev) => ({
      ...prev,
      subject: effectiveSelectedSubject,
      grade,
    }));
  };

  const handleSelectSubject = (subject: PresetSubject) => {
    setSelectedSubject(subject);
    setSelectedTopicGroup(null);
    setConfig((prev) => ({
      ...prev,
      subject,
      grade: effectiveSelectedGrade,
    }));
  };

  const handleSelectTopicGroup = (
    topicGroup: string | null,
    shouldFillTopic = true
  ) => {
    setSelectedTopicGroup(topicGroup);
    if (topicGroup && shouldFillTopic) {
      setActivePresetId(null);
      setConfig((prev) => ({
        ...prev,
        subject: effectiveSelectedSubject,
        grade: effectiveSelectedGrade,
        topic: topicGroup,
      }));
    }
  };

  const handleAddGroup = (scopeKey: string, groupName: string) => {
    const next = addCustomTopicGroup(groupsStore, scopeKey, groupName);
    updateGroupsStore(next);
    setBannerMessage(`Gruppo "${groupName.trim()}" aggiunto in Argomento.`);
  };

  const handleRenameGroup = (
    scopeKey: string,
    oldName: string,
    newName: string,
    presetsInScope: QuizPreset[]
  ) => {
    const nextStore = renameTopicGroupInStore({
      store: groupsStore,
      scopeKey,
      oldName,
      newName,
      presetsInScope,
    });
    updateGroupsStore(nextStore);

    let nextSaved = savedPresets;
    let changedSaved = false;
    for (const preset of presetsInScope) {
      const savedEntry = savedPresets[preset.id];
      if (
        savedEntry &&
        (savedEntry.preset.topicGroup === oldName || !savedEntry.preset.topicGroup)
      ) {
        nextSaved = saveQuizToPresetStore(account.email, {
          ...savedEntry,
          preset: {
            ...savedEntry.preset,
            topicGroup: newName,
          },
        });
        changedSaved = true;
      }
    }
    if (changedSaved) {
      setSavedPresets(nextSaved);
    }
    setBannerMessage(`Gruppo "${oldName}" rinominato in "${newName}".`);
  };

  const handleDeleteGroup = (
    scopeKey: string,
    groupName: string,
    presetsToReassign: QuizPreset[],
    fallbackGroupName: string
  ) => {
    const nextStore = deleteTopicGroupFromStore({
      store: groupsStore,
      scopeKey,
      groupName,
      presetsToReassign,
      fallbackGroupName,
    });
    updateGroupsStore(nextStore);

    let nextSaved = savedPresets;
    let changedSaved = false;
    for (const preset of presetsToReassign) {
      const savedEntry = savedPresets[preset.id];
      if (savedEntry) {
        nextSaved = saveQuizToPresetStore(account.email, {
          ...savedEntry,
          preset: {
            ...savedEntry.preset,
            topicGroup: fallbackGroupName,
          },
        });
        changedSaved = true;
      }
    }
    if (changedSaved) {
      setSavedPresets(nextSaved);
    }
    setBannerMessage(
      presetsToReassign.length > 0
        ? `Gruppo "${groupName}" eliminato; le verifiche sono state spostate in "${fallbackGroupName}".`
        : `Gruppo "${groupName}" eliminato.`
    );
  };

  const handleMovePresetToGroup = (
    scopeKey: string,
    presetId: string,
    targetGroupName: string
  ) => {
    const nextStore = movePresetToTopicGroup(
      groupsStore,
      scopeKey,
      presetId,
      targetGroupName
    );
    updateGroupsStore(nextStore);

    const savedEntry = savedPresets[presetId];
    if (savedEntry) {
      const nextSaved = saveQuizToPresetStore(account.email, {
        ...savedEntry,
        preset: {
          ...savedEntry.preset,
          topicGroup: targetGroupName,
        },
      });
      setSavedPresets(nextSaved);
    }
    setSelectedTopicGroup(targetGroupName);
    setBannerMessage(`Verifica spostata nel gruppo "${targetGroupName}".`);
  };

  const handleResetGroupsForScope = (
    scopeKey: string,
    scopePresetIds: string[]
  ) => {
    const nextStore = resetTopicGroupsForScope(
      groupsStore,
      scopeKey,
      scopePresetIds
    );
    updateGroupsStore(nextStore);
    setSelectedTopicGroup(null);
    setBannerMessage(
      'Gruppi e verifiche predefinite ripristinati alla configurazione originale.'
    );
  };

  const handleAddSubject = (subjectName: string) => {
    const clean = subjectName.trim();
    if (!clean) return;
    const nextStore = addSubjectToStore(groupsStore, clean);
    updateGroupsStore(nextStore);
    setBannerMessage(`Materia "${clean}" aggiunta.`);
  };

  const handleRenameSubject = (oldName: string, newName: string) => {
    const cleanNew = newName.trim();
    if (!cleanNew || oldName === cleanNew) return;
    const nextStore = renameSubjectInStore({
      store: groupsStore,
      oldName,
      newName: cleanNew,
    });
    updateGroupsStore(nextStore);

    let nextSaved = savedPresets;
    let changedSaved = false;
    for (const entry of Object.values(savedPresets)) {
      if (entry.preset.category === oldName) {
        nextSaved = saveQuizToPresetStore(account.email, {
          ...entry,
          preset: {
            ...entry.preset,
            category: cleanNew,
          },
          quiz: {
            ...entry.quiz,
            subject: cleanNew,
          },
        });
        changedSaved = true;
      }
    }
    if (changedSaved) {
      setSavedPresets(nextSaved);
    }

    if (effectiveSelectedSubject === oldName) {
      setSelectedSubject(cleanNew);
      setConfig((prev) => ({ ...prev, subject: cleanNew }));
    }
    if (currentQuiz?.subject === oldName) {
      setCurrentQuiz((prev) =>
        prev ? { ...prev, subject: cleanNew } : prev
      );
    }

    setBannerMessage(`Materia "${oldName}" rinominata in "${cleanNew}".`);
  };

  const handleDeleteSubject = (
    subjectName: string,
    presetsToReassign: QuizPreset[],
    fallbackSubject: string
  ) => {
    const nextStore = deleteSubjectFromStore({
      store: groupsStore,
      subjectName,
      presetsToReassign,
      fallbackSubject,
    });
    updateGroupsStore(nextStore);

    let nextSaved = savedPresets;
    let changedSaved = false;
    for (const preset of presetsToReassign) {
      const savedEntry = savedPresets[preset.id];
      if (savedEntry) {
        nextSaved = saveQuizToPresetStore(account.email, {
          ...savedEntry,
          preset: {
            ...savedEntry.preset,
            category: fallbackSubject,
          },
          quiz: {
            ...savedEntry.quiz,
            subject: fallbackSubject,
          },
        });
        changedSaved = true;
      }
    }
    if (changedSaved) {
      setSavedPresets(nextSaved);
    }

    if (effectiveSelectedSubject === subjectName) {
      setSelectedSubject(fallbackSubject);
      setSelectedTopicGroup(null);
      setConfig((prev) => ({ ...prev, subject: fallbackSubject }));
    }

    setBannerMessage(
      presetsToReassign.length > 0
        ? `Materia "${subjectName}" eliminata; le verifiche sono state spostate in "${fallbackSubject}".`
        : `Materia "${subjectName}" eliminata.`
    );
  };

  const handleMoveSubjectOrder = (
    currentSubjects: string[],
    subjectName: string,
    direction: -1 | 1
  ) => {
    const nextStore = moveSubjectOrderInStore(
      groupsStore,
      currentSubjects,
      subjectName,
      direction
    );
    updateGroupsStore(nextStore);
  };

  const handleSortSubjectsAlphabetically = (currentSubjects: string[]) => {
    const { nextStore, sortedSubjects } = sortSubjectsAlphabeticallyInStore(
      groupsStore,
      currentSubjects
    );
    updateGroupsStore(nextStore);
    setBannerMessage(
      `Materie ordinate alfabeticamente: ${sortedSubjects.join(', ')}.`
    );
  };

  const handleResetSubjects = () => {
    const nextStore = resetSubjectsInStore(groupsStore);
    updateGroupsStore(nextStore);
    if (!PRESET_SUBJECTS.includes(effectiveSelectedSubject)) {
      setSelectedSubject(PRESET_SUBJECTS[0]);
      setConfig((prev) => ({ ...prev, subject: PRESET_SUBJECTS[0] }));
    }
    setSelectedTopicGroup(null);
    setBannerMessage('Materie ripristinate alla configurazione predefinita.');
  };

  const handleMovePresetToSubject = (
    presetId: string,
    targetSubject: string
  ) => {
    const nextStore = movePresetToSubjectInStore(
      groupsStore,
      presetId,
      targetSubject
    );
    updateGroupsStore(nextStore);

    const savedEntry = savedPresets[presetId];
    if (savedEntry) {
      const nextSaved = saveQuizToPresetStore(account.email, {
        ...savedEntry,
        preset: {
          ...savedEntry.preset,
          category: targetSubject,
        },
        quiz: {
          ...savedEntry.quiz,
          subject: targetSubject,
        },
      });
      setSavedPresets(nextSaved);
    }

    setSelectedSubject(targetSubject);
    setSelectedTopicGroup(null);
    setConfig((prev) => ({ ...prev, subject: targetSubject }));
    setBannerMessage(`Verifica spostata nella materia "${targetSubject}".`);
  };

  const handleAddGrade = (gradeName: string) => {
    const clean = gradeName.trim();
    if (!clean) return;
    const nextStore = addGradeToStore(groupsStore, clean);
    updateGroupsStore(nextStore);
    setBannerMessage(`Classe "${formatGradeShortLabel(clean)}" aggiunta.`);
  };

  const handleRenameGrade = (oldValue: string, newLabel: string) => {
    const cleanNew = newLabel.trim();
    if (!cleanNew || oldValue === cleanNew) return;
    const oldShort = formatGradeShortLabel(oldValue);
    const newShort = formatGradeShortLabel(cleanNew);

    const nextStore = renameGradeInStore({
      store: groupsStore,
      oldValue,
      newLabel: cleanNew,
    });
    updateGroupsStore(nextStore);

    let nextSaved = savedPresets;
    let changedSaved = false;
    for (const entry of Object.values(savedPresets)) {
      if (resolvePresetGrade(entry.preset, groupsStore, entry) === oldValue) {
        nextSaved = saveQuizToPresetStore(account.email, {
          ...entry,
          preset: {
            ...entry.preset,
            subject: newShort,
            config: {
              ...entry.preset.config,
              grade: cleanNew,
            },
          },
          quiz: {
            ...entry.quiz,
            grade: cleanNew,
          },
        });
        changedSaved = true;
      }
    }
    if (changedSaved) {
      setSavedPresets(nextSaved);
    }

    if (effectiveSelectedGrade === oldValue) {
      setSelectedGrade(cleanNew);
      setConfig((prev) => ({ ...prev, grade: cleanNew }));
    }
    if (currentQuiz?.grade === oldValue) {
      setCurrentQuiz((prev) =>
        prev ? { ...prev, grade: cleanNew } : prev
      );
    }

    setBannerMessage(`Classe "${oldShort}" rinominata in "${newShort}".`);
  };

  const handleDeleteGrade = (
    gradeValue: string,
    presetsToReassign: QuizPreset[],
    fallbackGrade: string
  ) => {
    const nextStore = deleteGradeFromStore({
      store: groupsStore,
      gradeValue,
      presetsToReassign,
      fallbackGrade,
    });
    updateGroupsStore(nextStore);

    const fallbackShort = formatGradeShortLabel(fallbackGrade);
    let nextSaved = savedPresets;
    let changedSaved = false;
    for (const preset of presetsToReassign) {
      const savedEntry = savedPresets[preset.id];
      if (savedEntry) {
        nextSaved = saveQuizToPresetStore(account.email, {
          ...savedEntry,
          preset: {
            ...savedEntry.preset,
            subject: fallbackShort,
            config: {
              ...savedEntry.preset.config,
              grade: fallbackGrade,
            },
          },
          quiz: {
            ...savedEntry.quiz,
            grade: fallbackGrade,
          },
        });
        changedSaved = true;
      }
    }
    if (changedSaved) {
      setSavedPresets(nextSaved);
    }

    if (effectiveSelectedGrade === gradeValue) {
      setSelectedGrade(fallbackGrade);
      setSelectedTopicGroup(null);
      setConfig((prev) => ({ ...prev, grade: fallbackGrade }));
    }

    const gradeShort = formatGradeShortLabel(gradeValue);
    setBannerMessage(
      presetsToReassign.length > 0
        ? `Classe "${gradeShort}" eliminata; le verifiche sono state spostate in "${fallbackShort}".`
        : `Classe "${gradeShort}" eliminata.`
    );
  };

  const handleMoveGradeOrder = (
    currentGradeValues: string[],
    gradeValue: string,
    direction: -1 | 1
  ) => {
    const nextStore = moveGradeOrderInStore(
      groupsStore,
      currentGradeValues,
      gradeValue,
      direction
    );
    updateGroupsStore(nextStore);
  };

  const handleSortGradesAlphabetically = (currentGrades: GradeOptionItem[]) => {
    const { nextStore, sortedGrades } = sortGradesInStore(
      groupsStore,
      currentGrades
    );
    updateGroupsStore(nextStore);
    setBannerMessage(
      `Classi ordinate: ${sortedGrades.map((g) => g.shortLabel).join(', ')}.`
    );
  };

  const handleResetGrades = () => {
    const nextStore = resetGradesInStore(groupsStore);
    updateGroupsStore(nextStore);
    if (!PRESET_CLASS_GRADES.some((g) => g.value === effectiveSelectedGrade)) {
      setSelectedGrade(DEFAULT_CLASS_GRADE);
      setConfig((prev) => ({ ...prev, grade: DEFAULT_CLASS_GRADE }));
    }
    setSelectedTopicGroup(null);
    setBannerMessage('Classi ripristinate alla configurazione predefinita.');
  };

  const handleMovePresetToGrade = (presetId: string, targetGrade: string) => {
    const nextStore = movePresetToGradeInStore(
      groupsStore,
      presetId,
      targetGrade
    );
    updateGroupsStore(nextStore);

    const targetShort = formatGradeShortLabel(targetGrade);
    const savedEntry = savedPresets[presetId];
    if (savedEntry) {
      const nextSaved = saveQuizToPresetStore(account.email, {
        ...savedEntry,
        preset: {
          ...savedEntry.preset,
          subject: targetShort,
          config: {
            ...savedEntry.preset.config,
            grade: targetGrade,
          },
        },
        quiz: {
          ...savedEntry.quiz,
          grade: targetGrade,
        },
      });
      setSavedPresets(nextSaved);
    }

    if (currentQuiz?.presetId === presetId) {
      setCurrentQuiz((prev) =>
        prev ? { ...prev, grade: targetGrade } : prev
      );
    }

    setSelectedGrade(targetGrade);
    setSelectedTopicGroup(null);
    setConfig((prev) => ({ ...prev, grade: targetGrade }));
    setBannerMessage(`Verifica spostata nella classe "${targetShort}".`);
  };

  const handleAutoOrganizeScope = () => {
    const { nextStore, updatedSavedTopicGroups, createdGroups } =
      autoOrganizePresetsInScope({
        grade: effectiveSelectedGrade,
        subject: effectiveSelectedSubject,
        allPresets: allCandidatePresets,
        savedPresets,
        groupsStore,
      });
    updateGroupsStore(nextStore);

    let nextSaved = savedPresets;
    let changedSaved = false;
    for (const [presetId, targetGroup] of Object.entries(
      updatedSavedTopicGroups
    )) {
      const savedEntry = nextSaved[presetId];
      if (savedEntry && savedEntry.preset.topicGroup !== targetGroup) {
        nextSaved = saveQuizToPresetStore(account.email, {
          ...savedEntry,
          preset: {
            ...savedEntry.preset,
            topicGroup: targetGroup,
          },
        });
        changedSaved = true;
      }
    }
    if (changedSaved) {
      setSavedPresets(nextSaved);
    }

    const gradeShort = formatGradeShortLabel(effectiveSelectedGrade);

    if (createdGroups.length > 0) {
      setSelectedTopicGroup(createdGroups[0]);
      setBannerMessage(
        `Verifiche ordinate negli argomenti corrispondenti (${gradeShort} · ${effectiveSelectedSubject}). Nuovi argomenti creati: ${createdGroups.join(', ')}.`
      );
    } else {
      setBannerMessage(
        `Argomenti e verifiche ordinati alfabeticamente per ${gradeShort} · ${effectiveSelectedSubject}.`
      );
    }
  };

  const handleSelectPreset = (
    preset: QuizPreset,
    activeGrade: SchoolGrade
  ) => {
    setActivePresetId(preset.id);
    setJustSavedPreset(false);
    setErrorMessage(null);

    const savedEntry = savedPresets[preset.id];
    const resolvedSubject = resolvePresetSubject(preset, groupsStore, savedEntry);
    if (savedEntry) {
      setConfig((prev) => ({
        ...prev,
        ...preset.config,
        subject: resolvedSubject,
        topic: savedEntry.quiz.topic,
        numQuestions: savedEntry.quiz.questions.length,
        grade: savedEntry.quiz.grade,
        difficulty: savedEntry.quiz.difficulty,
        selectedQuestionTypes:
          preset.config.selectedQuestionTypes || prev.selectedQuestionTypes,
        uppercaseMode: Boolean(savedEntry.quiz.uppercaseMode),
        scoringGrid: { ...prev.scoringGrid },
      }));
      setCurrentQuiz(savedEntry.quiz);
      setViewMode('teacher');
      setPreviewTab('quiz');
      setIsCanvasPreviewActive(false);
      setAiCanvasDraft(null);
      setBannerMessage(
        `Verifica salvata "${savedEntry.preset.label}" caricata in Vista Docente.`
      );
      window.setTimeout(() => {
        document
          .getElementById('anteprima-verifica')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    } else {
      setConfig((prev) => ({
        ...prev,
        ...preset.config,
        subject: resolvedSubject,
        questionTypeMode: prev.questionTypeMode,
        selectedQuestionTypes: prev.selectedQuestionTypes,
        grade:
          activeGrade !== 'Scuola Primaria'
            ? activeGrade
            : preset.config.grade || prev.grade,
        scoringGrid: { ...prev.scoringGrid },
      }));
    }
  };

  const handleResetSavedPreset = (presetId: string) => {
    const isBuiltIn = DIDACTIC_PRESETS.some((p) => p.id === presetId);
    const savedEntry = savedPresets[presetId];
    const quizIdToRemove = savedEntry?.quiz.id;

    if (!isBuiltIn && savedEntry) {
      archiveDeletedPreset(account.email, savedEntry);
    }
    const next = removeSavedPreset(account.email, presetId);
    savedPresetsRef.current = next;
    setSavedPresets(next);

    if (!isBuiltIn) {
      const nextHistory = historyRef.current.filter(
        (q) =>
          q.presetId !== presetId &&
          !(quizIdToRemove && q.id === quizIdToRemove)
      );
      historyRef.current = nextHistory;
      setHistory(nextHistory);
      saveTeacherHistoryList(account.email, nextHistory);
    }

    fetch('/api/teacher-backup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: account.email,
        deletePresetIds: [presetId],
        deleteQuizIds: !isBuiltIn && quizIdToRemove ? [quizIdToRemove] : [],
      }),
    }).catch(() => {});

    if (firebaseUser?.emailVerified) {
      void deleteCloudQuizRecords(
        firebaseUser.uid,
        [presetId],
        !isBuiltIn && quizIdToRemove ? [quizIdToRemove] : []
      ).catch(() => {});
    }

    if (activePresetId === presetId && !isBuiltIn) {
      setActivePresetId(null);
    }
    if (currentQuiz?.presetId === presetId) {
      setJustSavedPreset(false);
      if (!isBuiltIn) {
        setCurrentQuiz((prev) =>
          prev && prev.presetId === presetId
            ? { ...prev, presetId: undefined }
            : prev
        );
      }
    }
    setBannerMessage(
      isBuiltIn
        ? 'Verifica ripristinata alla versione predefinita.'
        : 'Verifica personalizzata rimossa da Verifiche di Balduino.'
    );
  };

  const handleDeletePreset = (preset: QuizPreset) => {
    const savedEntry = savedPresetsRef.current[preset.id];
    const matchingHistoryItems = historyRef.current.filter(
      (q) =>
        q.presetId === preset.id ||
        (savedEntry?.quiz.id && q.id === savedEntry.quiz.id)
    );
    const quizIdsToRemove = Array.from(
      new Set(
        [
          savedEntry?.quiz.id,
          ...matchingHistoryItems.map((q) => q.id),
        ].filter((id): id is string => Boolean(id))
      )
    );
    const presetIdsToRemove = new Set<string>([preset.id]);
    for (const qid of quizIdsToRemove) {
      const cleanQId = qid.replace(/[^a-z0-9_-]/gi, '');
      if (cleanQId) {
        presetIdsToRemove.add(`custom_${cleanQId}`);
        presetIdsToRemove.add(`recovered_${cleanQId}`);
      }
    }

    permanentlyDeleteQuizFromLocalStorage({ presetId: preset.id });
    for (const qid of quizIdsToRemove) {
      permanentlyDeleteQuizFromLocalStorage({
        presetId: preset.id,
        quizId: qid,
      });
    }

    const nextSaved: Record<string, SavedPresetEntry> = {};
    for (const [pid, entry] of Object.entries(savedPresetsRef.current)) {
      if (
        presetIdsToRemove.has(pid) ||
        presetIdsToRemove.has(entry.presetId) ||
        quizIdsToRemove.includes(entry.quiz.id)
      ) {
        continue;
      }
      nextSaved[pid] = entry;
    }
    savedPresetsRef.current = nextSaved;
    setSavedPresets(nextSaved);
    saveAllPresetsMap(account.email, nextSaved);

    const nextHistory = historyRef.current.filter(
      (q) =>
        !(q.presetId && presetIdsToRemove.has(q.presetId)) &&
        !quizIdsToRemove.includes(q.id)
    );
    historyRef.current = nextHistory;
    setHistory(nextHistory);
    saveTeacherHistoryList(account.email, nextHistory);

    const prevStore = groupsStoreRef.current;
    const nextOverrides: Record<string, string> = {};
    for (const [k, v] of Object.entries(prevStore.presetGroupOverrides)) {
      const matched = Array.from(presetIdsToRemove).some((pid) =>
        k.endsWith(`::${pid}`)
      );
      if (!matched) {
        nextOverrides[k] = v;
      }
    }
    const nextSubjectOverrides = { ...(prevStore.presetSubjectOverrides || {}) };
    const nextGradeOverrides = { ...(prevStore.presetGradeOverrides || {}) };
    for (const pid of presetIdsToRemove) {
      delete nextSubjectOverrides[pid];
      delete nextGradeOverrides[pid];
    }

    const nextGroupsStore: CustomTopicGroupsStore = {
      ...prevStore,
      hiddenPresetIds: (prevStore.hiddenPresetIds || []).filter(
        (id) => !presetIdsToRemove.has(id)
      ),
      permanentlyDeletedPresetIds: Array.from(
        new Set([
          ...(prevStore.permanentlyDeletedPresetIds || []),
          ...Array.from(presetIdsToRemove),
        ])
      ),
      presetGroupOverrides: nextOverrides,
      presetSubjectOverrides: nextSubjectOverrides,
      presetGradeOverrides: nextGradeOverrides,
    };
    updateGroupsStore(nextGroupsStore);

    if (activePresetId && presetIdsToRemove.has(activePresetId)) {
      setActivePresetId(null);
      setJustSavedPreset(false);
    }
    if (
      currentQuiz &&
      (quizIdsToRemove.includes(currentQuiz.id) ||
        (currentQuiz.presetId && presetIdsToRemove.has(currentQuiz.presetId)))
    ) {
      setJustSavedPreset(false);
      setCurrentQuiz(null);
    }

    const presetIdArray = Array.from(presetIdsToRemove);
    void (async () => {
      try {
        await deleteQuizFromAllIdbBuckets(presetIdArray, quizIdsToRemove);
        await saveIdbTeacherBucket(account.email, {
          savedPresets: nextSaved,
          history: nextHistory,
          groupsStore: nextGroupsStore,
        });
      } catch {
        // ignore IndexedDB errors
      }
    })();

    fetch('/api/teacher-backup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: account.email,
        deletePresetIds: presetIdArray,
        deleteQuizIds: quizIdsToRemove,
      }),
    }).catch(() => {});

    if (firebaseUser?.emailVerified) {
      void (async () => {
        try {
          await deleteCloudQuizRecords(
            firebaseUser.uid,
            presetIdArray,
            quizIdsToRemove
          );
          await saveCloudTopicGroups(firebaseUser.uid, nextGroupsStore);
        } catch (err) {
          console.error('Errore eliminazione Cloud Firestore:', err);
          setErrorMessage(
            'Verifica eliminata dal browser, ma si è verificato un errore durante la rimozione su Cloud Firestore.'
          );
        }
      })();
    }

    setBannerMessage(`Verifica "${preset.label}" eliminata definitivamente.`);
  };

  const handleRecoverAllQuizzes = async (options?: {
    silentIfNothingNew?: boolean;
    includePermanentlyDeleted?: boolean;
  }) => {
    let serverData: {
      savedPresets?: Record<string, SavedPresetEntry>;
      history?: QuizDocument[];
    } | null = null;
    try {
      const resp = await fetch(
        `/api/teacher-backup?email=${encodeURIComponent(account.email)}`
      );
      if (resp.ok) {
        serverData = await resp.json();
      }
    } catch {
      // ignore offline error
    }

    const result = restoreCreatedQuizzesToStores({
      savedPresets: savedPresetsRef.current,
      history: historyRef.current,
      groupsStore: groupsStoreRef.current,
      localStorageData: collectRecoverableLocalStorageQuizzes(),
      serverBackup: serverData,
      options: {
        includeBuiltInHidden: true,
        includePermanentlyDeletedBuiltIns: Boolean(
          options?.includePermanentlyDeleted
        ),
        includePermanentlyDeletedCustom: false,
        defaultGrade: DEFAULT_CLASS_GRADE,
        defaultSubject: effectiveSelectedSubject,
      },
    });

    if (result.changed) {
      updateGroupsStore(result.nextGroupsStore);
      savedPresetsRef.current = result.nextSavedPresets;
      setSavedPresets(result.nextSavedPresets);
      const savedOk = saveAllPresetsMap(account.email, result.nextSavedPresets);
      historyRef.current = result.nextHistory;
      setHistory(result.nextHistory);
      saveTeacherHistoryList(account.email, result.nextHistory);
      if (savedOk) {
        clearDeletedPresetsArchives();
      }
      if (currentQuiz) {
        const matchedUpdated =
          (currentQuiz.presetId &&
            result.nextSavedPresets[currentQuiz.presetId]) ||
          Object.values(result.nextSavedPresets).find(
            (e) => e.quiz.id === currentQuiz.id
          );
        if (matchedUpdated) {
          setCurrentQuiz(matchedUpdated.quiz);
          setActivePresetId(matchedUpdated.presetId);
        }
      }
    }

    const customTotal = Object.values(result.nextSavedPresets).filter(
      (e) => !DIDACTIC_PRESETS.some((d) => d.id === e.presetId)
    ).length;

    if (result.restoredCustomCount > 0 || result.restoredBuiltInCount > 0) {
      const parts: string[] = [];
      if (result.restoredCustomCount > 0) {
        parts.push(
          `ripristinate ${result.restoredCustomCount} verifiche create da te`
        );
      }
      if (result.restoredBuiltInCount > 0) {
        parts.push(
          `ripristinate ${result.restoredBuiltInCount} verifiche predefinite/nascoste`
        );
      }
      setBannerMessage(`Ripristino completato: ${parts.join(', ')}.`);
    } else if (!options?.silentIfNothingNew) {
      setBannerMessage(
        customTotal > 0
          ? `Tutte le tue ${customTotal} verifiche create sono già attive e visibili nei rispettivi argomenti.`
          : 'Nessuna ulteriore verifica nascosta o eliminata trovata in archivio.'
      );
    }
  };

  const handleImportBackupJson = (payload: {
    savedPresets?: Record<string, SavedPresetEntry>;
    history?: QuizDocument[];
  }) => {
    const result = restoreCreatedQuizzesToStores({
      savedPresets: savedPresetsRef.current,
      history: historyRef.current,
      groupsStore: groupsStoreRef.current,
      localStorageData: collectRecoverableLocalStorageQuizzes(),
      serverBackup: payload,
      options: {
        includeBuiltInHidden: true,
        includePermanentlyDeletedBuiltIns: false,
        includePermanentlyDeletedCustom: true,
        defaultGrade: DEFAULT_CLASS_GRADE,
        defaultSubject: effectiveSelectedSubject,
      },
    });

    if (result.changed) {
      updateGroupsStore(result.nextGroupsStore);
      savedPresetsRef.current = result.nextSavedPresets;
      setSavedPresets(result.nextSavedPresets);
      saveAllPresetsMap(account.email, result.nextSavedPresets);
      historyRef.current = result.nextHistory;
      setHistory(result.nextHistory);
      saveTeacherHistoryList(account.email, result.nextHistory);
      setBannerMessage(
        `Importate ${result.restoredCustomCount + result.restoredBuiltInCount} verifiche dal file di backup.`
      );
    } else {
      setBannerMessage(
        'Tutte le verifiche presenti nel file di backup risultano già caricate.'
      );
    }
  };

  const handleNavigateToGroup = (
    grade: SchoolGrade,
    subject: PresetSubject,
    topicGroup: string
  ) => {
    setSelectedGrade(grade);
    setSelectedSubject(subject);
    setSelectedTopicGroup(topicGroup);
    setConfig((prev) => ({
      ...prev,
      subject,
      grade,
      topic: topicGroup,
    }));
  };

  const handleRestoreRecoveredItems = (
    requests: RestoreQuizDestinationRequest[],
    options?: { navigateToFirst?: boolean; closeAfter?: boolean }
  ) => {
    if (requests.length === 0) return;

    let nextStore: CustomTopicGroupsStore = {
      ...groupsStore,
      hiddenPresetIds: [...(groupsStore.hiddenPresetIds || [])],
      permanentlyDeletedPresetIds: [
        ...(groupsStore.permanentlyDeletedPresetIds || []),
      ],
      customGroupsByScope: { ...groupsStore.customGroupsByScope },
      hiddenGroupsByScope: { ...groupsStore.hiddenGroupsByScope },
      presetGroupOverrides: { ...groupsStore.presetGroupOverrides },
      presetSubjectOverrides: { ...(groupsStore.presetSubjectOverrides || {}) },
    };
    const nextSaved: Record<string, SavedPresetEntry> = { ...savedPresets };
    const nextHistoryMap = new Map<string, QuizDocument>();
    for (const h of history) {
      nextHistoryMap.set(h.id, h);
    }

    for (const req of requests) {
      const { item, grade, subject, topicGroup } = req;
      const cleanSubject = subject.trim() || effectiveSelectedSubject;
      const cleanGroup =
        topicGroup.trim() || item.suggestedGroup || item.title || 'Nuovo argomento';
      const scopeKey = getGroupScopeKey(grade, cleanSubject);
      const shortGradeMatch = grade.match(/Classe\s+\d+ª/);
      const shortGrade = shortGradeMatch ? shortGradeMatch[0] : 'Primaria';

      // Unhide preset if hidden or previously deleted
      nextStore.hiddenPresetIds = (nextStore.hiddenPresetIds || []).filter(
        (id) => id !== item.presetId
      );
      nextStore.permanentlyDeletedPresetIds = (
        nextStore.permanentlyDeletedPresetIds || []
      ).filter((id) => id !== item.presetId);

      // Ensure subject exists and is visible
      nextStore = addSubjectToStore(nextStore, cleanSubject);

      // Unhide group in target scope if previously hidden
      if (nextStore.hiddenGroupsByScope[scopeKey]?.length) {
        nextStore.hiddenGroupsByScope = {
          ...nextStore.hiddenGroupsByScope,
          [scopeKey]: nextStore.hiddenGroupsByScope[scopeKey].filter(
            (g) => g.toLowerCase() !== cleanGroup.toLowerCase()
          ),
        };
      }

      // Remove stale group overrides for this preset across scopes
      const nextOverrides: Record<string, string> = {};
      const suffix = `::${item.presetId}`;
      for (const [k, v] of Object.entries(nextStore.presetGroupOverrides)) {
        if (!k.endsWith(suffix)) {
          nextOverrides[k] = v;
        }
      }
      nextStore.presetGroupOverrides = nextOverrides;

      const builtIn = DIDACTIC_PRESETS.find((d) => d.id === item.presetId);
      const isBuiltInGroupInScope = DIDACTIC_PRESETS.some((p) => {
        if (
          resolvePresetSubject(p, nextStore) !== cleanSubject ||
          resolvePresetGrade(p, nextStore) !== grade ||
          !p.topicGroup
        ) {
          return false;
        }
        const renamed =
          (nextStore.renamedGroupsByScope[scopeKey] || {})[p.topicGroup] ||
          p.topicGroup;
        return renamed.toLowerCase() === cleanGroup.toLowerCase();
      });

      if (!isBuiltInGroupInScope) {
        nextStore = addCustomTopicGroup(nextStore, scopeKey, cleanGroup);
      }

      if (builtIn) {
        const naturalSubject = resolvePresetSubject(builtIn, {
          ...nextStore,
          presetSubjectOverrides: {},
        });
        if (naturalSubject === cleanSubject) {
          const nextSubjOverrides = { ...(nextStore.presetSubjectOverrides || {}) };
          delete nextSubjOverrides[builtIn.id];
          nextStore.presetSubjectOverrides = nextSubjOverrides;
        } else {
          nextStore = movePresetToSubjectInStore(
            nextStore,
            builtIn.id,
            cleanSubject
          );
        }

        const renames = nextStore.renamedGroupsByScope[scopeKey] || {};
        const naturalGroup = builtIn.topicGroup
          ? renames[builtIn.topicGroup] || builtIn.topicGroup
          : '';
        if (
          naturalGroup.toLowerCase() !== cleanGroup.toLowerCase() ||
          resolvePresetGrade(builtIn, nextStore) !== grade
        ) {
          nextStore = movePresetToTopicGroup(
            nextStore,
            scopeKey,
            builtIn.id,
            cleanGroup
          );
        }

        if (item.quiz) {
          nextSaved[builtIn.id] = {
            presetId: builtIn.id,
            preset: {
              ...builtIn,
              category: cleanSubject,
              subject: shortGrade,
              topicGroup: cleanGroup,
              config: {
                ...builtIn.config,
                subject: cleanSubject,
                grade,
                topic: item.quiz.topic || builtIn.config.topic,
                numQuestions: item.quiz.questions.length,
                difficulty: item.quiz.difficulty,
                uppercaseMode: Boolean(item.quiz.uppercaseMode),
              },
            },
            quiz: {
              ...item.quiz,
              subject: cleanSubject,
              grade,
              presetId: builtIn.id,
            },
            savedAt: new Date().toISOString(),
          };
        }
      } else {
        const baseQuiz = item.quiz;
        if (baseQuiz) {
          const updatedPreset: QuizPreset = {
            ...item.preset,
            id: item.presetId,
            category: cleanSubject,
            subject: shortGrade,
            topicGroup: cleanGroup,
            config: {
              ...item.preset.config,
              subject: cleanSubject,
              grade,
              topic:
                item.preset.config.topic ||
                baseQuiz.topic ||
                item.preset.label,
              numQuestions: baseQuiz.questions.length,
              difficulty: baseQuiz.difficulty,
              uppercaseMode: Boolean(baseQuiz.uppercaseMode),
            },
          };
          const updatedQuiz: QuizDocument = {
            ...baseQuiz,
            subject: cleanSubject,
            grade,
            presetId: item.presetId,
          };
          nextSaved[item.presetId] = {
            presetId: item.presetId,
            preset: updatedPreset,
            quiz: updatedQuiz,
            savedAt: new Date().toISOString(),
          };
          if (!nextHistoryMap.has(updatedQuiz.id)) {
            nextHistoryMap.set(updatedQuiz.id, updatedQuiz);
          }
        }
      }

      removeDeletedPresetFromArchives(item.presetId);
    }

    const nextHistory = Array.from(nextHistoryMap.values())
      .sort((a, b) =>
        (b.updatedAt || b.createdAt || '').localeCompare(
          a.updatedAt || a.createdAt || ''
        )
      )
      .slice(0, 60);

    updateGroupsStore(nextStore);
    setSavedPresets(nextSaved);
    saveAllPresetsMap(account.email, nextSaved);
    setHistory(nextHistory);
    saveTeacherHistoryList(account.email, nextHistory);

    if (options?.navigateToFirst && requests.length > 0) {
      const first = requests[0];
      handleNavigateToGroup(
        first.grade,
        first.subject.trim() || effectiveSelectedSubject,
        first.topicGroup.trim() || first.item.suggestedGroup
      );
    }

    if (options?.closeAfter) {
      setIsRecoverModalOpen(false);
    }

    if (requests.length === 1) {
      const only = requests[0];
      setBannerMessage(
        `Verifica "${only.item.title}" ripristinata nell'argomento "${only.topicGroup}" (${only.subject}).`
      );
    } else {
      setBannerMessage(
        `Ripristinate ${requests.length} verifiche negli argomenti corrispondenti.`
      );
    }
  };

  const handlePermanentlyDeleteRecoveredItems = (
    itemsToDelete: RecoverableQuizItem[]
  ) => {
    if (itemsToDelete.length === 0) return;

    const deletedPresetIds = new Set<string>();
    const deletedQuizIds = new Set<string>();

    for (const item of itemsToDelete) {
      if (item.presetId) deletedPresetIds.add(item.presetId);
      if (item.quiz?.id) {
        deletedQuizIds.add(item.quiz.id);
        const cleanQId = item.quiz.id.replace(/[^a-z0-9_-]/gi, '');
        if (cleanQId) {
          deletedPresetIds.add(`custom_${cleanQId}`);
          deletedPresetIds.add(`recovered_${cleanQId}`);
        }
      }
      if (item.quiz?.presetId) {
        deletedPresetIds.add(item.quiz.presetId);
      }
    }

    for (const [pid, entry] of Object.entries(savedPresetsRef.current)) {
      if (
        deletedPresetIds.has(pid) ||
        deletedPresetIds.has(entry.presetId) ||
        deletedQuizIds.has(entry.quiz.id)
      ) {
        deletedPresetIds.add(pid);
        deletedPresetIds.add(entry.presetId);
        deletedQuizIds.add(entry.quiz.id);
      }
    }

    for (const h of historyRef.current) {
      if (
        deletedQuizIds.has(h.id) ||
        (h.presetId && deletedPresetIds.has(h.presetId))
      ) {
        deletedQuizIds.add(h.id);
        if (h.presetId) deletedPresetIds.add(h.presetId);
      }
    }

    for (const pid of deletedPresetIds) {
      permanentlyDeleteQuizFromLocalStorage({ presetId: pid });
    }
    for (const qid of deletedQuizIds) {
      permanentlyDeleteQuizFromLocalStorage({ quizId: qid });
    }

    const nextSaved: Record<string, SavedPresetEntry> = {};
    for (const [pid, entry] of Object.entries(savedPresetsRef.current)) {
      if (
        deletedPresetIds.has(pid) ||
        deletedPresetIds.has(entry.presetId) ||
        deletedQuizIds.has(entry.quiz.id)
      ) {
        continue;
      }
      nextSaved[pid] = entry;
    }

    const nextHistory = historyRef.current.filter(
      (q) =>
        !deletedQuizIds.has(q.id) &&
        !(q.presetId && deletedPresetIds.has(q.presetId))
    );

    const prevStore = groupsStoreRef.current;
    const nextOverrides: Record<string, string> = {};
    for (const [k, v] of Object.entries(prevStore.presetGroupOverrides)) {
      const matched = Array.from(deletedPresetIds).some((pid) =>
        k.endsWith(`::${pid}`)
      );
      if (!matched) {
        nextOverrides[k] = v;
      }
    }

    const nextSubjectOverrides: Record<string, string> = {
      ...(prevStore.presetSubjectOverrides || {}),
    };
    const nextGradeOverrides: Record<string, string> = {
      ...(prevStore.presetGradeOverrides || {}),
    };
    for (const pid of deletedPresetIds) {
      delete nextSubjectOverrides[pid];
      delete nextGradeOverrides[pid];
    }

    const nextStore: CustomTopicGroupsStore = {
      ...prevStore,
      hiddenPresetIds: (prevStore.hiddenPresetIds || []).filter(
        (id) => !deletedPresetIds.has(id)
      ),
      permanentlyDeletedPresetIds: Array.from(
        new Set([
          ...(prevStore.permanentlyDeletedPresetIds || []),
          ...Array.from(deletedPresetIds),
        ])
      ),
      presetGroupOverrides: nextOverrides,
      presetSubjectOverrides: nextSubjectOverrides,
      presetGradeOverrides: nextGradeOverrides,
    };

    updateGroupsStore(nextStore);
    savedPresetsRef.current = nextSaved;
    setSavedPresets(nextSaved);
    saveAllPresetsMap(account.email, nextSaved);
    historyRef.current = nextHistory;
    setHistory(nextHistory);
    saveTeacherHistoryList(account.email, nextHistory);

    if (activePresetId && deletedPresetIds.has(activePresetId)) {
      setActivePresetId(null);
      setJustSavedPreset(false);
    }
    if (
      currentQuiz &&
      (deletedQuizIds.has(currentQuiz.id) ||
        (currentQuiz.presetId && deletedPresetIds.has(currentQuiz.presetId)))
    ) {
      setJustSavedPreset(false);
      setCurrentQuiz(null);
    }

    const presetIdArray = Array.from(deletedPresetIds);
    const quizIdArray = Array.from(deletedQuizIds);

    void (async () => {
      try {
        await deleteQuizFromAllIdbBuckets(presetIdArray, quizIdArray);
        await saveIdbTeacherBucket(account.email, {
          savedPresets: nextSaved,
          history: nextHistory,
          groupsStore: nextStore,
        });
      } catch {
        // ignore IndexedDB errors
      }
    })();

    fetch('/api/teacher-backup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: account.email,
        deletePresetIds: presetIdArray,
        deleteQuizIds: quizIdArray,
      }),
    }).catch(() => {
      // ignore offline backup delete errors
    });

    if (firebaseUser?.emailVerified) {
      void (async () => {
        try {
          await deleteCloudQuizRecords(
            firebaseUser.uid,
            presetIdArray,
            quizIdArray
          );
          await saveCloudTopicGroups(firebaseUser.uid, nextStore);
        } catch (err) {
          console.error('Errore eliminazione Cloud Firestore:', err);
          setErrorMessage(
            'Verifiche eliminate localmente, ma si è verificato un errore durante la rimozione su Cloud Firestore.'
          );
        }
      })();
    }

    if (itemsToDelete.length === 1) {
      setBannerMessage(
        `Verifica "${itemsToDelete[0].title}" eliminata definitivamente.`
      );
    } else {
      setBannerMessage(
        `Eliminate definitivamente ${itemsToDelete.length} verifiche.`
      );
    }
  };

  const handlePermanentResetAllQuizzes = async () => {
    const cleanStore = createCleanZeroGroupsStore();

    wipeAllQuizLocalStorage();
    saveCustomTopicGroups(account.email, cleanStore);
    try {
      window.localStorage.setItem(FRESH_START_KEY, 'done');
      window.localStorage.setItem(PENDING_CLOUD_WIPE_KEY, '1');
    } catch {
      // ignore storage errors
    }

    savedPresetsRef.current = {};
    setSavedPresets({});
    historyRef.current = [];
    setHistory([]);
    groupsStoreRef.current = cleanStore;
    setGroupsStore(cleanStore);

    setCurrentQuiz(null);
    setActivePresetId(null);
    setJustSavedPreset(false);
    setSelectedTopicGroup(null);
    setConfig((prev) => ({ ...prev, topic: '' }));
    setViewMode('teacher');
    setPreviewTab('quiz');
    setIsCanvasPreviewActive(false);
    setAiCanvasDraft(null);
    setErrorMessage(null);

    try {
      await wipeAllIdbQuizzes();
    } catch {
      // ignore
    }

    try {
      await fetch('/api/teacher-backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ wipeAll: true }),
      });
    } catch {
      // ignore
    }

    if (firebaseUser?.emailVerified) {
      try {
        await ensureTeacherWorkspace(firebaseUser, account);
        await wipeAllCloudQuizzes(firebaseUser.uid, cleanStore);
        hasSyncedInitialCloudUidRef.current = firebaseUser.uid;
        try {
          window.localStorage.removeItem(PENDING_CLOUD_WIPE_KEY);
        } catch {
          // ignore
        }
      } catch (err) {
        console.error('Errore azzeramento Cloud Firestore:', err);
        setErrorMessage(
          'Verifiche locali azzerate, ma si è verificato un errore durante la pulizia su Cloud Firestore.'
        );
      }
    }

    setIsRecoverModalOpen(false);
    setBannerMessage(
      'Tutte le verifiche sono state cancellate in modo permanente. Puoi cominciare da zero.'
    );
  };

  const recoverableItems = useMemo(
    () =>
      collectRecoverableQuizItems({
        savedPresets,
        history,
        groupsStore,
        defaultGrade: effectiveSelectedGrade || DEFAULT_CLASS_GRADE,
        defaultSubject: effectiveSelectedSubject,
        localStorageData: collectRecoverableLocalStorageQuizzes(),
      }),
    [
      savedPresets,
      history,
      groupsStore,
      effectiveSelectedGrade,
      effectiveSelectedSubject,
    ]
  );

  const pendingRecoverCount = useMemo(
    () => recoverableItems.filter((item) => item.needsRecovery).length,
    [recoverableItems]
  );

  const handleOpenRecoveredItem = (item: RecoverableQuizItem) => {
    const targetGrade = item.currentGrade || item.suggestedGrade;
    const targetSubject = item.currentSubject || item.suggestedSubject;
    const targetGroup = item.currentGroup || item.suggestedGroup;

    if (item.needsRecovery || item.isPermanentlyDeleted) {
      handleRestoreRecoveredItems(
        [
          {
            item,
            grade: item.suggestedGrade,
            subject: item.suggestedSubject,
            topicGroup: item.suggestedGroup,
          },
        ],
        { navigateToFirst: true, closeAfter: false }
      );
    } else {
      handleNavigateToGroup(targetGrade, targetSubject, targetGroup);
    }

    if (item.quiz) {
      const openedQuiz: QuizDocument = {
        ...item.quiz,
        subject: targetSubject,
        grade: targetGrade,
        presetId: item.presetId,
      };
      setCurrentQuiz(openedQuiz);
      setActivePresetId(item.presetId);
      setJustSavedPreset(false);
      setViewMode('teacher');
      setPreviewTab('quiz');
      setIsCanvasPreviewActive(false);
      setAiCanvasDraft(null);
      setConfig((prev) => ({
        ...prev,
        ...item.preset.config,
        subject: targetSubject,
        topic: openedQuiz.topic || item.topic,
        numQuestions: openedQuiz.questions.length,
        grade: targetGrade,
        difficulty: openedQuiz.difficulty,
        uppercaseMode: Boolean(openedQuiz.uppercaseMode),
      }));
      setIsRecoverModalOpen(false);
      setBannerMessage(`Verifica "${item.title}" aperta in Vista Docente.`);
      window.setTimeout(() => {
        document
          .getElementById('anteprima-verifica')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    } else {
      handleSelectPreset(item.preset, targetGrade);
      setIsRecoverModalOpen(false);
      setBannerMessage(
        `Verifica predefinita "${item.title}" selezionata (${formatGradeShortLabel(targetGrade)} · ${targetSubject}). Clicca "Genera Verifica" per crearla.`
      );
      window.setTimeout(() => {
        document
          .getElementById('configura')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    }
  };

  const handleResetAll = () => {
    setCurrentQuiz(null);
    setActivePresetId(null);
    setJustSavedPreset(false);
    setTxtMenuOpen(false);
    setPrintMenuOpen(false);
    setIsCanvasPreviewActive(false);
    setPreviewTab('quiz');
    setCanvasSourceMode('gemini');
    setAiCanvasDraft(null);
    setConfig({
      ...DEFAULT_QUIZ_CONFIG,
      subject: effectiveSelectedSubject,
      grade: effectiveSelectedGrade,
    });
    setViewMode('teacher');
    setErrorMessage(null);
    setBannerMessage('Configurazione e anteprima della verifica azzerate.');
  };

  const handleDownloadTxt = (includeSolutions: boolean) => {
    if (!currentQuiz) return;
    const text = formatQuizAsTxt(currentQuiz, includeSolutions);
    const slug = slugifyFilename(
      currentQuiz.topic || currentQuiz.title,
      'verifica'
    );
    const suffix = includeSolutions ? '_soluzioni' : '_studenti';
    downloadTextFile(`${slug}${suffix}.txt`, text, 'text/plain;charset=utf-8');
    setTxtMenuOpen(false);
  };

  const handlePrintPdf = (includeSolutions: boolean) => {
    setPrintWithSolutions(includeSolutions);
    setPrintMenuOpen(false);
    window.setTimeout(() => {
      window.print();
    }, 80);
  };

  const handleNavigateSection = (section: 'config' | 'preview' | 'export') => {
    const map = {
      config: 'configura',
      preview: 'anteprima-verifica',
      export: 'esporta-moduli',
    };
    const el = document.getElementById(map[section]);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      <div id="top" className="no-print min-h-screen flex flex-col bg-slate-50">
        <Header
          account={account}
          historyCount={history.length}
          hasQuiz={Boolean(currentQuiz)}
          aiUsage={aiUsage}
          onNavigateSection={handleNavigateSection}
          onOpenImages={() => setIsImageStudioOpen(true)}
          onOpenChat={() => setIsChatOpen(true)}
          onOpenCredits={() => {
            void refreshAiUsage();
            setIsCreditsOpen(true);
          }}
          onOpenAuth={() => setIsAuthOpen(true)}
        />

        {/* Workspace principale */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {bannerMessage && (
            <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-950">
              <span>{bannerMessage}</span>
              <button
                type="button"
                onClick={() => setBannerMessage(null)}
                className="text-xs font-semibold text-blue-800 hover:underline cursor-pointer"
              >
                Chiudi
              </button>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900"
            >
              <span>{errorMessage}</span>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                className="text-xs font-semibold text-rose-800 hover:underline cursor-pointer"
              >
                Chiudi
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Colonna Sinistra: Materia e Grado scolastico + Configurazione */}
            <div className="lg:col-span-5 space-y-6">
              <SubjectGradePanel
                currentTopic={config.topic}
                hasCurrentQuiz={Boolean(currentQuiz)}
                currentQuizTitle={currentQuiz?.title}
                savedPresets={savedPresets}
                groupsStore={groupsStore}
                activePresetId={activePresetId}
                selectedGrade={effectiveSelectedGrade}
                selectedSubject={effectiveSelectedSubject}
                selectedTopicGroup={selectedTopicGroup}
                onSelectGrade={handleSelectGrade}
                onSelectSubject={handleSelectSubject}
                onSelectTopicGroup={handleSelectTopicGroup}
                onSelectPreset={handleSelectPreset}
                onResetSavedPreset={handleResetSavedPreset}
                onDeletePreset={handleDeletePreset}
                onPrepareNewForGrade={(grade, topic) => {
                  setConfig((prev) => ({
                    ...prev,
                    subject: effectiveSelectedSubject,
                    grade,
                    ...(topic ? { topic } : {}),
                  }));
                  document.getElementById('topic-input')?.focus();
                }}
                onAddGroup={handleAddGroup}
                onRenameGroup={handleRenameGroup}
                onDeleteGroup={handleDeleteGroup}
                onMovePresetToGroup={handleMovePresetToGroup}
                onResetGroupsForScope={handleResetGroupsForScope}
                onAutoOrganizeScope={handleAutoOrganizeScope}
                onAddGrade={handleAddGrade}
                onRenameGrade={handleRenameGrade}
                onDeleteGrade={handleDeleteGrade}
                onMoveGradeOrder={handleMoveGradeOrder}
                onSortGradesAlphabetically={handleSortGradesAlphabetically}
                onResetGrades={handleResetGrades}
                onMovePresetToGrade={handleMovePresetToGrade}
                onAddSubject={handleAddSubject}
                onRenameSubject={handleRenameSubject}
                onDeleteSubject={handleDeleteSubject}
                onMoveSubjectOrder={handleMoveSubjectOrder}
                onSortSubjectsAlphabetically={handleSortSubjectsAlphabetically}
                onResetSubjects={handleResetSubjects}
                onMovePresetToSubject={handleMovePresetToSubject}
                onInsertCurrentQuizIntoGroup={(grade, subject, groupName) => {
                  handleSaveQuizToPresets({
                    grade,
                    subject,
                    topicGroup: groupName,
                  });
                }}
                onRecoverAllQuizzes={() => setIsRecoverModalOpen(true)}
                recoverableCount={recoverableItems.length}
                pendingRecoverCount={pendingRecoverCount}
                isGenerating={isGenerating}
                defaultNumQuestions={config.numQuestions}
                onGenerateCombinedQuiz={handleGenerateCombinedQuiz}
                onMergeSavedPresetsIntoQuiz={handleMergeSavedPresetsIntoQuiz}
              />

              <ConfigPanel
                config={config}
                isGenerating={isGenerating}
                teacherAccount={account}
                firebaseUserEmail={firebaseUser?.email || null}
                firebaseUserName={firebaseUser?.displayName || null}
                onPickGoogleAccount={handlePickGoogleAccountForWeb}
                onChange={(next) => {
                  setConfig(next);
                  if (
                    currentQuiz &&
                    Boolean(next.uppercaseMode) !==
                      Boolean(currentQuiz.uppercaseMode)
                  ) {
                    handleUpdateQuiz({
                      ...currentQuiz,
                      uppercaseMode: Boolean(next.uppercaseMode),
                    });
                  }
                  if (
                    activePresetId &&
                    normalizeText(next.topic) !==
                      normalizeText(
                        allCandidatePresets.find((p) => p.id === activePresetId)
                          ?.config.topic || ''
                      ) &&
                    normalizeText(next.topic) !==
                      normalizeText(
                        allCandidatePresets.find((p) => p.id === activePresetId)
                          ?.label || ''
                      )
                  ) {
                    setActivePresetId(null);
                  }
                }}
                onGenerate={(overrideConfig) =>
                  void generateWithConfig(overrideConfig || config)
                }
                isPreparingCanvas={isGeneratingCanvas}
                canOpenCanvas={Boolean(
                  currentQuiz ||
                    config.topic.trim() ||
                    selectedTopicGroup ||
                    (config.sourceDocuments && config.sourceDocuments.length > 0) ||
                    config.sourceDocument
                )}
                onOpenCanvasActivity={(overrideConfig) => {
                  const cfg = overrideConfig || config;
                  const targetGrade = cfg.grade || effectiveSelectedGrade;
                  const targetSubject =
                    cfg.subject || effectiveSelectedSubject;
                  const targetTopic =
                    cfg.topic.trim() ||
                    selectedTopicGroup ||
                    currentQuiz?.topic ||
                    targetSubject;
                  setCanvasSourceMode('gemini');
                  void generateAiCanvasActivity({
                    grade: targetGrade,
                    subject: targetSubject,
                    topic: targetTopic,
                    baseQuiz: currentQuiz,
                    overrideConfig: cfg,
                    sourceMode: 'gemini',
                  });
                }}
                onUsageChanged={() => void refreshAiUsage()}
                onResetAll={handleResetAll}
                hasGeneratedQuiz={Boolean(currentQuiz)}
              />
            </div>

            {/* Colonna Destra: Anteprima, Simulazione & Esportazione */}
            <div id="anteprima-verifica" className="lg:col-span-7 space-y-6">
              {isCanvasPreviewActive && previewTab === 'canvas' ? (
                <section
                  aria-labelledby="preview-canvas-heading"
                  className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
                    <div className="min-w-0">
                      <h2
                        id="preview-canvas-heading"
                        className="font-display text-xl font-bold text-slate-900 text-balance"
                      >
                        Anteprima attività interattiva
                      </h2>
                      <p className="mt-1 text-sm text-slate-600">
                        <span className="font-semibold text-slate-800">
                          {aiCanvasDraft?.title ||
                            currentQuiz?.title ||
                            config.topic.trim() ||
                            selectedTopicGroup ||
                            config.subject ||
                            effectiveSelectedSubject}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>{config.grade || effectiveSelectedGrade}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{config.subject || effectiveSelectedSubject}</span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {currentQuiz && (
                        <div
                          role="tablist"
                          aria-label="Contenuto dell’anteprima"
                          className="inline-flex rounded-lg bg-slate-100 p-1"
                        >
                          <button
                            type="button"
                            role="tab"
                            aria-selected={false}
                            onClick={() => setPreviewTab('quiz')}
                            className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            <span>Verifica</span>
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={true}
                            onClick={() => setPreviewTab('canvas')}
                            className="inline-flex items-center gap-1.5 rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-blue-800 shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Gamepad2 className="h-3.5 w-3.5" />
                            <span>Attività Canvas</span>
                          </button>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setIsCanvasPreviewActive(false);
                          setPreviewTab('quiz');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        title="Chiudi anteprima attività interattiva"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Chiudi</span>
                      </button>
                    </div>
                  </div>

                  <CanvasActivityModal
                    embedded
                    isOpen
                    quiz={currentQuiz}
                    initialDraft={aiCanvasDraft}
                    selectedGrade={config.grade || effectiveSelectedGrade}
                    selectedSubject={config.subject || effectiveSelectedSubject}
                    selectedTopic={
                      config.topic.trim() ||
                      selectedTopicGroup ||
                      currentQuiz?.topic ||
                      config.subject ||
                      effectiveSelectedSubject
                    }
                    sourceMode={canvasSourceMode}
                    onSelectSourceMode={(nextMode) =>
                      handleSelectCanvasSourceMode(nextMode)
                    }
                    isAdaptingWithAi={isGeneratingCanvas}
                    onRegenerateForClass={() =>
                      generateAiCanvasActivity({
                        grade: config.grade || effectiveSelectedGrade,
                        subject: config.subject || effectiveSelectedSubject,
                        topic:
                          config.topic.trim() ||
                          selectedTopicGroup ||
                          currentQuiz?.topic ||
                          config.subject ||
                          effectiveSelectedSubject,
                        baseQuiz: currentQuiz,
                        sourceMode: 'gemini',
                        force: true,
                      })
                    }
                    onClose={() => {
                      setIsCanvasPreviewActive(false);
                      setPreviewTab('quiz');
                    }}
                    onSyncQuiz={currentQuiz ? handleUpdateQuiz : undefined}
                  />
                </section>
              ) : !currentQuiz ? (
                <section
                  aria-labelledby="preview-empty-heading"
                  className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
                    <div>
                      <h2
                        id="preview-empty-heading"
                        className="font-display text-xl font-bold text-slate-900 text-balance"
                      >
                        Anteprima della verifica
                      </h2>
                      <p className="mt-1 text-sm text-slate-600">
                        Seleziona una verifica salvata oppure imposta argomento e parametri per generare e modificare la prova.
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                        <div className="text-xs font-medium text-slate-500">
                          Vista Docente
                        </div>
                        <div className="mt-1 text-sm font-semibold text-slate-900">
                          Editor completo
                        </div>
                        <div className="mt-0.5 text-xs text-slate-600">
                          Modifica quesiti, opzioni, punteggi e soluzioni guidate.
                        </div>
                      </div>

                      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                        <div className="text-xs font-medium text-slate-500">
                          Simulazione &amp; Stampa
                        </div>
                        <div className="mt-1 text-sm font-semibold text-slate-900">
                          Prova studente e PDF
                        </div>
                        <div className="mt-0.5 text-xs text-slate-600">
                          Simula il test con timer, scarica in .txt o stampa in A4.
                        </div>
                      </div>

                      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                        <div className="text-xs font-medium text-slate-500">
                          Google Moduli
                        </div>
                        <div className="mt-1 text-sm font-semibold text-slate-900">
                          Esportazione quiz
                        </div>
                        <div className="mt-0.5 text-xs text-slate-600">
                          Crea automaticamente il modulo autovalutante pronto per la classe.
                        </div>
                      </div>
                    </div>
                  </div>
                </section>
              ) : (
                <>
                  {/* Intestazione e Toolbar Azioni Verifica (stile coerente con le altre finestre) */}
                  <section
                    aria-labelledby="preview-active-heading"
                    className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
                      <div>
                        <h2
                          id="preview-active-heading"
                          className="font-display text-xl font-bold text-slate-900 text-balance"
                        >
                          Anteprima della verifica
                        </h2>
                        <p className="mt-1 text-sm text-slate-600">
                          Controlla i quesiti in Vista Docente, prova la Simulazione Studente oppure esporta la scheda.
                        </p>
                      </div>

                      {/* Switch Verifica / Attività Canvas (se attività creata) + Vista Docente / Simulazione */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {isCanvasPreviewActive && (
                          <div
                            role="tablist"
                            aria-label="Contenuto dell’anteprima"
                            className="inline-flex rounded-lg bg-slate-100 p-1"
                          >
                            <button
                              type="button"
                              role="tab"
                              aria-selected={true}
                              onClick={() => setPreviewTab('quiz')}
                              className="inline-flex items-center gap-1.5 rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              <span>Verifica</span>
                            </button>
                            <button
                              type="button"
                              role="tab"
                              aria-selected={false}
                              onClick={() => setPreviewTab('canvas')}
                              className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-white/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <Gamepad2 className="h-3.5 w-3.5" />
                              <span>Attività Canvas</span>
                            </button>
                          </div>
                        )}

                        {!isCanvasPreviewActive && (
                          <button
                            type="button"
                            disabled={isGeneratingCanvas}
                            onClick={() => {
                              const targetGrade =
                                config.grade ||
                                effectiveSelectedGrade ||
                                currentQuiz.grade;
                              const targetSubject =
                                config.subject ||
                                effectiveSelectedSubject ||
                                currentQuiz.subject;
                              const targetTopic =
                                config.topic.trim() ||
                                selectedTopicGroup ||
                                currentQuiz.topic ||
                                targetSubject;
                              setCanvasSourceMode('quiz');
                              void generateAiCanvasActivity({
                                grade: targetGrade,
                                subject: targetSubject,
                                topic: targetTopic,
                                baseQuiz: currentQuiz,
                                overrideConfig: config,
                                sourceMode: 'quiz',
                              });
                            }}
                            title="Genera e apri un’attività interattiva Canvas da questa verifica"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-700 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-900 hover:bg-blue-100 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {isGeneratingCanvas ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-700" />
                            ) : (
                              <Gamepad2 className="h-3.5 w-3.5 text-blue-700" />
                            )}
                            <span>
                              {isGeneratingCanvas ? 'Generazione...' : 'Genera attività'}
                            </span>
                          </button>
                        )}

                        <div
                          role="tablist"
                          aria-label="Modalità di visualizzazione"
                          className="inline-flex rounded-lg bg-slate-100 p-1 shrink-0"
                        >
                          <button
                            type="button"
                            role="tab"
                            aria-selected={viewMode === 'teacher'}
                            onClick={() => setViewMode('teacher')}
                            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              viewMode === 'teacher'
                                ? 'bg-white text-slate-900 shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            <PenTool className="h-3.5 w-3.5" />
                            <span>Vista Docente</span>
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={viewMode === 'student'}
                            onClick={() => setViewMode('student')}
                            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              viewMode === 'student'
                                ? 'bg-white text-blue-800 shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Simulazione Studente</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Pulsanti Utility: .txt, Stampa PDF, Condividi, Azzera verifica */}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs font-medium text-slate-500">
                        Strumenti rapidi per questa verifica:
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          aria-pressed={Boolean(currentQuiz.uppercaseMode)}
                          onClick={() => {
                            const nextUpper = !currentQuiz.uppercaseMode;
                            setConfig((prev) => ({
                              ...prev,
                              uppercaseMode: nextUpper,
                            }));
                            handleUpdateQuiz({
                              ...currentQuiz,
                              uppercaseMode: nextUpper,
                            });
                          }}
                          title="Attiva o disattiva Stampato Maiuscolo (BES/DSA)"
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            currentQuiz.uppercaseMode
                              ? 'border-blue-700 bg-blue-50 text-blue-900'
                              : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                          }`}
                        >
                          {currentQuiz.uppercaseMode ? (
                            <Check className="h-3.5 w-3.5 text-blue-700" />
                          ) : (
                            <Type className="h-3.5 w-3.5 text-slate-600" />
                          )}
                          <span>BES/DSA</span>
                        </button>

                        {/* Menu Download .txt */}
                        <div ref={txtMenuRef} className="relative">
                          <button
                            type="button"
                            onClick={() => {
                              setTxtMenuOpen((o) => !o);
                              setPrintMenuOpen(false);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>Scarica .txt</span>
                            <ChevronDown className="h-3 w-3 text-slate-500" />
                          </button>
                          {txtMenuOpen && (
                            <div className="absolute right-0 mt-1.5 w-56 rounded-lg border border-slate-200 bg-white p-1.5 shadow-lg z-20">
                              <button
                                type="button"
                                onClick={() => handleDownloadTxt(false)}
                                className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs font-medium text-slate-800 hover:bg-slate-100 cursor-pointer"
                              >
                                <FileText className="h-3.5 w-3.5 text-slate-500" />
                                <span>Solo testo (per studenti)</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadTxt(true)}
                                className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs font-medium text-slate-800 hover:bg-slate-100 cursor-pointer"
                              >
                                <FileText className="h-3.5 w-3.5 text-emerald-700" />
                                <span>Con soluzioni e griglia</span>
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Menu Stampa / Salva PDF */}
                        <div ref={printMenuRef} className="relative">
                          <button
                            type="button"
                            onClick={() => {
                              setPrintMenuOpen((o) => !o);
                              setTxtMenuOpen(false);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            <span>Stampa / PDF</span>
                            <ChevronDown className="h-3 w-3 text-slate-500" />
                          </button>
                          {printMenuOpen && (
                            <div className="absolute right-0 mt-1.5 w-56 rounded-lg border border-slate-200 bg-white p-1.5 shadow-lg z-20">
                              <button
                                type="button"
                                onClick={() => handlePrintPdf(false)}
                                className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs font-medium text-slate-800 hover:bg-slate-100 cursor-pointer"
                              >
                                <Printer className="h-3.5 w-3.5 text-slate-500" />
                                <span>Stampa scheda studente</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handlePrintPdf(true)}
                                className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs font-medium text-slate-800 hover:bg-slate-100 cursor-pointer"
                              >
                                <Printer className="h-3.5 w-3.5 text-emerald-700" />
                                <span>Stampa versione con soluzioni</span>
                              </button>
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => setIsShareOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Share2 className="h-3.5 w-3.5 text-emerald-700" />
                          <span>Classroom / Condividi</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleResetAll}
                          title="Azzera configurazione e anteprima della verifica"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Azzera verifica</span>
                        </button>
                      </div>
                    </div>
                  </section>

                  {/* Contenuto Vista Docente o Simulazione Studente */}
                  {viewMode === 'teacher' ? (
                    (() => {
                      const savedCustomEntry = findSavedCustomEntryForQuiz(currentQuiz);
                      const targetSubjectLabel = savedCustomEntry
                        ? savedCustomEntry.preset.category
                        : currentQuiz.subject &&
                            availableSubjects.includes(currentQuiz.subject)
                          ? currentQuiz.subject
                          : effectiveSelectedSubject;
                      const isSavedInPresets = Boolean(savedCustomEntry);
                      const matchedGroupOverride = savedCustomEntry
                        ? groupsStore.presetGroupOverrides[
                            getPresetOverrideKey(
                              getGroupScopeKey(
                                savedCustomEntry.quiz.grade,
                                savedCustomEntry.preset.category
                              ),
                              savedCustomEntry.presetId
                            )
                          ] || savedCustomEntry.preset.topicGroup || null
                        : null;

                      return (
                        <TeacherEditor
                          quiz={currentQuiz}
                          onUpdateQuiz={handleUpdateQuiz}
                          onSaveToPreset={handleSaveQuizToPresets}
                          matchedPresetLabel={
                            savedCustomEntry ? savedCustomEntry.preset.label : null
                          }
                          matchedPresetGroup={matchedGroupOverride}
                          targetSubjectLabel={targetSubjectLabel}
                          justSavedPreset={justSavedPreset}
                          isSavedInPresets={isSavedInPresets}
                          allCandidatePresets={allCandidatePresets}
                          savedPresets={savedPresets}
                          groupsStore={groupsStore}
                        />
                      );
                    })()
                  ) : (
                    <StudentSimulation
                      quiz={currentQuiz}
                      onExitSimulation={() => setViewMode('teacher')}
                    />
                  )}

                  {/* Modulo Esportazione Google Moduli */}
                  <GoogleFormsExporter
                    quiz={currentQuiz}
                    account={account}
                  />
                </>
              )}
            </div>
          </div>
        </main>

        {/* Footer pulito */}
        <footer className="border-t border-slate-200 bg-white">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-4 text-xs text-slate-500 sm:px-6 lg:px-8">
            <div>
              <span className="font-semibold text-slate-700">
                Veri App
              </span>
              <span aria-hidden="true"> · </span>
              <span>di Balduino Montoneri</span>
              <span aria-hidden="true"> · </span>
              <span>Strumento per docenti della Scuola Primaria</span>
            </div>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setIsRecentOpen(true)}
                className="font-medium text-slate-600 hover:text-slate-900 hover:underline cursor-pointer"
              >
                Verifiche Recenti
              </button>
              <button
                type="button"
                onClick={() => setIsAuthOpen(true)}
                className="font-medium text-slate-600 hover:text-slate-900 hover:underline cursor-pointer"
              >
                Account Docente
              </button>
            </div>
          </div>
        </footer>
      </div>

      {/* Foglio di stampa A4 ottimizzato */}
      <PrintPreviewSheet
        quiz={currentQuiz}
        includeSolutions={printWithSolutions}
      />

      {/* Finestre modali e cassetto cronologia */}
      <RecentQuizzesDrawer
        isOpen={isRecentOpen}
        account={account}
        history={history}
        onClose={() => setIsRecentOpen(false)}
        onLoadQuiz={(q) => {
          setCurrentQuiz(q);
          setActivePresetId(q.presetId || null);
          setJustSavedPreset(false);
          setViewMode('teacher');
          setPreviewTab('quiz');
          setIsCanvasPreviewActive(false);
          setAiCanvasDraft(null);
          if (q.subject && availableSubjects.includes(q.subject)) {
            setSelectedSubject(q.subject);
          }
          if (
            q.grade === 'Scuola Primaria' ||
            availableGrades.some((g) => g.value === q.grade) ||
            PRESET_CLASS_GRADES.some((g) => g.value === q.grade)
          ) {
            setSelectedGrade(q.grade);
          }
          setConfig((prev) => ({
            ...prev,
            subject:
              q.subject && availableSubjects.includes(q.subject)
                ? q.subject
                : prev.subject,
            topic: q.topic,
            numQuestions: q.questions.length,
            grade: q.grade,
            difficulty: q.difficulty,
            uppercaseMode: Boolean(q.uppercaseMode),
          }));
        }}
        onDuplicateQuiz={(q) => {
          const cloned: QuizDocument = {
            ...q,
            id: `quiz_dup_${Date.now()}`,
            presetId: undefined,
            title: `${q.title} (Copia)`,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          setViewMode('teacher');
          setPreviewTab('quiz');
          setIsCanvasPreviewActive(false);
          setAiCanvasDraft(null);
          setIsRecentOpen(false);
          const savedCloned = persistCreatedQuizDirectly(
            cloned,
            cloned.subject,
            cloned.grade
          );
          setCurrentQuiz(savedCloned);
        }}
        onDeleteQuiz={(id) => {
          const matchedHistory = historyRef.current.find((q) => q.id === id);
          const linkedPresetIds = new Set<string>();
          if (matchedHistory?.presetId) {
            linkedPresetIds.add(matchedHistory.presetId);
          }
          const cleanQId = id.replace(/[^a-z0-9_-]/gi, '');
          if (cleanQId) {
            linkedPresetIds.add(`custom_${cleanQId}`);
            linkedPresetIds.add(`recovered_${cleanQId}`);
          }
          for (const [pid, entry] of Object.entries(savedPresetsRef.current)) {
            if (entry.quiz.id === id) {
              linkedPresetIds.add(pid);
              linkedPresetIds.add(entry.presetId);
            }
          }

          permanentlyDeleteQuizFromLocalStorage({ quizId: id });
          for (const pid of linkedPresetIds) {
            permanentlyDeleteQuizFromLocalStorage({ presetId: pid, quizId: id });
          }

          const nextHistory = removeQuizFromTeacherHistory(account.email, id);
          historyRef.current = nextHistory;
          setHistory(nextHistory);

          const nextSaved: Record<string, SavedPresetEntry> = {};
          let savedChanged = false;
          for (const [pid, entry] of Object.entries(savedPresetsRef.current)) {
            if (entry.quiz.id === id || linkedPresetIds.has(pid) || linkedPresetIds.has(entry.presetId)) {
              savedChanged = true;
              continue;
            }
            nextSaved[pid] = entry;
          }
          if (savedChanged) {
            savedPresetsRef.current = nextSaved;
            setSavedPresets(nextSaved);
            saveAllPresetsMap(account.email, nextSaved);
          }

          const prevStore = groupsStoreRef.current;
          const nextStore: CustomTopicGroupsStore = {
            ...prevStore,
            hiddenPresetIds: (prevStore.hiddenPresetIds || []).filter(
              (pid) => !linkedPresetIds.has(pid)
            ),
            permanentlyDeletedPresetIds: Array.from(
              new Set([
                ...(prevStore.permanentlyDeletedPresetIds || []),
                ...Array.from(linkedPresetIds),
              ])
            ),
          };
          updateGroupsStore(nextStore);

          if (
            currentQuiz?.id === id ||
            (currentQuiz?.presetId && linkedPresetIds.has(currentQuiz.presetId))
          ) {
            setCurrentQuiz(null);
            setJustSavedPreset(false);
          }
          if (activePresetId && linkedPresetIds.has(activePresetId)) {
            setActivePresetId(null);
            setJustSavedPreset(false);
          }

          const presetIdArray = Array.from(linkedPresetIds);
          void (async () => {
            try {
              await deleteQuizFromAllIdbBuckets(presetIdArray, [id]);
              await saveIdbTeacherBucket(account.email, {
                savedPresets: savedChanged ? nextSaved : savedPresetsRef.current,
                history: nextHistory,
                groupsStore: nextStore,
              });
            } catch {
              // ignore IndexedDB errors
            }
          })();

          fetch('/api/teacher-backup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: account.email,
              deletePresetIds: presetIdArray,
              deleteQuizIds: [id],
            }),
          }).catch(() => {});

          if (firebaseUser?.emailVerified) {
            void (async () => {
              try {
                await deleteCloudQuizRecords(firebaseUser.uid, presetIdArray, [id]);
                await saveCloudTopicGroups(firebaseUser.uid, nextStore);
              } catch (err) {
                console.error('Errore eliminazione Cloud Firestore:', err);
                setErrorMessage(
                  'Verifica eliminata localmente, ma si è verificato un errore durante la rimozione su Cloud Firestore.'
                );
              }
            })();
          }
        }}
        onRecoverAll={() => setIsRecoverModalOpen(true)}
      />

      <RecoverQuizzesModal
        isOpen={isRecoverModalOpen}
        items={recoverableItems}
        allPresets={allCandidatePresets}
        savedPresets={savedPresets}
        groupsStore={groupsStore}
        availableSubjects={availableSubjects}
        onClose={() => setIsRecoverModalOpen(false)}
        onOpenItem={handleOpenRecoveredItem}
        onRestoreItems={handleRestoreRecoveredItems}
        onRestoreAllEverything={() => {
          void handleRecoverAllQuizzes({ includePermanentlyDeleted: true });
          setIsRecoverModalOpen(false);
        }}
        onPermanentDeleteItems={handlePermanentlyDeleteRecoveredItems}
        onPermanentResetAll={() => {
          void handlePermanentResetAllQuizzes();
        }}
        isCloudConnected={Boolean(firebaseUser)}
        cloudUserEmail={firebaseUser?.email || null}
        onConnectGoogleCloud={handleGoogleCloudSignIn}
        onDisconnectGoogleCloud={handleGoogleCloudSignOut}
        onNavigateToGroup={handleNavigateToGroup}
        onImportBackupJson={handleImportBackupJson}
      />

      <AuthModal
        isOpen={isAuthOpen}
        currentAccount={account}
        firebaseUser={firebaseUser}
        onClose={() => setIsAuthOpen(false)}
        onSwitchAccount={handleSwitchAccount}
        onGoogleCloudSignIn={handleGoogleCloudSignIn}
        onGoogleCloudSignOut={handleGoogleCloudSignOut}
      />

      <ShareModal
        isOpen={isShareOpen}
        quiz={currentQuiz}
        teacherEmail={account.email}
        onClose={() => setIsShareOpen(false)}
      />

      <ChatbotDrawer
        isOpen={isChatOpen}
        currentQuiz={currentQuiz}
        topicDraft={config.topic}
        onClose={() => setIsChatOpen(false)}
        onUsageChanged={() => void refreshAiUsage()}
      />

      <ImageStudioModal
        isOpen={isImageStudioOpen}
        currentQuiz={currentQuiz}
        topicDraft={config.topic}
        onClose={() => setIsImageStudioOpen(false)}
        onUsageChanged={() => void refreshAiUsage()}
        onAttachToQuiz={(imageDataUrl) => {
          if (!currentQuiz) return;
          handleUpdateQuiz({
            ...currentQuiz,
            coverImageUrl: imageDataUrl,
          });
        }}
      />

      <AiCreditsModal
        isOpen={isCreditsOpen}
        usage={aiUsage}
        onClose={() => setIsCreditsOpen(false)}
        onRefresh={refreshAiUsage}
        onUpdated={(next) => setAiUsage(next)}
      />
    </>
  );
}
