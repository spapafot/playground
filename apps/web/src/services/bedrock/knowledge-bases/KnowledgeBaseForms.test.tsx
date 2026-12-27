import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  countNewRoles,
  nameNewRole,
  NEW_ROLE_ARN,
  NEW_ROLE_ROUTES,
} from '../components/bedrock-component-test-utils';
import {
  COLLECTION_ARN,
  DATA_SOURCE_API,
  DATA_SOURCES_API,
  DS_ID,
  INGESTION_JOBS_API,
  JOB_ID,
  KB_DETAIL_API,
  KB_ID,
  NO_BUCKET_MESSAGE,
  NO_BUCKET_RESPONSE,
  OPEN_SEARCH_STORE,
  ROLE_ARN,
  dataSource,
  dataSourceWithSync,
  ingestionJob,
  knowledgeBase,
} from './knowledge-bases-test-data';

const KB_PATH = `/bedrock/knowledge-bases/${KB_ID}`;

function knowledgeBaseRoutes(extra: Parameters<typeof mockApi>[0] = {}) {
  return {
    [`GET ${KB_DETAIL_API}`]: { body: { knowledgeBase: knowledgeBase() } },
    [`GET ${DATA_SOURCES_API}`]: { body: { dataSources: [dataSourceWithSync()] } },
    [`GET ${KB_DETAIL_API}/tags`]: { body: { tags: {} } },
    '/api/bedrock/service-roles': {
      body: {
        roles: [
          {
            name: 'lc-bedrock-knowledge-role',
            arn: ROLE_ARN,
            servicePrincipals: ['bedrock.amazonaws.com'],
            createdAt: null,
          },
        ],
      },
    },
    ...extra,
  };
}

describe('EditKnowledgeBasePage', () => {
  it('should delete the new role again when the save is refused', async () => {
    // Arrange
    const user = userEvent.setup();
    const refusal = 'A Knowledge Base cannot change its role now.';
    const fetchMock = mockApi(
      knowledgeBaseRoutes({
        [`PATCH ${KB_DETAIL_API}`]: { status: 409, body: errorBody('ConflictException', refusal) },
        ...NEW_ROLE_ROUTES,
      }),
    );
    renderApp(`${KB_PATH}/edit`);
    await user.click(
      await screen.findByRole('radio', { name: /Create and use a new service role/ }),
    );
    await nameNewRole(user);

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect((await screen.findAllByText(refusal))[0]).toBeInTheDocument();
    expect(countNewRoles(fetchMock)).toEqual({ made: 1, deleted: 1 });
  });

  it('should let a new role use the collection of the Knowledge Base', async () => {
    // Arrange
    const user = userEvent.setup();
    const stored = knowledgeBase({ type: 'VECTOR', vectorStore: OPEN_SEARCH_STORE });
    const fetchMock = mockApi(
      knowledgeBaseRoutes({
        [`GET ${KB_DETAIL_API}`]: { body: { knowledgeBase: stored } },
        [`PATCH ${KB_DETAIL_API}`]: { body: { knowledgeBase: stored } },
        ...NEW_ROLE_ROUTES,
      }),
    );
    renderApp(`${KB_PATH}/edit`);
    await user.click(
      await screen.findByRole('radio', { name: /Create and use a new service role/ }),
    );
    await nameNewRole(user);

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Knowledge Base lc-kb updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', '/api/bedrock/service-roles')).toEqual([
      { roleName: 'lc-new-role', collectionArn: COLLECTION_ARN },
    ]);
    expect(getRequestBodies(fetchMock, 'PATCH', KB_DETAIL_API)).toEqual([
      { roleArn: NEW_ROLE_ARN },
    ]);
  });

  it('should save the name and clear the description, keeping the role', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      knowledgeBaseRoutes({
        [`PATCH ${KB_DETAIL_API}`]: {
          body: { knowledgeBase: knowledgeBase({ name: 'hr-docs', status: 'UPDATING' }) },
        },
      }),
    );
    renderApp(`${KB_PATH}/edit`);
    const nameInput = await screen.findByRole('textbox', { name: 'KB name' });
    await user.clear(nameInput);
    await user.type(nameInput, 'hr-docs');
    await user.clear(screen.getByRole('textbox', { name: /KB description/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Knowledge Base hr-docs updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', KB_DETAIL_API)).toEqual([
      { name: 'hr-docs', description: '' },
    ]);
    expect(
      await screen.findByRole('heading', { level: 2, name: /Knowledge Base overview/ }),
    ).toBeInTheDocument();
  });
});

