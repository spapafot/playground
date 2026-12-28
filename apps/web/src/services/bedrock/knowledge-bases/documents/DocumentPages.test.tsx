import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  dataSource,
  DATA_SOURCE_API,
  DOCUMENTS_API,
  DS_ID,
  INGESTION_JOBS_API,
  ingestionJob,
  KB_DETAIL_API,
  KB_ID,
  knowledgeBase,
  knowledgeBaseDocument,
} from '../knowledge-bases-test-data';
import type { DataSource } from '../knowledge-bases-types';

const DATA_SOURCE_PATH = `/bedrock/knowledge-bases/${KB_ID}/data-sources/${DS_ID}`;
const DIRECT_PATH = `${DATA_SOURCE_PATH}/documents/create`;
const S3_PATH = `${DATA_SOURCE_PATH}/documents/create-from-s3`;
const DELETE_API = `${DOCUMENTS_API}/delete`;
const FILE_URI = 's3://lc-docs/docs/a.txt';
const CUSTOM: Partial<DataSource> = { type: 'CUSTOM', s3Uri: null, name: 'lc-faq' };

function mockDataSource(
  overrides: Partial<DataSource>,
  extra: Parameters<typeof mockApi>[0] = {},
): ReturnType<typeof mockApi> {
  return mockApi({
    '/api/bedrock/model-options': { body: { models: [], inferenceProfiles: [] } },
    [`GET ${KB_DETAIL_API}`]: { body: { knowledgeBase: knowledgeBase({ type: 'VECTOR' }) } },
    [`GET ${DATA_SOURCE_API}`]: { body: { dataSource: dataSource(overrides) } },
    [`GET ${INGESTION_JOBS_API}`]: { body: { ingestionJobs: [] } },
    [`GET ${DOCUMENTS_API}`]: { body: { documents: [knowledgeBaseDocument()] } },
    ...extra,
  });
}

/** The identifier field of the document with this number. */
async function identifierField(number: number): Promise<HTMLElement> {
  const fields = await screen.findAllByRole('textbox', { name: 'Document identifier' });
  const field = fields[number - 1];
  if (!field) throw new Error(`Document ${number} has no identifier field`);
  return field;
}

function fill(field: HTMLElement, value: string): void {
  fireEvent.change(field, { target: { value } });
}

async function submit(user: UserEvent): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Add' }));
}

