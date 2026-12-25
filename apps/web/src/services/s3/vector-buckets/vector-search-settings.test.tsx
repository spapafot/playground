import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { VectorIndexDetail } from './vector-buckets-types';
import { BUCKET, BUCKET_PATH, INDEX, INDEX_PAGE, INDEX_PATH } from './vector-test-fixtures';

const TEXT_INDEX: VectorIndexDetail = {
  ...INDEX,
  textSearchFields: [
    { metadataKey: 'plot', language: 'en', status: 'ACTIVE' },
    { metadataKey: 'title', language: null, status: 'BUILDING' },
  ],
};

describe('Vector bucket server access logging', () => {
  it('should show the default index mode and turn logging on', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [BUCKET_PATH]: { body: { bucket: BUCKET } },
      '/api/s3/buckets': { body: { buckets: [{ name: 'logs', creationDate: null }] } },
      [`PUT ${BUCKET_PATH}/logging`]: { status: 204 },
    });
    renderApp('/s3/vector-buckets/media?tab=properties');

    expect(await screen.findByText('Enhanced')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Edit server access logging' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('radio', { name: 'Enable' }));
    await user.click(within(dialog).getByRole('button', { name: /Destination bucket/ }));
    await user.click(await within(dialog).findByRole('option', { name: 'logs' }));
    await user.type(within(dialog).getByRole('textbox'), 'vectors/');
    await user.click(within(dialog).getByRole('radio', { name: 'Log file delivery time' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(getRequestBodies(fetchMock, 'PUT', `${BUCKET_PATH}/logging`)).toEqual([
        {
          logging: {
            targetBucket: 'logs',
            targetPrefix: 'vectors/',
            partitionDateSource: 'DeliveryTime',
          },
          loaded: null,
        },
      ]);
    });
  });

  it('should ask for a destination bucket before logging is turned on', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ [BUCKET_PATH]: { body: { bucket: BUCKET } } });
    renderApp('/s3/vector-buckets/media?tab=properties');

    await user.click(await screen.findByRole('button', { name: 'Edit server access logging' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('radio', { name: 'Enable' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(await within(dialog).findByText('Choose a destination bucket.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${BUCKET_PATH}/logging`)).toEqual([]);
  });
});

describe('Vector index full-text search', () => {
  it('should create an index with a full-text search field in a language', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [BUCKET_PATH]: { body: { bucket: BUCKET } },
      [`POST ${BUCKET_PATH}/indexes`]: { status: 201, body: { index: INDEX } },
      [INDEX_PATH]: { body: { index: INDEX } },
      [`${INDEX_PATH}/vectors`]: { body: { vectors: [], nextToken: null } },
    });
    renderApp('/s3/vector-buckets/media/create-index');

    await user.type(await screen.findByRole('textbox', { name: 'Vector index name' }), 'movies');
    await user.type(screen.getByRole('spinbutton', { name: 'Dimension' }), '2');
    await user.click(screen.getByRole('button', { name: 'Add full-text search field' }));
    await user.type(screen.getByRole('textbox', { name: 'Metadata key 1' }), 'plot');
    await user.click(screen.getByRole('button', { name: /Language 1/ }));
    await user.click(await screen.findByRole('option', { name: 'French' }));
    await user.click(screen.getByRole('button', { name: 'Create vector index' }));

    await waitFor(() => {
      expect(getRequestBodies(fetchMock, 'POST', `${BUCKET_PATH}/indexes`)).toEqual([
        expect.objectContaining({ textSearchFields: [{ metadataKey: 'plot', language: 'fr' }] }),
      ]);
    });
  });

  it('should list the fields with their status and add one', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [INDEX_PATH]: { body: { index: TEXT_INDEX } },
      [`PUT ${INDEX_PATH}/text-search-fields/cast`]: { status: 204 },
    });
    renderApp(`${INDEX_PAGE}?tab=properties`);

    expect(await screen.findByText('Building')).toBeInTheDocument();
    expect(screen.getByText('Language neutral')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add field' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox', { name: 'Metadata key' }), 'cast');
    await user.click(within(dialog).getByRole('button', { name: 'Add field' }));

    await waitFor(() => {
      expect(getRequestBodies(fetchMock, 'PUT', `${INDEX_PATH}/text-search-fields/cast`)).toEqual([
        { language: null },
      ]);
    });
  });

  it('should refuse a field that is already searchable', async () => {
    const user = userEvent.setup();
    mockApi({ [INDEX_PATH]: { body: { index: TEXT_INDEX } } });
    renderApp(`${INDEX_PAGE}?tab=properties`);

    await user.click(await screen.findByRole('button', { name: 'Add field' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox', { name: 'Metadata key' }), 'plot');
    await user.click(within(dialog).getByRole('button', { name: 'Add field' }));

    expect(
      await within(dialog).findByText('This metadata key is already searchable.'),
    ).toBeInTheDocument();
  });

  it('should remove the selected field', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [INDEX_PATH]: { body: { index: TEXT_INDEX } },
      [`DELETE ${INDEX_PATH}/text-search-fields/plot`]: { status: 204 },
    });
    renderApp(`${INDEX_PAGE}?tab=properties`);

    await user.click(await screen.findByRole('radio', { name: 'Select plot' }));
    await user.click(screen.getByRole('button', { name: 'Remove' }));

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE').map(([url]) => url),
      ).toEqual([expect.stringContaining('/text-search-fields/plot')]);
    });
  });

  it('should run a text query without a vector', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [INDEX_PATH]: { body: { index: TEXT_INDEX } },
      [`POST ${INDEX_PATH}/query`]: {
        body: { matches: [{ key: 'a', distance: null, metadata: null }] },
      },
    });
    renderApp(`${INDEX_PAGE}?tab=query`);

    await user.click(
      await screen.findByRole('radio', { name: 'No query vector (full-text search only)' }),
    );
    await user.click(screen.getByRole('button', { name: /Full-text search field/ }));
    await user.click(await screen.findByRole('option', { name: 'plot' }));
    await user.type(screen.getByRole('textbox', { name: 'Search text' }), 'space');
    await user.click(screen.getByRole('button', { name: 'Run query' }));

    expect(await screen.findByText('Best text match first.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${INDEX_PATH}/query`)).toEqual([
      { text: { text: 'space', metadataKey: 'plot' }, topK: 10 },
    ]);
  });

  it('should not offer a text query for an index without full-text search fields', async () => {
    mockApi({ [INDEX_PATH]: { body: { index: INDEX } } });
    renderApp(`${INDEX_PAGE}?tab=query`);

    expect(await screen.findByRole('radio', { name: 'Vector data' })).toBeInTheDocument();
    expect(
      screen.queryByRole('radio', { name: 'No query vector (full-text search only)' }),
    ).not.toBeInTheDocument();
  });
});
