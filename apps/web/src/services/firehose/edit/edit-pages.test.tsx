import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { EditPageId } from '../firehose-paths';
import {
  DATA_STREAM_ARN,
  FUNCTION_ARN,
  HTTP_BACKUP,
  HTTP_DESTINATION,
  HTTP_STREAM,
  KEY_ARN,
  ROLE_ARN,
  S3_DESTINATION,
  STREAM,
  STREAM_PATH,
  STREAM_URL,
} from '../firehose-test-data';
import type { FirehoseStreamDetails, S3Destination } from '../firehose-types';

type Routes = Parameters<typeof mockApi>[0];
type User = ReturnType<typeof userEvent.setup>;

const ROLES_URL = '/api/firehose/service-roles';
const OTHER_ROLE_ARN = 'arn:aws:iam::000000000000:role/second-delivery';

const LISTS: Routes = {
  'GET /api/lambda/functions': { body: { functions: [] } },
  'GET /api/kms/keys?manager=customer': { body: { keys: [] } },
  [`GET ${ROLES_URL}`]: {
    body: {
      roles: [ROLE_ARN, OTHER_ROLE_ARN].map((arn) => ({
        arn,
        name: arn.split('/')[1],
        servicePrincipals: ['firehose.amazonaws.com'],
      })),
    },
  },
};

const PARTITIONED_DESTINATION: S3Destination = {
  ...S3_DESTINATION,
  prefix: '!{partitionKeyFromQuery:team}/',
  errorPrefix: 'failed/!{firehose:error-output-type}/',
  bufferSizeMb: 64,
  isPartitioned: true,
  partitioningRetrySeconds: 300,
  partitionQuery: '{team:.team}',
};

function mockStream(stream: FirehoseStreamDetails = STREAM, routes: Routes = {}) {
  return mockApi({ ...LISTS, [`GET ${STREAM_URL}`]: { body: { stream } }, ...routes });
}

function open(page: EditPageId) {
  renderApp(`${STREAM_PATH}/${page}`);
  return userEvent.setup();
}

const save = (user: User) => user.click(screen.getByRole('button', { name: 'Save changes' }));

const fill = async (name: string | RegExp, value: string) =>
  fireEvent.change(await screen.findByRole('textbox', { name }), { target: { value } });

const chooseIn = async (user: User, field: RegExp, option: string | RegExp) =>
  user.click(
    within(await screen.findByRole('radiogroup', { name: field })).getByRole('radio', {
      name: option,
    }),
  );

/** The configuration tab with the success message, which every edit page leads to. */
async function expectSaved(message: string) {
  expect(await screen.findByText(message)).toBeInTheDocument();
  expect(await screen.findByRole('tab', { name: 'Configuration', selected: true })).toBeVisible();
}

