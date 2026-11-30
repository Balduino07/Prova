import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpenCheck,
  Check,
  CheckCircle2,
  Cloud,
  Download,
  ExternalLink,
  FolderOpen,
  Loader2,
  LogIn,
  LogOut,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  CustomTopicGroupsStore,
  PresetSubject,
  QuizDocument,
  QuizPreset,
  SavedPresetEntry,
  SchoolGrade,
} from '../types.ts';
import {
  formatGradeShortLabel,
  type RecoverableQuizItem,
  resolveGradesList,
  resolveTopicGroupsForScope,
  suggestCorrespondingTopicGroup,
} from '../utils/topicGroups.ts';

export interface RestoreQuizDestinationRequest {
  item: RecoverableQuizItem;
  grade: SchoolGrade;
  subject: PresetSubject;
  topicGroup: string;
}

type RecoverFilterTab = 'pending' | 'personal' | 'all';

interface RowDraft {
  grade: SchoolGrade;
  subject: PresetSubject;
  topicGroup: string;
  isCustomInput: boolean;
  customGroupText: string;
}

interface RestoredFeedback {
  count: number;
  title: string;
  grade: SchoolGrade;
  subject: PresetSubject;
  topicGroup: string;
}

interface RecoverQuizzesModalProps {
  isOpen: boolean;
  items: RecoverableQuizItem[];
  allPresets: QuizPreset[];
  savedPresets: Record<string, SavedPresetEntry>;
  groupsStore: CustomTopicGroupsStore;
  availableSubjects: PresetSubject[];
  onClose: () => void;
  onOpenItem: (item: RecoverableQuizItem) => void;
  onRestoreItems: (
    requests: RestoreQuizDestinationRequest[],
    options?: { navigateToFirst?: boolean; closeAfter?: boolean }
  ) => void;
  onRestoreAllEverything: () => void;
  onPermanentDeleteItems: (items: RecoverableQuizItem[]) => void;
  onNavigateToGroup: (
    grade: SchoolGrade,
    subject: PresetSubject,
    topicGroup: string
  ) => void;
  onImportBackupJson?: (payload: {
    savedPresets?: Record<string, SavedPresetEntry>;
    history?: QuizDocument[];
  }) => void;
  onPermanentResetAll?: () => Promise<void> | void;
  isCloudConnected?: boolean;
  cloudUserEmail?: string | null;
  onConnectGoogleCloud?: () => Promise<void> | void;
  onDisconnectGoogleCloud?: () => Promise<void> | void;
}

const GENERIC_GROUP_NAMES = new Set([
  'Verifiche personalizzate',
  'Altri argomenti',
  'Verifiche recuperate',
]);

