import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronRight,
  FolderPlus,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { DIDACTIC_PRESETS } from '../data/presets.ts';
import type {
  CustomTopicGroupsStore,
  PresetSubject,
  QuizPreset,
  SavedPresetEntry,
  SchoolGrade,
} from '../types.ts';
import {
  type GradeOptionItem,
  getGroupScopeKey,
  getPresetOverrideKey,
  resolveGradesList,
  resolvePresetGrade,
  resolvePresetSubject,
  resolveSubjectsList,
  resolveTopicGroupsForScope,
} from '../utils/topicGroups.ts';

interface SubjectGradePanelProps {
  currentTopic: string;
  hasCurrentQuiz: boolean;
  currentQuizTitle?: string;
  savedPresets: Record<string, SavedPresetEntry>;
  groupsStore: CustomTopicGroupsStore;
  activePresetId: string | null;
  selectedGrade: SchoolGrade;
  selectedSubject: PresetSubject;
  selectedTopicGroup: string | null;
  onSelectGrade: (grade: SchoolGrade) => void;
  onSelectSubject: (subject: PresetSubject) => void;
  onSelectTopicGroup: (groupName: string | null, shouldFillTopic?: boolean) => void;
  onSelectPreset: (preset: QuizPreset, activeGrade: SchoolGrade) => void;
  onResetSavedPreset: (presetId: string) => void;
  onDeletePreset: (preset: QuizPreset) => void;
  onPrepareNewForGrade: (grade: SchoolGrade, topic?: string) => void;
  onAddGroup: (scopeKey: string, groupName: string) => void;
  onRenameGroup: (
    scopeKey: string,
    oldName: string,
    newName: string,
    presetsInScope: QuizPreset[]
  ) => void;
  onDeleteGroup: (
    scopeKey: string,
    groupName: string,
    presetsToReassign: QuizPreset[],
    fallbackGroupName: string
  ) => void;
  onMovePresetToGroup: (
    scopeKey: string,
    presetId: string,
    targetGroupName: string
  ) => void;
  onResetGroupsForScope: (scopeKey: string, scopePresetIds: string[]) => void;
  onAutoOrganizeScope: () => void;
  onAddGrade: (gradeName: string) => void;
  onRenameGrade: (oldValue: string, newLabel: string) => void;
  onDeleteGrade: (
    gradeValue: string,
    presetsToReassign: QuizPreset[],
    fallbackGrade: string
  ) => void;
  onMoveGradeOrder: (
    currentGradeValues: string[],
    gradeValue: string,
    direction: -1 | 1
  ) => void;
  onSortGradesAlphabetically: (currentGrades: GradeOptionItem[]) => void;
  onResetGrades: () => void;
  onMovePresetToGrade: (presetId: string, targetGrade: string) => void;
  onAddSubject: (subjectName: string) => void;
  onRenameSubject: (oldName: string, newName: string) => void;
  onDeleteSubject: (
    subjectName: string,
    presetsToReassign: QuizPreset[],
    fallbackSubject: string
  ) => void;
  onMoveSubjectOrder: (
    currentSubjects: string[],
    subjectName: string,
    direction: -1 | 1
  ) => void;
  onSortSubjectsAlphabetically: (currentSubjects: string[]) => void;
  onResetSubjects: () => void;
  onMovePresetToSubject: (presetId: string, targetSubject: string) => void;
  onInsertCurrentQuizIntoGroup: (
    grade: SchoolGrade,
    subject: PresetSubject,
    groupName: string
  ) => void;
  onRecoverAllQuizzes: () => void;
  recoverableCount?: number;
  pendingRecoverCount?: number;
  isGenerating?: boolean;
  defaultNumQuestions?: number;
  onGenerateCombinedQuiz?: (
    items: { preset: QuizPreset; grade: SchoolGrade; subject: PresetSubject }[],
    numQuestions: number
  ) => Promise<boolean> | boolean | void;
  onMergeSavedPresetsIntoQuiz?: (
    items: { preset: QuizPreset; grade: SchoolGrade; subject: PresetSubject }[]
  ) => void;
}