describe('AddDataSourcePage', () => {
  it('should add an S3 data source with a default name that is not taken yet', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      knowledgeBaseRoutes({
        [`POST ${DATA_SOURCES_API}`]: {
          status: 201,
          body: { dataSource: dataSource({ name: 'lc-kb-data-source-2' }) },
        },
      }),
    );
    renderApp(`${KB_PATH}/data-sources/create`);
    expect(await screen.findByRole('textbox', { name: 'Data source name' })).toHaveValue(
      'lc-kb-data-source-2',
    );

    // Act
    await user.type(screen.getByRole('textbox', { name: 'S3 URI' }), 's3://lc-docs/policies/');
    await user.click(screen.getByRole('button', { name: 'Add data source' }));

    // Assert
    expect(await screen.findByText('Data source lc-kb-data-source-2 added.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DATA_SOURCES_API)).toEqual([
      { type: 'S3', name: 'lc-kb-data-source-2', s3Uri: 's3://lc-docs/policies/' },
    ]);
  });

  it('should send the chunking of a data source of a vector Knowledge Base', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      knowledgeBaseRoutes({
        [`GET ${KB_DETAIL_API}`]: { body: { knowledgeBase: knowledgeBase({ type: 'VECTOR' }) } },
        [`POST ${DATA_SOURCES_API}`]: {
          status: 201,
          body: { dataSource: dataSource({ name: 'lc-kb-data-source-2', type: 'S3' }) },
        },
      }),
    );
    renderApp(`${KB_PATH}/data-sources/create`);
    await user.type(await screen.findByRole('textbox', { name: 'S3 URI' }), 's3://lc-docs/');
    await user.click(screen.getByRole('button', { name: /^Chunking strategy/ }));
    await user.click(await screen.findByRole('option', { name: /Fixed-size chunking/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Add data source' }));

    // Assert
    expect(await screen.findByText('Data source lc-kb-data-source-2 added.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DATA_SOURCES_API)).toEqual([
      {
        type: 'S3',
        name: 'lc-kb-data-source-2',
        s3Uri: 's3://lc-docs/',
        dataDeletionPolicy: 'DELETE',
        chunking: { strategy: 'FIXED_SIZE', maxTokens: 300, overlapPercentage: 20 },
      },
    ]);
  });

  it('should add a custom data source without an S3 URI', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      knowledgeBaseRoutes({
        [`GET ${KB_DETAIL_API}`]: { body: { knowledgeBase: knowledgeBase({ type: 'VECTOR' }) } },
        [`POST ${DATA_SOURCES_API}`]: {
          status: 201,
          body: { dataSource: dataSource({ name: 'lc-faq', type: 'CUSTOM', s3Uri: null }) },
        },
      }),
    );
    renderApp(`${KB_PATH}/data-sources/create`);
    await user.click(await screen.findByRole('radio', { name: 'Custom' }));
    expect(screen.queryByRole('textbox', { name: 'S3 URI' })).not.toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Add data source' }));

    // Assert
    expect(await screen.findByText('Data source lc-faq added.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DATA_SOURCES_API)).toEqual([
      { type: 'CUSTOM', name: 'lc-kb-data-source-2', dataDeletionPolicy: 'DELETE' },
    ]);
  });

  it.each(['MANAGED', 'VECTOR'])(
    'should name a bucket that does not exist at the S3 URI (%s)',
    async (type) => {
      // Arrange
      const user = userEvent.setup();
      mockApi(
        knowledgeBaseRoutes({
          [`GET ${KB_DETAIL_API}`]: { body: { knowledgeBase: knowledgeBase({ type }) } },
          [`POST ${DATA_SOURCES_API}`]: NO_BUCKET_RESPONSE,
        }),
      );
      renderApp(`${KB_PATH}/data-sources/create`);
      const field = await screen.findByRole('textbox', { name: 'S3 URI' });
      await user.type(field, 's3://lc-dosc/docs/');

      // Act
      await user.click(screen.getByRole('button', { name: 'Add data source' }));

      // Assert
      expect(await screen.findByText(NO_BUCKET_MESSAGE)).toBeInTheDocument();
      expect(field).toHaveAccessibleDescription(new RegExp(NO_BUCKET_MESSAGE));
      await user.type(field, 'new/');
      expect(screen.queryByText(NO_BUCKET_MESSAGE)).not.toBeInTheDocument();
    },
  );

  it('should refuse a source that is not an S3 URI', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(knowledgeBaseRoutes());
    renderApp(`${KB_PATH}/data-sources/create`);
    await user.type(await screen.findByRole('textbox', { name: 'S3 URI' }), 'https://example.com');

    // Act
    await user.click(screen.getByRole('button', { name: 'Add data source' }));

    // Assert
    expect(
      await screen.findByText('Enter an S3 URI such as s3://bucket/prefix/.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DATA_SOURCES_API)).toHaveLength(0);
  });
});