export const RecoverQuizzesModal: React.FC<RecoverQuizzesModalProps> = ({
  isOpen,
  items,
  allPresets,
  savedPresets,
  groupsStore,
  availableSubjects,
  onClose,
  onOpenItem,
  onRestoreItems,
  onRestoreAllEverything,
  onPermanentDeleteItems,
  onNavigateToGroup,
  onImportBackupJson,
  onPermanentResetAll,
  isCloudConnected = false,
  cloudUserEmail = null,
  onConnectGoogleCloud,
  onDisconnectGoogleCloud,
}) => {
  const [activeTab, setActiveTab] = useState<RecoverFilterTab>('all');
  const [search, setSearch] = useState('');
  const [drafts, setDrafts] = useState<Record<string, RowDraft>>({});
  const [selectedUids, setSelectedUids] = useState<Set<string>>(new Set());
  const [lastRestored, setLastRestored] = useState<RestoredFeedback | null>(null);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const [isResettingAll, setIsResettingAll] = useState(false);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const [showBackupExportModal, setShowBackupExportModal] = useState(false);
  const [backupFileName, setBackupFileName] = useState(
    () => `verifiche_balduino_backup_${new Date().toISOString().slice(0, 10)}.json`
  );
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const prevIsOpenRef = useRef(false);
  const importFileInputRef = useRef<HTMLInputElement>(null);

  const pendingItems = useMemo(
    () => items.filter((item) => item.needsRecovery),
    [items]
  );

  const personalItems = useMemo(
    () => items.filter((item) => item.status !== 'builtin' || Boolean(item.quiz)),
    [items]
  );

  useEffect(() => {
    const justOpened = isOpen && !prevIsOpenRef.current;
    prevIsOpenRef.current = isOpen;
    if (!isOpen) return;

    if (justOpened) {
      const initialDrafts: Record<string, RowDraft> = {};
      const initialSelected = new Set<string>();

      for (const item of items) {
        initialDrafts[item.uid] = {
          grade: item.suggestedGrade,
          subject: item.suggestedSubject,
          topicGroup: item.suggestedGroup,
          isCustomInput: false,
          customGroupText: '',
        };
        if (item.needsRecovery) {
          initialSelected.add(item.uid);
        }
      }

      const defaultTab: RecoverFilterTab =
        pendingItems.length > 0
          ? 'pending'
          : personalItems.length > 0
            ? 'personal'
            : 'all';

      setActiveTab(defaultTab);
      setSearch('');
      setDrafts(initialDrafts);
      setSelectedUids(initialSelected);
      setLastRestored(null);
      setConfirmDeleteUid(null);
      setConfirmBulkDelete(false);
      setConfirmResetAll(false);
      setIsResettingAll(false);
      setCloudLoading(false);
      setCloudError(null);
      return;
    }

    setDrafts((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const item of items) {
        if (!next[item.uid]) {
          next[item.uid] = {
            grade: item.suggestedGrade,
            subject: item.suggestedSubject,
            topicGroup: item.suggestedGroup,
            isCustomInput: false,
            customGroupText: '',
          };
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [isOpen, items, pendingItems.length, personalItems.length]);

  const tabItems = useMemo(() => {
    if (activeTab === 'pending') return pendingItems;
    if (activeTab === 'personal') return personalItems;
    return items;
  }, [activeTab, pendingItems, personalItems, items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return tabItems;
    return tabItems.filter((item) => {
      const draft = drafts[item.uid];
      const hay = [
        item.title,
        item.topic,
        item.statusLabel,
        item.suggestedGrade,
        item.suggestedSubject,
        item.suggestedGroup,
        item.currentGrade || '',
        item.currentSubject || '',
        item.currentGroup || '',
        draft?.grade || '',
        draft?.subject || '',
        draft?.topicGroup || '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [tabItems, search, drafts]);

  if (!isOpen) return null;

  const getEffectiveGroupForRow = (item: RecoverableQuizItem): string => {
    const draft = drafts[item.uid];
    if (!draft) return item.suggestedGroup;
    if (draft.isCustomInput) {
      return draft.customGroupText.trim() || draft.topicGroup || item.suggestedGroup;
    }
    return draft.topicGroup || item.suggestedGroup;
  };

  const getDraftForRow = (item: RecoverableQuizItem): RowDraft =>
    drafts[item.uid] || {
      grade: item.suggestedGrade,
      subject: item.suggestedSubject,
      topicGroup: item.suggestedGroup,
      isCustomInput: false,
      customGroupText: '',
    };

  const updateRowGradeOrSubject = (
    item: RecoverableQuizItem,
    nextGrade: SchoolGrade,
    nextSubject: PresetSubject
  ) => {
    const nextSuggested = suggestCorrespondingTopicGroup({
      preset: item.preset,
      quiz: item.quiz,
      grade: nextGrade,
      subject: nextSubject,
      groupsStore,
    });
    setDrafts((prev) => ({
      ...prev,
      [item.uid]: {
        grade: nextGrade,
        subject: nextSubject,
        topicGroup: nextSuggested,
        isCustomInput: false,
        customGroupText: '',
      },
    }));
  };

  const toggleSelect = (uid: string) => {
    setSelectedUids((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) {
        next.delete(uid);
      } else {
        next.add(uid);
      }
      return next;
    });
  };

  const visibleSelectableUids = filteredItems.map((i) => i.uid);
  const selectedVisibleItems = filteredItems.filter((i) =>
    selectedUids.has(i.uid)
  );
  const allVisibleSelected =
    visibleSelectableUids.length > 0 &&
    selectedVisibleItems.length === visibleSelectableUids.length;

  const handleToggleSelectAllVisible = () => {
    setSelectedUids((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        for (const uid of visibleSelectableUids) next.delete(uid);
      } else {
        for (const uid of visibleSelectableUids) next.add(uid);
      }
      return next;
    });
  };

  const handleRestoreSingle = (item: RecoverableQuizItem) => {
    const draft = getDraftForRow(item);
    const targetGroup = getEffectiveGroupForRow(item);
    onRestoreItems(
      [
        {
          item,
          grade: draft.grade,
          subject: draft.subject,
          topicGroup: targetGroup,
        },
      ],
      { navigateToFirst: true, closeAfter: false }
    );
    setSelectedUids((prev) => {
      const next = new Set(prev);
      next.delete(item.uid);
      return next;
    });
    setLastRestored({
      count: 1,
      title: item.title,
      grade: draft.grade,
      subject: draft.subject,
      topicGroup: targetGroup,
    });
  };

  const handleRestoreSelected = () => {
    if (selectedVisibleItems.length === 0) return;

    const requests: RestoreQuizDestinationRequest[] = selectedVisibleItems.map(
      (item) => {
        const draft = getDraftForRow(item);
        return {
          item,
          grade: draft.grade,
          subject: draft.subject,
          topicGroup: getEffectiveGroupForRow(item),
        };
      }
    );

    const first = requests[0];
    onRestoreItems(requests, { navigateToFirst: true, closeAfter: false });
    setSelectedUids((prev) => {
      const next = new Set(prev);
      for (const req of requests) next.delete(req.item.uid);
      return next;
    });
    setLastRestored({
      count: requests.length,
      title: first.item.title,
      grade: first.grade,
      subject: first.subject,
      topicGroup: first.topicGroup,
    });
  };

  const handleConfirmDeleteSingle = (item: RecoverableQuizItem) => {
    setConfirmDeleteUid(null);
    setSelectedUids((prev) => {
      const next = new Set(prev);
      next.delete(item.uid);
      return next;
    });
    onPermanentDeleteItems([item]);
  };

  const handleConfirmDeleteSelected = () => {
    if (selectedVisibleItems.length === 0) return;
    const toDelete = [...selectedVisibleItems];
    setConfirmBulkDelete(false);
    setSelectedUids((prev) => {
      const next = new Set(prev);
      for (const item of toDelete) next.delete(item.uid);
      return next;
    });
    onPermanentDeleteItems(toDelete);
  };

  const statusBadgeClass = (item: RecoverableQuizItem) => {
    if (item.isPermanentlyDeleted) {
      return 'bg-rose-50 text-rose-800 border-rose-200';
    }
    switch (item.status) {
      case 'hidden':
      case 'deleted':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      case 'history':
      case 'backup':
        return 'bg-blue-50 text-blue-800 border-blue-200';
      case 'saved':
        return 'bg-emerald-50 text-emerald-800 border-emerald-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  const { grades: resolvedGrades } = resolveGradesList({
    allPresets,
    savedPresets,
    groupsStore,
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="recover-quizzes-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-3 sm:p-4"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Intestazione */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <h2
              id="recover-quizzes-title"
              className="font-display text-lg font-bold text-slate-900"
            >
              Recupera e gestisci tutte le verifiche
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Visualizza tutte le tue verifiche (in sospeso, salvate, in cronologia o predefinite), aprile subito nell&rsquo;editor oppure spostale nel gruppo desiderato.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi finestra recupera verifiche"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Stato e accesso Login/Logout Cloud Firestore */}
        {(onConnectGoogleCloud || onDisconnectGoogleCloud || isCloudConnected) && (
          <div
            className={`border-b px-5 py-2.5 text-xs ${
              isCloudConnected
                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                : 'border-blue-100 bg-blue-50/70 text-slate-800'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 min-w-0">
                {isCloudConnected ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                ) : (
                  <Cloud className="h-4 w-4 text-blue-700 shrink-0" />
                )}
                <div className="min-w-0">
                  {isCloudConnected ? (
                    <span>
                      <span className="font-semibold text-emerald-900">
                        Firestore connesso
                      </span>
                      {cloudUserEmail ? (
                        <span className="font-mono text-[11px] text-emerald-800">
                          {' '}
                          ({cloudUserEmail})
                        </span>
                      ) : null}
                      <span className="text-slate-600">
                        {' '}
                        · Le verifiche sono sincronizzate automaticamente nel cloud.
                      </span>
                    </span>
                  ) : (
                    <span>
                      <span className="font-semibold text-slate-900">
                        Firestore non connesso:
                      </span>{' '}
                      accedi con Google per salvare e recuperare le tue verifiche su Cloud Firestore.
                    </span>
                  )}
                </div>
              </div>

              {isCloudConnected ? (
                onDisconnectGoogleCloud && (
                  <button
                    type="button"
                    disabled={cloudLoading}
                    onClick={async () => {
                      setCloudError(null);
                      setCloudLoading(true);
                      try {
                        await onDisconnectGoogleCloud();
                      } catch (err) {
                        setCloudError(
                          err instanceof Error
                            ? err.message
                            : 'Errore durante il logout da Firestore.'
                        );
                      } finally {
                        setCloudLoading(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1 text-[11px] font-semibold text-slate-700 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-60 cursor-pointer shrink-0 transition-colors"
                  >
                    {cloudLoading ? (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin" />
                        <span>Disconnessione...</span>
                      </>
                    ) : (
                      <>
                        <LogOut className="h-3 w-3" />
                        <span>Logout Firestore</span>
                      </>
                    )}
                  </button>
                )
              ) : (
                onConnectGoogleCloud && (
                  <button
                    type="button"
                    disabled={cloudLoading}
                    onClick={async () => {
                      setCloudError(null);
                      setCloudLoading(true);
                      try {
                        await onConnectGoogleCloud();
                      } catch (err) {
                        setCloudError(
                          err instanceof Error
                            ? err.message
                            : 'Accesso a Firestore annullato o non completato.'
                        );
                      } finally {
                        setCloudLoading(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1 text-[11px] font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer shrink-0 transition-colors"
                  >
                    {cloudLoading ? (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin" />
                        <span>Accesso in corso...</span>
                      </>
                    ) : (
                      <>
                        <LogIn className="h-3 w-3" />
                        <span>Login Firestore</span>
                      </>
                    )}
                  </button>
                )
              )}
            </div>

            {cloudError && (
              <p className="mt-1.5 text-[11px] font-medium text-rose-700">
                {cloudError}
              </p>
            )}
          </div>
        )}

        {/* Schede filtro + barra ricerca + azioni multiple */}
        <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div
              role="tablist"
              aria-label="Filtro verifiche recuperabili"
              className="inline-flex flex-wrap rounded-lg bg-slate-200/70 p-1 gap-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'pending'}
                onClick={() => {
                  setActiveTab('pending');
                  setConfirmBulkDelete(false);
                }}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'pending'
                    ? 'bg-white text-blue-800 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Da recuperare ({pendingItems.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'personal'}
                onClick={() => {
                  setActiveTab('personal');
                  setConfirmBulkDelete(false);
                }}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'personal'
                    ? 'bg-white text-blue-800 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Le mie verifiche ({personalItems.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'all'}
                onClick={() => {
                  setActiveTab('all');
                  setConfirmBulkDelete(false);
                }}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'all'
                    ? 'bg-white text-blue-800 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tutte ({items.length})
              </button>
            </div>

            <div className="relative flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cerca titolo, materia, argomento o classe..."
                className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Pulisci ricerca"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {filteredItems.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={handleToggleSelectAllVisible}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-700 cursor-pointer"
                />
                <span>
                  {allVisibleSelected
                    ? `Deseleziona tutte (${filteredItems.length})`
                    : `Seleziona tutte (${filteredItems.length})`}
                </span>
              </label>

              <div className="flex flex-wrap items-center gap-2">
                {confirmBulkDelete ? (
                  <div className="inline-flex flex-wrap items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1">
                    <span className="text-[11px] font-semibold text-rose-800">
                      Eliminare definitivamente {selectedVisibleItems.length}?
                    </span>
                    <button
                      type="button"
                      onClick={handleConfirmDeleteSelected}
                      className="rounded bg-rose-700 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-rose-800 cursor-pointer"
                    >
                      Conferma
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmBulkDelete(false)}
                      className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Annulla
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={selectedVisibleItems.length === 0}
                    onClick={() => setConfirmBulkDelete(true)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-rose-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>
                      Elimina selezionate ({selectedVisibleItems.length})
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={selectedVisibleItems.length === 0}
                  onClick={handleRestoreSelected}
                  className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>
                    Ripristina selezionate ({selectedVisibleItems.length})
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Lista verifiche */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {lastRestored && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
              <div className="flex items-center gap-2 min-w-0">
                <Check className="h-4 w-4 text-emerald-700 shrink-0" />
                <span>
                  {lastRestored.count === 1 ? (
                    <>
                      Verifica{' '}
                      <span className="font-semibold">
                        &ldquo;{lastRestored.title}&rdquo;
                      </span>{' '}
                      collocata in{' '}
                      <span className="font-semibold">
                        {formatGradeShortLabel(lastRestored.grade)} ·{' '}
                        {lastRestored.subject} · &ldquo;{lastRestored.topicGroup}&rdquo;
                      </span>
                      .
                    </>
                  ) : (
                    <>
                      Collocate{' '}
                      <span className="font-semibold">
                        {lastRestored.count} verifiche
                      </span>{' '}
                      nei rispettivi gruppi di appartenenza.
                    </>
                  )}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onNavigateToGroup(
                    lastRestored.grade,
                    lastRestored.subject,
                    lastRestored.topicGroup
                  );
                  onClose();
                }}
                className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100/70 shrink-0 cursor-pointer"
              >
                <ExternalLink className="h-3 w-3" />
                <span>Apri gruppo</span>
              </button>
            </div>
          )}

          {filteredItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-800">
                {search.trim()
                  ? 'Nessuna verifica trovata con questa ricerca'
                  : activeTab === 'pending'
                    ? 'Nessuna verifica in sospeso da collocare'
                    : activeTab === 'personal'
                      ? 'Nessuna verifica personalizzata o in cronologia trovata'
                      : 'Nessuna verifica presente'}
              </p>
              <p className="text-xs text-slate-500">
                {search.trim()
                  ? 'Prova a cambiare parola chiave di ricerca oppure passa alla scheda Tutte.'
                  : activeTab === 'pending'
                    ? 'Tutte le verifiche risultano già collocate oppure sono state eliminate.'
                    : 'Tutte le verifiche sono state eliminate. Usa "Ripristina predefinite" solo se desideri recuperare i modelli predefiniti dell’app.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {activeTab === 'pending' && personalItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('personal')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 cursor-pointer"
                  >
                    <span>Vedi Le mie verifiche ({personalItems.length})</span>
                  </button>
                )}
                {activeTab !== 'all' && items.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('all')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                  >
                    <span>Vedi tutte le verifiche ({items.length})</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onRestoreAllEverything}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Ripristina tutte (incluse rimosse)</span>
                </button>
              </div>
            </div>
          ) : (
            filteredItems.map((item) => {
              const draft = getDraftForRow(item);
              const isChecked = selectedUids.has(item.uid);

              const scopeResolution = resolveTopicGroupsForScope({
                grade: draft.grade,
                subject: draft.subject,
                allPresets,
                savedPresets,
                groupsStore,
              });
              const scopeGroupNames = scopeResolution.groupNames.filter(
                (name) => !GENERIC_GROUP_NAMES.has(name)
              );

              const subjectOptions = availableSubjects.includes(draft.subject)
                ? availableSubjects
                : [draft.subject, ...availableSubjects];

              const gradeOptions = resolvedGrades.some(
                (g) => g.value === draft.grade
              )
                ? resolvedGrades
                : [
                    ...resolvedGrades,
                    {
                      value: draft.grade,
                      shortLabel:
                        draft.grade === 'Scuola Primaria'
                          ? 'Primaria (Generico)'
                          : draft.grade,
                    },
                  ];

              const hasGroupInScope = scopeGroupNames.includes(draft.topicGroup);
              const dateLabel = item.dateIso
                ? new Date(item.dateIso).toLocaleDateString('it-IT', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })
                : null;

              const currentLocLabel =
                !item.needsRecovery &&
                !item.isPermanentlyDeleted &&
                item.currentGrade &&
                item.currentSubject
                  ? `${formatGradeShortLabel(item.currentGrade)} · ${item.currentSubject}${item.currentGroup ? ` · ${item.currentGroup}` : ''}`
                  : null;

              return (
                <div
                  key={item.uid}
                  className={`rounded-lg border p-3.5 transition-colors ${
                    isChecked
                      ? 'border-blue-300 bg-blue-50/20'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleSelect(item.uid)}
                        aria-label={`Seleziona ${item.title}`}
                        className="mt-1 h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-700 cursor-pointer shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-slate-900 leading-snug">
                            {item.title}
                          </h3>
                          <span
                            className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold ${statusBadgeClass(
                              item
                            )}`}
                          >
                            {item.statusLabel}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                          <span className="tabular-nums">
                            {item.questionCount} quesiti
                          </span>
                          {dateLabel && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{dateLabel}</span>
                            </>
                          )}
                          {currentLocLabel && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-slate-700">
                                Posizione: {currentLocLabel}
                              </span>
                            </>
                          )}
                          {item.topic && item.topic !== item.title && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate max-w-md">
                                Tema: {item.topic}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {confirmDeleteUid === item.uid ? (
                        <div className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2 py-1">
                          <span className="text-[11px] font-semibold text-rose-800">
                            Eliminare definitivamente?
                          </span>
                          <button
                            type="button"
                            onClick={() => handleConfirmDeleteSingle(item)}
                            className="rounded bg-rose-700 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-rose-800 cursor-pointer"
                          >
                            Conferma
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteUid(null)}
                            className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            Annulla
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onOpenItem(item)}
                            title={`Apri "${item.title}" nell'editor`}
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-700 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors whitespace-nowrap cursor-pointer"
                          >
                            <BookOpenCheck className="h-3 w-3" />
                            <span>Apri</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRestoreSingle(item)}
                            className="inline-flex items-center gap-1 rounded-md border border-blue-700 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-800 hover:bg-blue-100 transition-colors whitespace-nowrap cursor-pointer"
                          >
                            <FolderOpen className="h-3 w-3" />
                            <span>
                              {item.needsRecovery || item.isPermanentlyDeleted
                                ? 'Ripristina nell’argomento'
                                : 'Colloca nel gruppo'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteUid(item.uid)}
                            title={`Elimina definitivamente "${item.title}"`}
                            aria-label={`Elimina definitivamente ${item.title}`}
                            className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 transition-colors whitespace-nowrap cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Elimina</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Selettori Classe, Materia e Argomento corrispondente */}
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2 pl-6">
                    <div>
                      <label
                        htmlFor={`recover-grade-${item.uid}`}
                        className="block text-[10px] font-semibold text-slate-500 mb-0.5"
                      >
                        Classe
                      </label>
                      <select
                        id={`recover-grade-${item.uid}`}
                        value={draft.grade}
                        onChange={(e) =>
                          updateRowGradeOrSubject(
                            item,
                            e.target.value as SchoolGrade,
                            draft.subject
                          )
                        }
                        className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800 focus:border-blue-700 focus:outline-none cursor-pointer"
                      >
                        {gradeOptions.map((g) => (
                          <option key={g.value} value={g.value}>
                            {g.shortLabel}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor={`recover-subject-${item.uid}`}
                        className="block text-[10px] font-semibold text-slate-500 mb-0.5"
                      >
                        Materia
                      </label>
                      <select
                        id={`recover-subject-${item.uid}`}
                        value={draft.subject}
                        onChange={(e) =>
                          updateRowGradeOrSubject(
                            item,
                            draft.grade,
                            e.target.value
                          )
                        }
                        className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800 focus:border-blue-700 focus:outline-none cursor-pointer"
                      >
                        {subjectOptions.map((subj) => (
                          <option key={subj} value={subj}>
                            {subj}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor={`recover-group-${item.uid}`}
                        className="block text-[10px] font-semibold text-slate-500 mb-0.5"
                      >
                        Argomento corrispondente
                      </label>
                      <select
                        id={`recover-group-${item.uid}`}
                        value={draft.isCustomInput ? '__CUSTOM__' : draft.topicGroup}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === '__CUSTOM__') {
                            setDrafts((prev) => ({
                              ...prev,
                              [item.uid]: {
                                ...draft,
                                isCustomInput: true,
                                customGroupText:
                                  draft.customGroupText || draft.topicGroup,
                              },
                            }));
                            return;
                          }
                          setDrafts((prev) => ({
                            ...prev,
                            [item.uid]: {
                              ...draft,
                              topicGroup: val,
                              isCustomInput: false,
                            },
                          }));
                        }}
                        className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800 focus:border-blue-700 focus:outline-none cursor-pointer"
                      >
                        {!hasGroupInScope && draft.topicGroup && (
                          <option value={draft.topicGroup}>
                            + Crea argomento: {draft.topicGroup}
                          </option>
                        )}
                        {scopeGroupNames.map((gName) => (
                          <option key={gName} value={gName}>
                            {gName}
                          </option>
                        ))}
                        <option value="__CUSTOM__">
                          + Nuovo argomento personalizzato...
                        </option>
                      </select>
                      {draft.isCustomInput && (
                        <input
                          type="text"
                          value={draft.customGroupText}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [item.uid]: {
                                ...draft,
                                customGroupText: e.target.value,
                              },
                            }))
                          }
                          placeholder="Scrivi nome argomento..."
                          className="mt-1.5 w-full rounded-md border border-blue-600 bg-white px-2 py-1 text-xs text-slate-900 focus:outline-none"
                        />
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setBackupFileName(
                  `verifiche_balduino_backup_${new Date().toISOString().slice(0, 10)}.json`
                );
                setShowBackupExportModal(true);
              }}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Esporta backup (.json)</span>
            </button>
            {onImportBackupJson && (
              <>
                <input
                  ref={importFileInputRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      try {
                        const parsed = JSON.parse(String(reader.result || ''));
                        if (Array.isArray(parsed)) {
                          onImportBackupJson({ history: parsed });
                        } else if (parsed && typeof parsed === 'object') {
                          onImportBackupJson({
                            savedPresets: parsed.savedPresets,
                            history: parsed.history,
                          });
                        }
                        setBackupNotice('Backup importato con successo.');
                      } catch {
                        setBackupNotice(
                          'File backup non valido. Seleziona un file .json esportato da questa app.'
                        );
                      }
                    };
                    reader.readAsText(file);
                  }}
                />
                <button
                  type="button"
                  onClick={() => importFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Importa backup (.json)</span>
                </button>
              </>
            )}
            {backupNotice && (
              <span className="text-[11px] font-medium text-blue-800">
                {backupNotice}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onPermanentResetAll && (
              confirmResetAll ? (
                <div className="inline-flex flex-wrap items-center gap-1.5 rounded-md border border-rose-300 bg-rose-50 px-2.5 py-1">
                  <span className="text-[11px] font-semibold text-rose-900">
                    Cancellare tutte le verifiche in modo permanente?
                  </span>
                  <button
                    type="button"
                    disabled={isResettingAll}
                    onClick={async () => {
                      setIsResettingAll(true);
                      try {
                        await onPermanentResetAll();
                      } finally {
                        setConfirmResetAll(false);
                        setIsResettingAll(false);
                      }
                    }}
                    className="rounded bg-rose-700 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-rose-800 disabled:opacity-60 cursor-pointer"
                  >
                    {isResettingAll ? 'Cancellazione...' : 'Conferma azzeramento'}
                  </button>
                  <button
                    type="button"
                    disabled={isResettingAll}
                    onClick={() => setConfirmResetAll(false)}
                    className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
                  >
                    Annulla
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isResettingAll}
                  onClick={() => setConfirmResetAll(true)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Cancella tutte definitivamente</span>
                </button>
              )
            )}
            <button
              type="button"
              onClick={onRestoreAllEverything}
              className="inline-flex items-center gap-1.5 rounded-md border border-blue-700 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Ripristina predefinite</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              Chiudi
            </button>
          </div>
        </div>
      </div>

      {/* Sotto-finestra assegnazione nome file prima dell'esportazione backup */}
      {showBackupExportModal && (() => {
        const handleExportWithFileName = (e?: React.FormEvent) => {
          if (e) e.preventDefault();
          const exportedPresets: Record<string, SavedPresetEntry> = {
            ...savedPresets,
          };
          const exportedHistory: QuizDocument[] = [];
          for (const it of items) {
            if (it.quiz) {
              exportedHistory.push(it.quiz);
              if (!exportedPresets[it.presetId]) {
                exportedPresets[it.presetId] = {
                  presetId: it.presetId,
                  preset: it.preset,
                  quiz: it.quiz,
                  savedAt: it.dateIso || new Date().toISOString(),
                };
              }
            }
          }
          const payload = {
            exportedAt: new Date().toISOString(),
            savedPresets: exportedPresets,
            history: exportedHistory,
          };
          const cleanedInput = backupFileName
            .trim()
            .replace(/[<>:"/\\|?*]+/g, '_');
          const rawName =
            cleanedInput ||
            `verifiche_balduino_backup_${new Date().toISOString().slice(0, 10)}.json`;
          const fileName = rawName.toLowerCase().endsWith('.json')
            ? rawName
            : `${rawName}.json`;
          const blob = new Blob([JSON.stringify(payload, null, 2)], {
            type: 'application/json;charset=utf-8',
          });
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = fileName;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          setBackupNotice(
            `Backup esportato: "${fileName}" (${Object.keys(exportedPresets).length} verifiche salvate).`
          );
          setShowBackupExportModal(false);
        };

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="backup-name-title"
            className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4"
          >
            <form
              onSubmit={handleExportWithFileName}
              className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
                <div>
                  <h3
                    id="backup-name-title"
                    className="font-display text-base font-bold text-slate-900"
                  >
                    Esporta backup (.json)
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Assegna il nome del file prima di esportare il backup.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowBackupExportModal(false)}
                  aria-label="Chiudi esportazione backup"
                  className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="px-5 py-4">
                <label
                  htmlFor="backup-filename-input"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Nome del file (.json)
                </label>
                <input
                  id="backup-filename-input"
                  type="text"
                  autoFocus
                  value={backupFileName}
                  onChange={(e) => setBackupFileName(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
                <button
                  type="button"
                  onClick={() => setShowBackupExportModal(false)}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Esporta backup</span>
                </button>
              </div>
            </form>
          </div>
        );
      })()}
    </div>
  );
};

