import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  COLLECTION_ARN,
  DATA_SOURCE_API,
  DATA_SOURCES_API,
  DOCUMENTS_API,
  DS_ID,
  INGESTION_JOBS_API,
  KB_API,
  KB_DETAIL_API,
  KB_ID,
  OPEN_SEARCH_STORE,
  ROLE_ARN,
  dataSourceWithSync,
  emptyIngestionJob,
  ingestionJob,
  knowledgeBase,
  knowledgeBaseDocument,
} from './knowledge-bases-test-data';

const DETAIL_PATH = `/bedrock/knowledge-bases/${KB_ID}`;

function detailRoutes(extra: Parameters<typeof mockApi>[0] = {}) {
  return {
    [`GET ${KB_DETAIL_API}`]: { body: { knowledgeBase: knowledgeBase() } },
    [`GET ${DATA_SOURCES_API}`]: { body: { dataSources: [dataSourceWithSync()] } },
    [`GET ${KB_DETAIL_API}/tags`]: { body: { tags: { team: 'hr' } } },
    ...extra,
  };
}

describe('KnowledgeBaseDetailsPage', () => {
  it('should show the overview, the data sources with their last sync and the tags', async () => {
    // Arrange
    mockApi(detailRoutes());

    // Act
    renderApp(DETAIL_PATH);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'lc-kb' })).toBeInTheDocument();
    expect(screen.getByText('HR documents')).toBeInTheDocument();
    const roleName = ROLE_ARN.split('/').at(-1) as string;
    expect(screen.getByRole('link', { name: roleName })).toHaveAttribute(
      'href',
      expect.stringContaining(roleName),
    );
    expect(screen.getByText('Managed vector store')).toBeInTheDocument();
    // The embeddings model
    expect(screen.getByText('Managed')).toBeInTheDocument();
    const link = await screen.findByRole('link', { name: 'lc-kb-data-source' });
    expect(link).toHaveAttribute('href', `/bedrock/knowledge-bases/${KB_ID}/data-sources/${DS_ID}`);
    const row = within(link.closest('tr') as HTMLElement);
    expect(row.getByText('s3://lc-docs/docs/')).toBeInTheDocument();
    expect(row.getByText('Available')).toBeInTheDocument();
    expect(row.getByText('Complete')).toBeInTheDocument();
    expect(row.getByText('Managed parser')).toBeInTheDocument();
    expect(row.getByText('Default')).toBeInTheDocument();
    expect(await screen.findByRole('rowheader', { name: 'team' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'lc-kb' })).toBeInTheDocument();
  });

  it.each([
    ['before a document is indexed', [knowledgeBaseDocument({ status: 'PENDING' })], false],
    ['once a document is indexed', [knowledgeBaseDocument()], true],
  ])('should offer the test only %s', async (_when, documents, isEnabled) => {
    // Arrange
    mockApi(detailRoutes({ [`GET ${DOCUMENTS_API}`]: { body: { documents } } }));

    // Act
    renderApp(DETAIL_PATH);
    await screen.findByRole('link', { name: 'lc-kb-data-source' });

    // Assert
    const button = screen.getByRole('button', { name: 'Test' });
    await waitFor(() => expect(button.getAttribute('aria-disabled') !== 'true').toBe(isEnabled));
  });

  it('should offer the test when the data sources cannot be read', async () => {
    // Arrange
    const failure = { status: 400, body: errorBody('ValidationException', 'No data sources.') };
    mockApi(detailRoutes({ [`GET ${DATA_SOURCES_API}`]: failure }));

    // Act
    renderApp(DETAIL_PATH);

    // Assert
    const button = await screen.findByRole('button', { name: 'Test' });
    await waitFor(() => expect(button).toBeEnabled());
    expect(button).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('should give no reason for the disabled test while the data sources load', async () => {
    // Arrange
    mockApi(detailRoutes({ [`GET ${DATA_SOURCES_API}`]: () => new Promise(() => {}) }));

    // Act
    renderApp(DETAIL_PATH);

    // Assert
    const button = await screen.findByRole('button', { name: 'Test' });
    expect(button).toBeDisabled();
    expect(button).not.toHaveAccessibleDescription();
  });

  it('should read the data sources again with the refresh button', async () => {
    // Arrange
    const user = userEvent.setup();
    let dataSources = [dataSourceWithSync()];
    mockApi(detailRoutes({ [`GET ${DATA_SOURCES_API}`]: () => ({ body: { dataSources } }) }));
    renderApp(DETAIL_PATH);
    await screen.findByRole('rowheader', { name: 'lc-kb-data-source' });
    dataSources = [...dataSources, dataSourceWithSync({ id: 'DS2', name: 'made-elsewhere' })];

    // Act
    await user.click(screen.getByRole('button', { name: 'Refresh data sources' }));

    // Assert
    expect(await screen.findByRole('rowheader', { name: 'made-elsewhere' })).toBeInTheDocument();
  });

  it('should start a sync of the selected data source', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      detailRoutes({
        [`POST ${INGESTION_JOBS_API}`]: {
          status: 201,
          body: { ingestionJob: ingestionJob({ status: 'STARTING' }) },
        },
      }),
    );
    renderApp(DETAIL_PATH);
    expect(screen.queryByRole('button', { name: 'Sync' })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('checkbox', { name: 'Select lc-kb-data-source' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Sync' }));

    // Assert
    expect(await screen.findByText('Sync started for lc-kb-data-source.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', INGESTION_JOBS_API)).toEqual([{}]);
  });

  it('should not offer a sync while one is running', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      detailRoutes({
        [`GET ${DATA_SOURCES_API}`]: {
          body: {
            dataSources: [
              dataSourceWithSync({ latestIngestionJob: ingestionJob({ status: 'IN_PROGRESS' }) }),
            ],
          },
        },
      }),
    );
    renderApp(DETAIL_PATH);

    // Act
    await user.click(await screen.findByRole('checkbox', { name: 'Select lc-kb-data-source' }));

    // Assert
    expect(screen.getByRole('button', { name: 'Sync' })).toBeDisabled();
  });

  it('should sync several data sources at once but edit and delete one at a time', async () => {
    // Arrange
    const user = userEvent.setup();
    const second = dataSourceWithSync({ id: 'DS2', name: 'second' });
    const started = { status: 201, body: { ingestionJob: ingestionJob({ status: 'STARTING' }) } };
    const secondJobsApi = `${DATA_SOURCES_API}/DS2/ingestion-jobs`;
    const fetchMock = mockApi(
      detailRoutes({
        [`GET ${DATA_SOURCES_API}`]: { body: { dataSources: [dataSourceWithSync(), second] } },
        [`POST ${INGESTION_JOBS_API}`]: started,
        [`POST ${secondJobsApi}`]: started,
      }),
    );
    renderApp(DETAIL_PATH);
    await user.click(await screen.findByRole('checkbox', { name: 'Select all data sources' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'More data source actions' }));
    const items = await screen.findAllByRole('menuitem');
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Sync' }));

    // Assert
    expect(await screen.findByText('Sync started for second.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', INGESTION_JOBS_API)).toHaveLength(1);
    expect(getRequestBodies(fetchMock, 'POST', secondJobsApi)).toHaveLength(1);
    expect(items.map(({ textContent }) => textContent)).toEqual(['Edit', 'Delete']);
    items.forEach((item) => expect(item).toHaveAttribute('aria-disabled', 'true'));
  });

  it('should delete the selected data source after the typed confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(detailRoutes({ [`DELETE ${DATA_SOURCE_API}`]: { status: 204 } }));
    renderApp(DETAIL_PATH);
    await user.click(await screen.findByRole('checkbox', { name: 'Select lc-kb-data-source' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'More data source actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Delete data source lc-kb-data-source?',
    });
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText('Data source lc-kb-data-source is being deleted.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', DATA_SOURCE_API)).toHaveLength(1);
  });

  it('should save the tags from the Manage tags dialog', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(detailRoutes({ [`PUT ${KB_DETAIL_API}/tags`]: { status: 204 } }));
    renderApp(DETAIL_PATH);
    await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
    const dialog = await screen.findByRole('dialog', { name: 'Manage tags' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Add new tag' }));
    const keys = within(dialog).getAllByPlaceholderText('Enter key');
    await user.type(keys[keys.length - 1] as HTMLElement, 'env');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Tags of the Knowledge Base updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${KB_DETAIL_API}/tags`)).toEqual([
      { tags: { team: 'hr', env: '' }, loaded: { team: 'hr' } },
    ]);
  });

  it('should delete the Knowledge Base and return to the list', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      detailRoutes({
        [`DELETE ${KB_DETAIL_API}`]: { status: 204 },
        [`GET ${KB_API}`]: { body: { knowledgeBases: [] } },
      }),
    );
    renderApp(DETAIL_PATH);
    await screen.findByRole('heading', { level: 1, name: 'lc-kb' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete Knowledge Base' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Knowledge Base lc-kb is being deleted.')).toBeInTheDocument();
    expect(await screen.findByText('No Knowledge Base to display')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', KB_DETAIL_API)).toHaveLength(1);
  });

  it('should link the vector index and say that deleting keeps the vector store', async () => {
    // Arrange
    const user = userEvent.setup();
    const vectorKnowledgeBase = knowledgeBase({
      type: 'VECTOR',
      embeddingDimensions: 512,
      vectorStore: {
        type: 'S3_VECTORS',
        vectorBucketName: 'lc-vectors',
        indexName: 'lc-index',
        collectionArn: null,
        fieldMapping: null,
      },
    });
    mockApi({
      [`GET ${KB_DETAIL_API}`]: { body: { knowledgeBase: vectorKnowledgeBase } },
      [`GET ${DATA_SOURCES_API}`]: { body: { dataSources: [] } },
      [`GET ${KB_DETAIL_API}/tags`]: { body: { tags: {} } },
    });
    renderApp(DETAIL_PATH);

    // Act
    const indexLink = await screen.findByRole('link', { name: 'lc-vectors/lc-index' });
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(indexLink).toHaveAttribute('href', '/s3/vector-buckets/lc-vectors/indexes/lc-index');
    expect(screen.getByText('Amazon S3 Vectors')).toBeInTheDocument();
    expect(screen.getByText('512')).toBeInTheDocument();
    expect(
      within(await screen.findByRole('dialog')).getByText(/The vector store is not deleted/),
    ).toBeInTheDocument();
  });

  it('should show the collection and why its files failed in the last sync', async () => {
    // Arrange
    const reason = 'The document could not be written to the vector store.';
    mockApi(
      detailRoutes({
        [`GET ${KB_DETAIL_API}`]: {
          body: {
            knowledgeBase: knowledgeBase({ type: 'VECTOR', vectorStore: OPEN_SEARCH_STORE }),
          },
        },
        [`GET ${DATA_SOURCES_API}`]: {
          body: {
            dataSources: [
              dataSourceWithSync({
                latestIngestionJob: ingestionJob({ failureReasons: [reason] }),
              }),
            ],
          },
        },
      }),
    );

    // Act
    renderApp(DETAIL_PATH);

    // Assert
    expect(
      await screen.findByText(`lc-kb-data-source: 1 file failed. ${reason}`),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Check that the collection still exists and has the index lc-index/),
    ).toBeInTheDocument();
    expect(screen.getByText(COLLECTION_ARN)).toBeInTheDocument();
    expect(screen.getByText('embeddings')).toBeInTheDocument();
    expect(screen.queryByText('S3 vector index')).not.toBeInTheDocument();
  });

  it('should name the data source whose last sync found no files', async () => {
    // Arrange
    const typo = { id: 'DS2', name: 'typo', latestIngestionJob: emptyIngestionJob(2) };
    mockApi(
      detailRoutes({
        [`GET ${DATA_SOURCES_API}`]: {
          body: { dataSources: [dataSourceWithSync(), dataSourceWithSync(typo)] },
        },
      }),
    );

    // Act
    renderApp(DETAIL_PATH);

    // Assert
    expect(
      await screen.findByText(
        'typo: The last sync found no files and deleted 2 documents from the Knowledge Base.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/lc-kb-data-source: The last sync found no files/),
    ).not.toBeInTheDocument();
  });

  it('should show the not found state for a missing Knowledge Base', async () => {
    // Arrange
    mockApi({
      [`GET ${KB_DETAIL_API}`]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'KnowledgeBase is not found.'),
      },
    });

    // Act
    renderApp(DETAIL_PATH);

    // Assert
    expect(await screen.findByText('Knowledge Base not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View Knowledge Bases (KB)' })).toBeInTheDocument();
  });
});
