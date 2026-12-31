import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { PipeDetail } from './pipe-types';

const QUEUE_ARN = 'arn:aws:sqs:us-east-1:000000000000:orders';
const TARGET_ARN = 'arn:aws:sqs:us-east-1:000000000000:invoices';
const STREAM_ARN = 'arn:aws:dynamodb:us-east-1:000000000000:table/orders/stream/2026';
const DATA_STREAM_ARN = 'arn:aws:kinesis:us-east-1:000000000000:stream/orders';
const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:enrich';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/pipes';
const KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/1';
const PIPES = '/api/eventbridge/pipes';

const pipe: PipeDetail = {
  name: 'orders-pipe',
  arn: 'arn:aws:pipes:us-east-1:000000000000:pipe/orders-pipe',
  state: 'RUNNING',
  stateReason: null,
  sourceArn: STREAM_ARN,
  sourceKind: 'dynamodb',
  enrichmentArn: FUNCTION_ARN,
  targetArn: TARGET_ARN,
  targetKind: 'sqs',
  createdAt: '2026-12-01T08:00:00.000Z',
  modifiedAt: '2026-12-01T08:00:00.000Z',
  description: 'Order changes',
  roleArn: ROLE_ARN,
  source: {
    batchSize: 5,
    batchingWindowInSeconds: 2,
    stream: {
      startingPosition: 'TRIM_HORIZON',
      startingAt: null,
      maximumRecordAgeInSeconds: -1,
      maximumRetryAttempts: 4,
      parallelizationFactor: 2,
      splitsFailedBatches: true,
      deadLetterQueueArn: QUEUE_ARN,
    },
  },
  filters: ['{"eventName":["INSERT"]}'],
  enrichmentInputTemplate: null,
  target: {
    inputTemplate: '{"id": <$.eventID>}',
    waitsForResponse: false,
    sqsMessageGroupId: null,
    sqsMessageDeduplicationId: null,
    kinesisPartitionKey: null,
    event: { source: null, detailType: null },
  },
  logging: { level: 'ERROR', includesExecutionData: true, logGroupName: '/aws/pipes/orders' },
  kmsKeyArn: KEY_ARN,
  tags: { team: 'orders' },
};

const routes = {
  [PIPES]: { body: { pipes: [pipe] } },
  [`${PIPES}/orders-pipe`]: { body: { pipe } },
  '/api/sqs/queues': {
    body: {
      queues: [
        { name: 'orders', arn: QUEUE_ARN },
        { name: 'invoices', arn: TARGET_ARN },
      ],
    },
  },
};

type User = ReturnType<typeof userEvent.setup>;

async function chooseOption(user: User, field: RegExp, name: RegExp) {
  await user.click(screen.getByRole('button', { name: field }));
  await user.click(await screen.findByRole('option', { name }));
}

async function goToNextStep(user: User, heading: string) {
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await screen.findByRole('heading', { name: heading });
}

async function goThroughEditSteps(user: User) {
  await goToNextStep(user, 'Event patterns');
  await goToNextStep(user, 'Enrichment');
  await goToNextStep(user, 'Target');
  await goToNextStep(user, 'Permissions');
  await user.click(screen.getByRole('button', { name: 'Next' }));
}

function enterArn(field: RegExp, arn: string) {
  fireEvent.change(screen.getByRole('combobox', { name: field }), { target: { value: arn } });
}

