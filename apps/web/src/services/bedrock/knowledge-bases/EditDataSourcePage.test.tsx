import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  DATA_SOURCE_API,
  DATA_SOURCES_API,
  dataSource,
  dataSourceWithSync,
  DOCUMENTS_API,
  DS_ID,
  INGESTION_JOBS_API,
  KB_DETAIL_API,
  KB_ID,
  knowledgeBase,
  NO_BUCKET_MESSAGE,
  NO_BUCKET_RESPONSE,
} from './knowledge-bases-test-data';
import type { DataSource } from './knowledge-bases-types';
import { MODEL_OPTIONS, NOVA_LITE } from './vector/vector-test-data';

const KB_PATH = `/bedrock/knowledge-bases/${KB_ID}`;
const EDIT_PATH = `${KB_PATH}/data-sources/${DS_ID}/edit`;
const OTHER_MODEL_ARN = 'arn:aws:bedrock:us-east-1::foundation-model/amazon.nova-pro-v1:0';
const PARSING = {
  strategy: 'BEDROCK_FOUNDATION_MODEL' as const,
  modelArn: NOVA_LITE.modelArn,
  prompt: 'Read the tables.',
};

function s3DataSource(overrides: Partial<DataSource> = {}): DataSource {
  return dataSource({ type: 'S3', description: 'HR documents', parsing: PARSING, ...overrides });
}

function openForm(
  stored: DataSource,
  routes: Parameters<typeof mockApi>[0] = {},
): ReturnType<typeof mockApi> {
  const fetchMock = mockApi({
    '/api/bedrock/model-options': { body: MODEL_OPTIONS },
    [`GET ${KB_DETAIL_API}`]: { body: { knowledgeBase: knowledgeBase({ type: 'VECTOR' }) } },
    [`GET ${DATA_SOURCES_API}`]: { body: { dataSources: [dataSourceWithSync()] } },
    [`GET ${DATA_SOURCE_API}`]: { body: { dataSource: stored } },
    [`GET ${INGESTION_JOBS_API}`]: { body: { ingestionJobs: [] } },
    [`GET ${DOCUMENTS_API}`]: { body: { documents: [] } },
    [`PATCH ${DATA_SOURCE_API}`]: { body: { dataSource: { ...stored, status: 'UPDATING' } } },
    ...routes,
  });
  renderApp(EDIT_PATH);
  return fetchMock;
}

async function retype(name: string | RegExp, text: string): Promise<void> {
  fireEvent.change(await screen.findByRole('textbox', { name }), { target: { value: text } });
}

