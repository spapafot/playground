import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  dataSource,
  DATA_SOURCE_API,
  DOCUMENTS_API,
  DS_ID,
  emptyIngestionJob,
  INGESTION_JOBS_API,
  ingestionJob,
  KB_DETAIL_API,
  KB_ID,
  knowledgeBase,
} from './knowledge-bases-test-data';
import type { DataSource, IngestionJob } from './knowledge-bases-types';
import { MODEL_OPTIONS, NOVA_LITE } from './vector/vector-test-data';

function openDataSource(
  overrides: Partial<DataSource>,
  jobs: IngestionJob[] = [],
  extra: Parameters<typeof mockApi>[0] = {},
): ReturnType<typeof mockApi> {
  const fetchMock = mockApi({
    '/api/bedrock/model-options': { body: MODEL_OPTIONS },
    [`GET ${KB_DETAIL_API}`]: { body: { knowledgeBase: knowledgeBase() } },
    [`GET ${DATA_SOURCE_API}`]: { body: { dataSource: dataSource(overrides) } },
    [`GET ${INGESTION_JOBS_API}`]: { body: { ingestionJobs: jobs } },
    [`GET ${DOCUMENTS_API}`]: { body: { documents: [] } },
    ...extra,
  });
  renderApp(`/bedrock/knowledge-bases/${KB_ID}/data-sources/${DS_ID}`);
  return fetchMock;
}

describe('DataSourceDetailsPage', () => {
  it('should show how an S3 source parses and chunks its files', async () => {
    // Act
    openDataSource({
      type: 'S3',
      chunking: { strategy: 'FIXED_SIZE', maxTokens: 300, overlapPercentage: 20 },
      parsing: {
        strategy: 'BEDROCK_FOUNDATION_MODEL',
        modelArn: NOVA_LITE.modelArn,
        prompt: 'Read the tables.',
      },
    });

    // Assert
    expect(
      await screen.findByText('Fixed-size chunking (300 tokens, 20% overlap)'),
    ).toBeInTheDocument();
    expect(
      await screen.findByText('Foundation models as a parser (Nova Lite)'),
    ).toBeInTheDocument();
    expect(screen.getByText('Read the tables.')).toBeInTheDocument();
  });

  it('should name the defaults of an S3 source without settings', async () => {
    // Act
    openDataSource({ type: 'S3' });

    // Assert
    expect(await screen.findByText('Default')).toBeInTheDocument();
    expect(screen.getByText('Amazon Bedrock default parser')).toBeInTheDocument();
  });

  it('should name the parser that a managed Knowledge Base brings', async () => {
    // Act
    openDataSource({});

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Data source: lc-kb-data-source' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Name and description' })).toBeInTheDocument();
    expect(screen.getByText('Managed parser')).toBeInTheDocument();
    expect(screen.getByText('Default')).toBeInTheDocument();
  });

  it('should stop the running sync', async () => {
    // Arrange
    const user = userEvent.setup();
    const running = ingestionJob({ status: 'IN_PROGRESS' });
    const stopApi = `${INGESTION_JOBS_API}/${running.id}/stop`;
    const fetchMock = openDataSource({ type: 'S3' }, [running], {
      [`POST ${stopApi}`]: { body: { ingestionJob: { ...running, status: 'STOPPING' } } },
    });

    // Act
    await user.click(await screen.findByRole('button', { name: 'Stop sync' }));

    // Assert
    expect(await screen.findByText(`Stopping sync ${running.id}.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', stopApi)).toHaveLength(1);
  });

  it('should have no sync to stop while none runs', async () => {
    // Act
    openDataSource({ type: 'S3' }, [ingestionJob()]);

    // Assert
    expect(await screen.findByRole('button', { name: 'Stop sync' })).toBeDisabled();
  });

  it('should say above the overview which files failed in the last sync only', async () => {
    // Act
    openDataSource({ type: 'S3' }, [
      ingestionJob({ failureReasons: ['The newest reason.'] }),
      ingestionJob({ id: 'JOB0000001', failureReasons: ['An older reason.'] }),
    ]);

    // Assert
    expect(
      await screen.findByText('lc-kb-data-source: 1 file failed. The newest reason.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/An older reason/)).not.toBeInTheDocument();
  });

  it.each([
    [2, 'The last sync found no files and deleted 2 documents from the Knowledge Base.'],
    [1, 'The last sync found no files and deleted 1 document from the Knowledge Base.'],
    [0, 'The last sync found no files.'],
  ])('should warn after a sync without files that deleted %i', async (deletedCount, text) => {
    // Act
    openDataSource({ type: 'S3' }, [emptyIngestionJob(deletedCount), ingestionJob()]);

    // Assert
    expect(await screen.findByText(`lc-kb-data-source: ${text}`)).toBeInTheDocument();
    expect(screen.getByText(/^Check that the bucket of the data source exists/)).toBeVisible();
  });

  it('should open the texts of the warnings of a sync', async () => {
    // Arrange
    const user = userEvent.setup();
    const reasons = Array.from({ length: 12 }, (_item, index) => `File ${index} was not indexed.`);
    openDataSource({}, [ingestionJob({ failureReasons: reasons })]);

    // Act
    await user.click(await screen.findByRole('button', { name: '12 warnings' }));

    // Assert
    expect(await screen.findByText('File 0 was not indexed.')).toBeInTheDocument();
    expect(screen.getByText('File 9 was not indexed.')).toBeInTheDocument();
    expect(screen.queryByText('File 10 was not indexed.')).not.toBeInTheDocument();
    expect(screen.getByText('And 2 more.')).toBeInTheDocument();
  });

  it.each<[string, Partial<DataSource>, RegExp]>([
    [
      'stays in the vector store with Retain',
      { type: 'S3', dataDeletionPolicy: 'RETAIN' },
      /the content that it added stays in the vector store/,
    ],
    [
      'is deleted with Delete',
      { type: 'S3', dataDeletionPolicy: 'DELETE' },
      /its sync history and the content that it added/,
    ],
    [
      'also stays without a policy',
      { type: 'CUSTOM', dataDeletionPolicy: null },
      /its list of documents. It has no data deletion policy: the content .* stays/,
    ],
    [
      'of a managed connector is deleted in any case',
      { dataDeletionPolicy: 'RETAIN' },
      /its sync history and the content that it added/,
    ],
  ])('should say that the content %s', async (_case, overrides, text) => {
    // Arrange
    const user = userEvent.setup();
    openDataSource(overrides);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Delete' }));

    // Assert
    const dialog = await screen.findByRole('dialog', { name: /Delete data source/ });
    expect(within(dialog).getByText(text)).toBeInTheDocument();
  });
});