describe('Pipes list', () => {
  it('should show what each pipe connects and stop the selected one', async () => {
    // Arrange
    const fetchMock = mockApi({ ...routes, [`POST ${PIPES}/orders-pipe/stop`]: { status: 204 } });
    const user = userEvent.setup();
    renderApp('/eventbridge/pipes');

    // Act
    const row = await screen.findByRole('row', { name: /orders-pipe/ });
    expect(within(row).getByText('DynamoDB stream: orders')).toBeInTheDocument();
    expect(within(row).getByText('SQS queue: invoices')).toBeInTheDocument();
    await user.click(within(row).getByRole('radio'));
    await user.click(screen.getByRole('button', { name: 'Stop' }));

    // Assert
    expect(await screen.findByText('Pipe orders-pipe is stopping.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${PIPES}/orders-pipe/stop`)).toHaveLength(1);
  });

  it('should delete the selected pipe after the confirmation', async () => {
    // Arrange
    const fetchMock = mockApi({ ...routes, [`DELETE ${PIPES}/orders-pipe`]: { status: 204 } });
    const user = userEvent.setup();
    renderApp('/eventbridge/pipes');

    // Act
    const row = await screen.findByRole('row', { name: /orders-pipe/ });
    await user.click(within(row).getByRole('radio'));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'DELETE', `${PIPES}/orders-pipe`)).toHaveLength(1),
    );
  });
});

