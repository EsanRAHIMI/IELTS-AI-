export interface UserSettings {
  aiProvider: string;
  dailyTarget: number;
  targetBand: number;
  examDate: string | null;
  focusModules: string[];
  translationLanguage?: string;
}

export interface CardTranslation {
  language: string;
  front: string;
  meaning: string;
  examples: string[];
  collocations: string[];
  notes: string;
}

export interface User {
  id: string;
  email: string;
  name: string;
  settings: UserSettings;
}

export interface CefrReference {
  sourceId: string;
  level: string;
  category: string;
  page: number;
  meaning: string;
}

export interface Word {
  id: string;
  word: string;
  lemma: string;
  frequency: number;
  priorityScore: number;
  difficulty: string;
  partOfSpeech: string;
  persianMeaning: string;
  simpleEnglishMeaning: string;
  ieltsUseCases: string[];
  collocations: string[];
  examples: string[];
  commonMistakes: string[];
  notes?: string;
  status: string;
  important?: boolean;
  hidden?: boolean;
  aiEnriched?: boolean;
  sources?: { id: string; title: string; type: string }[];
  cefrRefs?: CefrReference[];
}

export interface Phrase {
  id: string;
  phrase: string;
  frequency: number;
  confidence: number;
  section: string;
  priorityScore: number;
  persianMeaning: string;
  simpleEnglishMeaning: string;
  examples: string[];
  notes?: string;
  status: string;
  important?: boolean;
}

export interface Pattern {
  id: string;
  sentence: string;
  template: string;
  category: string;
  section: string;
  priorityScore: number;
  usefulness: number;
  persianMeaning?: string;
  cefrRefs?: CefrReference[];
  notes?: string;
  status: string;
}

export interface Source {
  id: string;
  type: string;
  cefrLevel?: string;
  title: string;
  status: string;
  charCount?: number;
  chunkCount?: number;
  originalFileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  hasFile?: boolean;
  storage?: string;
  rawText?: string;
  cleanedText?: string;
  stats?: SourceStats;
  processedAt?: string;
  createdAt: string;
  frozen?: boolean;
}

export interface SourceStats {
  tokenCount?: number;
  sentenceCount?: number;
  uniqueLemmas?: number;
  wordsExtracted?: number;
  phrasesExtracted?: number;
  patternsExtracted?: number;
  pageCount?: number;
  extractedPages?: number;
  ocrPages?: number;
  emptyPages?: number;
  rawTextChars?: number;
  cleanedTextChars?: number;
  chunkCount?: number;
  extractionMethod?: string; // pdf_text | ocr | mixed | text | empty
  qualityStatus?: string; // ok | warning | failed
  warnings?: string[];
  [key: string]: number | string | string[] | undefined;
}

export interface SourceDeleteImpact {
  linked: { words: number; phrases: number; patterns: number };
  exclusive: { words: number; phrases: number; patterns: number };
}

export interface Job {
  id: string;
  sourceId?: string;
  status: string;
  kind: string;
  logs?: { t: string; msg: string }[];
  lastLog?: string | null;
  result?: { words: number; phrases: number; patterns: number };
  error?: string;
  createdAt: string;
}

export interface Card {
  id: string;
  type: string;
  front: string;
  back: {
    persianMeaning: string;
    simpleEnglishMeaning: string;
    examples: string[];
    collocations: string[];
    notes: string;
  };
  status: string;
  nextReviewAt: string;
  translations?: Record<string, CardTranslation>;
}

export interface Dashboard {
  totalSources: number;
  totalWords: number;
  totalPhrases: number;
  totalPatterns: number;
  dueToday: number;
  mastered: number;
  learning: number;
  cardsNew?: number;
  studied?: number;
  library?: number;
  sourceNames?: string[];
  moreSources?: number;
  streak: number;
  focus: string[];
  targetBand: number | null;
  examDate: string | null;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}
