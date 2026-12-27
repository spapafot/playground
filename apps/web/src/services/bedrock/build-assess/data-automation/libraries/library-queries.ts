import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../../../api/client';
import { useBedrockMutation } from '../../../bedrock-queries';
import { buildAssessKeys } from '../../build-assess-queries';
import {
  createLibrary,
  createVocabulary,
  deleteLibrary,
  deleteVocabulary,
  getLibrary,
  getVocabulary,
  listLibraries,
  setProjectLibrary,
  updateLibraryDescription,
  updateVocabulary,
} from './library-api';
import { isJobRunning } from './library-format';
import type {
  CreateVocabularyInput,
  Library,
  LibrarySummary,
  UpdateVocabularyInput,
  Vocabulary,
} from './library-types';

const LIBRARIES_KEY = [...buildAssessKeys.dataAutomation, 'libraries'] as const;
/** Ingestion jobs and deletes take a few seconds. */
const LIBRARY_REFRESH_MS = 2000;
const DELETING = 'DELETING';

export const libraryKeys = {
  list: [...LIBRARIES_KEY, 'list'] as const,
  library: (arn: string) => [...LIBRARIES_KEY, arn] as const,
  vocabulary: (arn: string, id: string) => [...LIBRARIES_KEY, arn, 'vocabularies', id] as const,
};

export function useLibraries(): UseQueryResult<LibrarySummary[], ApiError> {
  return useQuery<LibrarySummary[], ApiError>({
    queryKey: libraryKeys.list,
    queryFn: listLibraries,
    refetchInterval: (query) =>
      (query.state.data ?? []).some((library) => library.status === DELETING)
        ? LIBRARY_REFRESH_MS
        : false,
  });
}

/** With its lists and its jobs. Refreshes by itself while a job runs. */
export function useLibrary(arn: string): UseQueryResult<Library, ApiError> {
  return useQuery<Library, ApiError>({
    queryKey: libraryKeys.library(arn),
    queryFn: () => getLibrary(arn),
    refetchInterval: ({ state: { data } }) =>
      data && (data.status === DELETING || data.ingestionJobs.some(isJobRunning))
        ? LIBRARY_REFRESH_MS
        : false,
  });
}

export function useVocabulary(arn: string, id: string): UseQueryResult<Vocabulary, ApiError> {
  return useQuery<Vocabulary, ApiError>({
    queryKey: libraryKeys.vocabulary(arn, id),
    queryFn: () => getVocabulary(arn, id),
  });
}

export function useCreateLibrary() {
  return useBedrockMutation(createLibrary, () => [LIBRARIES_KEY]);
}

export function useUpdateLibraryDescription(arn: string) {
  return useBedrockMutation(
    (description: string) => updateLibraryDescription(arn, description),
    () => [LIBRARIES_KEY],
  );
}

export function useDeleteLibrary() {
  return useBedrockMutation(
    deleteLibrary,
    () => [LIBRARIES_KEY],
    (arn) => [libraryKeys.library(arn)],
  );
}

export function useCreateVocabulary(libraryArn: string) {
  return useBedrockMutation(
    (input: CreateVocabularyInput) => createVocabulary(libraryArn, input),
    () => [libraryKeys.library(libraryArn)],
  );
}

export function useUpdateVocabulary(libraryArn: string, id: string) {
  return useBedrockMutation(
    (input: UpdateVocabularyInput) => updateVocabulary(libraryArn, id, input),
    () => [libraryKeys.library(libraryArn)],
  );
}

export function useDeleteVocabulary(libraryArn: string, id: string) {
  return useBedrockMutation(
    (outputUri: string) => deleteVocabulary(libraryArn, id, outputUri),
    () => [libraryKeys.library(libraryArn)],
  );
}

export function useSetProjectLibrary() {
  return useBedrockMutation(setProjectLibrary, () => [buildAssessKeys.projects]);
}