describe('Create pipe', () => {
  it('should create a role for everything the pipe uses, then the pipe', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...routes,
      'POST /api/eventbridge/service-roles': { status: 201, body: { role: { arn: ROLE_ARN } } },
      [`POST ${PIPES}`]: { status: 201, body: { arn: pipe.arn } },
    });
    const user = userEvent.setup();
    renderApp(`/eventbridge/pipes/create?source=${encodeURIComponent(QUEUE_ARN)}`);

    // Act
    await user.type(await screen.findByLabelText('Pipe name'), 'orders-pipe');
    expect(screen.getByRole('combobox', { name: /SQS queue/ })).toHaveValue(QUEUE_ARN);
    await goToNextStep(user, 'Event patterns');
    await user.click(screen.getByRole('button', { name: 'Add filter' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Event pattern 1' }), {
      target: { value: '{"body":{"type":["order"]}}' },
    });
    await goToNextStep(user, 'Enrichment');
    await chooseOption(user, /^Enrichment service/, /Lambda function/);
    enterArn(/Lambda function/, FUNCTION_ARN);
    await goToNextStep(user, 'Target');
    await chooseOption(user, /^Target service/, /SQS queue/);
    enterArn(/SQS queue/, TARGET_ARN);
    await goToNextStep(user, 'Permissions');
    await chooseOption(user, /^Log level/, /^Info$/);
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Create pipe' }));

    // Assert
    expect(
      await screen.findByText('Pipe orders-pipe was created successfully.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', '/api/eventbridge/service-roles')).toEqual([
      {
        roleName: expect.stringMatching(/^Amazon_EventBridge_Pipe_/) as string,
        service: 'pipes',
        sourceArns: [QUEUE_ARN],
        targetArns: [TARGET_ARN, FUNCTION_ARN],
        logGroupArns: [
          'arn:aws:logs:us-east-1:000000000000:log-group:/aws/vendedlogs/pipes/orders-pipe',
        ],
        kmsKeyArns: [],
      },
    ]);
    expect(getRequestBodies(fetchMock, 'POST', PIPES)).toEqual([
      {
        name: 'orders-pipe',
        sourceArn: QUEUE_ARN,
        state: 'RUNNING',
        source: { batchSize: 10, batchingWindowInSeconds: 0 },
        filters: ['{"body":{"type":["order"]}}'],
        enrichment: { arn: FUNCTION_ARN },
        target: { arn: TARGET_ARN },
        roleArn: ROLE_ARN,
        logging: {
          level: 'INFO',
          includesExecutionData: false,
          logGroupName: '/aws/vendedlogs/pipes/orders-pipe',
        },
        tags: {},
      },
    ]);
  });

  it('should read from a data stream of the list', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...routes,
      '/api/kinesis/streams': {
        body: { streams: [{ name: 'orders', arn: DATA_STREAM_ARN, status: 'ACTIVE' }] },
      },
      'POST /api/eventbridge/service-roles': { status: 201, body: { role: { arn: ROLE_ARN } } },
      [`POST ${PIPES}`]: { status: 201, body: { arn: pipe.arn } },
    });
    const user = userEvent.setup();
    renderApp('/eventbridge/pipes/create');
    await user.type(await screen.findByLabelText('Pipe name'), 'orders-pipe');
    await chooseOption(user, /^Source/, /Kinesis data stream/);
    await user.click(screen.getByRole('combobox', { name: 'Kinesis stream' }));
    await user.click(await screen.findByRole('option', { name: /orders/ }));
    await goToNextStep(user, 'Event patterns');
    await goToNextStep(user, 'Enrichment');
    await goToNextStep(user, 'Target');
    await chooseOption(user, /^Target service/, /SQS queue/);
    enterArn(/SQS queue/, TARGET_ARN);
    await goToNextStep(user, 'Permissions');
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create pipe' }));

    // Assert
    await screen.findByText('Pipe orders-pipe was created successfully.');
    expect(getRequestBodies(fetchMock, 'POST', PIPES)).toMatchObject([
      { sourceArn: DATA_STREAM_ARN, source: { stream: { startingPosition: 'LATEST' } } },
    ]);
  });

  it('should delete the new role after a taken name and show the name on its field', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...routes,
      'POST /api/eventbridge/service-roles': { status: 201, body: { role: { arn: ROLE_ARN } } },
      'DELETE /api/eventbridge/service-roles/orders-pipe-role': { status: 204 },
      [`POST ${PIPES}`]: {
        status: 409,
        body: errorBody('ConflictException', 'Pipe orders-pipe already exists.'),
      },
    });
    const user = userEvent.setup();
    renderApp(`/eventbridge/pipes/create?source=${encodeURIComponent(QUEUE_ARN)}`);
    await user.type(await screen.findByLabelText('Pipe name'), 'orders-pipe');
    await goToNextStep(user, 'Event patterns');
    await goToNextStep(user, 'Enrichment');
    await goToNextStep(user, 'Target');
    await chooseOption(user, /^Target service/, /SQS queue/);
    enterArn(/SQS queue/, TARGET_ARN);
    await goToNextStep(user, 'Permissions');
    const roleName = screen.getByRole('textbox', { name: 'Service role name' });
    await user.clear(roleName);
    await user.type(roleName, 'orders-pipe-role');
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create pipe' }));

    // Assert
    const nameField = await screen.findByLabelText('Pipe name');
    await waitFor(() =>
      expect(nameField).toHaveAccessibleDescription(/Pipe orders-pipe already exists\./),
    );
    expect(
      getRequestBodies(fetchMock, 'DELETE', '/api/eventbridge/service-roles/orders-pipe-role'),
    ).toHaveLength(1);
  });

  it('should stay on the first step until the name and the source are complete', async () => {
    mockApi(routes);
    const user = userEvent.setup();
    renderApp('/eventbridge/pipes/create');

    await user.click(await screen.findByRole('button', { name: 'Next' }));

    expect(await screen.findByText(/Enter a pipe name/)).toBeInTheDocument();
    expect(screen.getByText('Choose a source.')).toBeInTheDocument();
  });

  it('should keep the closed settings open while the batch size is corrected', async () => {
    mockApi(routes);
    const user = userEvent.setup();
    renderApp(`/eventbridge/pipes/create?source=${encodeURIComponent(QUEUE_ARN)}`);
    await user.type(await screen.findByLabelText('Pipe name'), 'orders-pipe');
    const section = screen.getByRole('button', { name: 'Additional settings' });
    await user.click(section);
    const batchSize = screen.getByRole('spinbutton', { name: /^Batch size/ });
    await user.clear(batchSize);
    await user.type(batchSize, '0');
    await user.click(section);
    expect(section).toHaveAttribute('aria-expanded', 'false');

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(section).toHaveAttribute('aria-expanded', 'true');

    await user.type(batchSize, '{Backspace}5');
    expect(section).toHaveAttribute('aria-expanded', 'true');
  });

  it('should reject a batch size that the target does not take', async () => {
    // Arrange
    mockApi(routes);
    const user = userEvent.setup();
    renderApp(`/eventbridge/pipes/create?source=${encodeURIComponent(QUEUE_ARN)}`);

    // Act
    await user.type(await screen.findByLabelText('Pipe name'), 'orders-pipe');
    await user.click(screen.getByRole('button', { name: 'Additional settings' }));
    const batchSize = screen.getByRole('spinbutton', { name: /^Batch size/ });
    await user.clear(batchSize);
    await user.type(batchSize, '50');
    await goToNextStep(user, 'Event patterns');
    await goToNextStep(user, 'Enrichment');
    await goToNextStep(user, 'Target');
    await chooseOption(user, /^Target service/, /SQS queue/);
    enterArn(/SQS queue/, TARGET_ARN);
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Assert
    expect(await screen.findByText(/This target takes batches of up to 10/)).toBeInTheDocument();
  });
});

