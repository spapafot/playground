import { hashKey } from '@tanstack/react-query';

import type { ApiError } from '../../../../../api/client';
import { isS3Uri } from '../../../components/s3-location';
import { validateName } from '../project-form';
import { validateDescription } from './library-form';
import { isVocabularyLanguage } from './library-format';
import type {
  Library,
  SaveVocabularyInput,
  VocabularyContent,
  VocabularyLanguage,
} from './library-types';

/** Bedrock's limit for the phrases that a request holds itself, without a manifest file. */
export const MAX_PHRASES = 100;
const MAX_PHRASE_LENGTH = 256;
const PHRASE_TOO_LONG = 'Up to 256 characters.';

export interface PhraseDraft {
  text: string;
  displayAsText: string;
}

export interface VocabularyFormValues {
  id: string;
  description: string;
  language: VocabularyLanguage | null;
  phrases: PhraseDraft[];
  outputUri: string;
}

export interface PhraseErrors {
  text: string | null;
  displayAsText: string | null;
}

export interface VocabularyFormErrors {
  id: string | null;
  description: string | null;
  language: string | null;
  phraseCount: string | null;
  phrases: PhraseErrors[];
  outputUri: string | null;
}

export const EMPTY_PHRASE: PhraseDraft = { text: '', displayAsText: '' };

/** Where the last job of the library wrote to, as most libraries use one location. */
export function lastOutputUri(library: Library | undefined): string {
  return library?.ingestionJobs[0]?.outputUri ?? '';
}

export function toVocabularyValues(
  id: string,
  { description, language, phrases }: VocabularyContent,
  outputUri: string,
): VocabularyFormValues {
  return {
    id,
    description: description ?? '',
    language: isVocabularyLanguage(language) ? language : null,
    phrases: phrases.map(({ text, displayAsText }) => ({
      text,
      displayAsText: displayAsText ?? '',
    })),
    outputUri,
  };
}

export function validateOutputUri(outputUri: string): string | null {
  return isS3Uri(outputUri) ? null : 'Enter an S3 URI such as s3://bucket/prefix/.';
}

/** The API's code for a location in a bucket that does not exist. */
const NO_BUCKET_CODE = 'NoSuchOutputBucket';

/** A save that the location field has to answer for. Shown until the location changes. */
export interface RefusedLocation {
  outputUri: string;
  message: string;
}

/** `outputUri` is the one that the failed request sent. */
export function refusedLocation(
  error: ApiError | null,
  outputUri: string | undefined,
): RefusedLocation | undefined {
  if (error?.code !== NO_BUCKET_CODE || outputUri === undefined) return undefined;
  return { outputUri, message: error.message };
}

export function locationError(
  outputUri: string,
  refused: RefusedLocation | undefined,
): string | null {
  return refused?.outputUri === outputUri ? refused.message : validateOutputUri(outputUri);
}

function validatePhrase({ text, displayAsText }: PhraseDraft): PhraseErrors {
  let textError: string | null = null;
  if (!text.trim()) textError = 'Enter a word or a phrase.';
  else if (text.length > MAX_PHRASE_LENGTH) textError = PHRASE_TOO_LONG;
  return {
    text: textError,
    displayAsText: displayAsText.length > MAX_PHRASE_LENGTH ? PHRASE_TOO_LONG : null,
  };
}

function validatePhraseCount(count: number, storedCount: number): string | null {
  if (count === 0) return 'Add at least one phrase.';
  // A list from a manifest file can be longer and stays editable
  if (count <= Math.max(MAX_PHRASES, storedCount)) return null;
  return `You can add up to ${MAX_PHRASES} phrases.`;
}

/** `storedPhraseCount` is that of the list being edited. */
export function validateVocabularyForm(
  values: VocabularyFormValues,
  storedPhraseCount = 0,
): VocabularyFormErrors {
  return {
    id: values.id ? validateName(values.id, 'custom vocabulary list') : 'Enter an entity ID.',
    description: validateDescription(values.description),
    language: values.language ? null : 'Choose a language.',
    phraseCount: validatePhraseCount(values.phrases.length, storedPhraseCount),
    phrases: values.phrases.map(validatePhrase),
    outputUri: validateOutputUri(values.outputUri),
  };
}

/** Whether the form holds something else than what it was opened with, apart from the location. */
export function hasContentChanges(
  openedWith: VocabularyFormValues,
  { description, language, phrases }: VocabularyFormValues,
): boolean {
  return (
    hashKey([description, language, phrases]) !==
    hashKey([openedWith.description, openedWith.language, openedWith.phrases])
  );
}

export function toSaveVocabularyInput(
  { description, phrases, outputUri }: VocabularyFormValues,
  language: VocabularyLanguage,
): SaveVocabularyInput {
  return {
    description: description || undefined,
    language,
    phrases: phrases.map(({ text, displayAsText }) => ({
      text,
      displayAsText: displayAsText || undefined,
    })),
    outputUri,
  };
}
