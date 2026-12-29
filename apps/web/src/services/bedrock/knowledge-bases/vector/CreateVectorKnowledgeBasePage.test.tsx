import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  mockApi,
  type MockApiResponse,
  renderApp,
} from '../../../../test/test-utils';
import {
  countNewRoles,
  nameNewRole,
  NEW_ROLE_ARN,
  NEW_ROLE_ROUTES,
} from '../../components/bedrock-component-test-utils';
import {
  COLLECTION_ARN,
  dataSource,
  DATA_SOURCES_API,
  dataSourceWithSync,
  KB_API,
  KB_DETAIL_API,
  knowledgeBase,
  NO_BUCKET_MESSAGE,
  NO_BUCKET_RESPONSE,
  ROLE_ARN,
} from '../knowledge-bases-test-data';
import { MODEL_OPTIONS, TITAN_V1, TITAN_V2 } from './vector-test-data';

const CREATE_PATH = '/bedrock/knowledge-bases/create-knowledge-base-vector-store';
const ROLES_API = '/api/bedrock/service-roles';
const BUCKET_ARN = 'arn:aws:s3vectors:us-east-1:000000000000:bucket/lc-vectors';
const INDEX_ARN = `${BUCKET_ARN}/index/lc-index`;
const REFUSAL = 'KnowledgeBase with name hr-docs already exists.';

function routes(extra: Record<string, MockApiResponse> = {}): Record<string, MockApiResponse> {
  const role = { name: 'role', arn: ROLE_ARN, servicePrincipals: [], createdAt: null };
  const created = knowledgeBase({ name: 'hr-docs', type: 'VECTOR' });
  return {
    '/api/bedrock/model-options': { body: MODEL_OPTIONS },
    [`POST ${ROLES_API}`]: { status: 201, body: { role } },
    [`GET ${ROLES_API}`]: { body: { roles: [role] } },
    '/api/s3/vector-buckets': { body: { buckets: [{ name: 'lc-vectors', arn: BUCKET_ARN }] } },
    '/api/s3/vector-buckets/lc-vectors/indexes': {
      body: { indexes: [{ name: 'lc-index', arn: INDEX_ARN }] },
    },
    '/api/s3/vector-buckets/lc-vectors/indexes/lc-index': { body: { index: { dimension: 1536 } } },
    [`POST ${KB_API}`]: { status: 201, body: { knowledgeBase: created } },
    [`GET ${KB_DETAIL_API}`]: { body: { knowledgeBase: created } },
    [`POST ${DATA_SOURCES_API}`]: { status: 201, body: { dataSource: dataSource() } },
    [`GET ${DATA_SOURCES_API}`]: { body: { dataSources: [dataSourceWithSync()] } },
    [`${KB_DETAIL_API}/tags`]: { body: { tags: {} } },
    ...extra,
  };
}

function fill(name: string, value: string): void {
  fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } });
}

async function next(user: UserEvent): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Next' }));
}

async function openStorageStep(
  user: UserEvent,
  fillRole?: (user: UserEvent) => Promise<void>,
): Promise<void> {
  renderApp(CREATE_PATH);
  await screen.findByRole('textbox', { name: 'KB name' });
  fill('KB name', 'hr-docs');
  await fillRole?.(user);
  await next(user);
  await screen.findByRole('textbox', { name: 'S3 URI' });
  fill('S3 URI', 's3://lc-docs/');
  await next(user);
  await screen.findByRole('button', { name: 'Select model' });
}

async function selectEmbeddingModel(user: UserEvent, name: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Select model' }));
  const dialog = await screen.findByRole('dialog', { name: 'Select model' });
  await user.click(await within(dialog).findByRole('option', { name: new RegExp(name) }));
  await user.click(within(dialog).getByRole('button', { name: 'Apply' }));
}

async function selectExistingIndex(user: UserEvent): Promise<void> {
  await user.click(screen.getByRole('radio', { name: /Use an existing vector store/ }));
  await user.click(screen.getByRole('button', { name: /^S3 vector bucket/ }));
  await user.click(await screen.findByRole('option', { name: /lc-vectors/ }));
  await user.click(screen.getByRole('button', { name: /^S3 vector index/ }));
  await user.click(await screen.findByRole('option', { name: /lc-index/ }));
  await screen.findByText('Dimension of the index: 1536');
}