describe('Edit pipe', () => {
  it('should send the changed settings with those it was opened with', async () => {
    // Arrange
    const path = `${PIPES}/orders-pipe`;
    const fetchMock = mockApi({ ...routes, [`PUT ${path}`]: { body: { arn: pipe.arn } } });
    const user = userEvent.setup();
    renderApp('/eventbridge/pipes/orders-pipe/edit');

    // Act
    const description = await screen.findByRole('textbox', { name: /Description/ });
    await user.clear(description);
    await user.type(description, 'Paid orders');
    await goThroughEditSteps(user);
    await user.click(await screen.findByRole('button', { name: 'Save pipe' }));

    // Assert
    await waitFor(() => expect(getRequestBodies(fetchMock, 'PUT', path)).toHaveLength(1));
    const loaded = {
      description: 'Order changes',
      source: {
        batchSize: 5,
        batchingWindowInSeconds: 2,
        stream: {
          startingPosition: 'TRIM_HORIZON',
          maximumRecordAgeInSeconds: -1,
          maximumRetryAttempts: 4,
          parallelizationFactor: 2,
          splitsFailedBatches: true,
          deadLetterQueueArn: QUEUE_ARN,
        },
      },
      filters: ['{"eventName":["INSERT"]}'],
      enrichment: { arn: FUNCTION_ARN },
      target: {
        arn: TARGET_ARN,
        inputTemplate: '{"id": <$.eventID>}',
        waitsForResponse: false,
      },
      roleArn: ROLE_ARN,
      logging: { level: 'ERROR', includesExecutionData: true, logGroupName: '/aws/pipes/orders' },
      kmsKeyArn: KEY_ARN,
    };
    expect(getRequestBodies(fetchMock, 'PUT', path)[0]).toEqual({
      ...loaded,
      description: 'Paid orders',
      loaded,
    });
  });

  it('should turn off the split of failed batches', async () => {
    // Arrange
    const path = `${PIPES}/orders-pipe`;
    const fetchMock = mockApi({ ...routes, [`PUT ${path}`]: { body: { arn: pipe.arn } } });
    const user = userEvent.setup();
    renderApp('/eventbridge/pipes/orders-pipe/edit');

    // Act
    await user.click(await screen.findByRole('checkbox', { name: /Split batch on error/ }));
    await goThroughEditSteps(user);
    await user.click(await screen.findByRole('button', { name: 'Save pipe' }));

    // Assert
    await waitFor(() => expect(getRequestBodies(fetchMock, 'PUT', path)).toHaveLength(1));
    expect(getRequestBodies(fetchMock, 'PUT', path)[0]).toMatchObject({
      source: { stream: { splitsFailedBatches: false } },
      loaded: { source: { stream: { splitsFailedBatches: true } } },
    });
  });

  it('should keep the typed filter and take over the rest after a change elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const path = `${PIPES}/orders-pipe`;
    const after: PipeDetail = {
      ...pipe,
      description: 'Elsewhere',
      filters: ['{"eventName":["REMOVE"]}'],
      logging: null,
    };
    const fetchMock = mockApi({
      ...routes,
      ...changedElsewhere({
        read: path,
        save: `PUT ${path}`,
        before: { pipe },
        after: { pipe: after },
        saved: { status: 200, body: { arn: pipe.arn } },
      }),
    });
    renderApp('/eventbridge/pipes/orders-pipe/edit');
    await screen.findByRole('heading', { name: 'Pipe detail' });
    await goToNextStep(user, 'Event patterns');
    fireEvent.change(screen.getByRole('textbox', { name: /pattern/i }), {
      target: { value: '{"eventName":["MODIFY"]}' },
    });
    await goToNextStep(user, 'Enrichment');
    await goToNextStep(user, 'Target');
    await goToNextStep(user, 'Permissions');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Save pipe' }));
    await screen.findByText('The pipe changed since you opened this page');
    expect(screen.queryByText('Failed to save pipe')).not.toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Save pipe' }));

    // Assert
    await screen.findByText('Pipe orders-pipe was saved.');
    const [, second] = getRequestBodies(fetchMock, 'PUT', path) as Array<{ loaded: object }>;
    expect(second).toMatchObject({
      description: 'Elsewhere',
      filters: ['{"eventName":["MODIFY"]}'],
      loaded: { description: 'Elsewhere', filters: after.filters },
    });
    expect(second).not.toHaveProperty('logging');
    expect(second?.loaded).not.toHaveProperty('logging');
  });

  it('should save the target and the enrichment as the form shows them', async () => {
    // Arrange: the user picks another target, somebody else changes what the target gets
    const user = userEvent.setup();
    const path = `${PIPES}/orders-pipe`;
    const after: PipeDetail = {
      ...pipe,
      enrichmentInputTemplate: '{"elsewhere": true}',
      target: { ...pipe.target, inputTemplate: null },
    };
    const fetchMock = mockApi({
      ...routes,
      ...changedElsewhere({
        read: path,
        save: `PUT ${path}`,
        before: { pipe },
        after: { pipe: after },
        saved: { status: 200, body: { arn: pipe.arn } },
      }),
    });
    renderApp('/eventbridge/pipes/orders-pipe/edit');
    await screen.findByRole('heading', { name: 'Pipe detail' });
    await goToNextStep(user, 'Event patterns');
    await goToNextStep(user, 'Enrichment');
    await goToNextStep(user, 'Target');
    enterArn(/^SQS queue/, QUEUE_ARN);
    await goToNextStep(user, 'Permissions');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Save pipe' }));

    // Act
    await screen.findByText('The pipe changed since you opened this page');
    expect(screen.getByText('Input template of the enrichment: {"elsewhere": true}')).toBeVisible();
    expect(screen.getByText('Input template of the target: none')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save pipe' }));

    // Assert
    await screen.findByText('Pipe orders-pipe was saved.');
    const [, second] = getRequestBodies(fetchMock, 'PUT', path) as Array<
      Record<'enrichment' | 'target', object>
    >;
    expect(second?.enrichment).toEqual({ arn: FUNCTION_ARN });
    expect(second?.target).toEqual({
      arn: QUEUE_ARN,
      inputTemplate: '{"id": <$.eventID>}',
    });
  });

  it.each([
    { title: 'is not in the list', list: { body: { streams: [] } } },
    {
      title: 'cannot be looked up',
      list: { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'Gone.') },
    },
  ])('should keep a target stream that $title', async ({ list }) => {
    // Arrange
    const user = userEvent.setup();
    const path = `${PIPES}/orders-pipe`;
    const toStream: PipeDetail = {
      ...pipe,
      targetArn: DATA_STREAM_ARN,
      targetKind: 'kinesis',
      target: { ...pipe.target, kinesisPartitionKey: 'order' },
    };
    const fetchMock = mockApi({
      ...routes,
      [path]: { body: { pipe: toStream } },
      '/api/kinesis/streams': list,
      [`PUT ${path}`]: { body: { arn: pipe.arn } },
    });
    renderApp('/eventbridge/pipes/orders-pipe/edit');
    await screen.findByRole('heading', { name: 'Pipe detail' });
    await goToNextStep(user, 'Event patterns');
    await goToNextStep(user, 'Enrichment');
    await goToNextStep(user, 'Target');
    expect(screen.getByRole('combobox', { name: 'Kinesis stream' })).toHaveValue(DATA_STREAM_ARN);
    await user.type(screen.getByRole('textbox', { name: 'Partition key' }), 's');
    await goToNextStep(user, 'Permissions');
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save pipe' }));

    // Assert
    await screen.findByText('Pipe orders-pipe was saved.');
    expect(getRequestBodies(fetchMock, 'PUT', path)).toMatchObject([
      { target: { arn: DATA_STREAM_ARN, kinesisPartitionKey: 'orders' } },
    ]);
  });

  it('should send nothing for an unchanged pipe that logs to a bucket', async () => {
    // Arrange
    const path = `${PIPES}/orders-pipe`;
    const logging = { level: 'ERROR' as const, includesExecutionData: true, logGroupName: null };
    const fetchMock = mockApi({ ...routes, [path]: { body: { pipe: { ...pipe, logging } } } });
    const user = userEvent.setup();
    renderApp('/eventbridge/pipes/orders-pipe/edit');
    await screen.findByRole('heading', { name: 'Pipe detail' });

    // Act
    await goThroughEditSteps(user);

    // Assert: the review names no log group that the save would make
    expect(screen.queryByText('/aws/vendedlogs/pipes/orders-pipe')).not.toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Save pipe' }));
    expect(await screen.findByRole('heading', { name: 'orders-pipe' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', path)).toEqual([]);
  });
});

describe('Pipe details', () => {
  it('should link what the pipe connects and show its filters', async () => {
    mockApi(routes);
    const user = userEvent.setup();
    renderApp('/eventbridge/pipes/orders-pipe');

    expect(await screen.findByText('Trim horizon')).toBeInTheDocument();
    expect(
      screen.getAllByRole('link', { name: 'orders' }).map((link) => link.getAttribute('href')),
    ).toEqual(['/dynamodb/tables/orders', '/sqs/queues/orders']);
    await user.click(screen.getByRole('tab', { name: 'Target' }));
    expect(screen.getByRole('link', { name: 'invoices' })).toHaveAttribute(
      'href',
      '/sqs/queues/invoices',
    );
    await user.click(screen.getByRole('tab', { name: 'Filtering' }));
    expect(screen.getByText(/INSERT/)).toBeInTheDocument();
  });

  it('should name the pipe after its tags were saved', async () => {
    // Arrange
    const user = userEvent.setup();
    const tagsPath = `${PIPES}/orders-pipe/tags`;
    const fetchMock = mockApi({ ...routes, [`PUT ${tagsPath}`]: { status: 204 } });
    renderApp('/eventbridge/pipes/orders-pipe');
    await user.click(await screen.findByRole('tab', { name: 'Tags' }));
    await user.click(screen.getByRole('button', { name: 'Manage tags' }));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Add new tag' }));
    const keys = screen.getAllByPlaceholderText('Enter key');
    await user.type(keys[keys.length - 1] as HTMLElement, 'stage');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Tags for pipe orders-pipe were saved.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', tagsPath)).toHaveLength(1);
  });

  it('should show why a pipe failed', async () => {
    const failed = { ...pipe, state: 'CREATE_FAILED', stateReason: 'Source does not exist.' };
    mockApi({ ...routes, [`${PIPES}/orders-pipe`]: { body: { pipe: failed } } });
    renderApp('/eventbridge/pipes/orders-pipe');

    expect(await screen.findByText('Create failed')).toBeInTheDocument();
    expect(screen.getByText('Source does not exist.')).toBeInTheDocument();
  });

  it('should not offer Start for a pipe whose creation failed', async () => {
    // Arrange
    const failed = { ...pipe, state: 'CREATE_FAILED', stateReason: 'Source does not exist.' };
    mockApi({ ...routes, [`${PIPES}/orders-pipe`]: { body: { pipe: failed } } });

    // Act
    renderApp('/eventbridge/pipes/orders-pipe');

    // Assert
    expect(await screen.findByRole('button', { name: 'Start' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });
});