describe('AddDocumentsPage', () => {
  it('should add an uploaded file and a text', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDataSource(CUSTOM, {
      [`POST ${DOCUMENTS_API}`]: { status: 201, body: { documents: [] } },
    });
    renderApp(DIRECT_PATH);
    fill(await identifierField(1), 'cats');
    await user.upload(
      screen.getByLabelText('Upload document'),
      new File(['Cats sleep.'], 'cats.txt', { type: 'text/plain' }),
    );
    await user.click(screen.getByRole('button', { name: 'Add document' }));
    fill(await identifierField(2), 'dogs');
    const [, inlineOfSecond] = screen.getAllByRole('radio', { name: /^Add document inline/ });
    await user.click(inlineOfSecond as HTMLElement);
    fill(screen.getByRole('textbox', { name: 'Plain text' }), 'Dogs bark.');

    const titles = screen.getAllByRole('button', { name: /^(cats|dogs)$/ });

    // Act
    await submit(user);

    // Assert
    expect(titles).toHaveLength(2);
    expect(await screen.findByText('2 documents are being added.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DOCUMENTS_API)).toEqual([
      {
        documents: [
          {
            source: 'FILE',
            id: 'cats',
            mimeType: 'text/plain',
            contentBase64: btoa('Cats sleep.'),
          },
          { source: 'TEXT', id: 'dogs', text: 'Dogs bark.' },
        ],
      },
    ]);
    expect(await screen.findByRole('heading', { name: 'Data source: lc-faq' })).toBeInTheDocument();
  });

  it('should say that a document with a known identifier is replaced', async () => {
    // Arrange
    mockDataSource(CUSTOM);
    renderApp(DIRECT_PATH);
    const field = await screen.findByRole('textbox', { name: 'Document identifier' });

    // Act
    fill(field, 'faq');

    // Assert
    expect(await screen.findByText(/It will be replaced/)).toBeInTheDocument();
    fill(field, 'faq-2');
    expect(screen.queryByText(/It will be replaced/)).not.toBeInTheDocument();
  });

  it('should show errors only after the first try and send nothing', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDataSource(CUSTOM);
    renderApp(DIRECT_PATH);
    await identifierField(1);
    expect(screen.queryByText('Choose a file.')).not.toBeInTheDocument();

    // Act
    await submit(user);

    // Assert
    expect(await screen.findByText('Enter a document identifier.')).toBeInTheDocument();
    expect(screen.getByText('Choose a file.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DOCUMENTS_API)).toHaveLength(0);
  });

  it('should send nothing while the documents are too large for one request', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDataSource(CUSTOM, {
      [`POST ${DOCUMENTS_API}`]: { status: 201, body: { documents: [] } },
    });
    renderApp(DIRECT_PATH);
    for (const number of [1, 2, 3]) {
      if (number > 1) {
        await user.click(screen.getByRole('button', { name: 'Add document' }));
      }
      fill(await identifierField(number), `document-${number}`);
      const file = new File(['Cats sleep.'], 'cats.txt', { type: 'text/plain' });
      Object.defineProperty(file, 'size', { value: 4 * 1024 * 1024 });
      await user.upload(
        screen.getAllByLabelText('Upload document')[number - 1] as HTMLElement,
        file,
      );
    }

    // Act
    await submit(user);

    // Assert
    // The form repeats its error for screen readers
    const [message] = await screen.findAllByText(/The documents have more than 11 MB in sum/);
    expect(message).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', DOCUMENTS_API)).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Remove document 3' }));
    expect(screen.queryByText(/The documents have more than 11 MB/)).not.toBeInTheDocument();
    await submit(user);
    expect(await screen.findByText('2 documents are being added.')).toBeInTheDocument();
  });

  it('should keep the other documents when one is removed', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDataSource(CUSTOM);
    renderApp(DIRECT_PATH);
    fill(await identifierField(1), 'cats');
    await user.click(screen.getByRole('button', { name: 'Add document' }));
    fill(await identifierField(2), 'dogs');

    // Act
    await user.click(screen.getByRole('button', { name: 'Remove document 1' }));

    // Assert
    expect(screen.getByRole('textbox', { name: 'Document identifier' })).toHaveValue('dogs');
    expect(screen.queryByRole('button', { name: /^Remove document/ })).not.toBeInTheDocument();
  });

  it('should show a file that does not exist at its field until the URI changes', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = `There is no file at "${FILE_URI}".`;
    mockDataSource(CUSTOM, {
      [`POST ${DOCUMENTS_API}`]: { status: 400, body: errorBody('NoSuchDocumentFile', message) },
    });
    renderApp(S3_PATH);
    fill(await screen.findByRole('textbox', { name: 'Document identifier' }), 'cats');
    const field = screen.getByRole('textbox', { name: 'S3 URI' });
    fill(field, FILE_URI);

    // Act
    await submit(user);

    // Assert
    expect(await screen.findByText('There is no file at this S3 URI.')).toBeInTheDocument();
    expect(screen.queryByText(message)).not.toBeInTheDocument();
    fill(field, 's3://lc-docs/docs/b.txt');
    expect(screen.queryByText('There is no file at this S3 URI.')).not.toBeInTheDocument();
  });

  it('should show another refusal above the buttons', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDataSource(CUSTOM, {
      [`POST ${DOCUMENTS_API}`]: { status: 400, body: errorBody('Refused', 'Too many documents.') },
    });
    renderApp(S3_PATH);
    fill(await screen.findByRole('textbox', { name: 'Document identifier' }), 'cats');
    fill(screen.getByRole('textbox', { name: 'S3 URI' }), FILE_URI);

    // Act
    await submit(user);

    // Assert
    expect(await screen.findByText('Too many documents.')).toBeInTheDocument();
  });

  it('should ask an Amazon S3 data source only for the URI', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDataSource(
      { type: 'S3' },
      { [`POST ${DOCUMENTS_API}`]: { status: 201, body: { documents: [] } } },
    );
    renderApp(S3_PATH);
    fill(await screen.findByRole('textbox', { name: 'S3 URI' }), FILE_URI);
    expect(screen.queryByRole('textbox', { name: 'Document identifier' })).not.toBeInTheDocument();

    // Act
    await submit(user);

    // Assert
    expect(await screen.findByText('1 document is being added.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DOCUMENTS_API)).toEqual([
      { documents: [{ source: 'S3', s3Uri: FILE_URI }] },
    ]);
  });

  it('should not offer the direct form to an Amazon S3 data source', async () => {
    // Arrange
    mockDataSource({ type: 'S3' });

    // Act
    renderApp(DIRECT_PATH);

    // Assert
    expect(await screen.findByText("You can't add these documents")).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add' })).not.toBeInTheDocument();
  });
});