async function chooseOpenSearch(user: UserEvent): Promise<void> {
  await user.click(screen.getByRole('radio', { name: /Use an existing vector store/ }));
  await user.click(screen.getByRole('button', { name: /^Vector store type.*Amazon S3 Vectors/ }));
  await user.click(await screen.findByRole('option', { name: /Amazon OpenSearch Serverless/ }));
  await screen.findByRole('textbox', { name: 'Collection ARN' });
}

function fillOpenSearchStore(): void {
  // Pasted with spaces, which the form leaves out
  fill('Collection ARN', ` ${COLLECTION_ARN} `);
  fill('Vector index name', 'lc-index');
  fill('Vector field name', 'embeddings');
  fill('Text field name', 'text');
  fill('Bedrock-managed metadata field name', 'bedrock-metadata');
}

describe('CreateVectorKnowledgeBasePage', () => {
  it('should create the role, the Knowledge Base with a new store and its data source', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(routes());
    await openStorageStep(user);
    await selectEmbeddingModel(user, TITAN_V2.modelName);
    await next(user);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create Knowledge Base' }));

    // Assert
    expect(await screen.findByText('Knowledge Base hr-docs created.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', KB_API)).toEqual([
      {
        type: 'VECTOR',
        name: 'hr-docs',
        roleArn: ROLE_ARN,
        embeddingModelArn: TITAN_V2.modelArn,
        embeddingDimensions: 1024,
        vectorStore: { method: 'QUICK_CREATE', dimension: 1024 },
        dataSourceS3Uri: 's3://lc-docs/',
      },
    ]);
    expect(getRequestBodies(fetchMock, 'POST', DATA_SOURCES_API)).toEqual([
      {
        type: 'S3',
        name: 'hr-docs-data-source',
        s3Uri: 's3://lc-docs/',
        dataDeletionPolicy: 'DELETE',
      },
    ]);
  });

  it('should create a custom data source without an S3 URI', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(routes());
    renderApp(CREATE_PATH);
    await screen.findByRole('textbox', { name: 'KB name' });
    fill('KB name', 'hr-docs');
    await user.click(screen.getByRole('radio', { name: 'Custom' }));
    await next(user);
    await screen.findByRole('heading', { name: 'Data source: hr-docs-data-source' });
    expect(screen.queryByRole('textbox', { name: 'S3 URI' })).not.toBeInTheDocument();
    await next(user);
    await screen.findByRole('button', { name: 'Select model' });
    await selectEmbeddingModel(user, TITAN_V2.modelName);
    await next(user);
    expect(await screen.findByText('Custom')).toBeInTheDocument();
    expect(screen.queryByText('S3 URI')).not.toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Create Knowledge Base' }));

    // Assert
    expect(await screen.findByText('Knowledge Base hr-docs created.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DATA_SOURCES_API)).toEqual([
      { type: 'CUSTOM', name: 'hr-docs-data-source', dataDeletionPolicy: 'DELETE' },
    ]);
  });

  it('should use an existing vector index', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(routes());
    await openStorageStep(user);
    await selectEmbeddingModel(user, TITAN_V1.modelName);
    await selectExistingIndex(user);
    await next(user);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create Knowledge Base' }));

    // Assert
    await screen.findByText('Knowledge Base hr-docs created.');
    // Titan V1 has one size of vectors, so the request names none
    expect(getRequestBodies(fetchMock, 'POST', KB_API)).toEqual([
      {
        type: 'VECTOR',
        name: 'hr-docs',
        roleArn: ROLE_ARN,
        embeddingModelArn: TITAN_V1.modelArn,
        vectorStore: { method: 'EXISTING', indexArn: INDEX_ARN },
        dataSourceS3Uri: 's3://lc-docs/',
      },
    ]);
  });

  it('should use the index of a collection and let the new role reach it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(routes(NEW_ROLE_ROUTES));
    await openStorageStep(user, nameNewRole);
    await selectEmbeddingModel(user, TITAN_V2.modelName);
    await chooseOpenSearch(user);
    expect(screen.getByText(new RegExp(`lets the service role ${NEW_ROLE_ARN}`))).toBeVisible();
    // The form gives a new role this permission itself
    expect(screen.queryByText(/The permission aoss:APIAccessAll/)).not.toBeInTheDocument();
    fillOpenSearchStore();
    await next(user);
    expect(await screen.findByText(COLLECTION_ARN)).toBeInTheDocument();
    expect(screen.getByText('Amazon OpenSearch Serverless')).toBeInTheDocument();

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create Knowledge Base' }));

    // Assert
    await screen.findByText('Knowledge Base hr-docs created.');
    expect(getRequestBodies(fetchMock, 'POST', ROLES_API)).toEqual([
      { roleName: 'lc-new-role', collectionArn: COLLECTION_ARN },
    ]);
    expect(getRequestBodies(fetchMock, 'POST', KB_API)).toMatchObject([
      {
        roleArn: NEW_ROLE_ARN,
        embeddingDimensions: 1024,
        vectorStore: {
          method: 'OPENSEARCH_SERVERLESS',
          collectionArn: COLLECTION_ARN,
          indexName: 'lc-index',
          vectorField: 'embeddings',
          textField: 'text',
          metadataField: 'bedrock-metadata',
        },
      },
    ]);
  });

  it('should say what to check when Bedrock may not use the collection', async () => {
    // Arrange
    const user = userEvent.setup();
    const refusal = 'The storage configuration is invalid... error message: Bad Authorization';
    mockApi(
      routes({
        [`POST ${KB_API}`]: { status: 400, body: errorBody('ValidationException', refusal) },
        ...NEW_ROLE_ROUTES,
      }),
    );
    await openStorageStep(user, nameNewRole);
    await selectEmbeddingModel(user, TITAN_V2.modelName);
    await chooseOpenSearch(user);
    fillOpenSearchStore();
    await next(user);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create Knowledge Base' }));

    // Assert
    const messages = await screen.findAllByText(
      `${refusal} - Check that the collection is active and that its data access policy names the service role.`,
    );
    expect(messages[0]).toBeInTheDocument();
  });

  it('should name the permission that an existing role needs on the collection', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(routes());
    await openStorageStep(user, async () => {
      await user.click(screen.getByRole('radio', { name: 'Use an existing service role' }));
      await user.click(screen.getByRole('button', { name: /Choose a service role/ }));
      await user.click(await screen.findByRole('option', { name: /role/ }));
    });

    // Act
    await chooseOpenSearch(user);

    // Assert
    expect(screen.getByText(/The permission aoss:APIAccessAll on the collection/)).toBeVisible();
    expect(screen.getByText(/other field names or dimensions works here/)).toBeVisible();
  });

  it('should refuse the ARN of a collection with its name instead of its ID', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(routes());
    await openStorageStep(user);
    await selectEmbeddingModel(user, TITAN_V2.modelName);
    await chooseOpenSearch(user);
    fillOpenSearchStore();
    fill('Collection ARN', COLLECTION_ARN.replace(/[^/]+$/, 'my-collection'));

    // Act
    await next(user);

    // Assert
    const field = await screen.findByRole('textbox', { name: 'Collection ARN' });
    expect(field).toHaveAccessibleDescription(/not with its name/);
    fill('Collection ARN', COLLECTION_ARN);
    await next(user);
    expect(await screen.findByRole('button', { name: 'Create Knowledge Base' })).toBeVisible();
  });

  it('should ask for the ARN of the collection and every name of its index', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(routes());
    await openStorageStep(user);
    await selectEmbeddingModel(user, TITAN_V2.modelName);
    await chooseOpenSearch(user);
    fill('Collection ARN', 'my-collection');

    // Act
    await next(user);

    // Assert
    expect(
      (await screen.findAllByText(/It ends with the ID of the collection/)).length,
    ).toBeGreaterThan(0);
    expect(screen.getByRole('textbox', { name: 'Vector index name' })).toBeInvalid();
    expect(
      screen.getByRole('textbox', { name: 'Bedrock-managed metadata field name' }),
    ).toBeInvalid();
    expect(screen.queryByRole('button', { name: 'Create Knowledge Base' })).not.toBeInTheDocument();
  });

  it('should make a new store on S3 Vectors after OpenSearch Serverless was chosen', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(routes());
    await openStorageStep(user);
    await selectEmbeddingModel(user, TITAN_V2.modelName);
    await chooseOpenSearch(user);
    await user.click(screen.getByRole('radio', { name: /Quick create a new vector store/ }));
    expect(screen.queryByRole('textbox', { name: 'Collection ARN' })).not.toBeInTheDocument();
    await next(user);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create Knowledge Base' }));

    // Assert
    await screen.findByText('Knowledge Base hr-docs created.');
    expect(getRequestBodies(fetchMock, 'POST', KB_API)).toMatchObject([
      { vectorStore: { method: 'QUICK_CREATE', dimension: 1024 } },
    ]);
    expect(getRequestBodies(fetchMock, 'POST', ROLES_API)).not.toMatchObject([
      { collectionArn: expect.anything() as unknown },
    ]);
  });

  it('should refuse an index with another dimension than the vectors of the model', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(routes());
    await openStorageStep(user);
    await selectEmbeddingModel(user, TITAN_V2.modelName);
    await selectExistingIndex(user);

    // Act
    await next(user);

    // Assert
    const messages = await screen.findAllByText(
      /The index has 1536 dimensions, but the embeddings model writes vectors with 1024/,
    );
    expect(messages[0]).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Create Knowledge Base' })).not.toBeInTheDocument();
  });

  it('should offer only models that turn text into vectors of a known size', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(routes());
    await openStorageStep(user);

    // Act
    await user.click(screen.getByRole('button', { name: 'Select model' }));

    // Assert
    const dialog = await screen.findByRole('dialog', { name: 'Select model' });
    await within(dialog).findByRole('option', { name: new RegExp(TITAN_V2.modelName) });
    expect(within(dialog).queryByRole('option', { name: /Multimodal/ })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('option', { name: /Nova Lite/ })).not.toBeInTheDocument();
  });

  it('should stay on a step until its fields are filled in', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(routes());
    renderApp(CREATE_PATH);
    await screen.findByRole('textbox', { name: 'KB name' });
    await next(user);
    await screen.findByRole('textbox', { name: 'S3 URI' });

    // Act
    await next(user);

    // Assert
    const messages = await screen.findAllByText('Enter the S3 URI of your source files.');
    expect(messages.length).toBeGreaterThan(0);
    expect(screen.getByRole('textbox', { name: 'S3 URI' })).toBeInvalid();
    expect(screen.queryByRole('button', { name: 'Select model' })).not.toBeInTheDocument();
  });

  it('should go back to the S3 URI when its bucket does not exist', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(routes({ [`POST ${KB_API}`]: NO_BUCKET_RESPONSE }));
    await openStorageStep(user);
    await selectEmbeddingModel(user, TITAN_V2.modelName);
    await next(user);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create Knowledge Base' }));

    // Assert
    const field = await screen.findByRole('textbox', { name: 'S3 URI' });
    expect(field).toHaveAccessibleDescription(new RegExp(NO_BUCKET_MESSAGE));
    expect(getRequestBodies(fetchMock, 'POST', DATA_SOURCES_API)).toEqual([]);
    fill('S3 URI', 's3://lc-other/');
    expect(field).toBeValid();
    await next(user);
    await screen.findByRole('radio', { name: /Quick create a new vector store/ });
    await next(user);
    // The refusal of the old location is gone from the last step too
    expect(await screen.findByText('s3://lc-other/')).toBeInTheDocument();
    expect(screen.queryByText(NO_BUCKET_MESSAGE)).not.toBeInTheDocument();
  });

  it('should show a refused save on the last step and delete the new role again', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      routes({
        [`POST ${KB_API}`]: { status: 409, body: errorBody('ConflictException', REFUSAL) },
        ...NEW_ROLE_ROUTES,
      }),
    );
    await openStorageStep(user, nameNewRole);
    await selectEmbeddingModel(user, TITAN_V2.modelName);
    await next(user);
    await user.click(await screen.findByRole('button', { name: 'Create Knowledge Base' }));
    expect((await screen.findAllByText(REFUSAL)).length).toBeGreaterThan(0);

    // Act
    await user.click(screen.getByRole('button', { name: 'Create Knowledge Base' }));

    // Assert
    await waitFor(() => expect(getRequestBodies(fetchMock, 'POST', KB_API)).toHaveLength(2));
    await waitFor(() => expect(countNewRoles(fetchMock)).toEqual({ made: 2, deleted: 2 }));
    expect(getRequestBodies(fetchMock, 'POST', DATA_SOURCES_API)).toHaveLength(0);
  });

  it('should open the Knowledge Base and name the failure when the data source is refused', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      routes({
        [`POST ${DATA_SOURCES_API}`]: {
          status: 400,
          body: errorBody('ValidationException', 'The bucket does not exist.'),
        },
      }),
    );
    await openStorageStep(user);
    await selectEmbeddingModel(user, TITAN_V2.modelName);
    await next(user);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create Knowledge Base' }));

    // Assert
    expect(await screen.findByText('Failed to create the data source')).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { level: 2, name: /^Knowledge Base \(KB\) overview/ }),
    ).toBeInTheDocument();
  });
});