describe('the edit pages of a Firehose stream', () => {
  it('should add a Lambda function to the transformation', async () => {
    const url = `${STREAM_URL}/transformation`;
    const fetchMock = mockStream(STREAM, { [`PUT ${url}`]: { status: 204 } });
    const user = open('edit-transformation');

    await user.click(await screen.findByRole('checkbox', { name: /data transformation/i }));
    await save(user);
    expect(await screen.findByText('Choose a function or enter its ARN.')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox', { name: 'AWS Lambda function' }), {
      target: { value: FUNCTION_ARN },
    });
    await save(user);

    await expectSaved('The transformation settings of orders were saved.');
    expect(getRequestBodies(fetchMock, 'PUT', url)).toEqual([
      {
        value: {
          ...STREAM.transformation,
          lambda: { functionArn: FUNCTION_ARN, bufferSizeMb: 1, bufferIntervalSeconds: 60 },
        },
        loaded: STREAM.transformation,
      },
    ]);
  });

  it('should turn on the decompression and the extraction of the messages', async () => {
    const url = `${STREAM_URL}/transformation`;
    const fetchMock = mockStream(STREAM, { [`PUT ${url}`]: { status: 204 } });
    const user = open('edit-transformation');

    const extraction = await screen.findByRole('checkbox', { name: /Turn on message extraction/ });
    expect(extraction).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: /Turn on decompression/ }));
    await user.click(extraction);
    await save(user);

    await expectSaved('The transformation settings of orders were saved.');
    expect(getRequestBodies(fetchMock, 'PUT', url)).toEqual([
      {
        value: { ...STREAM.transformation, decompressesLogs: true, extractsMessages: true },
        loaded: STREAM.transformation,
      },
    ]);
  });

  it('should not turn off the function while the stored prefix needs one of its keys', async () => {
    const lambda = { functionArn: FUNCTION_ARN, bufferSizeMb: 1, bufferIntervalSeconds: 60 };
    mockStream({
      ...STREAM,
      transformation: { ...STREAM.transformation, lambda },
      destination: { ...PARTITIONED_DESTINATION, prefix: '!{partitionKeyFromLambda:day}/' },
    });
    open('edit-transformation');

    expect(await screen.findByRole('checkbox', { name: /data transformation/i })).toBeDisabled();
    expect(screen.getByText(/The S3 bucket prefix takes the key "day"/)).toBeInTheDocument();
  });

  it('should refuse a key of a Lambda function that is not turned on', async () => {
    const fetchMock = mockStream({ ...STREAM, destination: PARTITIONED_DESTINATION });
    const user = open('edit-destination');

    await fill('S3 bucket prefix', '!{partitionKeyFromLambda:day}/');
    await save(user);

    expect(await screen.findByText(/The key "day" comes from a Lambda function/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', `${STREAM_URL}/destination`)).toEqual([]);
  });

  it('should warn about a function that does not exist until it is there', async () => {
    const functions: { functionName: string; functionArn: string }[] = [];
    mockStream(STREAM, { 'GET /api/lambda/functions': () => ({ body: { functions } }) });
    const user = open('edit-transformation');

    await user.click(await screen.findByRole('checkbox', { name: /data transformation/i }));
    const field = screen.getByRole('combobox', { name: 'AWS Lambda function' });
    fireEvent.change(field, { target: { value: `${FUNCTION_ARN}:live` } });
    expect(await screen.findByText(/There is no Lambda function clean/)).toBeInTheDocument();
    functions.push({ functionName: 'clean', functionArn: FUNCTION_ARN });
    // The user comes back from the tab in which "Create function" opened
    fireEvent(window, new Event('visibilitychange'));

    await waitFor(() =>
      expect(screen.queryByText(/There is no Lambda function/)).not.toBeInTheDocument(),
    );
  });

  it.each([
    ['live', false],
    ['3', false],
    ['$LATEST', false],
    ['nope', true],
    ['7', true],
  ])('should look for the version or alias %s of the function', async (qualifier, isMissing) => {
    const functions = [{ functionName: 'clean', functionArn: FUNCTION_ARN }];
    const fetchMock = mockStream(STREAM, {
      'GET /api/lambda/functions': { body: { functions } },
      'GET /api/lambda/functions/clean/versions': { body: { versions: [{ version: '3' }] } },
      'GET /api/lambda/functions/clean/aliases': { body: { aliases: [{ name: 'live' }] } },
    });
    const user = open('edit-transformation');

    await user.click(await screen.findByRole('checkbox', { name: /data transformation/i }));
    const field = screen.getByRole('combobox', { name: 'AWS Lambda function' });
    fireEvent.change(field, { target: { value: `${FUNCTION_ARN}:nope` } });
    const text = /The Lambda function clean has no version or alias/;
    expect(await screen.findByText(text)).toHaveTextContent('nope');
    fireEvent.change(field, { target: { value: `${FUNCTION_ARN}:${qualifier}` } });

    if (isMissing) expect(screen.getByText(text)).toHaveTextContent(qualifier);
    else expect(screen.queryByText(text)).not.toBeInTheDocument();
    // Once for the function, not for each letter of the name
    const reads = fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/versions'));
    expect(reads).toHaveLength(1);
  });

  it('should send the destination with the change and everything else as it was', async () => {
    const url = `${STREAM_URL}/destination`;
    const fetchMock = mockStream(STREAM, { [`PUT ${url}`]: { status: 204 } });
    const user = open('edit-destination');

    await fill(/^S3 bucket prefix/, 'incoming/');
    await save(user);

    await expectSaved('The destination settings of orders were saved.');
    expect(getRequestBodies(fetchMock, 'PUT', url)).toEqual([
      { value: { ...S3_DESTINATION, prefix: 'incoming/' }, loaded: S3_DESTINATION },
    ]);
  });

  it('should keep a change from elsewhere when the destination is saved again', async () => {
    const url = `${STREAM_URL}/destination`;
    const changed = { ...S3_DESTINATION, compression: 'GZIP' as const, prefix: 'theirs/' };
    const fetchMock = mockStream(
      STREAM,
      changedElsewhere({
        read: `GET ${STREAM_URL}`,
        save: `PUT ${url}`,
        before: { stream: STREAM },
        after: { stream: { ...STREAM, destination: changed } },
      }),
    );
    const user = open('edit-destination');

    await fill(/^S3 bucket prefix/, 'mine/');
    await save(user);
    expect(await screen.findByText(/theirs\//)).toBeInTheDocument();
    await save(user);

    await expectSaved('The destination settings of orders were saved.');
    expect(getRequestBodies(fetchMock, 'PUT', url)[1]).toEqual({
      value: { ...changed, prefix: 'mine/' },
      loaded: changed,
    });
  });

  it('should show why a save was refused and keep what was typed', async () => {
    mockStream(STREAM, {
      [`PUT ${STREAM_URL}/destination`]: {
        status: 400,
        body: errorBody('InvalidArgumentException', 'The role is not allowed.'),
      },
    });
    const user = open('edit-destination');

    await fill(/^S3 bucket prefix/, 'incoming/');
    await save(user);

    expect(await screen.findByText(/The role is not allowed/)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /^S3 bucket prefix/ })).toHaveValue('incoming/');
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled();
  });

  it('should ask for the access key again when the endpoint changes', async () => {
    const url = `${STREAM_URL}/destination`;
    const fetchMock = mockStream(HTTP_STREAM, { [`PUT ${url}`]: { status: 204 } });
    const user = open('edit-destination');

    expect(await screen.findByText(/Leave the field empty to keep it/)).toBeInTheDocument();
    await fill('HTTP endpoint URL', 'https://second.example.com/in');
    expect(screen.getByText(/forgets the access key/)).toBeInTheDocument();
    expect(screen.queryByText(/Leave the field empty to keep it/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText('Enter an access key'), {
      target: { value: 'open-sesame' },
    });
    await save(user);

    await expectSaved('The destination settings of orders were saved.');
    expect(getRequestBodies(fetchMock, 'PUT', url)).toEqual([
      {
        value: {
          ...HTTP_DESTINATION,
          url: 'https://second.example.com/in',
          accessKey: 'open-sesame',
        },
        loaded: HTTP_DESTINATION,
      },
    ]);
  });

  it('should not let the backup of a delivery to Amazon S3 be turned off', async () => {
    const backup = { ...HTTP_BACKUP, mode: 'Enabled' as const };
    mockStream({ ...STREAM, backup });
    open('edit-backup');

    const modes = within(await screen.findByRole('radiogroup', { name: /^Source record backup/ }));
    expect(modes.getByRole('radio', { name: /Not enabled/ })).toBeDisabled();
  });

  it('should back up all records of an endpoint', async () => {
    const url = `${STREAM_URL}/backup`;
    const fetchMock = mockStream(HTTP_STREAM, { [`PUT ${url}`]: { status: 204 } });
    const user = open('edit-backup');

    await chooseIn(user, /^Source record backup/, /All data/);
    await save(user);

    await expectSaved('The backup settings of orders were saved.');
    expect(getRequestBodies(fetchMock, 'PUT', url)).toEqual([
      { value: { ...HTTP_BACKUP, mode: 'AllData' }, loaded: HTTP_BACKUP },
    ]);
  });

  it('should turn on the encryption with a key of the account', async () => {
    const url = `${STREAM_URL}/encryption`;
    const fetchMock = mockStream(STREAM, { [`PUT ${url}`]: { status: 204 } });
    const user = open('edit-encryption');

    await user.click(
      await screen.findByRole('checkbox', { name: /^Enable server-side encryption/ }),
    );
    await user.click(screen.getByRole('radio', { name: 'Use customer managed key' }));
    fireEvent.change(await screen.findByRole('combobox', { name: /key/i }), {
      target: { value: KEY_ARN },
    });
    await save(user);

    await expectSaved('The server-side encryption of orders was saved.');
    expect(getRequestBodies(fetchMock, 'PUT', url)).toEqual([
      {
        value: { isEnabled: true, keyArn: KEY_ARN },
        loaded: { isEnabled: false, keyArn: null },
      },
    ]);
  });

  it('should say why a stream from Kinesis has no encryption of its own', async () => {
    mockStream({ ...STREAM, kinesisSource: { streamArn: DATA_STREAM_ARN, roleArn: ROLE_ARN } });
    open('edit-encryption');

    expect(await screen.findByText(/does not support SSE for Firehose stream/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
  });

  it('should turn on the error logging and say that nothing is written', async () => {
    const url = `${STREAM_URL}/error-logging`;
    const fetchMock = mockStream(STREAM, { [`PUT ${url}`]: { status: 204 } });
    const user = open('edit-error-logging');

    expect(await screen.findByText(/lost when the Lambda function does not exist/)).toBeVisible();
    await chooseIn(user, /^Amazon CloudWatch error logging/, 'Enabled');
    await save(user);

    await expectSaved('The error logging of orders was saved.');
    expect(getRequestBodies(fetchMock, 'PUT', url)).toEqual([{ value: true, loaded: false }]);
  });

  it('should save another service role', async () => {
    const url = `${STREAM_URL}/service-role`;
    const fetchMock = mockStream(STREAM, { [`PUT ${url}`]: { status: 204 } });
    const user = open('edit-service-access');

    await user.click(await screen.findByRole('button', { name: /^Service role/ }));
    await user.click(await screen.findByRole('option', { name: /second-delivery/ }));
    await save(user);

    await expectSaved('The service role of orders was saved.');
    expect(getRequestBodies(fetchMock, 'PUT', url)).toEqual([
      { value: OTHER_ROLE_ARN, loaded: ROLE_ARN },
    ]);
  });

  it('should name the other roles that a new one replaces', async () => {
    mockStream({
      ...STREAM,
      backupRoleArn: 'arn:aws:iam::000000000000:role/for-backup',
      functionRoleArn: ROLE_ARN,
    });
    open('edit-service-access');

    const note = await screen.findByText(/also replaces/);
    expect(note).toHaveTextContent('for-backup');
    expect(note).not.toHaveTextContent('Lambda');
  });

  it('should not speak of other roles when there is one for everything', async () => {
    const logError = vi.spyOn(console, 'error');
    mockStream({ ...STREAM, backupRoleArn: ROLE_ARN, functionRoleArn: ROLE_ARN });
    open('edit-service-access');

    expect(await screen.findByRole('button', { name: /^Service role/ })).toBeInTheDocument();
    expect(screen.queryByText(/also replaces/)).not.toBeInTheDocument();
    // An empty text in its place would be an item of the layout without a key
    expect(logError).not.toHaveBeenCalled();
  });

  it('should not offer an access key for an endpoint that takes it from a secret', async () => {
    const secretArn = 'arn:aws:secretsmanager:us-east-1:000000000000:secret:collector-a1b2c3';
    mockStream({ ...HTTP_STREAM, destination: { ...HTTP_DESTINATION, secretArn } });
    open('edit-destination');

    expect(await screen.findByPlaceholderText('Enter an access key')).toBeDisabled();
    expect(screen.getByText(/takes its access key from the secret/)).toHaveTextContent('collector');
    await fill('HTTP endpoint URL', 'https://second.example.com/in');
    expect(screen.queryByText(/forgets the access key/)).not.toBeInTheDocument();
  });

  it('should save the tags', async () => {
    const url = `${STREAM_URL}/tags`;
    const fetchMock = mockStream(
      { ...STREAM, tags: { team: 'web' } },
      { [`PUT ${url}`]: { status: 204 } },
    );
    const user = open('manage-tags');

    await user.click(await screen.findByRole('button', { name: 'Add new tag' }));
    await user.type(screen.getAllByPlaceholderText('Enter key')[1]!, 'stage');
    await save(user);

    await expectSaved('The tags of orders were saved.');
    expect(getRequestBodies(fetchMock, 'PUT', url)).toEqual([
      { tags: { team: 'web', stage: '' }, loaded: { team: 'web' } },
    ]);
  });

  it('should wait until the stream is active', async () => {
    let status = 'CREATING';
    mockStream(STREAM, {
      [`GET ${STREAM_URL}`]: () => ({ body: { stream: { ...STREAM, status } } }),
    });
    open('edit-destination');

    expect(await screen.findByText(/as soon as the Firehose stream is active/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    status = 'ACTIVE';
    await waitFor(
      () => expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled(),
      { timeout: 3000 },
    );
  });
});
