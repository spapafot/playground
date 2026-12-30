import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  DATA_STREAM_ARN,
  HTTP_STREAM,
  ROLE_ARN,
  STREAM,
  STREAM_URL,
  STREAMS_URL,
} from '../firehose-test-data';

const CREATE_PATH = '/firehose/streams/create';
const ROLES_URL = '/api/firehose/service-roles';
const ROLE = { arn: ROLE_ARN, name: 'delivery', servicePrincipals: ['firehose.amazonaws.com'] };

const ROUTES: Parameters<typeof mockApi>[0] = {
  'GET /api/lambda/functions': { body: { functions: [] } },
  'GET /api/kinesis/streams': { body: { streams: [] } },
  'GET /api/kms/keys?manager=customer': { body: { keys: [] } },
  [`GET ${ROLES_URL}`]: { body: { roles: [ROLE] } },
  [`POST ${ROLES_URL}`]: { status: 201, body: { role: ROLE } },
  [`DELETE ${ROLES_URL}/delivery`]: { status: 204 },
  [`POST ${STREAMS_URL}`]: { status: 201, body: { stream: { name: 'orders' } } },
  [`GET ${STREAM_URL}`]: { body: { stream: STREAM } },
};

type User = ReturnType<typeof userEvent.setup>;

async function choose(user: User, field: RegExp, option: RegExp) {
  await user.click(await screen.findByRole('button', { name: field }));
  await user.click(await screen.findByRole('option', { name: option }));
}

async function open(destination: RegExp) {
  const user = userEvent.setup();
  renderApp(CREATE_PATH);
  await choose(user, /^Source/, /Direct PUT/);
  await choose(user, /^Destination/, destination);
  return user;
}

const fill = (name: string | RegExp, value: string) =>
  fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } });

const create = (user: User) =>
  user.click(screen.getByRole('button', { name: 'Create Firehose stream' }));

