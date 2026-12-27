import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import { createLiveKmsKey, deleteLiveKmsKey } from '../bedrock-live-context.js';
import type { IngestionJobDto, LibraryDto, VocabularyDto } from './libraries-service.js';
import type { ProjectDto } from './projects-service.js';

const HTTP_OK = 200;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const POLL_INTERVAL_MS = 500;
const WAIT_TIMEOUT_MS = 30_000;
const EMPTY_STANDARD_OUTPUT = {
  document: {
    granularity: ['PAGE'],
    boundingBox: false,
    generativeSummary: false,
    textFormats: ['MARKDOWN'],
    additionalFileFormat: false,
  },
  image: { extractionCategories: [], boundingBox: false, generativeFields: [] },
  video: { extractionCategories: [], boundingBox: false, generativeFields: [] },
  audio: {
    extractionCategories: ['TRANSCRIPT'],
    speakerLabeling: false,
    channelLabeling: false,
    generativeFields: [],
  },
};

describeLive('Data Automation libraries (live)', () => {
  const app = liveApp();
  const bucketName = uniqueName('lc-br-library');
  const outputUri = `s3://${bucketName}/results/`;
  const createdLibraryArns: string[] = [];
  const createdProjectArns: string[] = [];
  const createdKeyIds: string[] = [];

  async function send(path: string, method = 'GET', body?: unknown) {
    const response = await app.request(`/api/bedrock/data-automation${path}`, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: text ? (JSON.parse(text) as unknown) : null };
  }

  function libraryPath(arn: string): string {
    return `/libraries/${encodeURIComponent(arn)}`;
  }

  async function createLibrary(prefix: string, input: Record<string, unknown> = {}) {
    const created = await send('/libraries', 'POST', { name: uniqueName(prefix), ...input });
    expect(created.status, JSON.stringify(created.body)).toBe(HTTP_CREATED);
    const { library } = created.body as { library: LibraryDto };
    createdLibraryArns.push(library.arn);
    return library;
  }

  async function waitForJobs(arn: string): Promise<LibraryDto> {
    const deadline = Date.now() + WAIT_TIMEOUT_MS;
    for (;;) {
      const { body } = await send(libraryPath(arn));
      const { library } = body as { library: LibraryDto };
      const isRunning = library.ingestionJobs.some((job) => job.status === 'IN_PROGRESS');
      if (!isRunning || Date.now() > deadline) return library;
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    }
  }

  beforeAll(async () => {
    const bucket = await app.request('/api/s3/buckets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: bucketName }),
    });
    expect(bucket.status).toBe(HTTP_CREATED);
  });

  afterAll(async () => {
    for (const arn of createdProjectArns)
      await send(`/projects/${encodeURIComponent(arn)}`, 'DELETE');
    for (const arn of createdLibraryArns) await send(libraryPath(arn), 'DELETE');
    for (const keyId of createdKeyIds) await deleteLiveKmsKey(app, keyId);
    await app.request(`/api/s3/buckets/${bucketName}`, { method: 'DELETE' });
  });

  it('should keep the KMS key and the tags of a library when its description changes', async () => {
    // Arrange
    const keyId = await createLiveKmsKey(app, uniqueName('lc-br-library'));
    createdKeyIds.push(keyId);
    const library = await createLibrary('lc-br-library-kms', {
      description: 'Clinic',
      kmsKeyArn: `arn:aws:kms:us-east-1:000000000000:key/${keyId}`,
      tags: { team: 'lc' },
    });

    // Act
    const updated = await send(libraryPath(library.arn), 'PUT', { description: 'Hospital' });
    const cleared = await send(libraryPath(library.arn), 'PUT', { description: '' });

    // Assert
    expect(library).toMatchObject({ description: 'Clinic', status: 'ACTIVE', vocabularies: [] });
    expect(library.kmsKeyId).toContain(keyId);
    expect((updated.body as { library: LibraryDto }).library).toEqual({
      ...library,
      description: 'Hospital',
    });
    expect((cleared.body as { library: LibraryDto }).library).toEqual({
      ...library,
      description: null,
    });
    expect((await send(`${libraryPath(library.arn)}/tags`)).body).toEqual({ tags: { team: 'lc' } });
  });

  it('should add, edit and delete a custom vocabulary list', async () => {
    // Arrange
    const library = await createLibrary('lc-br-library-words');
    const path = `${libraryPath(library.arn)}/vocabularies`;
    const input = {
      id: 'medical-en',
      description: 'Medication terms',
      language: 'EN',
      phrases: [{ text: 'ibuprofen' }, { text: 'sheesha', displayAsText: 'Shisha' }],
      outputUri,
    };

    // Act
    const withoutBucket = await send(path, 'POST', {
      ...input,
      outputUri: `s3://${bucketName}-none/`,
    });
    const added = await send(path, 'POST', input);
    const whileRunning = await send(path, 'POST', { ...input, id: 'other' });
    const deletedWhileRunning = await send(libraryPath(library.arn), 'DELETE');
    const withList = await waitForJobs(library.arn);
    const read = await send(`${path}/medical-en`);
    const { vocabulary } = read.body as { vocabulary: VocabularyDto };
    const taken = await send(path, 'POST', input);
    const { description, language, phrases } = vocabulary;
    const loaded = { description, language, phrases };
    const edited = await send(`${path}/medical-en`, 'PUT', {
      language: 'DE',
      phrases: [{ text: 'naproxen' }],
      outputUri,
      loaded,
    });
    await waitForJobs(library.arn);
    const stale = await send(`${path}/medical-en`, 'PUT', { ...input, loaded });
    const afterEdit = await send(`${path}/medical-en`);
    const deleted = await send(`${path}/medical-en/delete`, 'POST', { outputUri });
    const withoutList = await waitForJobs(library.arn);

    // Assert
    expect(withoutBucket).toMatchObject({
      status: HTTP_BAD_REQUEST,
      body: { error: { message: `The bucket ${bucketName}-none does not exist.` } },
    });
    expect(added.status, JSON.stringify(added.body)).toBe(HTTP_CREATED);
    expect((added.body as { job: IngestionJobDto }).job).toMatchObject({
      operation: 'UPSERT',
      outputUri,
    });
    expect(whileRunning.status).toBe(HTTP_CONFLICT);
    expect(deletedWhileRunning.status).toBe(HTTP_CONFLICT);
    expect(withList.vocabularies).toMatchObject([
      { id: 'medical-en', description: 'Medication terms', language: 'EN', phraseCount: 2 },
    ]);
    expect(vocabulary.phrases).toEqual([
      { text: 'ibuprofen', displayAsText: null },
      { text: 'sheesha', displayAsText: 'Shisha' },
    ]);
    expect(taken.status).toBe(HTTP_CONFLICT);
    expect(edited.status, JSON.stringify(edited.body)).toBe(HTTP_OK);
    expect(stale.status).toBe(HTTP_CONFLICT);
    expect((afterEdit.body as { vocabulary: VocabularyDto }).vocabulary).toMatchObject({
      description: null,
      language: 'DE',
      phrases: [{ text: 'naproxen', displayAsText: null }],
    });
    expect(deleted.status, JSON.stringify(deleted.body)).toBe(HTTP_OK);
    expect(withoutList.vocabularies).toEqual([]);
    expect(withoutList.ingestionJobs.map((job) => [job.operation, job.status])).toEqual([
      ['DELETE', 'COMPLETED'],
      ['UPSERT', 'COMPLETED'],
      ['UPSERT', 'COMPLETED'],
    ]);
    expect((await send(`${path}/medical-en`)).status).toBe(HTTP_NOT_FOUND);
  });

  it('should associate a library with a project and take it out again', async () => {
    // Arrange
    const library = await createLibrary('lc-br-library-project');
    const other = await createLibrary('lc-br-library-other');
    const created = await send('/projects', 'POST', {
      name: uniqueName('lc-br-library'),
      standardOutput: EMPTY_STANDARD_OUTPUT,
      blueprintArns: [],
    });
    const { project } = created.body as { project: ProjectDto };
    createdProjectArns.push(project.arn);
    const path = `/projects/${encodeURIComponent(project.arn)}`;

    // Act
    const associated = await send(`${path}/library`, 'PUT', {
      libraryArn: library.arn,
      loaded: null,
    });
    const replaced = await send(`${path}/library`, 'PUT', { libraryArn: other.arn, loaded: null });
    const edited = await send(path, 'PATCH', { description: 'Calls' });
    const replacedOnPurpose = await send(`${path}/library`, 'PUT', {
      libraryArn: other.arn,
      loaded: library.arn,
    });
    await send(`${path}/library`, 'PUT', { libraryArn: library.arn, loaded: other.arn });
    const deletedInUse = await send(libraryPath(library.arn), 'DELETE');
    const dissociated = await send(`${path}/library`, 'PUT', {
      libraryArn: null,
      loaded: library.arn,
    });
    const deleted = await send(libraryPath(library.arn), 'DELETE');

    // Assert
    expect(project.libraryArn).toBeNull();
    expect(associated.status, JSON.stringify(associated.body)).toBe(HTTP_OK);
    expect(replaced.status).toBe(HTTP_CONFLICT);
    expect(edited.status, JSON.stringify(edited.body)).toBe(HTTP_OK);
    expect((edited.body as { project: ProjectDto }).project).toMatchObject({
      description: 'Calls',
      libraryArn: library.arn,
      standardOutput: project.standardOutput,
    });
    expect((replacedOnPurpose.body as { project: ProjectDto }).project.libraryArn).toBe(other.arn);
    expect(deletedInUse.status).toBe(HTTP_BAD_REQUEST);
    expect((dissociated.body as { project: ProjectDto }).project.libraryArn).toBeNull();
    expect(deleted.status, JSON.stringify(deleted.body)).toBe(HTTP_NO_CONTENT);
  });
});
