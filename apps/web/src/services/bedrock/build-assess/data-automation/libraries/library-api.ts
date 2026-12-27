import { request } from '../../../../../api/client';
import { BEDROCK_API_PATH } from '../../../bedrock-api';
import { projectApiPath } from '../../build-assess-api';
import type {
  CreateLibraryInput,
  CreateVocabularyInput,
  IngestionJob,
  Library,
  LibrarySummary,
  UpdateVocabularyInput,
  Vocabulary,
} from './library-types';

const LIBRARIES_PATH = `${BEDROCK_API_PATH}/data-automation/libraries`;

function libraryApiPath(arn: string): string {
  return `${LIBRARIES_PATH}/${encodeURIComponent(arn)}`;
}

function vocabularyApiPath(libraryArn: string, id: string): string {
  return `${libraryApiPath(libraryArn)}/vocabularies/${encodeURIComponent(id)}`;
}

export async function listLibraries(): Promise<LibrarySummary[]> {
  return (await request<{ libraries: LibrarySummary[] }>(LIBRARIES_PATH)).libraries;
}

export async function getLibrary(arn: string): Promise<Library> {
  return (await request<{ library: Library }>(libraryApiPath(arn))).library;
}

export async function createLibrary(input: CreateLibraryInput): Promise<Library> {
  const body = await request<{ library: Library }>(LIBRARIES_PATH, { method: 'POST', body: input });
  return body.library;
}

export async function updateLibraryDescription(arn: string, description: string): Promise<Library> {
  const body = await request<{ library: Library }>(libraryApiPath(arn), {
    method: 'PUT',
    body: { description },
  });
  return body.library;
}

export function deleteLibrary(arn: string): Promise<void> {
  return request<void>(libraryApiPath(arn), { method: 'DELETE' });
}

export async function getVocabulary(libraryArn: string, id: string): Promise<Vocabulary> {
  const body = await request<{ vocabulary: Vocabulary }>(vocabularyApiPath(libraryArn, id));
  return body.vocabulary;
}

export async function createVocabulary(
  libraryArn: string,
  input: CreateVocabularyInput,
): Promise<IngestionJob> {
  const body = await request<{ job: IngestionJob }>(`${libraryApiPath(libraryArn)}/vocabularies`, {
    method: 'POST',
    body: input,
  });
  return body.job;
}

export async function updateVocabulary(
  libraryArn: string,
  id: string,
  input: UpdateVocabularyInput,
): Promise<IngestionJob> {
  const body = await request<{ job: IngestionJob }>(vocabularyApiPath(libraryArn, id), {
    method: 'PUT',
    body: input,
  });
  return body.job;
}

/** A POST, as the job that deletes the list needs a location for its result. */
export async function deleteVocabulary(
  libraryArn: string,
  id: string,
  outputUri: string,
): Promise<IngestionJob> {
  const body = await request<{ job: IngestionJob }>(`${vocabularyApiPath(libraryArn, id)}/delete`, {
    method: 'POST',
    body: { outputUri },
  });
  return body.job;
}

export interface SetProjectLibraryInput {
  projectArn: string;
  /** null takes the library out of the project. */
  libraryArn: string | null;
  /** The library that the page showed; another one that came since then is not replaced. */
  loaded: string | null;
}

export async function setProjectLibrary({
  projectArn,
  ...input
}: SetProjectLibraryInput): Promise<void> {
  await request(`${projectApiPath(projectArn)}/library`, { method: 'PUT', body: input });
}