describe('CreateFirehoseStreamPage', () => {
  it('should ask for the source and the destination first', async () => {
    mockApi(ROUTES);
    renderApp(CREATE_PATH);
    const user = userEvent.setup();

    expect(await screen.findByRole('button', { name: /^Source/ })).toBeInTheDocument();
    expect(screen.queryByText('Firehose stream name')).not.toBeInTheDocument();
    await create(user);

    expect(await screen.findByText('Choose a source.')).toBeInTheDocument();
    expect(screen.getByText('Choose a destination.')).toBeInTheDocument();
  });

  it('should create a stream to a bucket with a new role and open its page', async () => {
    const fetchMock = mockApi(ROUTES);
    const user = await open(/Amazon S3/);

    const name = await screen.findByRole('textbox', { name: 'Firehose stream name' });
    expect(name).toHaveDisplayValue(/^PUT-S3-[A-Za-z]{5}$/);
    fill('Firehose stream name', 'orders');
    fill('S3 bucket', 's3://lake');
    await create(user);

    expect(await screen.findByText('Firehose stream orders is being created.')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'orders', level: 1 })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ROLES_URL)).toEqual([
      expect.objectContaining({
        roleName: expect.stringMatching(/^KinesisFirehoseServiceRole-orders-us-east-1-\d+$/),
      }),
    ]);
    expect(getRequestBodies(fetchMock, 'POST', STREAMS_URL)).toEqual([
      {
        name: 'orders',
        roleArn: ROLE_ARN,
        sourceStreamArn: null,
        destination: {
          type: 'S3',
          bucket: 'lake',
          prefix: '',
          errorPrefix: '',
          bufferSizeMb: 5,
          bufferIntervalSeconds: 300,
          compression: 'UNCOMPRESSED',
          kmsKeyArn: null,
          fileExtension: '',
          timeZone: 'UTC',
          newLineDelimiter: false,
          isPartitioned: false,
          partitioningRetrySeconds: null,
          deaggregation: null,
          partitionQuery: null,
        },
        transformation: { lambda: null, decompressesLogs: false, extractsMessages: false },
        backup: { mode: 'Disabled', settings: null },
        hasErrorLogging: true,
        encryption: { isEnabled: false, keyArn: null },
        tags: {},
      },
    ]);
  });

  it('should name what is missing, also in the closed sections', async () => {
    const fetchMock = mockApi(ROUTES);
    const user = await open(/Amazon S3/);

    fill('Firehose stream name', 'bad name');
    const [sizeOfDestination] = screen.getAllByRole('spinbutton', {
      hidden: true,
      name: 'Buffer size',
    });
    fireEvent.change(sizeOfDestination!, { target: { value: '500' } });
    await create(user);

    expect(
      await screen.findByText('Use only letters, numbers, underscores, hyphens and periods.'),
    ).toBeInTheDocument();
    const sizeError = await screen.findByText('Enter a whole number from 1 to 128.');
    expect(sizeError.closest('[class*="content-expanded"]')).not.toBeNull();
    expect(getRequestBodies(fetchMock, 'POST', ROLES_URL)).toEqual([]);
  });

  it('should keep a section open while the error in it is corrected', async () => {
    mockApi(ROUTES);
    const user = await open(/Amazon S3/);
    fill('Firehose stream name', 'orders');
    fill('S3 bucket', 's3://lake');
    const [size] = screen.getAllByRole('spinbutton', { hidden: true, name: 'Buffer size' });
    fireEvent.change(size!, { target: { value: '' } });
    const options = screen.getByRole('button', { name: /^Buffer hints, compression, file ext/ });
    const advanced = screen.getByRole('button', { name: /^Advanced settings/ });
    await user.click(advanced);
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    await user.click(advanced);
    expect([options, advanced].map((section) => section.getAttribute('aria-expanded'))).toEqual([
      'false',
      'false',
    ]);

    await create(user);
    await user.type(size!, '12');
    await user.type(screen.getByPlaceholderText('Enter key'), 'team');

    // With one character both are right already
    expect(options).toHaveAttribute('aria-expanded', 'true');
    expect(advanced).toHaveAttribute('aria-expanded', 'true');
  });

  it('should refuse a key of a Lambda function until the function is turned on', async () => {
    mockApi(ROUTES);
    const user = await open(/Amazon S3/);
    fill('Firehose stream name', 'orders');
    fill('S3 bucket', 's3://lake');
    await user.click(
      within(screen.getByRole('radiogroup', { name: /^Dynamic partitioning/ })).getByRole('radio', {
        name: 'Enabled',
      }),
    );
    await create(user);
    expect(await screen.findByText(/^Enter a prefix with a partition key/)).toBeInTheDocument();
    expect(screen.getByText(/needs an error output prefix with/)).toBeInTheDocument();

    fill('S3 bucket error output prefix', 'failed/!{firehose:error-output-type}/');
    fill('S3 bucket prefix', '!{partitionKeyFromLambda:day}/');
    expect(screen.getByText(/The key "day" comes from a Lambda function/)).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: /data transformation/i }));

    expect(screen.queryByText(/comes from a Lambda function/)).not.toBeInTheDocument();
  });

  it('should make the query and the prefix of the partition keys', async () => {
    const fetchMock = mockApi(ROUTES);
    const user = await open(/Amazon S3/);
    fill('Firehose stream name', 'orders');
    fill('S3 bucket', 's3://lake');

    await user.click(
      within(screen.getByRole('radiogroup', { name: /^Dynamic partitioning/ })).getByRole('radio', {
        name: 'Enabled',
      }),
    );
    await user.click(
      within(screen.getByRole('radiogroup', { name: /^Inline parsing/ })).getByRole('radio', {
        name: 'Enabled',
      }),
    );
    fireEvent.change(await screen.findByPlaceholderText('Enter a key name'), {
      target: { value: 'team' },
    });
    fireEvent.change(screen.getByPlaceholderText('Enter a JQ expression'), {
      target: { value: '.team' },
    });
    await user.click(screen.getByRole('button', { name: 'Apply dynamic partitioning keys' }));
    expect(screen.getByRole('textbox', { name: 'S3 bucket prefix' })).toHaveValue(
      '!{partitionKeyFromQuery:team}/',
    );
    fill('S3 bucket error output prefix', 'failed/!{firehose:error-output-type}/');
    await create(user);

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', STREAMS_URL)).toEqual([
        expect.objectContaining({
          destination: expect.objectContaining({
            isPartitioned: true,
            partitionQuery: '{"team":.team}',
            prefix: '!{partitionKeyFromQuery:team}/',
            bufferSizeMb: 128,
            partitioningRetrySeconds: 300,
          }),
        }),
      ]),
    );
  });

  it('should delete the new role again when the stream could not be created', async () => {
    const fetchMock = mockApi({
      ...ROUTES,
      [`POST ${STREAMS_URL}`]: {
        status: 409,
        body: errorBody('ResourceInUseException', 'Firehose orders already exists'),
      },
    });
    const user = await open(/Amazon S3/);
    fill('Firehose stream name', 'orders');
    fill('S3 bucket', 's3://lake');
    await create(user);

    expect(await screen.findByText(/Firehose orders already exists/)).toBeInTheDocument();
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        `${ROLES_URL}/delivery`,
        expect.objectContaining({ method: 'DELETE' }),
      ),
    );
    expect(screen.getByRole('textbox', { name: 'S3 bucket' })).toHaveValue('s3://lake');
  });

  it('should create a stream to an endpoint with its bucket for failed records', async () => {
    const fetchMock = mockApi({
      ...ROUTES,
      [`GET ${STREAM_URL}`]: { body: { stream: HTTP_STREAM } },
    });
    const user = await open(/HTTP Endpoint/);
    expect(screen.queryByText(/Decompress source records/)).not.toBeInTheDocument();

    fill('Firehose stream name', 'orders');
    fill('HTTP endpoint URL', 'http://collector.example.com');
    await create(user);
    expect(
      await screen.findByText(/https:\/\//, { selector: '[class*="error"] *' }),
    ).toBeInTheDocument();
    fill('HTTP endpoint URL', 'https://collector.example.com');
    fill('S3 backup bucket', 's3://lake');
    await create(user);

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', STREAMS_URL)).toEqual([
        expect.objectContaining({
          destination: expect.objectContaining({
            type: 'HttpEndpoint',
            url: 'https://collector.example.com',
          }),
          backup: {
            mode: 'FailedDataOnly',
            settings: expect.objectContaining({ bucket: 'lake', bufferIntervalSeconds: 300 }),
          },
        }),
      ]),
    );
  });

  it('should start with the data stream that the page was opened from', async () => {
    mockApi(ROUTES);
    const user = userEvent.setup();
    renderApp(`${CREATE_PATH}?sourceStream=clicks`);

    await choose(user, /^Destination/, /Amazon S3/);

    expect(await screen.findByRole('combobox', { name: 'Kinesis data stream' })).toHaveValue(
      DATA_STREAM_ARN,
    );
    expect(screen.getByRole('textbox', { name: 'Firehose stream name' })).toHaveDisplayValue(
      /^KDS-S3-/,
    );
    expect(
      screen.getByText(/does not support SSE for Firehose stream with Kinesis data stream source/),
    ).toBeInTheDocument();
  });
});