describe('DocumentsTable', () => {
  it('should show the documents of a custom data source instead of a sync', async () => {
    // Arrange
    mockDataSource(CUSTOM, {
      [`GET ${DOCUMENTS_API}`]: {
        body: {
          documents: [
            knowledgeBaseDocument(),
            knowledgeBaseDocument({ id: 'old', status: 'IGNORED', statusReason: 'It is empty.' }),
          ],
        },
      },
    });

    // Act
    renderApp(DATA_SOURCE_PATH);

    // Assert
    const table = await screen.findByRole('table', { name: 'Documents' });
    expect(await within(table).findByText('faq')).toBeInTheDocument();
    expect(within(table).getByText('INDEXED')).toBeInTheDocument();
    expect(within(table).getAllByText('Custom')).toHaveLength(2);
    expect(within(table).getByText('It is empty.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sync' })).not.toBeInTheDocument();
    expect(screen.queryByText('Sync history')).not.toBeInTheDocument();
    expect(screen.getByText('Default')).toBeInTheDocument();
  });

  it('should open the form for the documents of the menu', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDataSource(CUSTOM);
    renderApp(DATA_SOURCE_PATH);
    await user.click(await screen.findByRole('button', { name: 'Add documents' }));

    // Act
    await user.click(await screen.findByRole('menuitem', { name: 'Add S3 documents' }));

    // Assert
    expect(await screen.findByRole('heading', { name: 'Add S3 documents' })).toBeInTheDocument();
  });

  it('should delete the selected documents by their identifiers', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDataSource(CUSTOM, {
      [`GET ${DOCUMENTS_API}`]: {
        body: { documents: [knowledgeBaseDocument(), knowledgeBaseDocument({ id: 'old' })] },
      },
      [`POST ${DELETE_API}`]: { status: 204 },
    });
    renderApp(DATA_SOURCE_PATH);
    await user.click(await screen.findByRole('checkbox', { name: 'Select faq' }));
    await user.click(screen.getByRole('checkbox', { name: 'Select old' }));
    await user.click(screen.getByRole('button', { name: 'Delete document' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete documents' });
    expect(within(dialog).getByText(/You can't undo this action/)).toBeInTheDocument();

    // Act
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Deleting 2 documents.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DELETE_API)).toEqual([
      { dataSourceType: 'CUSTOM', ids: ['faq', 'old'] },
    ]);
  });

  it('should say that the files of an Amazon S3 data source stay in the bucket', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDataSource(
      { type: 'S3' },
      {
        [`GET ${DOCUMENTS_API}`]: {
          body: { documents: [knowledgeBaseDocument({ id: FILE_URI })] },
        },
      },
    );
    renderApp(DATA_SOURCE_PATH);
    await user.click(await screen.findByRole('checkbox', { name: `Select ${FILE_URI}` }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete document' }));

    // Assert
    expect(screen.getByRole('link', { name: FILE_URI })).toBeInTheDocument();
    const dialog = await screen.findByRole('dialog', { name: 'Delete document' });
    // Single files can come from another place, which the sync does not read
    expect(
      within(dialog).getByText(
        /The next sync adds those at the S3 URI of the data source again\.$/,
      ),
    ).toBeInTheDocument();
  });

  it('should read the documents again when a sync ends', async () => {
    // Arrange
    const jobs = [ingestionJob({ status: 'IN_PROGRESS' })];
    let documents = [knowledgeBaseDocument({ id: 's3://lc-docs/old.txt' })];
    mockDataSource(
      { type: 'S3' },
      {
        [`GET ${INGESTION_JOBS_API}`]: () => ({ body: { ingestionJobs: [...jobs] } }),
        [`GET ${DOCUMENTS_API}`]: () => ({ body: { documents } }),
      },
    );
    renderApp(DATA_SOURCE_PATH);
    await screen.findByText('s3://lc-docs/old.txt');

    // Act
    documents = [knowledgeBaseDocument({ id: 's3://lc-docs/new.txt' })];
    jobs[0] = ingestionJob({ status: 'COMPLETE' });

    // Assert
    await waitFor(() => expect(screen.getByText('s3://lc-docs/new.txt')).toBeInTheDocument(), {
      timeout: 4000,
    });
  });

  it('should leave the documents out for a managed Knowledge Base', async () => {
    // Arrange
    const fetchMock = mockDataSource({});

    // Act
    renderApp(DATA_SOURCE_PATH);

    // Assert
    expect(await screen.findByText('Sync history')).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Documents' })).not.toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'GET', DOCUMENTS_API)).toHaveLength(0);
  });
});