export const SubjectGradePanel: React.FC<SubjectGradePanelProps> = ({
  currentTopic,
  hasCurrentQuiz,
  currentQuizTitle,
  savedPresets,
  groupsStore,
  activePresetId,
  selectedGrade,
  selectedSubject,
  selectedTopicGroup,
  onSelectGrade,
  onSelectSubject,
  onSelectTopicGroup,
  onSelectPreset,
  onResetSavedPreset,
  onDeletePreset,
  onPrepareNewForGrade,
  onAddGroup,
  onRenameGroup,
  onDeleteGroup,
  onMovePresetToGroup,
  onResetGroupsForScope,
  onAutoOrganizeScope,
  onAddGrade,
  onRenameGrade,
  onDeleteGrade,
  onMoveGradeOrder,
  onSortGradesAlphabetically,
  onResetGrades,
  onMovePresetToGrade,
  onAddSubject,
  onRenameSubject,
  onDeleteSubject,
  onMoveSubjectOrder,
  onSortSubjectsAlphabetically,
  onResetSubjects,
  onMovePresetToSubject,
  onInsertCurrentQuizIntoGroup,
  onRecoverAllQuizzes,
  isGenerating = false,
  defaultNumQuestions = 10,
  onGenerateCombinedQuiz,
  onMergeSavedPresetsIntoQuiz,
}) => {
  const [isManagingGrades, setIsManagingGrades] = useState(false);
  const [newGradeInput, setNewGradeInput] = useState('');
  const [renamingGradeValue, setRenamingGradeValue] = useState<string | null>(
    null
  );
  const [renameGradeDraft, setRenameGradeDraft] = useState('');

  const [isManagingSubjects, setIsManagingSubjects] = useState(false);
  const [newSubjectInput, setNewSubjectInput] = useState('');
  const [renamingSubjectName, setRenamingSubjectName] = useState<string | null>(
    null
  );
  const [renameSubjectDraft, setRenameSubjectDraft] = useState('');

  const [isManagingGroups, setIsManagingGroups] = useState(false);
  const [newGroupInput, setNewGroupInput] = useState('');
  const [renamingGroupName, setRenamingGroupName] = useState<string | null>(
    null
  );
  const [renameDraft, setRenameDraft] = useState('');
  const [quizSearch, setQuizSearch] = useState('');
  const [multiSelectedMap, setMultiSelectedMap] = useState<
    Record<
      string,
      { preset: QuizPreset; grade: SchoolGrade; subject: PresetSubject }
    >
  >({});
  const [combinedNumQuestions, setCombinedNumQuestions] = useState<number>(
    Math.max(2, Math.min(30, defaultNumQuestions || 10))
  );
  const [hasEditedCombinedCount, setHasEditedCombinedCount] = useState(false);

  const resolveDefaultCombinedCount = (
    nextMap: Record<
      string,
      { preset: QuizPreset; grade: SchoolGrade; subject: PresetSubject }
    >
  ) => {
    const nextList = Object.values(nextMap);
    const nextCount = nextList.length;
    if (nextCount === 0) return;
    const nextSavedTotal = nextList.reduce(
      (sum, entry) =>
        sum + (savedPresets[entry.preset.id]?.quiz.questions.length || 0),
      0
    );
    const desiredDefault = Math.max(defaultNumQuestions || 10, nextCount * 4);
    setCombinedNumQuestions(
      nextSavedTotal >= 2
        ? Math.max(2, Math.min(nextSavedTotal, desiredDefault))
        : Math.min(30, desiredDefault)
    );
  };

  const toggleMultiSelectPreset = (
    preset: QuizPreset,
    grade: SchoolGrade,
    subject: PresetSubject
  ) => {
    setMultiSelectedMap((prev) => {
      const next = { ...prev };
      if (next[preset.id]) {
        delete next[preset.id];
      } else {
        next[preset.id] = { preset, grade, subject };
      }
      const nextCount = Object.keys(next).length;
      if (!hasEditedCombinedCount && nextCount > 0) {
        resolveDefaultCombinedCount(next);
      }
      if (nextCount === 0) {
        setHasEditedCombinedCount(false);
      }
      return next;
    });
  };

  const toggleSelectAllInGroup = (
    groupPresets: QuizPreset[],
    grade: SchoolGrade,
    subject: PresetSubject
  ) => {
    setMultiSelectedMap((prev) => {
      const next = { ...prev };
      const allSelected =
        groupPresets.length > 0 &&
        groupPresets.every((p) => Boolean(next[p.id]));
      if (allSelected) {
        for (const p of groupPresets) {
          delete next[p.id];
        }
      } else {
        for (const p of groupPresets) {
          next[p.id] = { preset: p, grade, subject };
        }
      }
      const nextCount = Object.keys(next).length;
      if (!hasEditedCombinedCount && nextCount > 0) {
        resolveDefaultCombinedCount(next);
      }
      if (nextCount === 0) {
        setHasEditedCombinedCount(false);
      }
      return next;
    });
  };

  const clearMultiSelection = () => {
    setMultiSelectedMap({});
    setHasEditedCombinedCount(false);
  };

  const multiSelectedList = Object.values(multiSelectedMap).filter(
    (entry) => !new Set([...(groupsStore.hiddenPresetIds || []), ...(groupsStore.permanentlyDeletedPresetIds || [])]).has(entry.preset.id)
  );
  const savedMultiSelectedItems = multiSelectedList.filter((entry) => {
    const saved = savedPresets[entry.preset.id];
    return Boolean(saved && saved.quiz.questions.length > 0);
  });
  const missingSavedMultiItems = multiSelectedList.filter((entry) => {
    const saved = savedPresets[entry.preset.id];
    return !saved || saved.quiz.questions.length === 0;
  });
  const totalSavedMultiQuestions = savedMultiSelectedItems.reduce(
    (sum, entry) =>
      sum + (savedPresets[entry.preset.id]?.quiz.questions.length || 0),
    0
  );
  const maxCombinedQuestions = Math.max(30, totalSavedMultiQuestions || 30);

  const hiddenPresetSet = new Set([
    ...(groupsStore.hiddenPresetIds || []),
    ...(groupsStore.permanentlyDeletedPresetIds || []),
  ]);

  const builtInIdSet = new Set(DIDACTIC_PRESETS.map((p) => p.id));

  const customPresets = Object.values(savedPresets)
    .filter((entry) => !builtInIdSet.has(entry.presetId))
    .map((entry) => entry.preset);

  const allPresets = [...DIDACTIC_PRESETS, ...customPresets];
  const visiblePresets = allPresets.filter((p) => !hiddenPresetSet.has(p.id));

  const { grades: gradeOptions, hasGradeOverrides } = resolveGradesList({
    allPresets,
    savedPresets,
    groupsStore,
  });

  const effectiveGrade = gradeOptions.some((g) => g.value === selectedGrade)
    ? selectedGrade
    : gradeOptions[0]?.value || 'Scuola Primaria · Classe 1ª';

  const { subjects: availableSubjects, hasSubjectOverrides } =
    resolveSubjectsList({
      allPresets,
      savedPresets,
      groupsStore,
    });

  const effectiveSubject = availableSubjects.includes(selectedSubject)
    ? selectedSubject
    : availableSubjects[0] || 'Scienze';

  const allScopePresetIds = allPresets
    .filter(
      (p) =>
        resolvePresetSubject(p, groupsStore, savedPresets[p.id]) ===
          effectiveSubject &&
        resolvePresetGrade(p, groupsStore, savedPresets[p.id]) === effectiveGrade
    )
    .map((p) => p.id);

  const {
    scopeKey,
    items,
    groups: topicGroups,
    hasCustomOverrides,
  } = resolveTopicGroupsForScope({
    grade: effectiveGrade,
    subject: effectiveSubject,
    allPresets,
    savedPresets,
    groupsStore,
  });

  const effectiveTopicGroup =
    (selectedTopicGroup &&
    topicGroups.some((g) => g.name === selectedTopicGroup)
      ? selectedTopicGroup
      : topicGroups[0]?.name) || null;

  const visibleGroups = effectiveTopicGroup
    ? topicGroups.filter((g) => g.name === effectiveTopicGroup)
    : topicGroups;

  const globalSearchQuery = quizSearch.trim().toLowerCase();
  const globalSearchMatches = globalSearchQuery
    ? visiblePresets
        .map((preset) => {
          const entry = savedPresets[preset.id];
          const pGrade = resolvePresetGrade(preset, groupsStore, entry);
          const pSubject = resolvePresetSubject(preset, groupsStore, entry);
          const pGradeLabel =
            gradeOptions.find((g) => g.value === pGrade)?.shortLabel || pGrade;
          const scopeK = getGroupScopeKey(pGrade, pSubject);
          const ovKey = getPresetOverrideKey(scopeK, preset.id);
          const pGroup =
            groupsStore.presetGroupOverrides[ovKey] ||
            preset.topicGroup ||
            preset.config.topic ||
            'Altro';
          return {
            preset,
            pGrade,
            pGradeLabel,
            pSubject,
            pGroup,
            savedEntry: entry,
          };
        })
        .filter(({ preset, pGradeLabel, pSubject, pGroup }) => {
          const hay = [
            preset.label,
            preset.description,
            preset.config.topic || '',
            pGradeLabel,
            pSubject,
            pGroup,
          ]
            .join(' ')
            .toLowerCase();
          return hay.includes(globalSearchQuery);
        })
        .sort((a, b) =>
          a.preset.label.localeCompare(b.preset.label, 'it-IT', {
            sensitivity: 'base',
          })
        )
    : [];

  const activeGradeLabel =
    gradeOptions.find((g) => g.value === effectiveGrade)?.shortLabel ||
    effectiveGrade;

  const handleCreateGrade = () => {
    const clean = newGradeInput.trim();
    if (!clean) return;
    onAddGrade(clean);
    setNewGradeInput('');
    onSelectGrade(clean);
  };

  const handleCommitGradeRename = (oldValue: string, currentShortLabel: string) => {
    const clean = renameGradeDraft.trim();
    if (!clean || clean === oldValue || clean === currentShortLabel) {
      setRenamingGradeValue(null);
      setRenameGradeDraft('');
      return;
    }
    onRenameGrade(oldValue, clean);
    setRenamingGradeValue(null);
    setRenameGradeDraft('');
  };

  const handleCreateSubject = () => {
    const clean = newSubjectInput.trim();
    if (!clean) return;
    onAddSubject(clean);
    setNewSubjectInput('');
    onSelectSubject(clean);
  };

  const handleCommitSubjectRename = (oldName: string) => {
    const clean = renameSubjectDraft.trim();
    if (!clean || clean === oldName) {
      setRenamingSubjectName(null);
      setRenameSubjectDraft('');
      return;
    }
    onRenameSubject(oldName, clean);
    setRenamingSubjectName(null);
    setRenameSubjectDraft('');
  };

  const handleCreateGroup = () => {
    const clean = newGroupInput.trim();
    if (!clean) return;
    onAddGroup(scopeKey, clean);
    setNewGroupInput('');
    onSelectTopicGroup(clean, true);
  };

  const handleCommitRename = (oldName: string) => {
    const clean = renameDraft.trim();
    if (!clean || clean === oldName) {
      setRenamingGroupName(null);
      setRenameDraft('');
      return;
    }
    onRenameGroup(scopeKey, oldName, clean, items);
    if (effectiveTopicGroup === oldName) {
      onSelectTopicGroup(clean, false);
    }
    setRenamingGroupName(null);
    setRenameDraft('');
  };

  return (
    <section
      id="materia-grado"
      aria-labelledby="materia-grado-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
    >
      {/* Intestazione e percorso attivo */}
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-4">
        <div className="min-w-0">
          <h2
            id="materia-grado-heading"
            className="font-display text-xl font-bold text-slate-900 text-balance"
          >
            Verifiche di Balduino
          </h2>
          <div
            aria-label="Percorso selezionato"
            className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500"
          >
            <span className="font-semibold text-slate-800">{activeGradeLabel}</span>
            <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <span className="font-semibold text-slate-800">{effectiveSubject}</span>
            {effectiveTopicGroup && (
              <>
                <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span className="font-semibold text-blue-700">
                  {effectiveTopicGroup}
                </span>
              </>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onRecoverAllQuizzes}
            title="Apri Recupera verifiche per visualizzare, aprire o collocare tutte le verifiche (salvate, in cronologia, nascoste e predefinite)"
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Recupera verifiche</span>
          </button>
        </div>
      </div>

      <div className="mt-4 space-y-4">
        {/* Menù a tendina Classe, Materia e Argomento con strumenti dedicati sotto ciascun gruppo */}
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
          <div>
            <span className="text-xs font-semibold text-slate-800">
              Seleziona Classe, Materia e Argomento:
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="flex flex-col">
              <label
                htmlFor="balduino-grade-select"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Classe
              </label>
              <select
                id="balduino-grade-select"
                aria-label="Seleziona classe"
                value={effectiveGrade}
                onChange={(e) => {
                  setRenamingGroupName(null);
                  setRenamingGradeValue(null);
                  onSelectGrade(e.target.value as SchoolGrade);
                }}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-700 focus:outline-none cursor-pointer"
              >
                {gradeOptions.map((gOpt) => (
                  <option key={gOpt.value} value={gOpt.value}>
                    {gOpt.shortLabel}
                  </option>
                ))}
              </select>
              <div className="mt-1.5 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onSortGradesAlphabetically(gradeOptions)}
                  title="Ordina le classi"
                  aria-label="Ordina classi"
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ArrowUpDown className="h-2.5 w-2.5" />
                  <span>Ordina</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsManagingGrades((prev) => !prev);
                    setRenamingGradeValue(null);
                  }}
                  title="Aggiungi, rinomina o elimina classi"
                  aria-label={isManagingGrades ? 'Chiudi modifica classi' : 'Modifica classi'}
                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isManagingGrades
                      ? 'bg-blue-100/80 text-blue-800 font-semibold'
                      : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-800'
                  }`}
                >
                  <Pencil className="h-2.5 w-2.5" />
                  <span>{isManagingGrades ? 'Fine' : 'Modifica'}</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col">
              <label
                htmlFor="balduino-subject-select"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Materia
              </label>
              <select
                id="balduino-subject-select"
                aria-label={`Seleziona materia per ${activeGradeLabel}`}
                value={effectiveSubject}
                onChange={(e) => {
                  setRenamingGroupName(null);
                  setRenamingSubjectName(null);
                  onSelectSubject(e.target.value);
                }}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-700 focus:outline-none cursor-pointer"
              >
                {availableSubjects.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
              </select>
              <div className="mt-1.5 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onSortSubjectsAlphabetically(availableSubjects)}
                  title="Ordina alfabeticamente le materie"
                  aria-label="Ordina materie"
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ArrowUpDown className="h-2.5 w-2.5" />
                  <span>Ordina</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsManagingSubjects((prev) => !prev);
                    setRenamingSubjectName(null);
                  }}
                  title="Aggiungi, rinomina o elimina materie"
                  aria-label={isManagingSubjects ? 'Chiudi modifica materie' : 'Modifica materie'}
                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isManagingSubjects
                      ? 'bg-blue-100/80 text-blue-800 font-semibold'
                      : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-800'
                  }`}
                >
                  <Pencil className="h-2.5 w-2.5" />
                  <span>{isManagingSubjects ? 'Fine' : 'Modifica'}</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col">
              <label
                htmlFor="balduino-topic-select"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Argomento
              </label>
              <select
                id="balduino-topic-select"
                aria-label={`Seleziona argomento per ${activeGradeLabel} ${effectiveSubject}`}
                value={effectiveTopicGroup || ''}
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) {
                    onSelectTopicGroup(null, false);
                    return;
                  }
                  onSelectTopicGroup(
                    val,
                    val !== 'Verifiche personalizzate'
                  );
                }}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-700 focus:outline-none cursor-pointer"
              >
                {topicGroups.length === 0 ? (
                  <option value="" disabled>
                    Nessun argomento
                  </option>
                ) : (
                  topicGroups.map((group) => (
                    <option key={group.name} value={group.name}>
                      {group.name}
                    </option>
                  ))
                )}
              </select>
              <div className="mt-1.5 flex items-center gap-1">
                <button
                  type="button"
                  onClick={onAutoOrganizeScope}
                  title="Ordina alfabeticamente e inserisci ogni verifica nell'argomento corrispondente, creando i gruppi mancanti"
                  aria-label="Ordina argomenti"
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ArrowUpDown className="h-2.5 w-2.5" />
                  <span>Ordina</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsManagingGroups((prev) => !prev);
                    setRenamingGroupName(null);
                  }}
                  title="Aggiungi, rinomina o elimina gruppi di argomento"
                  aria-label={isManagingGroups ? 'Chiudi modifica argomenti' : 'Modifica argomenti'}
                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isManagingGroups
                      ? 'bg-blue-100/80 text-blue-800 font-semibold'
                      : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-800'
                  }`}
                >
                  <Pencil className="h-2.5 w-2.5" />
                  <span>{isManagingGroups ? 'Fine' : 'Modifica'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Pannello modifica classi */}
        {isManagingGrades && (
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">
                  Gestione classi
                </span>
                {hasGradeOverrides && (
                  <button
                    type="button"
                    onClick={onResetGrades}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 hover:underline cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Ripristina classi predefinite</span>
                  </button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newGradeInput}
                  onChange={(e) => setNewGradeInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleCreateGrade();
                    }
                  }}
                  placeholder="Nome nuova classe (es. Classe 1ª B, Classe 6ª)..."
                  className="flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!newGradeInput.trim()}
                  onClick={handleCreateGrade}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                  <span>Aggiungi classe</span>
                </button>
              </div>

              {gradeOptions.length > 0 && (
                <div className="space-y-1.5">
                  {gradeOptions.map((gOpt, idx) => {
                    const isEditingThis = renamingGradeValue === gOpt.value;
                    const presetsInGrade = visiblePresets.filter(
                      (p) =>
                        resolvePresetGrade(
                          p,
                          groupsStore,
                          savedPresets[p.id]
                        ) === gOpt.value
                    );
                    const fallbackGradeObj =
                      gradeOptions.find((g) => g.value !== gOpt.value) || null;
                    const fallbackGrade =
                      fallbackGradeObj?.value || 'Scuola Primaria · Classe 1ª';
                    const fallbackLabel =
                      fallbackGradeObj?.shortLabel || fallbackGrade;
                    const canDelete =
                      presetsInGrade.length === 0 || gradeOptions.length > 1;
                    const gradeValues = gradeOptions.map((g) => g.value);

                    return (
                      <div
                        key={gOpt.value}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-1.5"
                      >
                        {isEditingThis ? (
                          <div className="flex flex-1 items-center gap-1.5 min-w-0">
                            <input
                              type="text"
                              value={renameGradeDraft}
                              onChange={(e) =>
                                setRenameGradeDraft(e.target.value)
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleCommitGradeRename(
                                    gOpt.value,
                                    gOpt.shortLabel
                                  );
                                } else if (e.key === 'Escape') {
                                  setRenamingGradeValue(null);
                                  setRenameGradeDraft('');
                                }
                              }}
                              autoFocus
                              className="flex-1 min-w-0 rounded border border-blue-600 px-2 py-1 text-xs text-slate-900 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                handleCommitGradeRename(
                                  gOpt.value,
                                  gOpt.shortLabel
                                )
                              }
                              aria-label="Conferma nuovo nome classe"
                              className="rounded bg-blue-700 p-1 text-white hover:bg-blue-800 cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingGradeValue(null);
                                setRenameGradeDraft('');
                              }}
                              aria-label="Annulla rinomina classe"
                              className="rounded border border-slate-300 bg-white p-1 text-slate-600 hover:bg-slate-50 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <span className="truncate text-xs font-semibold text-slate-800">
                                {gOpt.shortLabel}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() =>
                                  onMoveGradeOrder(gradeValues, gOpt.value, -1)
                                }
                                title={`Sposta ${gOpt.shortLabel} prima`}
                                aria-label={`Sposta ${gOpt.shortLabel} prima`}
                                className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowUp className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === gradeOptions.length - 1}
                                onClick={() =>
                                  onMoveGradeOrder(gradeValues, gOpt.value, 1)
                                }
                                title={`Sposta ${gOpt.shortLabel} dopo`}
                                aria-label={`Sposta ${gOpt.shortLabel} dopo`}
                                className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowDown className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRenamingGradeValue(gOpt.value);
                                  setRenameGradeDraft(gOpt.shortLabel);
                                }}
                                title={`Rinomina ${gOpt.shortLabel}`}
                                aria-label={`Rinomina ${gOpt.shortLabel}`}
                                className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                              >
                                <Pencil className="h-3 w-3" />
                                <span>Rinomina</span>
                              </button>
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onDeleteGrade(
                                      gOpt.value,
                                      presetsInGrade,
                                      fallbackGrade
                                    )
                                  }
                                  title={
                                    presetsInGrade.length > 0
                                      ? `Elimina classe e sposta le verifiche in "${fallbackLabel}"`
                                      : `Elimina classe "${gOpt.shortLabel}"`
                                  }
                                  aria-label={`Elimina classe ${gOpt.shortLabel}`}
                                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  <span>Elimina</span>
                                </button>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

        {/* Pannello modifica materie */}
        {isManagingSubjects && (
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">
                  Gestione materie
                </span>
                {hasSubjectOverrides && (
                  <button
                    type="button"
                    onClick={onResetSubjects}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 hover:underline cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Ripristina materie predefinite</span>
                  </button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newSubjectInput}
                  onChange={(e) => setNewSubjectInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleCreateSubject();
                    }
                  }}
                  placeholder="Nome nuova materia (es. Italiano, Storia)..."
                  className="flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!newSubjectInput.trim()}
                  onClick={handleCreateSubject}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                  <span>Aggiungi materia</span>
                </button>
              </div>

              {availableSubjects.length > 0 && (
                <div className="space-y-1.5">
                  {availableSubjects.map((subj, idx) => {
                    const isEditingThis = renamingSubjectName === subj;
                    const presetsInSubjectAllGrades = visiblePresets.filter(
                      (p) =>
                        resolvePresetSubject(
                          p,
                          groupsStore,
                          savedPresets[p.id]
                        ) === subj
                    );
                    const fallbackSubject =
                      availableSubjects.find((s) => s !== subj) || 'Altro';
                    const canDelete =
                      presetsInSubjectAllGrades.length === 0 ||
                      availableSubjects.length > 1;

                    return (
                      <div
                        key={subj}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-1.5"
                      >
                        {isEditingThis ? (
                          <div className="flex flex-1 items-center gap-1.5 min-w-0">
                            <input
                              type="text"
                              value={renameSubjectDraft}
                              onChange={(e) =>
                                setRenameSubjectDraft(e.target.value)
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleCommitSubjectRename(subj);
                                } else if (e.key === 'Escape') {
                                  setRenamingSubjectName(null);
                                  setRenameSubjectDraft('');
                                }
                              }}
                              autoFocus
                              className="flex-1 min-w-0 rounded border border-blue-600 px-2 py-1 text-xs text-slate-900 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleCommitSubjectRename(subj)}
                              aria-label="Conferma nuovo nome materia"
                              className="rounded bg-blue-700 p-1 text-white hover:bg-blue-800 cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingSubjectName(null);
                                setRenameSubjectDraft('');
                              }}
                              aria-label="Annulla rinomina materia"
                              className="rounded border border-slate-300 bg-white p-1 text-slate-600 hover:bg-slate-50 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <span className="truncate text-xs font-semibold text-slate-800">
                                {subj}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() =>
                                  onMoveSubjectOrder(
                                    availableSubjects,
                                    subj,
                                    -1
                                  )
                                }
                                title={`Sposta ${subj} prima`}
                                aria-label={`Sposta ${subj} prima`}
                                className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowUp className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === availableSubjects.length - 1}
                                onClick={() =>
                                  onMoveSubjectOrder(availableSubjects, subj, 1)
                                }
                                title={`Sposta ${subj} dopo`}
                                aria-label={`Sposta ${subj} dopo`}
                                className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowDown className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRenamingSubjectName(subj);
                                  setRenameSubjectDraft(subj);
                                }}
                                title={`Rinomina ${subj}`}
                                aria-label={`Rinomina ${subj}`}
                                className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                              >
                                <Pencil className="h-3 w-3" />
                                <span>Rinomina</span>
                              </button>
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onDeleteSubject(
                                      subj,
                                      presetsInSubjectAllGrades,
                                      fallbackSubject
                                    )
                                  }
                                  title={
                                    presetsInSubjectAllGrades.length > 0
                                      ? `Elimina materia e sposta le verifiche in "${fallbackSubject}"`
                                      : `Elimina materia "${subj}"`
                                  }
                                  aria-label={`Elimina materia ${subj}`}
                                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  <span>Elimina</span>
                                </button>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

        {/* Pannello modifica gruppi */}
        {isManagingGroups && (
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">
                  Gestione gruppi · {activeGradeLabel} · {effectiveSubject}
                </span>
                {hasCustomOverrides && (
                  <button
                    type="button"
                    onClick={() =>
                      onResetGroupsForScope(scopeKey, allScopePresetIds)
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 hover:underline cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Ripristina predefiniti</span>
                  </button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newGroupInput}
                  onChange={(e) => setNewGroupInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleCreateGroup();
                    }
                  }}
                  placeholder="Nome nuovo gruppo argomento..."
                  className="flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!newGroupInput.trim()}
                  onClick={handleCreateGroup}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                  <span>Aggiungi gruppo</span>
                </button>
              </div>

              {topicGroups.length > 0 && (
                <div className="space-y-1.5">
                  {topicGroups.map((group) => {
                    const isEditingThis = renamingGroupName === group.name;
                    const fallbackTarget =
                      topicGroups.find((g) => g.name !== group.name)?.name ||
                      'Altri argomenti';
                    const canDelete =
                      group.presets.length === 0 || topicGroups.length > 1;

                    return (
                      <div
                        key={group.name}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-1.5"
                      >
                        {isEditingThis ? (
                          <div className="flex flex-1 items-center gap-1.5 min-w-0">
                            <input
                              type="text"
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleCommitRename(group.name);
                                } else if (e.key === 'Escape') {
                                  setRenamingGroupName(null);
                                  setRenameDraft('');
                                }
                              }}
                              autoFocus
                              className="flex-1 min-w-0 rounded border border-blue-600 px-2 py-1 text-xs text-slate-900 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleCommitRename(group.name)}
                              aria-label="Conferma nuovo nome gruppo"
                              className="rounded bg-blue-700 p-1 text-white hover:bg-blue-800 cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingGroupName(null);
                                setRenameDraft('');
                              }}
                              aria-label="Annulla rinomina"
                              className="rounded border border-slate-300 bg-white p-1 text-slate-600 hover:bg-slate-50 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <span className="truncate text-xs font-semibold text-slate-800">
                                {group.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setRenamingGroupName(group.name);
                                  setRenameDraft(group.name);
                                }}
                                title={`Rinomina ${group.name}`}
                                aria-label={`Rinomina ${group.name}`}
                                className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                              >
                                <Pencil className="h-3 w-3" />
                                <span>Rinomina</span>
                              </button>
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteGroup(
                                      scopeKey,
                                      group.name,
                                      group.presets,
                                      fallbackTarget
                                    );
                                    if (effectiveTopicGroup === group.name) {
                                      onSelectTopicGroup(null, false);
                                    }
                                  }}
                                  title={
                                    group.presets.length > 0
                                      ? `Elimina gruppo e sposta le verifiche in "${fallbackTarget}"`
                                      : `Elimina gruppo vuoto "${group.name}"`
                                  }
                                  aria-label={`Elimina gruppo ${group.name}`}
                                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  <span>Elimina</span>
                                </button>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

        {/* Verifiche pronte (ricerca globale o per classe/materia) */}
        <div className="space-y-3 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800">
              Verifiche pronte
            </span>
            {multiSelectedList.length > 0 ? (
              <button
                type="button"
                onClick={clearMultiSelection}
                className="text-[11px] font-semibold text-slate-600 hover:text-rose-700 hover:underline cursor-pointer"
              >
                Deseleziona ({multiSelectedList.length})
              </button>
            ) : (
              <span className="text-[11px] text-slate-500">
                Spunta più verifiche per unirle in una sola
              </span>
            )}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={quizSearch}
              onChange={(e) => setQuizSearch(e.target.value)}
              placeholder="Cerca tra tutte le verifiche (qualsiasi classe o materia)..."
              className="w-full rounded-md border border-slate-200 bg-slate-50/70 py-1.5 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:bg-white focus:outline-none"
            />
            {quizSearch && (
              <button
                type="button"
                onClick={() => setQuizSearch('')}
                aria-label="Pulisci ricerca verifiche"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Barra selezione multipla per generare una verifica unica */}
          {multiSelectedList.length > 0 && (
            <div className="rounded-lg border border-blue-200 bg-blue-50/75 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-950">
                  <Layers className="h-3.5 w-3.5 text-blue-700 shrink-0" />
                  <span>
                    Verifica unica ({multiSelectedList.length}{' '}
                    {multiSelectedList.length === 1
                      ? 'verifica selezionata'
                      : 'verifiche selezionate'}
                    )
                  </span>
                </div>
                <button
                  type="button"
                  onClick={clearMultiSelection}
                  className="text-[11px] font-semibold text-slate-600 hover:text-rose-700 hover:underline cursor-pointer"
                >
                  Azzera selezione
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {multiSelectedList.map((entry) => {
                  const saved = savedPresets[entry.preset.id];
                  const hasQuestions = Boolean(saved && saved.quiz.questions.length > 0);
                  return (
                    <span
                      key={entry.preset.id}
                      className={`inline-flex items-center gap-1 rounded-md border bg-white px-2 py-1 text-[11px] font-medium text-slate-800 ${
                        hasQuestions ? 'border-blue-200' : 'border-amber-300'
                      }`}
                    >
                      <span className="truncate max-w-[190px]">
                        {entry.preset.label}
                      </span>
                      {hasQuestions ? (
                        <span className="text-[10px] font-semibold text-emerald-700">
                          ({saved!.quiz.questions.length}q)
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold text-amber-700">
                          (Non generata)
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          toggleMultiSelectPreset(
                            entry.preset,
                            entry.grade,
                            entry.subject
                          )
                        }
                        aria-label={`Rimuovi ${entry.preset.label} dalla selezione`}
                        className="rounded p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  );
                })}
              </div>

              {multiSelectedList.length < 2 ? (
                <p className="text-[11px] text-slate-600">
                  Seleziona almeno un&rsquo;altra verifica già generata (anche in altri argomenti o materie) per creare una verifica unica con le relative domande.
                </p>
              ) : (
                <div className="space-y-2 pt-0.5">
                  {missingSavedMultiItems.length > 0 && (
                    <p className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">
                      La verifica unica utilizza solo le domande già generate nelle singole verifiche. Genera prima:{' '}
                      <strong>
                        {missingSavedMultiItems
                          .map((m) => m.preset.label)
                          .slice(0, 3)
                          .join(', ')}
                        {missingSavedMultiItems.length > 3
                          ? ` (+${missingSavedMultiItems.length - 3})`
                          : ''}
                      </strong>
                      .
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      htmlFor="combined-num-questions"
                      className="text-[11px] font-semibold text-slate-700"
                    >
                      N° quesiti totali:
                    </label>
                    <input
                      id="combined-num-questions"
                      type="number"
                      min={2}
                      max={maxCombinedQuestions}
                      value={combinedNumQuestions}
                      onChange={(e) => {
                        setHasEditedCombinedCount(true);
                        const val = Number(e.target.value);
                        if (!Number.isNaN(val)) {
                          setCombinedNumQuestions(
                            Math.max(2, Math.min(maxCombinedQuestions, val))
                          );
                        }
                      }}
                      className="w-16 rounded-md border border-slate-300 bg-white px-2 py-1 font-mono text-xs font-semibold text-slate-900 tabular-nums focus:border-blue-700 focus:outline-none"
                    />
                    {totalSavedMultiQuestions > 0 && (
                      <span className="text-[11px] text-slate-500">
                        su {totalSavedMultiQuestions} disponibili dalle singole verifiche
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {onGenerateCombinedQuiz && (
                      <button
                        type="button"
                        disabled={isGenerating}
                        onClick={async () => {
                          const ok = await onGenerateCombinedQuiz(
                            multiSelectedList,
                            combinedNumQuestions
                          );
                          if (ok !== false) {
                            clearMultiSelection();
                          }
                        }}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        <Wand2 className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {isGenerating
                            ? 'Generazione verifica unica...'
                            : `Genera verifica unica (${multiSelectedList.length})`}
                        </span>
                      </button>
                    )}

                    {onMergeSavedPresetsIntoQuiz &&
                      savedMultiSelectedItems.length >= 2 && (
                        <button
                          type="button"
                          disabled={isGenerating}
                          onClick={() => {
                            onMergeSavedPresetsIntoQuiz(savedMultiSelectedItems);
                            clearMultiSelection();
                          }}
                          title="Unisci direttamente tutti i quesiti generati nelle verifiche selezionate"
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-blue-700 bg-white px-3 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          <Layers className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            Unisci tutti ({totalSavedMultiQuestions})
                          </span>
                        </button>
                      )}
                  </div>
                </div>
              )}
            </div>
          )}

          {globalSearchQuery ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800">
                  Risultati in tutto l&rsquo;archivio
                </span>
                <button
                  type="button"
                  onClick={() => setQuizSearch('')}
                  className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                >
                  Mostra vista per argomenti
                </button>
              </div>
              {globalSearchMatches.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-3.5 py-3 text-xs text-slate-600">
                  Nessuna verifica trovata per &ldquo;{quizSearch}&rdquo;.
                </div>
              ) : (
                <div className="max-h-96 overflow-y-auto space-y-1 rounded-lg bg-slate-100 p-1">
                  {globalSearchMatches.map(
                    ({ preset, pGrade, pGradeLabel, pSubject, pGroup, savedEntry }) => {
                      const isBuiltIn = DIDACTIC_PRESETS.some(
                        (p) => p.id === preset.id
                      );
                      const isSelected = activePresetId === preset.id;
                      const isMultiChecked = Boolean(multiSelectedMap[preset.id]);
                      return (
                        <div
                          key={preset.id}
                          className={`flex items-center justify-between gap-2 rounded-md px-3 py-2 transition-colors ${
                            isSelected
                              ? 'bg-white text-blue-800 shadow-sm'
                              : isMultiChecked
                                ? 'bg-blue-50/70 text-slate-900 ring-1 ring-blue-300'
                                : 'text-slate-700 hover:bg-white/80 hover:text-slate-900'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isMultiChecked}
                            onChange={() =>
                              toggleMultiSelectPreset(preset, pGrade, pSubject)
                            }
                            aria-label={`Seleziona ${preset.label} per verifica unica`}
                            className="h-4 w-4 shrink-0 rounded border-slate-300 text-blue-700 focus:ring-blue-700 cursor-pointer"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              onSelectGrade(pGrade);
                              onSelectSubject(pSubject);
                              onSelectTopicGroup(pGroup, false);
                              onSelectPreset(preset, pGrade);
                            }}
                            className="flex flex-1 flex-col items-start text-left min-w-0 cursor-pointer"
                          >
                            <span className="text-xs sm:text-sm font-semibold leading-snug w-full">
                              {preset.label}
                            </span>
                            <span className="mt-0.5 text-[11px] text-slate-500">
                              <span>
                                {pGradeLabel} · {pSubject} · {pGroup}
                              </span>
                              {savedEntry && (
                                <>
                                  <span aria-hidden="true"> · </span>
                                  <span className="font-semibold text-emerald-700">
                                    Salvato ({savedEntry.quiz.questions.length}{' '}
                                    quesiti)
                                  </span>
                                </>
                              )}
                            </span>
                          </button>
                          <div className="flex items-center gap-1 shrink-0">
                            {savedEntry && isBuiltIn && (
                              <button
                                type="button"
                                onClick={() => onResetSavedPreset(preset.id)}
                                title="Ripristina esempio predefinito"
                                aria-label={`Ripristina ${preset.label}`}
                                className="rounded p-1.5 text-slate-400 hover:bg-white hover:text-blue-700 cursor-pointer"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onDeletePreset(preset)}
                              title={`Elimina ${preset.label}`}
                              aria-label={`Elimina ${preset.label}`}
                              className="rounded p-1.5 text-slate-400 hover:bg-white hover:text-rose-700 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    }
                  )}
                </div>
              )}
            </div>
          ) : topicGroups.length === 0 ? (
            <>
              <span className="block text-sm font-semibold text-slate-800">
                Verifiche pronte
              </span>
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-3.5 py-3 text-xs text-slate-600">
                <p>
                  Nessun gruppo argomento presente per{' '}
                  <span className="font-semibold text-slate-800">
                    {activeGradeLabel} · {effectiveSubject}
                  </span>
                  .
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onPrepareNewForGrade(effectiveGrade)}
                    className="font-semibold text-blue-700 hover:underline cursor-pointer"
                  >
                    Imposta {activeGradeLabel} per creare una nuova verifica
                  </button>
                  {hasCustomOverrides && (
                    <button
                      type="button"
                      onClick={() =>
                        onResetGroupsForScope(scopeKey, allScopePresetIds)
                      }
                      className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-slate-900 hover:underline cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Ripristina predefiniti</span>
                    </button>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              {visibleGroups.map((group) => (
                <div key={group.name} className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs sm:text-sm font-semibold text-slate-800">
                      {effectiveTopicGroup || group.name}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2.5">
                      {group.presets.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            toggleSelectAllInGroup(
                              group.presets,
                              effectiveGrade,
                              effectiveSubject
                            )
                          }
                          className="text-[11px] font-semibold text-slate-600 hover:text-blue-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {group.presets.every((p) =>
                            Boolean(multiSelectedMap[p.id])
                          )
                            ? 'Deseleziona gruppo'
                            : 'Seleziona tutte'}
                        </button>
                      )}
                      {group.name !== 'Verifiche personalizzate' && (
                        <button
                          type="button"
                          onClick={() =>
                            onPrepareNewForGrade(effectiveGrade, group.name)
                          }
                          className="text-[11px] font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Usa questo argomento
                        </button>
                      )}
                    </div>
                  </div>

                  {group.presets.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-3.5 py-3 text-xs text-slate-600">
                      <p>
                        Il gruppo{' '}
                        <span className="font-semibold text-slate-800">
                          {group.name}
                        </span>{' '}
                        è vuoto.
                      </p>
                      {hasCurrentQuiz ? (
                        <button
                          type="button"
                          onClick={() =>
                            onInsertCurrentQuizIntoGroup(
                              effectiveGrade,
                              effectiveSubject,
                              group.name
                            )
                          }
                          className="mt-1.5 inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>
                            Inserisci &ldquo;
                            {currentQuizTitle || 'la verifica aperta'}
                            &rdquo; in questo gruppo
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onPrepareNewForGrade(effectiveGrade, group.name)
                          }
                          className="mt-1.5 font-semibold text-blue-700 hover:underline cursor-pointer"
                        >
                          Crea una nuova verifica su questo argomento
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-1 rounded-lg bg-slate-100 p-1">
                      {group.presets.map((preset) => {
                        const savedEntry = savedPresets[preset.id];
                        const isBuiltIn = DIDACTIC_PRESETS.some(
                          (p) => p.id === preset.id
                        );
                        const topicLower = currentTopic.trim().toLowerCase();
                        const isSelected =
                          activePresetId !== null
                            ? activePresetId === preset.id
                            : Boolean(topicLower) &&
                              (topicLower ===
                                (preset.config.topic || '').toLowerCase() ||
                                topicLower === preset.label.toLowerCase());
                        const isMultiChecked = Boolean(
                          multiSelectedMap[preset.id]
                        );

                        return (
                          <div key={preset.id} className="space-y-1.5">
                            <div
                              className={`flex items-center justify-between gap-2 rounded-md px-3 py-2 transition-colors ${
                                isSelected
                                  ? 'bg-white text-blue-800 shadow-sm'
                                  : isMultiChecked
                                    ? 'bg-blue-50/70 text-slate-900 ring-1 ring-blue-300'
                                    : 'text-slate-700 hover:bg-white/70 hover:text-slate-900'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isMultiChecked}
                                onChange={() =>
                                  toggleMultiSelectPreset(
                                    preset,
                                    effectiveGrade,
                                    effectiveSubject
                                  )
                                }
                                aria-label={`Seleziona ${preset.label} per verifica unica`}
                                className="h-4 w-4 shrink-0 rounded border-slate-300 text-blue-700 focus:ring-blue-700 cursor-pointer"
                              />
                              <button
                                type="button"
                                aria-pressed={isSelected}
                                onClick={() =>
                                  onSelectPreset(preset, effectiveGrade)
                                }
                                className="flex flex-1 flex-col items-start text-left min-w-0 cursor-pointer"
                              >
                                <div className="flex flex-wrap items-center gap-1.5 w-full">
                                  <span className="text-xs sm:text-sm font-semibold leading-snug">
                                    {preset.label}
                                  </span>
                                  {!isBuiltIn && (
                                    <span className="inline-flex items-center rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-800">
                                      Creata
                                    </span>
                                  )}
                                </div>
                                <span className="mt-0.5 text-[11px] text-slate-500">
                                  <span>{activeGradeLabel}</span>
                                  {savedEntry && (
                                    <>
                                      <span aria-hidden="true"> · </span>
                                      <span className="font-semibold text-emerald-700">
                                        Salvato ({savedEntry.quiz.questions.length}{' '}
                                        quesiti)
                                      </span>
                                    </>
                                  )}
                                </span>
                              </button>

                              <div className="flex items-center gap-1 shrink-0">
                                {savedEntry && isBuiltIn && (
                                  <button
                                    type="button"
                                    onClick={() => onResetSavedPreset(preset.id)}
                                    title="Ripristina esempio predefinito"
                                    aria-label={`Ripristina ${preset.label}`}
                                    className="rounded p-1.5 text-slate-400 hover:bg-white hover:text-blue-700 cursor-pointer"
                                  >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => onDeletePreset(preset)}
                                  title={`Elimina ${preset.label}`}
                                  aria-label={`Elimina ${preset.label}`}
                                  className="rounded p-1.5 text-slate-400 hover:bg-white hover:text-rose-700 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>

                            {isManagingGrades && gradeOptions.length > 1 && (
                              <div className="flex items-center gap-1.5 px-1">
                                <label
                                  htmlFor={`move-preset-grade-${preset.id}`}
                                  className="text-[11px] font-medium text-slate-500 shrink-0"
                                >
                                  Classe:
                                </label>
                                <select
                                  id={`move-preset-grade-${preset.id}`}
                                  value={effectiveGrade}
                                  onChange={(e) => {
                                    const nextGrade = e.target.value;
                                    if (nextGrade && nextGrade !== effectiveGrade) {
                                      onMovePresetToGrade(preset.id, nextGrade);
                                    }
                                  }}
                                  className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 focus:border-blue-700 focus:outline-none"
                                >
                                  {gradeOptions.map((gOpt) => (
                                    <option key={gOpt.value} value={gOpt.value}>
                                      {gOpt.shortLabel}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}

                            {isManagingSubjects && availableSubjects.length > 1 && (
                              <div className="flex items-center gap-1.5 px-1">
                                <label
                                  htmlFor={`move-preset-subject-${preset.id}`}
                                  className="text-[11px] font-medium text-slate-500 shrink-0"
                                >
                                  Materia:
                                </label>
                                <select
                                  id={`move-preset-subject-${preset.id}`}
                                  value={effectiveSubject}
                                  onChange={(e) => {
                                    const nextSubj = e.target.value;
                                    if (nextSubj && nextSubj !== effectiveSubject) {
                                      onMovePresetToSubject(preset.id, nextSubj);
                                    }
                                  }}
                                  className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 focus:border-blue-700 focus:outline-none"
                                >
                                  {availableSubjects.map((sOpt) => (
                                    <option key={sOpt} value={sOpt}>
                                      {sOpt}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}

                            {isManagingGroups && topicGroups.length > 1 && (
                              <div className="flex items-center gap-1.5 px-1">
                                <label
                                  htmlFor={`move-preset-${preset.id}`}
                                  className="text-[11px] font-medium text-slate-500 shrink-0"
                                >
                                  Gruppo:
                                </label>
                                <select
                                  id={`move-preset-${preset.id}`}
                                  value={group.name}
                                  onChange={(e) => {
                                    const nextGroup = e.target.value;
                                    if (nextGroup && nextGroup !== group.name) {
                                      onMovePresetToGroup(
                                        scopeKey,
                                        preset.id,
                                        nextGroup
                                      );
                                    }
                                  }}
                                  className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 focus:border-blue-700 focus:outline-none"
                                >
                                  {topicGroups.map((gOpt) => (
                                    <option key={gOpt.name} value={gOpt.name}>
                                      {gOpt.name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

