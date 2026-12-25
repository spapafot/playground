import type { Tags } from '../../../bedrock-types';

export type VocabularyLanguage =
  'EN' | 'ES' | 'FR' | 'DE' | 'IT' | 'PT' | 'JA' | 'KO' | 'CN' | 'TW' | 'HK';

export interface LibrarySummary {
  arn: string;
  id: string;
  name: string;
  description: string | null;
  /** ACTIVE, or DELETING for the seconds that a delete takes. */
  status: string | null;
  createdAt: string | null;
}

export interface VocabularySummary {
  id: string;
  description: string | null;
  language: string | null;
  phraseCount: number;
  lastModifiedAt: string | null;
}

export interface Phrase {
  text: string;
  /** What the transcript shows instead of the text. */
  displayAsText: string | null;
}

/** An ingestion job replaces all of this at once. */
export interface VocabularyContent {
  description: string | null;
  language: string | null;
  phrases: Phrase[];
}

export interface Vocabulary extends VocabularyContent {
  id: string;
  lastModifiedAt: string | null;
}

export interface IngestionJob {
  arn: string;
  id: string;
  operation: string | null;
  status: string | null;
  createdAt: string | null;
  completedAt: string | null;
  outputUri: string | null;
  errorMessage: string | null;
}

export interface Library extends LibrarySummary {
  kmsKeyId: string | null;
  vocabularies: VocabularySummary[];
  /** Newest first. */
  ingestionJobs: IngestionJob[];
}

export interface CreateLibraryInput {
  name: string;
  description?: string;
  kmsKeyArn?: string;
  tags: Tags;
}

export interface SaveVocabularyInput {
  description?: string;
  language: VocabularyLanguage;
  phrases: { text: string; displayAsText?: string }[];
  outputUri: string;
}

export interface CreateVocabularyInput extends SaveVocabularyInput {
  id: string;
}

export interface UpdateVocabularyInput extends SaveVocabularyInput {
  /** The list as the form was opened with it; a save from an older one is refused. */
  loaded: VocabularyContent;
}