describe('DataSourceDetailsPage', () => {
  const DS_PATH = `${KB_PATH}/data-sources/${DS_ID}`;

  function dataSourceRoutes(jobs = [ingestionJob()], extra: Parameters<typeof mockApi>[0] = {}) {
    return knowledgeBaseRoutes({
      [`GET ${DATA_SOURCE_API}`]: {
        body: { dataSource: dataSource({ dataDeletionPolicy: 'RETAIN' }) },
      },
      [`GET ${INGESTION_JOBS_API}`]: { body: { ingestionJobs: jobs } },
      ...extra,
    });
  }

  it('should show the overview and the sync history with its statistics', async () => {
    // Arrange
    mockApi(dataSourceRoutes());

    // Act
    renderApp(DS_PATH);

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'lc-kb-data-source' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Amazon S3')).toBeInTheDocument();
    expect(screen.getByText('Retain')).toBeInTheDocument();
    const row = within((await screen.findByText(JOB_ID)).closest('tr') as HTMLElement);
    expect(row.getByText('Complete')).toBeInTheDocument();
    expect(row.getByText('3')).toBeInTheDocument();
    expect(row.getByText('2')).toBeInTheDocument();
    // The breadcrumb and the overview's Knowledge Base value
    const knowledgeBaseLinks = await screen.findAllByRole('link', { name: 'lc-kb' });
    expect(knowledgeBaseLinks.map((link) => link.getAttribute('href'))).toEqual([KB_PATH, KB_PATH]);
  });

  it('should stop a running sync and not offer a new one meanwhile', async () => {
    // Arrange
    const user = userEvent.setup();
    const stopPath = `${INGESTION_JOBS_API}/${JOB_ID}/stop`;
    const fetchMock = mockApi(
      dataSourceRoutes([ingestionJob({ status: 'IN_PROGRESS', statistics: null })], {
        [`POST ${stopPath}`]: { body: { ingestionJob: ingestionJob({ status: 'STOPPING' }) } },
      }),
    );
    renderApp(DS_PATH);
    await user.click(await screen.findByRole('radio', { name: `Select sync ${JOB_ID}` }));
    expect(screen.getByRole('button', { name: 'Sync' })).toBeDisabled();

    // Act
    await user.click(screen.getByRole('button', { name: 'Stop' }));

    // Assert
    expect(await screen.findByText(`Stopping sync ${JOB_ID}.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', stopPath)).toEqual([{}]);
  });

  it('should not offer Stop for a finished sync and start a new sync', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      dataSourceRoutes([ingestionJob()], {
        [`POST ${INGESTION_JOBS_API}`]: {
          status: 201,
          body: { ingestionJob: ingestionJob({ id: 'JOB0000002', status: 'STARTING' }) },
        },
      }),
    );
    renderApp(DS_PATH);
    await user.click(await screen.findByRole('radio', { name: `Select sync ${JOB_ID}` }));
    expect(screen.getByRole('button', { name: 'Stop' })).toBeDisabled();

    // Act
    await user.click(screen.getByRole('button', { name: 'Sync' }));

    // Assert
    expect(await screen.findByText('Sync started for lc-kb-data-source.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', INGESTION_JOBS_API)).toHaveLength(1);
  });
});