describe('EditDataSourcePage', () => {
  it('should send only the new name and go back to the data source', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = openForm(s3DataSource());
    await retype('Data source name', 'hr-docs');

    // Act
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    // Assert
    expect(await screen.findByText('Data source lc-kb-data-source updated.')).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { name: 'Name and description' }),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', DATA_SOURCE_API)).toEqual([{ name: 'hr-docs' }]);
  });

  it('should send nothing when nothing changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = openForm(s3DataSource());

    // Act
    await user.click(await screen.findByRole('button', { name: 'Submit' }));

    // Assert
    expect(
      await screen.findByRole('heading', { name: 'Name and description' }),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', DATA_SOURCE_API)).toEqual([]);
  });

  it('should ask for a sync after the location changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = openForm(s3DataSource({ bucketOwnerAccountId: '111111111111' }));
    expect(
      await screen.findByText(/names account 111111111111 as the owner of the bucket/),
    ).toBeInTheDocument();
    await retype('S3 URI', 's3://lc-docs/policies/');

    // Act
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    // Assert
    expect(
      await screen.findByText(
        'Data source lc-kb-data-source updated. Sync it to apply the change to its documents.',
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', DATA_SOURCE_API)).toEqual([
      { s3Uri: 's3://lc-docs/policies/', loaded: { s3Uri: 's3://lc-docs/docs/' } },
    ]);
  });

  it('should keep the instructions and name the new model when the parser changed elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const changed = { ...PARSING, modelArn: OTHER_MODEL_ARN };
    const fetchMock = openForm(
      s3DataSource(),
      changedElsewhere({
        read: `GET ${DATA_SOURCE_API}`,
        save: `PATCH ${DATA_SOURCE_API}`,
        before: { dataSource: s3DataSource() },
        after: { dataSource: s3DataSource({ name: 'renamed', parsing: changed }) },
        saved: { body: { dataSource: s3DataSource({ name: 'renamed' }) } },
      }),
    );
    await retype(/^Instructions for the parser/, 'Read the pictures.');

    // Act
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    // Assert
    expect(
      await screen.findByText('The data source changed since you opened this page'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(`Foundation model for parsing: ${OTHER_MODEL_ARN}`),
    ).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Data source name' })).toHaveValue('renamed');
    expect(screen.getByRole('textbox', { name: /^Instructions for the parser/ })).toHaveValue(
      'Read the pictures.',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    // Assert
    expect(await screen.findByText(/^Data source renamed updated\./)).toBeInTheDocument();
    const wanted = { ...PARSING, prompt: 'Read the pictures.' };
    expect(getRequestBodies(fetchMock, 'PATCH', DATA_SOURCE_API)).toEqual([
      { parsing: wanted, loaded: { parsing: PARSING } },
      { parsing: wanted, loaded: { parsing: changed } },
    ]);
  });

  it('should show a parser that the form does not offer and keep it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = openForm(s3DataSource({ parsing: { strategy: 'SMART_PARSING' } }));
    expect(await screen.findByRole('radio', { name: /^Smart parsing/ })).toBeChecked();
    await retype(/^Data source description/, '');

    // Act
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    // Assert
    expect(await screen.findByText('Data source lc-kb-data-source updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', DATA_SOURCE_API)).toEqual([{ description: '' }]);
  });

  it('should ask for the model of a new foundation model parser', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = openForm(s3DataSource({ parsing: null }));
    await user.click(await screen.findByRole('radio', { name: /^Foundation models as a parser/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    // Assert
    expect(await screen.findByText('Select a model for parsing.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', DATA_SOURCE_API)).toEqual([]);
  });

  it('should show the chunking without a way to change it', async () => {
    // Act
    openForm(
      s3DataSource({
        chunking: { strategy: 'FIXED_SIZE', maxTokens: 300, overlapPercentage: 20 },
      }),
    );

    // Assert
    expect(
      await screen.findByText('Fixed-size chunking (300 tokens, 20% overlap)'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Chunking strategy/ })).not.toBeInTheDocument();
  });

  it('should offer no parser, key or policy for a managed Knowledge Base', async () => {
    // Act
    openForm(dataSource());

    // Assert
    expect(await screen.findByRole('textbox', { name: 'S3 URI' })).toHaveValue(
      's3://lc-docs/docs/',
    );
    expect(screen.queryByText('Parsing strategy')).not.toBeInTheDocument();
    expect(screen.queryByText('Data deletion policy')).not.toBeInTheDocument();
  });

  it('should show why a save was refused and keep the text', async () => {
    // Arrange
    const user = userEvent.setup();
    openForm(s3DataSource(), {
      [`PATCH ${DATA_SOURCE_API}`]: {
        status: 400,
        body: errorBody('ValidationException', 'The key is not valid.'),
      },
    });
    await retype('Data source name', 'hr-docs');

    // Act
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    // Assert
    expect((await screen.findAllByText('The key is not valid.'))[0]).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Data source name' })).toHaveValue('hr-docs');
  });

  it('should name a bucket that does not exist at the S3 URI until it changes', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = openForm(s3DataSource(), {
      [`PATCH ${DATA_SOURCE_API}`]: NO_BUCKET_RESPONSE,
    });
    await retype('S3 URI', 's3://lc-dosc/docs/');

    // Act
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    // Assert
    expect(await screen.findByText(NO_BUCKET_MESSAGE)).toBeInTheDocument();
    const field = screen.getByRole('textbox', { name: 'S3 URI' });
    expect(field).toBeInvalid();
    expect(field).toHaveAccessibleDescription(new RegExp(NO_BUCKET_MESSAGE));
    // Only at the field, not above the buttons too
    expect(screen.queryByText('Failed to save the data source')).not.toBeInTheDocument();
    await retype('S3 URI', 's3://lc-docs/new/');
    expect(screen.queryByText(NO_BUCKET_MESSAGE)).not.toBeInTheDocument();
    expect(field).toBeValid();
    // The refused save is tried again: the bucket can exist by now
    await retype('S3 URI', 's3://lc-dosc/docs/');
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PATCH', DATA_SOURCE_API)).toHaveLength(2),
    );
  });

  it('should say so when the data source was deleted meanwhile', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const missing = { status: 404, body: errorBody('ResourceNotFoundException', 'Not found.') };
    openForm(s3DataSource(), {
      [`GET ${DATA_SOURCE_API}`]: () =>
        isDeleted ? missing : { body: { dataSource: s3DataSource() } },
      [`PATCH ${DATA_SOURCE_API}`]: () => {
        isDeleted = true;
        return missing;
      },
    });
    await retype('Data source name', 'hr-docs');

    // Act
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    // Assert
    expect(await screen.findByText('Data source not found')).toBeInTheDocument();
  });

  it('should open from the table of the Knowledge Base', async () => {
    // Arrange
    const user = userEvent.setup();
    openForm(s3DataSource(), { [`GET ${KB_DETAIL_API}/tags`]: { body: { tags: {} } } });
    await screen.findByRole('textbox', { name: 'Data source name' });
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumbs' });
    await user.click(await within(crumbs).findByRole('link', { name: 'lc-kb' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Select lc-kb-data-source' }));
    const table = screen.getByRole('table', { name: 'Data source' });

    // Act
    expect(table).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'More data source actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Edit data source' }),
    ).toBeInTheDocument();
  });
});
