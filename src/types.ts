export type QuestionType =
  | 'multiple_choice'
  | 'true_false'
  | 'open';

export type QuizQuestionTypeMode =
  | 'mista'
  | 'multiple_choice'
  | 'true_false'
  | 'open';

export type DifficultyLevel = 'Facile' | 'Medio' | 'Difficile';

export type SchoolGrade = string;

export interface ScoringGrid {
  multipleChoicePoints: number;
  trueFalsePoints: number;
  openQuestionPoints: number;
}

export interface SourceDocumentPayload {
  id?: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  textContent?: string;
  base64Data?: string;
  sourceUrl?: string;
}

export interface QuizConfig {
  subject?: PresetSubject;
  topic: string;
  numQuestions: number;
  grade: SchoolGrade;
  difficulty: DifficultyLevel;
  questionTypeMode: QuizQuestionTypeMode;
  selectedQuestionTypes?: QuestionType[];
  uppercaseMode?: boolean;
  customInstructions: string;
  scoringGrid: ScoringGrid;
  sourceDocument?: SourceDocumentPayload;
  sourceDocuments?: SourceDocumentPayload[];
}

export interface QuizQuestion {
  id: string;
  type: QuestionType;
  prompt: string;
  required: boolean;
  points: number;
  options: string[];
  correctAnswerIndex: number | null;
  correctAnswerText: string;
  explanation: string;
  suggestedRubric: string;
  imageUrl?: string;
  imageCaption?: string;
  videoUrl?: string;
  videoCaption?: string;
}

export interface QuizDocument {
  id: string;
  presetId?: string;
  subject?: PresetSubject;
  title: string;
  instructions: string;
  topic: string;
  grade: SchoolGrade;
  difficulty: DifficultyLevel;
  createdAt: string;
  updatedAt: string;
  source: 'gemini' | 'fallback';
  uppercaseMode?: boolean;
  coverImageUrl?: string;
  questions: QuizQuestion[];
}

export interface TeacherAccount {
  email: string;
  name: string;
  school: string;
  provider: 'google-institutional' | 'google-personal';
  signedInAt: string;
}

export interface ExportedFormRecord {
  formId: string;
  title: string;
  editUrl: string;
  responderUrl: string;
  isSimulatedLocal: boolean;
  createdAt: string;
  appsScriptCode: string;
  apiPayloadPreview: Record<string, unknown>;
  warning?: string;
}

export type PresetSubject = string;

export interface QuizPreset {
  id: string;
  label: string;
  category: PresetSubject;
  subject: string;
  topicGroup?: string;
  description: string;
  config: Partial<QuizConfig>;
}

export interface SavedPresetEntry {
  presetId: string;
  preset: QuizPreset;
  quiz: QuizDocument;
  savedAt: string;
}

export type ChatRoleId = 'designer' | 'bes_dsa' | 'tutor';

export type ChatModelId =
  | 'gemini-4-hydrogen'
  | 'gemini-3.1-flash-lite'
  | 'gemini-4-argon'
  | 'gemini-4-carbon';

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  modelUsed?: string;
  createdAt: string;
}

export type ImageAspectRatio = '1:1' | '4:3' | '16:9' | '3:4';
export type ImageResolution = '1K' | '2K';

export interface CustomTopicGroupsStore {
  customGroupsByScope: Record<string, string[]>;
  renamedGroupsByScope: Record<string, Record<string, string>>;
  hiddenGroupsByScope: Record<string, string[]>;
  presetGroupOverrides: Record<string, string>;
  hiddenPresetIds?: string[];
  permanentlyDeletedPresetIds?: string[];
  customGrades?: string[];
  renamedGrades?: Record<string, string>;
  hiddenGrades?: string[];
  gradeOrder?: string[];
  presetGradeOverrides?: Record<string, string>;
  customSubjects?: string[];
  renamedSubjects?: Record<string, string>;
  hiddenSubjects?: string[];
  subjectOrder?: string[];
  presetSubjectOverrides?: Record<string, string>;
}

export interface SavePresetDestination {
  grade?: SchoolGrade;
  subject?: PresetSubject;
  topicGroup?: string;
}

export type AiUsageCategory =
  | 'quiz'
  | 'extraction'
  | 'canvas'
  | 'chat'
  | 'image';

export interface AiUsageBucket {
  calls: number;
  promptTokens: number;
  candidatesTokens: number;
  totalTokens: number;
}

export interface AiUsageEvent {
  id: string;
  category: AiUsageCategory;
  label: string;
  model: string;
  promptTokens: number;
  candidatesTokens: number;
  totalTokens: number;
  createdAt: string;
}

export interface AiUsageSummary {
  totalCalls: number;
  totalPromptTokens: number;
  totalCandidatesTokens: number;
  totalTokens: number;
  budgetCredits: number | null;
  remainingCredits: number | null;
  byCategory: Record<AiUsageCategory, AiUsageBucket>;
  recentEvents: AiUsageEvent[];
  updatedAt: string;
}
