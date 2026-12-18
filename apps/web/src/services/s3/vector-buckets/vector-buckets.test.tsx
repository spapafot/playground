import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  BUCKET,
  BUCKET_PATH,
  INDEX,
  INDEX_PAGE,
  INDEX_PATH,
  LIST_PATH,
} from './vector-test-fixtures';

describe('Vector buckets', () => {
  it('should create a vector bucket and open it', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [LIST_PATH]: { body: { buckets: [] } },
      [`POST ${LIST_PATH}`]: { status: 201, body: { bucket: BUCKET } },
      [BUCKET_PATH]: { body: { bucket: BUCKET } },
      [`${BUCKET_PATH}/indexes`]: { body: { indexes: [] } },
    });
    renderApp('/s3/vector-buckets');

    const [createButton] = await screen.findAllByRole('button', { name: 'Create vector bucket' });
    await user.click(createButton!);
    await user.type(await screen.findByRole('textbox', { name: 'Vector bucket name' }), 'media');
    await user.click(screen.getByRole('button', { name: 'Create vector bucket' }));

    expect(
      await screen.findByText('Successfully created vector bucket "media"'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LIST_PATH)).toEqual([
      { name: 'media', encryption: { type: 'AES256' } },
    ]);
  });

  it('should ask for the ARN of a KMS key, not an alias', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [LIST_PATH]: { body: { buckets: [] } },
      '/api/kms/keys?manager=customer': { body: { keys: [] } },
    });
    renderApp('/s3/vector-buckets/create');

    await user.type(await screen.findByRole('textbox', { name: 'Vector bucket name' }), 'media');
    await user.click(screen.getByRole('radio', { name: /SSE-KMS/ }));
    await user.type(screen.getByRole('combobox', { name: 'AWS KMS key' }), 'alias/media');
    await user.click(screen.getByRole('button', { name: 'Create vector bucket' }));

    expect(
      await screen.findByText(
        "Enter the ARN of the key. An alias or a key ID isn't accepted here.",
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LIST_PATH)).toEqual([]);
  });

  it('should say why a vector bucket with indexes is not deleted', async () => {
    const user = userEvent.setup();
    mockApi({
      [LIST_PATH]: { body: { buckets: [BUCKET] } },
      [`DELETE ${BUCKET_PATH}`]: {
        status: 409,
        body: errorBody('ConflictException', 'The specified vector bucket is not empty'),
      },
    });
    renderApp('/s3/vector-buckets');

    await user.click(await screen.findByRole('radio', { name: 'Select media' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'media');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(
      await within(dialog).findByText('The specified vector bucket is not empty'),
    ).toBeInTheDocument();
  });
});

describe('Create vector index', () => {
  it('should show no form for a missing vector bucket', async () => {
    mockApi({
      [BUCKET_PATH]: {
        status: 404,
        body: errorBody('NotFoundException', 'The specified vector bucket could not be found'),
      },
    });
    renderApp('/s3/vector-buckets/media/create-index');

    expect(await screen.findByText('Vector bucket not found')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create vector index' })).not.toBeInTheDocument();
  });

  it('should check the dimension and split the metadata keys', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [BUCKET_PATH]: { body: { bucket: BUCKET } },
      [`POST ${BUCKET_PATH}/indexes`]: { status: 201, body: { index: INDEX } },
      [INDEX_PATH]: { body: { index: INDEX } },
      [`${INDEX_PATH}/vectors`]: { body: { vectors: [], nextToken: null } },
    });
    renderApp('/s3/vector-buckets/media/create-index');

    await user.type(await screen.findByRole('textbox', { name: 'Vector index name' }), 'movies');
    const dimension = screen.getByRole('spinbutton', { name: 'Dimension' });
    await user.type(dimension, '5000');
    await user.type(screen.getByRole('textbox', { name: /Non-filterable/ }), 'plot, cast,');
    await user.click(screen.getByRole('button', { name: 'Create vector index' }));
    expect(await screen.findByText('Enter a whole number from 1 to 4096.')).toBeInTheDocument();
    await user.clear(dimension);
    await user.type(dimension, '2');
    await user.click(screen.getByRole('button', { name: 'Create vector index' }));

    expect(
      await screen.findByText('Successfully created vector index "movies"'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${BUCKET_PATH}/indexes`)).toEqual([
      {
        name: 'movies',
        dimension: 2,
        distanceMetric: 'cosine',
        nonFilterableMetadataKeys: ['plot', 'cast'],
        textSearchFields: [],
      },
    ]);
  });
});

describe('Vector index page', () => {
  it('should load the next page of vectors', async () => {
    const user = userEvent.setup();
    mockApi({
      [INDEX_PATH]: { body: { index: INDEX } },
      [`${INDEX_PATH}/vectors`]: {
        body: { vectors: [{ key: 'first', metadata: { genre: 'drama' } }], nextToken: 'next' },
      },
      [`${INDEX_PATH}/vectors?nextToken=next`]: {
        body: { vectors: [{ key: 'second', metadata: {} }], nextToken: null },
      },
    });
    renderApp(INDEX_PAGE);

    expect(await screen.findByText('{"genre":"drama"}')).toBeInTheDocument();
    expect(screen.getByText('(1+)')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Load more' }));

    expect(await screen.findByText('second')).toBeInTheDocument();
    expect(screen.getByText('(2)')).toBeInTheDocument();
    expect(screen.getByText('first')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
  });

  it('should refuse a vector of the wrong size before it is sent', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [INDEX_PATH]: { body: { index: INDEX } },
      [`${INDEX_PATH}/vectors`]: { body: { vectors: [], nextToken: null } },
      [`PUT ${INDEX_PATH}/vector`]: { status: 204 },
    });
    renderApp(INDEX_PAGE);

    const [putButton] = await screen.findAllByRole('button', { name: 'Put vector' });
    await user.click(putButton!);
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox', { name: 'Key' }), 'a');
    const data = within(dialog).getByRole('textbox', { name: 'Vector data' });
    fireEvent.change(data, { target: { value: '[1]' } });
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Metadata/ }), {
      target: { value: '{"genre": "drama"}' },
    });
    await user.click(within(dialog).getByRole('button', { name: 'Put vector' }));
    expect(
      await within(dialog).findByText('The index needs 2 numbers. You entered 1.'),
    ).toBeInTheDocument();
    fireEvent.change(data, { target: { value: '[1, 0.5]' } });
    await user.click(within(dialog).getByRole('button', { name: 'Put vector' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PUT', `${INDEX_PATH}/vector`)).toEqual([
        { key: 'a', data: [1, 0.5], metadata: { genre: 'drama' } },
      ]),
    );
  });

  it('should query with a stored vector and a filter', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [INDEX_PATH]: { body: { index: INDEX } },
      [`POST ${INDEX_PATH}/query`]: {
        body: { matches: [{ key: 'near', distance: 0.25, metadata: {} }] },
      },
    });
    renderApp(`${INDEX_PAGE}?tab=query`);

    await user.type(await screen.findByRole('textbox', { name: 'Vector key' }), 'a');
    fireEvent.change(screen.getByRole('textbox', { name: /Metadata filter/ }), {
      target: { value: '{"genre": "drama"}' },
    });
    await user.click(screen.getByRole('button', { name: 'Run query' }));

    expect(await screen.findByText('0.25')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${INDEX_PATH}/query`)).toEqual([
      { vectorKey: 'a', topK: 10, filter: { genre: 'drama' } },
    ]);
  });
});
