import type { QuizDocument, QuizQuestion } from '../types.ts';

export interface SourceQuizSlice {
  label: string;
  quiz: QuizDocument;
}

export interface SelectCombinedQuestionsOptions {
  sources: SourceQuizSlice[];
  requestedCount?: number;
  includeAll?: boolean;
  stamp?: number;
}

function cloneQuestionWithId(q: QuizQuestion, id: string): QuizQuestion {
  return {
    ...q,
    id,
    options: Array.isArray(q.options) ? [...q.options] : [],
  };
}

/**
 * Selects questions strictly from already-generated individual quizzes.
 * Never invents or alters question content: only distributes selection across
 * the provided source quizzes and assigns fresh unique IDs.
 */
export function selectQuestionsFromIndividualQuizzes(
  options: SelectCombinedQuestionsOptions
): QuizQuestion[] {
  const { sources, requestedCount, includeAll = false, stamp = Date.now() } = options;
  const validSources = sources.filter(
    (s) => s.quiz && Array.isArray(s.quiz.questions) && s.quiz.questions.length > 0
  );
  if (validSources.length === 0) return [];

  const totalAvailable = validSources.reduce(
    (sum, s) => sum + s.quiz.questions.length,
    0
  );

  if (includeAll || requestedCount === undefined || requestedCount >= totalAvailable) {
    return validSources.flatMap((s, sIdx) =>
      s.quiz.questions.map((q, qIdx) =>
        cloneQuestionWithId(q, `q_merged_${stamp}_${sIdx}_${qIdx}`)
      )
    );
  }

  const targetCount = Math.max(1, Math.min(requestedCount, totalAvailable));
  const pickedIndicesPerSource: number[][] = validSources.map(() => []);
  const cursors: number[] = validSources.map(() => 0);
  const seenPrompts = new Set<string>();
  let totalPicked = 0;

  // Pass 1: balanced round-robin skipping duplicate prompts across sources
  while (totalPicked < targetCount) {
    let progressed = false;
    for (let sIdx = 0; sIdx < validSources.length && totalPicked < targetCount; sIdx++) {
      const qs = validSources[sIdx].quiz.questions;
      while (cursors[sIdx] < qs.length) {
        const qIdx = cursors[sIdx];
        cursors[sIdx] += 1;
        const normPrompt = (qs[qIdx].prompt || '').trim().toLowerCase();
        if (normPrompt && seenPrompts.has(normPrompt)) {
          continue;
        }
        if (normPrompt) seenPrompts.add(normPrompt);
        pickedIndicesPerSource[sIdx].push(qIdx);
        totalPicked += 1;
        progressed = true;
        break;
      }
    }
    if (!progressed) break;
  }

  // Pass 2: if duplicate prompts existed and we still need more to reach targetCount,
  // fill remaining slots in balanced round-robin from unpicked indices
  if (totalPicked < targetCount) {
    const pickedSets = pickedIndicesPerSource.map((arr) => new Set(arr));
    const fillCursors = validSources.map(() => 0);
    while (totalPicked < targetCount) {
      let progressed = false;
      for (let sIdx = 0; sIdx < validSources.length && totalPicked < targetCount; sIdx++) {
        const qs = validSources[sIdx].quiz.questions;
        while (fillCursors[sIdx] < qs.length) {
          const qIdx = fillCursors[sIdx];
          fillCursors[sIdx] += 1;
          if (pickedSets[sIdx].has(qIdx)) continue;
          pickedSets[sIdx].add(qIdx);
          pickedIndicesPerSource[sIdx].push(qIdx);
          totalPicked += 1;
          progressed = true;
          break;
        }
      }
      if (!progressed) break;
    }
  }

  // Emit grouped by source quiz in original question order
  const result: QuizQuestion[] = [];
  for (let sIdx = 0; sIdx < validSources.length; sIdx++) {
    const sortedIndices = [...pickedIndicesPerSource[sIdx]].sort((a, b) => a - b);
    const qs = validSources[sIdx].quiz.questions;
    for (const qIdx of sortedIndices) {
      result.push(
        cloneQuestionWithId(qs[qIdx], `q_merged_${stamp}_${sIdx}_${qIdx}`)
      );
    }
  }

  return result;
}
