import type { IngestionJob, Library, LibrarySummary, Vocabulary } from './library-types';

const encode = encodeURIComponent;

export const LIBRARY_ID = '3035d6e0-000000000000006b';
export const LIBRARY_ARN = `arn:aws:bedrock:us-east-1:000000000000:data-automation-library/${LIBRARY_ID}`;
export const OTHER_LIBRARY_ARN =
  'arn:aws:bedrock:us-east-1:000000000000:data-automation-library/3035d6e0-0000000000000099';
export const OUTPUT_URI = 's3://lc-results/vocabulary/';

const LIBRARIES_API = '/api/bedrock/data-automation/libraries';
export const LIBRARY_API = {
  libraries: LIBRARIES_API,
  library: `${LIBRARIES_API}/${encode(LIBRARY_ARN)}`,
  vocabularies: `${LIBRARIES_API}/${encode(LIBRARY_ARN)}/vocabularies`,
  vocabulary: `${LIBRARIES_API}/${encode(LIBRARY_ARN)}/vocabularies/medical-en`,
  tags: `${LIBRARIES_API}/${encode(LIBRARY_ARN)}/tags`,
};

const LIBRARIES_PAGE = '/bedrock/data-automation/libraries';
export const LIBRARY_PAGES = {
  libraries: LIBRARIES_PAGE,
  library: `${LIBRARIES_PAGE}/${encode(LIBRARY_ARN)}`,
  addVocabulary: `${LIBRARIES_PAGE}/${encode(LIBRARY_ARN)}/add-vocabulary`,
  vocabulary: `${LIBRARIES_PAGE}/${encode(LIBRARY_ARN)}/vocabularies/medical-en`,
};

export function createLibrarySummary(overrides: Partial<LibrarySummary> = {}): LibrarySummary {
  return {
    arn: LIBRARY_ARN,
    id: LIBRARY_ID,
    name: 'lc-clinic',
    description: 'Clinic words',
    status: 'ACTIVE',
    createdAt: '2026-12-20T10:00:00.000Z',
    ...overrides,
  };
}

export function createIngestionJob(overrides: Partial<IngestionJob> = {}): IngestionJob {
  return {
    arn: 'arn:aws:bedrock:us-east-1:000000000000:data-automation-library-ingestion-job/lc-job',
    id: 'lc-job',
    operation: 'UPSERT',
    status: 'COMPLETED',
    createdAt: '2026-12-20T10:01:00.000Z',
    completedAt: '2026-12-20T10:01:03.000Z',
    outputUri: OUTPUT_URI,
    errorMessage: null,
    ...overrides,
  };
}

export function createLibrary(overrides: Partial<Library> = {}): Library {
  return {
    ...createLibrarySummary(),
    kmsKeyId: null,
    vocabularies: [
      {
        id: 'medical-en',
        description: 'Medication terms',
        language: 'EN',
        phraseCount: 2,
        lastModifiedAt: '2026-12-20T10:01:03.000Z',
      },
    ],
    ingestionJobs: [createIngestionJob()],
    ...overrides,
  };
}

export function createVocabulary(overrides: Partial<Vocabulary> = {}): Vocabulary {
  return {
    id: 'medical-en',
    description: 'Medication terms',
    language: 'EN',
    phrases: [
      { text: 'ibuprofen', displayAsText: null },
      { text: 'sheesha', displayAsText: 'Shisha' },
    ],
    lastModifiedAt: '2026-12-20T10:01:03.000Z',
    ...overrides,
  };
}
